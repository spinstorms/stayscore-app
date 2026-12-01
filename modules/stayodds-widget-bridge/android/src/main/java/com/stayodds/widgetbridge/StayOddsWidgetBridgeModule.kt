package com.stayodds.widgetbridge

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val LIVE_CHANNEL_ID = "stayodds_live_trip"
private const val LIVE_NOTIFICATION_ID = 4201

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

    /**
     * Ongoing trip notification (Android's answer to a Live Activity): a live countdown to the next
     * check-in the user planned, with a tap back to Trips. Shows only what the user entered.
     */
    AsyncFunction("startLiveFlightNotification") { payload: Map<String, Any?> ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        ?: return@AsyncFunction false

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val channel = NotificationChannel(
          LIVE_CHANNEL_ID,
          "Trip countdown",
          NotificationManager.IMPORTANCE_LOW
        ).apply {
          description = "A countdown to your next StayOdds check-in."
        }
        manager.createNotificationChannel(channel)
      }

      val title = (payload["title"] as? String) ?: "StayOdds trip"
      val subtitle = (payload["subtitle"] as? String) ?: ""
      val hasStarlink = (payload["hasStarlink"] as? Boolean) ?: false
      val targetMs = (payload["targetTimestampMs"] as? Number)?.toLong()
      val deepLink = (payload["deepLink"] as? String) ?: "stayodds://my-trips"

      val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse(deepLink)).apply {
        setPackage(context.packageName)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val pending = PendingIntent.getActivity(
        context,
        LIVE_NOTIFICATION_ID,
        openIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )

      val builder = NotificationCompat.Builder(context, LIVE_CHANNEL_ID)
        .setSmallIcon(context.applicationInfo.icon)
        .setContentTitle(title)
        .setContentText(subtitle)
        .setSubText(if (hasStarlink) "Starlink Wi-Fi airline" else "StayOdds trip")
        .setColor(Color.parseColor("#E8501A"))
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setContentIntent(pending)
        .setCategory(NotificationCompat.CATEGORY_REMINDER)
      if (targetMs != null && targetMs > System.currentTimeMillis()) {
        builder.setWhen(targetMs).setShowWhen(true).setUsesChronometer(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) builder.setChronometerCountDown(true)
        builder.setTimeoutAfter(targetMs - System.currentTimeMillis() + 6 * 3600 * 1000L)
      }

      manager.notify(LIVE_NOTIFICATION_ID, builder.build())
      true
    }

    AsyncFunction("endLiveFlightNotification") { ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        ?: return@AsyncFunction false
      manager.cancel(LIVE_NOTIFICATION_ID)
      true
    }
  }
}
