package com.stayodds.widgetbridge

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class StayOddsWidgetBridgeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StayOddsWidgetBridge")

    AsyncFunction("syncSnapshot") { json: String, _appGroup: String ->
      val context = appContext.reactContext ?: return@AsyncFunction
      val prefs = context.getSharedPreferences("stayodds_widget_prefs", Context.MODE_PRIVATE)
      prefs.edit().putString("stayodds_widget_snapshot_v1", json).apply()

      val appWidgetManager = AppWidgetManager.getInstance(context)
      val providers = listOf(
        "com.stayodds.app.widgets.TripCountdownWidgetProvider",
        "com.stayodds.app.widgets.PinnedHotelWidgetProvider",
        "com.stayodds.app.widgets.ShortlistWatchlistWidgetProvider",
        "com.stayodds.app.widgets.LatestFilmedWidgetProvider"
      )
      for (className in providers) {
        try {
          val component = ComponentName(context.packageName, className)
          val ids = appWidgetManager.getAppWidgetIds(component)
          if (ids.isNotEmpty()) {
            val intent = Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).apply {
              this.component = component
              putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
            }
            context.sendBroadcast(intent)
          }
        } catch (_: Throwable) {
          // Ignore if provider is not registered in this build
        }
      }
    }
  }
}
