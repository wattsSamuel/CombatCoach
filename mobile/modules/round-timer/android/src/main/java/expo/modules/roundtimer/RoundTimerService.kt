package expo.modules.roundtimer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.media.AudioAttributes
import android.media.ToneGenerator
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import org.json.JSONArray
import org.json.JSONObject

class RoundTimerService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var toneGenerator: ToneGenerator? = null
  private var wakeLock: PowerManager.WakeLock? = null
  private var schedule = JSONArray()
  private var soundSettings = JSONObject()
  private var soundEnabled = true
  private var startedAt = 0L
  private var elapsed = 0L
  private var lastPhaseIndex = -1
  private var lastCountdownCue = ""
  private var completionPlayed = false

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    schedule = JSONArray(requireNotNull(intent.getStringExtra("schedule")))
    soundSettings = JSONObject(intent.getStringExtra("soundSettings") ?: "{}")
    soundEnabled = intent.getBooleanExtra("soundEnabled", true)
    startedAt = intent.getLongExtra("startedAt", 0)
    elapsed = intent.getLongExtra("elapsed", 0)
    lastPhaseIndex = -1
    lastCountdownCue = ""
    completionPlayed = false

    val manager = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Active timer", NotificationManager.IMPORTANCE_LOW)
      )
    }
    startForeground(NOTIFICATION_ID, notification("Starting timer", null))
    if (wakeLock?.isHeld != true) {
      wakeLock = (getSystemService(POWER_SERVICE) as PowerManager)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "$packageName:roundTimer")
      val total = (0 until schedule.length()).sumOf { schedule.getJSONObject(it).getLong("seconds") } * 1000
      wakeLock?.acquire((total - elapsed).coerceAtLeast(1) + 60_000)
    }
    toneGenerator?.release()
    toneGenerator = ToneGenerator(
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build(),
      ((soundSettings.optDouble("volume", 1.0) * 100).toInt()).coerceIn(0, 100)
    )
    updateNotification()
    return START_NOT_STICKY
  }

  private fun updateNotification() {
    handler.removeCallbacksAndMessages(null)
    var remaining = elapsed + (System.currentTimeMillis() - startedAt).coerceAtLeast(0)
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
    }
    handler.postDelayed({ stopSelf() }, 600)
  }

  private fun notification(label: String, remaining: Long?): Notification {
    val openTimer = Intent(Intent.ACTION_VIEW, Uri.parse("mobile:///timer")).setPackage(packageName)
    val pendingIntent = PendingIntent.getActivity(
      this, 0, openTimer, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(label)
      .setContentText(remaining?.let { "${formatDuration(it)} remaining" } ?: "Preparing round timer")
      .setContentIntent(pendingIntent)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setShowWhen(true)
      .build()
  }

  private fun formatDuration(milliseconds: Long): String {
    val seconds = (milliseconds.coerceAtLeast(0) + 999) / 1000
    return "${seconds / 60}:${(seconds % 60).toString().padStart(2, '0')}"
  }

  private fun playSound(setting: String) {
    if (!soundEnabled) return
    val tone = when (soundSettings.optString(setting, "none")) {
      "bell" -> ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD
      "rest" -> ToneGenerator.TONE_SUP_CONFIRM
      "countdown" -> ToneGenerator.TONE_PROP_BEEP
      else -> return
    }
    toneGenerator?.startTone(tone, 500)
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    toneGenerator?.release()
    toneGenerator = null
    if (wakeLock?.isHeld == true) wakeLock?.release()
    wakeLock = null
    super.onDestroy()
  }

  companion object {
    const val CHANNEL_ID = "active-round-timer"
    const val NOTIFICATION_ID = 17492
  }
}
