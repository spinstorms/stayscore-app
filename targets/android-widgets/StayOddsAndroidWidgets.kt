package com.stayodds.app.widgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import com.stayodds.app.R
import org.json.JSONObject

private const val PREFS_NAME = "stayodds_widget_prefs"
private const val SNAPSHOT_KEY = "stayodds_widget_snapshot_v1"

internal fun readSnapshot(context: Context): JSONObject? {
  val raw = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    .getString(SNAPSHOT_KEY, null) ?: return null
  return try {
    JSONObject(raw)
  } catch (_: Throwable) {
    null
  }
}

internal fun deepLinkPendingIntent(context: Context, uriString: String, reqCode: Int): PendingIntent {
  val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uriString)).apply {
    setPackage(context.packageName)
    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
  }
  return PendingIntent.getActivity(
    context,
    reqCode,
    intent,
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  )
}

internal fun isExpandedWidget(options: Bundle?): Boolean {
  val minW = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 140) ?: 140
  val minH = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110) ?: 110
  return minW >= 220 || minH >= 160
}

class TripCountdownWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it, manager.getAppWidgetOptions(it)) }
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id, newOptions)
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_card)
    val trip = readSnapshot(context)?.optJSONObject("upcomingTrip")
    val expanded = isExpandedWidget(options)

    val title = trip?.optString("name")?.takeIf { it.isNotBlank() } ?: "Grand Asia & Maldives"
    val days = if (trip != null && !trip.isNull("daysUntil")) trip.optInt("daysUntil") else -1
    val stopCount = trip?.optInt("stopCount", 5) ?: 5
    val badge = if (days >= 0) "${days}d" else "${stopCount} stops"

    val detail = buildString {
      if (days >= 0) append("In $days days · $stopCount luxury stops")
      else append("$stopCount luxury stops planned")
      if (expanded && trip != null) {
        val stops = trip.optJSONArray("stops")
        if (stops != null && stops.length() > 0) {
          for (i in 0 until minOf(3, stops.length())) {
            val s = stops.getJSONObject(i)
            val odds = if (!s.isNull("stayOdds")) " · ${s.optInt("stayOdds")}%" else ""
            append("\n${i + 1}. ${s.optString("name")}$odds")
          }
        }
      }
    }

    views.setImageViewResource(R.id.widget_bg_art, R.drawable.widget_maldives)
    views.setTextViewText(R.id.widget_eyebrow, "· TRIP PLANNER")
    views.setTextViewText(R.id.widget_title, title)
    views.setTextViewText(R.id.widget_badge, badge)
    views.setTextViewText(R.id.widget_detail, detail)
    views.setViewVisibility(R.id.widget_detail, View.VISIBLE)
    views.setOnClickPendingIntent(R.id.widget_root, deepLinkPendingIntent(context, "stayodds://trips", 101))
    manager.updateAppWidget(id, views)
  }
}

class PinnedHotelWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it, manager.getAppWidgetOptions(it)) }
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id, newOptions)
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_card)
    val hotel = readSnapshot(context)?.optJSONArray("shortlist")?.optJSONObject(0)
    val expanded = isExpandedWidget(options)

    val name = hotel?.optString("name")?.takeIf { it.isNotBlank() } ?: "Capella Bangkok"
    val country = hotel?.optString("country")?.takeIf { it.isNotBlank() } ?: "Thailand"
    val odds = if (hotel != null && !hotel.isNull("stayOdds")) "${hotel.optInt("stayOdds")}%" else "97%"
    val guest = if (hotel != null && !hotel.isNull("guestScore")) "${hotel.optInt("guestScore")}%" else "—"
    val critic = if (hotel != null && !hotel.isNull("criticScore")) "${hotel.optInt("criticScore")}%" else "—"
    val gap = hotel?.optString("gapLabel")?.takeIf { it.isNotBlank() } ?: ""
    val link = hotel?.optString("deepLink")?.takeIf { it.isNotBlank() } ?: "stayodds://explore"

    val detail = if (expanded) {
      "$country${if (gap.isNotEmpty()) " · $gap" else ""}\nGuests $guest · Critics $critic"
    } else {
      "$country${if (gap.isNotEmpty()) " · $gap" else ""}"
    }

    views.setImageViewResource(R.id.widget_bg_art, R.drawable.widget_bora_bora)
    views.setTextViewText(R.id.widget_eyebrow, "· SCORECARD")
    views.setTextViewText(R.id.widget_title, name)
    views.setTextViewText(R.id.widget_badge, odds)
    views.setTextViewText(R.id.widget_detail, detail)
    views.setOnClickPendingIntent(R.id.widget_root, deepLinkPendingIntent(context, link, 102))
    manager.updateAppWidget(id, views)
  }
}

class ShortlistWatchlistWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it, manager.getAppWidgetOptions(it)) }
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id, newOptions)
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_card)
    val list = readSnapshot(context)?.optJSONArray("shortlist")
    val expanded = isExpandedWidget(options)
    val count = list?.length() ?: 0
    val maxRows = if (expanded) 5 else 3

    val lines = buildString {
      if (list != null && count > 0) {
        for (i in 0 until minOf(maxRows, count)) {
          val h = list.getJSONObject(i)
          val odds = if (!h.isNull("stayOdds")) "${h.optInt("stayOdds")}%" else "—"
          if (i > 0) append("\n")
          append("$odds · ${h.optString("name")}")
        }
      } else {
        append("Save luxury hotels in StayOdds to compare side-by-side.")
      }
    }

    views.setImageViewResource(R.id.widget_bg_art, R.drawable.widget_seychelles)
    views.setTextViewText(R.id.widget_eyebrow, "· WATCHLIST")
    views.setTextViewText(R.id.widget_title, "Top Saved Resorts")
    views.setTextViewText(R.id.widget_badge, if (count > 0) "$count" else "VS")
    views.setTextViewText(R.id.widget_detail, lines)
    views.setOnClickPendingIntent(R.id.widget_root, deepLinkPendingIntent(context, "stayodds://compare", 103))
    manager.updateAppWidget(id, views)
  }
}

class LatestFilmedWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it, manager.getAppWidgetOptions(it)) }
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id, newOptions)
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_card)
    val film = readSnapshot(context)?.optJSONObject("latestFilm")

    val title = film?.optString("title")?.takeIf { it.isNotBlank() } ?: "Latest Uncharted Itinerary Stay"
    val odds = if (film != null && !film.isNull("stayOdds")) "${film.optInt("stayOdds")}%" else "▶"
    val link = film?.optString("deepLink")?.takeIf { it.isNotBlank() } ?: "stayodds://watch"

    views.setImageViewResource(R.id.widget_bg_art, R.drawable.widget_bali)
    views.setTextViewText(R.id.widget_eyebrow, "· NEW FILM")
    views.setTextViewText(R.id.widget_title, title)
    views.setTextViewText(R.id.widget_badge, odds)
    views.setTextViewText(R.id.widget_detail, "▶ Watch our latest luxury hotel review")
    views.setOnClickPendingIntent(R.id.widget_root, deepLinkPendingIntent(context, link, 104))
    manager.updateAppWidget(id, views)
  }
}
