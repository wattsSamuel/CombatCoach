package expo.modules.roundtimer

import android.content.Intent
import androidx.core.content.ContextCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class RoundTimerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("RoundTimer")

    AsyncFunction("start") { schedule: String, startedAt: Double, elapsed: Double ->
      val context = requireNotNull(appContext.reactContext)
      val intent = Intent(context, RoundTimerService::class.java)
        .putExtra("schedule", schedule)
        .putExtra("startedAt", startedAt.toLong())
        .putExtra("elapsed", elapsed.toLong())
      ContextCompat.startForegroundService(context, intent)
    }

    AsyncFunction("stop") {
      val context = requireNotNull(appContext.reactContext)
      context.stopService(Intent(context, RoundTimerService::class.java))
    }
  }
}
