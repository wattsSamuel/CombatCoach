package expo.modules.roundtimer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject

class RoundTimerService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var player: MediaPlayer? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var schedule = JSONArray()
  private var soundSettings = JSONObject()
  private var soundEnabled = true
  private var running = true
  private var startedAt = 0L
  private var elapsed = 0L
  private var lastPhaseIndex = -1
  private var lastCountdownCue = ""
  private var completionPlayed = false
  private val audioManager by lazy { getSystemService(AUDIO_SERVICE) as AudioManager }
  private val audioFocusListener = AudioManager.OnAudioFocusChangeListener { focus ->
    if (focus == AudioManager.AUDIOFOCUS_LOSS) {
      releasePlayer()
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    try {
      if (intent == null) {
        stopSelf()
        return START_NOT_STICKY
      }
      when (intent.action) {
        ACTION_PAUSE -> {
          setRunning(false)
          return START_STICKY
        }
        ACTION_RESUME -> {
          setRunning(true)
          return START_STICKY
        }
      }

      schedule = JSONArray(requireNotNull(intent.getStringExtra("schedule")))
      soundSettings = JSONObject(intent.getStringExtra("soundSettings") ?: "{}")
      soundEnabled = intent.getBooleanExtra("soundEnabled", true)
      running = intent.getBooleanExtra("running", true)
      startedAt = intent.getLongExtra("startedAt", 0)
      elapsed = intent.getLongExtra("elapsed", 0)
      if (flags and START_FLAG_REDELIVERY != 0 && preferences(this).getBoolean(KEY_ACTIVE, false)) {
        val saved = preferences(this)
        running = saved.getBoolean(KEY_RUNNING, running)
        startedAt = saved.getLong(KEY_STARTED_AT, startedAt)
        elapsed = saved.getLong(KEY_ELAPSED, elapsed)
      }
      lastPhaseIndex = -1
      lastCountdownCue = ""
      completionPlayed = false
      persistState(true)

      val manager = getSystemService(NotificationManager::class.java)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        manager.createNotificationChannel(
          NotificationChannel(CHANNEL_ID, "Active timer", NotificationManager.IMPORTANCE_LOW)
        )
      }
      startForeground(NOTIFICATION_ID, notification("Starting timer", null))
      ensureWakeLock()
      if (running) {
        updateNotification()
      } else {
        getSystemService(NotificationManager::class.java)
          .notify(NOTIFICATION_ID, notification("Timer paused", null))
      }
      return START_REDELIVER_INTENT
    } catch (cause: Exception) {
      Log.e(TAG, "Round timer service could not start", cause)
      persistState(false)
      stopForeground(STOP_FOREGROUND_REMOVE)
      stopSelf()
      return START_NOT_STICKY
    }
  }

  private fun currentElapsed(): Long =
    elapsed + if (running) (System.currentTimeMillis() - startedAt).coerceAtLeast(0) else 0

  private fun setRunning(next: Boolean) {
    if (running == next) return
    if (running) elapsed = currentElapsed()
    running = next
    if (running) {
      startedAt = System.currentTimeMillis()
      ensureWakeLock()
      updateNotification()
    } else {
      handler.removeCallbacksAndMessages(null)
      releaseWakeLock()
      getSystemService(NotificationManager::class.java)
        .notify(NOTIFICATION_ID, notification("Timer paused", null))
    }
    persistState(true)
  }

  private fun updateNotification() {
    if (!running) return
    handler.removeCallbacksAndMessages(null)
    var remaining = currentElapsed()
    val totalRounds = (0 until schedule.length()).count { !schedule.getJSONObject(it).getBoolean("rest") }
    for (index in 0 until schedule.length()) {
      val phase = schedule.getJSONObject(index)
      val duration = phase.getLong("seconds") * 1000
      if (remaining < duration) {
        val phaseRemaining = duration - remaining
        val phaseElapsed = duration - phaseRemaining
        if (index != lastPhaseIndex) {
          if (lastPhaseIndex >= 0 || phaseElapsed < 1000) {
            playSound(if (phase.getBoolean("rest")) "restStartSound" else "roundStartSound")
          }
          lastPhaseIndex = index
          lastCountdownCue = ""
        }
        val secondsRemaining = ((phaseRemaining + 999) / 1000).toInt()
        val countdownDue = if (phase.getBoolean("rest")) {
          secondsRemaining in 1..3
        } else {
          phase.getLong("seconds") > 10 && secondsRemaining == 10
        }
        val cueKey = "$index:$secondsRemaining"
        if (countdownDue && cueKey != lastCountdownCue) {
          lastCountdownCue = cueKey
          playSound(if (phase.getBoolean("rest")) "restCountdownSound" else "workWarningSound")
        }
        val label = if (phase.getBoolean("rest")) "Rest" else "Round ${phase.getInt("round")} / $totalRounds"
        getSystemService(NotificationManager::class.java)
          .notify(NOTIFICATION_ID, notification(label, phaseRemaining))
        handler.postDelayed({ updateNotification() }, (phaseRemaining % 1000).coerceAtLeast(100))
        return
      }
      remaining -= duration
    }
    if (!completionPlayed) {
      completionPlayed = true
      playSound("completeSound")
      persistState(false)
    }
    handler.postDelayed({ stopSelf() }, 600)
  }

  private fun notification(label: String, remaining: Long?): Notification {
    val openTimer = Intent(Intent.ACTION_VIEW, Uri.parse("mobile:///timer")).setPackage(packageName)
    val pendingIntent = PendingIntent.getActivity(
      this, 0, openTimer, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val action = if (running) ACTION_PAUSE else ACTION_RESUME
    val actionIntent = PendingIntent.getService(
      this,
      action.hashCode(),
      Intent(this, RoundTimerService::class.java).setAction(action),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(label)
      .setContentText(remaining?.let { "${formatDuration(it)} remaining" } ?: if (running) "Preparing round timer" else "Tap resume to continue")
      .setContentIntent(pendingIntent)
      .addAction(0, if (running) "Pause" else "Resume", actionIntent)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setShowWhen(true)
      .build()
  }

  private fun ensureWakeLock() {
    if (!running || wakeLock?.isHeld == true) return
    val total = (0 until schedule.length()).sumOf {
      schedule.getJSONObject(it).getLong("seconds")
    } * 1000
    wakeLock = (getSystemService(POWER_SERVICE) as PowerManager)
      .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "$packageName:roundTimer")
    wakeLock?.acquire((total - elapsed).coerceAtLeast(1) + 60_000)
  }

  private fun releaseWakeLock() {
    if (wakeLock?.isHeld == true) wakeLock?.release()
    wakeLock = null
  }

  private fun formatDuration(milliseconds: Long): String {
    val seconds = (milliseconds.coerceAtLeast(0) + 999) / 1000
    return "${seconds / 60}:${(seconds % 60).toString().padStart(2, '0')}"
  }

  private fun playSound(setting: String) {
    if (!soundEnabled) return
    val sound = soundSettings.optString(setting, "none")
    if (sound == "none") return
    val result = audioManager.requestAudioFocus(
      audioFocusListener,
      AudioManager.STREAM_MUSIC,
      AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
    )
    if (result != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) return
    releasePlayer(false)
    val nextPlayer = MediaPlayer()
    try {
      assets.openFd("$sound.wav").use { file ->
        nextPlayer.setDataSource(file.fileDescriptor, file.startOffset, file.length)
      }
      nextPlayer.setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
      )
      val volume = soundSettings.optDouble("volume", 1.0).toFloat().coerceIn(0f, 1f)
      nextPlayer.setVolume(volume, volume)
      nextPlayer.setOnCompletionListener { completed ->
        completed.release()
        if (player === completed) player = null
        audioManager.abandonAudioFocus(audioFocusListener)
      }
      nextPlayer.setOnErrorListener { failed, _, _ ->
        failed.release()
        if (player === failed) player = null
        audioManager.abandonAudioFocus(audioFocusListener)
        true
      }
      nextPlayer.prepare()
      player = nextPlayer
      nextPlayer.start()
    } catch (cause: Exception) {
      Log.w(TAG, "Unable to play timer sound $sound.wav", cause)
      nextPlayer.release()
      audioManager.abandonAudioFocus(audioFocusListener)
    }
  }

  private fun releasePlayer(abandonFocus: Boolean = true) {
    player?.release()
    player = null
    if (abandonFocus) audioManager.abandonAudioFocus(audioFocusListener)
  }

  private fun persistState(active: Boolean) {
    preferences(this).edit()
      .putBoolean(KEY_ACTIVE, active)
      .putBoolean(KEY_RUNNING, running)
      .putLong(KEY_ELAPSED, elapsed)
      .putLong(KEY_STARTED_AT, startedAt)
      .apply()
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    releasePlayer()
    releaseWakeLock()
    stopForeground(STOP_FOREGROUND_REMOVE)
    if (completionPlayed) persistState(false)
    super.onDestroy()
  }

  companion object {
    private const val TAG = "RoundTimerService"
    const val CHANNEL_ID = "active-round-timer"
    const val NOTIFICATION_ID = 17492
    private const val ACTION_PAUSE = "expo.modules.roundtimer.PAUSE"
    private const val ACTION_RESUME = "expo.modules.roundtimer.RESUME"
    private const val PREFERENCES = "round-timer-state"
    private const val KEY_ACTIVE = "active"
    private const val KEY_RUNNING = "running"
    private const val KEY_ELAPSED = "elapsed"
    private const val KEY_STARTED_AT = "startedAt"

    fun state(context: Context): Map<String, Any>? {
      val values = preferences(context)
      if (!values.getBoolean(KEY_ACTIVE, false)) return null
      return mapOf(
        "active" to true,
        "running" to values.getBoolean(KEY_RUNNING, true),
        "elapsed" to values.getLong(KEY_ELAPSED, 0),
        "startedAt" to values.getLong(KEY_STARTED_AT, 0)
      )
    }

    fun clearState(context: Context) {
      preferences(context).edit().clear().apply()
    }

    private fun preferences(context: Context): SharedPreferences =
      context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
  }
}
