package expo.modules.roundtimer

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import org.json.JSONArray

class RoundTimerService : Service() {
  private val handler = Handler(Looper.getMainLooper())
  private var wakeLock: PowerManager.WakeLock? = null
  private var schedule = JSONArray()
  private var startedAt = 0L
  private var elapsed = 0L

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    schedule = JSONArray(requireNotNull(intent.getStringExtra("schedule")))
    startedAt = intent.getLongExtra("startedAt", 0)
    elapsed = intent.getLongExtra("elapsed", 0)

    val manager = getSystemService(NotificationManager::class.java)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Active timer", NotificationManager.IMPORTANCE_LOW)
      )
    }
    startForeground(NOTIFICATION_ID, notification("Starting timer", System.currentTimeMillis()))
    if (wakeLock?.isHeld != true) {
      wakeLock = (getSystemService(POWER_SERVICE) as PowerManager)
        .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "$packageName:roundTimer")
      val total = (0 until schedule.length()).sumOf { schedule.getJSONObject(it).getLong("seconds") } * 1000
      wakeLock?.acquire((total - elapsed).coerceAtLeast(1) + 60_000)
    }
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
        val label = if (phase.getBoolean("rest")) "Rest" else "Round ${phase.getInt("round")} / $totalRounds"
        getSystemService(NotificationManager::class.java)
          .notify(NOTIFICATION_ID, notification(label, System.currentTimeMillis() + phaseRemaining))
        handler.postDelayed({ updateNotification() }, phaseRemaining)
        return
      }
      remaining -= duration
    }
    stopSelf()
  }

  private fun notification(label: String, endsAt: Long): Notification {
    val openTimer = Intent(Intent.ACTION_VIEW, Uri.parse("mobile:///timer")).setPackage(packageName)
    val pendingIntent = PendingIntent.getActivity(
      this, 0, openTimer, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setContentTitle(label)
      .setContentText("Tap to open the round timer")
      .setContentIntent(pendingIntent)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setWhen(endsAt)
      .setShowWhen(true)
      .setUsesChronometer(true)
      .setChronometerCountDown(true)
      .build()
  }

  override fun onDestroy() {
    handler.removeCallbacksAndMessages(null)
    if (wakeLock?.isHeld == true) wakeLock?.release()
    wakeLock = null
    super.onDestroy()
  }

  companion object {
    const val CHANNEL_ID = "active-round-timer"
    const val NOTIFICATION_ID = 17492
  }
}
