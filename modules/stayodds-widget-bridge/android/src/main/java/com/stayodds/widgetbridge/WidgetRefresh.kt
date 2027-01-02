package com.stayodds.widgetbridge

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent

/** Redraws the Home Screen widgets from the saved snapshot: after the app syncs, and after a flight push (N250). */
internal object WidgetRefresh {
  private val providers = listOf(
    "com.stayodds.app.widgets.TripCountdownWidgetProvider",
    "com.stayodds.app.widgets.PinnedHotelWidgetProvider",
    "com.stayodds.app.widgets.ShortlistWatchlistWidgetProvider",
    "com.stayodds.app.widgets.LatestFilmedWidgetProvider",
    "com.stayodds.app.widgets.NearMeWidgetProvider",
    "com.stayodds.app.widgets.DriveHotelWidgetProvider",
    // 1.3.5 Flight board widget
    "com.stayodds.app.widgets.FlightBoardWidgetProvider",
    "com.stayodds.app.widgets.TripWeatherWidgetProvider",
    // 1.4.2 every feature has a widget on Android too
    "com.stayodds.app.widgets.TopPickWidgetProvider",
    "com.stayodds.app.widgets.NextLegWidgetProvider",
    "com.stayodds.app.widgets.HeadToHeadWidgetProvider",
    "com.stayodds.app.widgets.CompareMapWidgetProvider",
    "com.stayodds.app.widgets.PassportWidgetProvider",
    "com.stayodds.app.widgets.WindowSeatWidgetProvider",
    "com.stayodds.app.widgets.PriceWatchWidgetProvider",
    "com.stayodds.app.widgets.PackingWidgetProvider",
    // N152 My Widget
    "com.stayodds.app.widgets.MyWidgetProvider"
  )

  fun all(context: Context) = send(context, providers)

  /** only the ones that show a flight: a push comes every five minutes */
  fun flights(context: Context) = send(context, providers.filter { x -> FLIGHT.any { x.endsWith(it) } })
  private val FLIGHT = listOf(".FlightBoardWidgetProvider", ".NextLegWidgetProvider", ".TripCountdownWidgetProvider", ".MyWidgetProvider", ".WindowSeatWidgetProvider")

  private fun send(context: Context, list: List<String>) {
    val manager = AppWidgetManager.getInstance(context)
    for (className in list) {
      try {
        val component = ComponentName(context.packageName, className)
        val ids = manager.getAppWidgetIds(component)
        if (ids.isNotEmpty()) {
          context.sendBroadcast(Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).apply {
            this.component = component
            putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
          })
        }
      } catch (_: Throwable) {
        // not in this build
      }
    }
  }
}
