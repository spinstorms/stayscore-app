package com.stayodds.widgetbridge

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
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

    /**
     * Reads Android 12+ Material You (Monet) dynamic wallpaper colors so StayOdds can softly
     * harmonize card surfaces & borders with the user's Pixel / Galaxy theme.
     */
    AsyncFunction("getMaterialYouPalette") { ->
      val context = appContext.reactContext ?: return@AsyncFunction null
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return@AsyncFunction null
      fun hex(resId: Int): String = String.format("#%06X", 0xFFFFFF and context.getColor(resId))
      mapOf(
        "accent" to hex(android.R.color.system_accent1_600),
        "accentSoft" to hex(android.R.color.system_accent1_100),
        "surfaceLight" to hex(android.R.color.system_neutral1_50),
        "surfaceDark" to hex(android.R.color.system_neutral1_900),
        "accentDark" to hex(android.R.color.system_accent1_200)
      )
    }
  }
}
