package expo.modules.roundtimer

import android.content.Intent
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class RoundTimerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RoundTimer")

    AsyncFunction("start") {
      schedule: String,
      startedAt: Double,
      elapsed: Double,
      soundSettings: String,
      soundEnabled: Boolean,
      running: Boolean
      ->
      val context = requireNotNull(appContext.reactContext)
      val intent = Intent(context, RoundTimerService::class.java)
        .putExtra("schedule", schedule)
        .putExtra("startedAt", startedAt.toLong())
        .putExtra("elapsed", elapsed.toLong())
        .putExtra("soundSettings", soundSettings)
        .putExtra("soundEnabled", soundEnabled)
        .putExtra("running", running)
      try {
        ContextCompat.startForegroundService(context, intent)
      } catch (cause: Exception) {
        throw IllegalStateException("Could not start the lock-screen timer service.", cause)
      }
    }

    AsyncFunction("stop") {
      val context = requireNotNull(appContext.reactContext)
      context.stopService(Intent(context, RoundTimerService::class.java))
      RoundTimerService.clearState(context)
    }

    AsyncFunction("getState") {
      val context = requireNotNull(appContext.reactContext)
      RoundTimerService.state(context)
    }

    AsyncFunction("updateWidget") { title: String, status: String, seconds: Int, running: Boolean ->
      RoundTimerWidget.updateAll(
        requireNotNull(appContext.reactContext),
        title,
        status,
        seconds,
        running
      )
    }
  }
}
