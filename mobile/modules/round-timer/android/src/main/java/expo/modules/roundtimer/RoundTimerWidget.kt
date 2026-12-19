package expo.modules.roundtimer

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

class RoundTimerWidget : AppWidgetProvider() {
  override fun onUpdate(
    context: Context,
    appWidgetManager: AppWidgetManager,
    appWidgetIds: IntArray
  ) {
    appWidgetIds.forEach { render(context, appWidgetManager, it) }
  }

  companion object {
    private const val PREFS = "combat_coach_timer_widget"

    fun updateAll(context: Context, title: String, status: String, seconds: Int, running: Boolean) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        .putString("title", title)
        .putString("status", status)
        .putInt("seconds", seconds)
        .putBoolean("running", running)
        .apply()
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(ComponentName(context, RoundTimerWidget::class.java))
      ids.forEach { render(context, manager, it) }
    }

    private fun render(context: Context, manager: AppWidgetManager, id: Int) {
      val preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val seconds = preferences.getInt("seconds", 0)
      val launch = Intent(Intent.ACTION_VIEW, Uri.parse("com.srlwatts.mobile://timer")).apply {
        `package` = context.packageName
      }
      val pending = PendingIntent.getActivity(
        context,
        id,
        launch,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      val views = RemoteViews(context.packageName, R.layout.round_timer_widget)
      views.setTextViewText(R.id.timer_widget_title, preferences.getString("title", "Combat Coach"))
      views.setTextViewText(R.id.timer_widget_status, preferences.getString("status", "Open timer"))
      views.setTextViewText(
        R.id.timer_widget_time,
        "${(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}"
      )
      views.setOnClickPendingIntent(R.id.timer_widget_root, pending)
      manager.updateAppWidget(id, views)
    }
  }
}
