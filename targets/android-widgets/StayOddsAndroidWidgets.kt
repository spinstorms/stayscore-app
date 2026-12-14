package com.stayodds.app.widgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.net.Uri
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import com.stayodds.app.R
import org.json.JSONObject
import java.io.File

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

/** Shows the hotel's photo (saved by the app in widget-images), else the bundled destination artwork. */
internal fun applyBackdrop(views: RemoteViews, context: Context, imageKey: String?, fallbackRes: Int) {
  if (!imageKey.isNullOrBlank()) {
    try {
      val file = File(File(context.filesDir, "widget-images"), "$imageKey.jpg")
      if (file.exists()) {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.path, bounds)
        var sample = 1
        // keep the decoded photo at most ~1000 px wide/high: sharp, and well under the widget bitmap
        // memory limit on small-screen phones (a too-large bitmap makes the launcher show "Can't load widget")
        while (bounds.outWidth / sample > 1000 || bounds.outHeight / sample > 1000) sample *= 2
        val bmp = BitmapFactory.decodeFile(file.path, BitmapFactory.Options().apply { inSampleSize = sample })
        if (bmp != null) {
          views.setImageViewBitmap(R.id.widget_bg_art, bmp)
          return
        }
      }
    } catch (_: Throwable) {}
  }
  views.setImageViewResource(R.id.widget_bg_art, fallbackRes)
}

/** The widget's height in dp (portrait max height when the launcher gives it). */
internal fun widgetHeightDp(options: Bundle?): Int {
  val maxH = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0) ?: 0
  if (maxH > 0) return maxH
  return options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110) ?: 110
}

/** Bigger type on bigger widgets, so a large widget isn't small text in an empty box (iPhone widgets scale the same way). */
internal fun applyCardScale(views: RemoteViews, options: Bundle?) {
  val h = widgetHeightDp(options)
  val big = h >= 260
  val mid = h >= 170
  views.setTextViewTextSize(R.id.widget_title, TypedValue.COMPLEX_UNIT_SP, if (big) 22f else if (mid) 19f else 16f)
  views.setTextViewTextSize(R.id.widget_detail, TypedValue.COMPLEX_UNIT_SP, if (big) 15.5f else if (mid) 13.5f else 12f)
  views.setTextViewTextSize(R.id.widget_eyebrow, TypedValue.COMPLEX_UNIT_SP, if (big) 11.5f else 9.5f)
  views.setTextViewTextSize(R.id.widget_badge, TypedValue.COMPLEX_UNIT_SP, if (big) 24f else 18f)
  // Oliver, 9 Dec 2026 (Pixel Fold): on 2x2 widgets the label shrank to "…" between the logo and the score
  val w = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) ?: 0
  views.setViewVisibility(R.id.widget_eyebrow, if (w in 1..219) View.INVISIBLE else View.VISIBLE)
}

/**
 * Hotel rows (score pill, name, brand logo) that fill the widget's height, instead of a cramped text list.
 * Returns false when there is nothing to show (the caller keeps its text).
 */
internal fun fillHotelRows(context: Context, views: RemoteViews, items: List<JSONObject>, options: Bundle?, reqBase: Int, reserveDp: Int = 0): Boolean {
  views.removeAllViews(R.id.widget_rows)
  if (items.isEmpty()) {
    views.setViewVisibility(R.id.widget_rows, View.GONE)
    return false
  }
  val h = widgetHeightDp(options)
  val big = h >= 260
  val rowH = if (big) 52 else 44
  // room under the top row and the title (and anything the caller keeps above the rows)
  val free = h - 28 - 26 - (if (big) 34 else 26) - reserveDp
  // N81: with text kept above (reserveDp), only add rows that really fit; forcing one row hid the last text line
  val n = maxOf(if (reserveDp > 0) 0 else 1, minOf(items.size, 6, free / rowH))
  if (n == 0) {
    views.setViewVisibility(R.id.widget_rows, View.GONE)
    return false
  }
  for (i in 0 until n) {
    val item = items[i]
    val row = RemoteViews(context.packageName, R.layout.stayodds_widget_row)
    row.setTextViewText(R.id.row_pct, if (!item.isNull("stayOdds")) "${item.optInt("stayOdds")}%" else "—")
    row.setTextViewText(R.id.row_name, item.optString("name"))
    row.setTextViewTextSize(R.id.row_name, TypedValue.COMPLEX_UNIT_SP, if (big) 16f else 14f)
    row.setTextViewTextSize(R.id.row_pct, TypedValue.COMPLEX_UNIT_SP, if (big) 15f else 13f)
    val key = item.optString("logoKey")
    val res = if (key.isBlank()) 0 else context.resources.getIdentifier(key, "drawable", context.packageName)
    val rowPlate = if (res != 0) logoPlate(context, res, 15f, 70f) else null
    if (rowPlate != null) {
      row.setImageViewBitmap(R.id.row_logo, rowPlate)
      row.setViewVisibility(R.id.row_logo_plate, View.VISIBLE)
    } else {
      row.setViewVisibility(R.id.row_logo_plate, View.GONE)
    }
    val link = item.optString("deepLink")
    if (link.isNotBlank()) row.setOnClickPendingIntent(R.id.row_root, deepLinkPendingIntent(context, link, reqBase + i))
    views.addView(R.id.widget_rows, row)
  }
  views.setViewVisibility(R.id.widget_rows, View.VISIBLE)
  // each row carries its own logo, so the single logo under the top line would repeat the first one
  views.setViewVisibility(R.id.widget_brand_plate, View.GONE)
  return true
}

internal fun jsonList(arr: org.json.JSONArray?): List<JSONObject> =
  if (arr == null) emptyList() else (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }

/**
 * A brand logo on its white plate, drawn here as one bitmap (Oliver, 9 Dec 2026: on the Pixel Fold the plates were
 * rounded at the top and cut off at the bottom, and tall logos like Capella lost their lower half in the 14dp slot).
 * The logo is fitted whole inside `heightDp` (at most `maxWidthDp` wide), with even padding and all four corners rounded.
 */
internal fun logoPlate(context: Context, res: Int, heightDp: Float, maxWidthDp: Float): Bitmap? {
  return try {
    val d = context.resources.displayMetrics.density
    val src = BitmapFactory.decodeResource(context.resources, res) ?: return null
    if (src.width <= 0 || src.height <= 0) return null
    val padX = 7f * d
    val padY = 4f * d
    val slotH = heightDp * d
    var lw = slotH * src.width / src.height
    var lh = slotH
    val maxW = maxWidthDp * d
    if (lw > maxW) {
      lw = maxW
      lh = maxW * src.height / src.width
    }
    val out = Bitmap.createBitmap((lw + 2 * padX).toInt(), (slotH + 2 * padY).toInt(), Bitmap.Config.ARGB_8888)
    val c = Canvas(out)
    val plate = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xF7FFFFFF.toInt() }
    c.drawRoundRect(RectF(0f, 0f, out.width.toFloat(), out.height.toFloat()), 7f * d, 7f * d, plate)
    val top = padY + (slotH - lh) / 2f
    c.drawBitmap(src, null, RectF(padX, top, padX + lw, top + lh), Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
    out
  } catch (e: Throwable) {
    null
  }
}

/** The hotel brand's logo (bundled as res/drawable/logo_<slug>.png, the same key the app sends), else hidden. */
internal fun applyBrandLogo(views: RemoteViews, context: Context, logoKey: String?) {
  val res = if (logoKey.isNullOrBlank()) 0 else context.resources.getIdentifier(logoKey, "drawable", context.packageName)
  val plate = if (res != 0) logoPlate(context, res, 18f, 92f) else null
  if (plate != null) {
    views.setImageViewBitmap(R.id.widget_brand_logo, plate)
    views.setViewVisibility(R.id.widget_brand_plate, View.VISIBLE)
  } else {
    views.setViewVisibility(R.id.widget_brand_plate, View.GONE)
  }
}

/** The next flight's airline and aircraft maker logos (res/drawable/airline_<iata>.png, aircraft_<maker>.png), else hidden. */
internal fun applyFlightLogos(views: RemoteViews, context: Context, leg: JSONObject?) {
  fun res(key: String?): Int = if (key.isNullOrBlank()) 0 else context.resources.getIdentifier(key, "drawable", context.packageName)
  val airline = res(leg?.optString("airlineLogoKey"))
  val maker = res(leg?.optString("aircraftLogoKey"))
  val a = if (airline != 0) logoPlate(context, airline, 18f, 92f) else null
  if (a != null) views.setImageViewBitmap(R.id.widget_airline_logo, a)
  views.setViewVisibility(R.id.widget_airline_plate, if (a != null) View.VISIBLE else View.GONE)
  val m = if (maker != 0) logoPlate(context, maker, 18f, 92f) else null
  if (m != null) views.setImageViewBitmap(R.id.widget_aircraft_logo, m)
  views.setViewVisibility(R.id.widget_aircraft_plate, if (m != null) View.VISIBLE else View.GONE)
}

/** The destination's own bundled photo (res/drawable/region_<key>.jpg, 75 countries and regions; 1.3.0+), else the older artwork. */
internal fun regionArtFor(context: Context, regionKey: String?, default: Int): Int {
  if (!regionKey.isNullOrBlank()) {
    val res = context.resources.getIdentifier("region_${regionKey.replace('-', '_')}", "drawable", context.packageName)
    if (res != 0) return res
  }
  return regionArt(regionKey, default)
}

internal fun regionArt(regionKey: String?, default: Int): Int = when (regionKey) {
  "bali" -> R.drawable.widget_bali
  "maldives" -> R.drawable.widget_maldives
  "bora_bora" -> R.drawable.widget_bora_bora
  "seychelles" -> R.drawable.widget_seychelles
  else -> default
}

class NearMeWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it, manager.getAppWidgetOptions(it)) }
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id, newOptions)
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_card)
    views.removeAllViews(R.id.widget_rows)
    views.setViewVisibility(R.id.widget_rows, View.GONE)
    val list = readSnapshot(context)?.optJSONArray("nearby")
    val count = list?.length() ?: 0
    val top = if (count > 0) list!!.getJSONObject(0) else null
    val expanded = isExpandedWidget(options)

    val detail = buildString {
      if (list != null && count > 0) {
        val rows = if (expanded) minOf(4, count) else 1
        for (i in 0 until rows) {
          val h = list.getJSONObject(i)
          val odds = if (!h.isNull("stayOdds")) "${h.optInt("stayOdds")}%" else "—"
          if (i > 0) append("\n")
          if (i == 0 && !expanded) append(h.optString("location")) else append("$odds · ${h.optString("name")}")
        }
      } else {
        append("Open StayOdds and tap \"Best odds near you\" to see top hotels around you.")
      }
    }

    applyBackdrop(views, context, top?.optString("imageKey"), regionArtFor(context, top?.optString("regionKey"), R.drawable.widget_neutral))
    applyBrandLogo(views, context, top?.optString("logoKey"))
    views.setTextViewText(R.id.widget_eyebrow, "BEST NEAR YOU")
    views.setTextViewText(R.id.widget_title, top?.optString("name")?.takeIf { it.isNotBlank() } ?: "Best odds near you")
    views.setTextViewText(R.id.widget_badge, if (top != null && !top.isNull("stayOdds")) "${top.optInt("stayOdds")}%" else "📍")
    views.setTextViewText(R.id.widget_detail, detail)
    applyCardScale(views, options)
    // the title already names the best hotel: the rows list the next ones, so it isn't shown twice
    val topName = top?.optString("name").orEmpty()
    val nearRows = expanded && fillHotelRows(context, views, jsonList(list).filter { it.optString("name") != topName }, options, 3200)
    views.setViewVisibility(R.id.widget_detail, if (nearRows) View.GONE else View.VISIBLE)
    val link = top?.optString("deepLink")?.takeIf { it.isNotBlank() } ?: "stayodds://explore"
    views.setOnClickPendingIntent(R.id.widget_root, deepLinkPendingIntent(context, link, 105))
    manager.updateAppWidget(id, views)
  }
}

class TripCountdownWidgetProvider : AppWidgetProvider() {
  companion object {
    const val ACTION_PREV = "com.stayodds.app.widgets.TRIP_PREV"
    const val ACTION_NEXT = "com.stayodds.app.widgets.TRIP_NEXT"
    private const val KEY_INDEX = "stayodds_android_trip_idx"
  }

  /** every trip to flip through: the list when the app sent one, else just the upcoming trip */
  private fun allTrips(snap: JSONObject?): List<JSONObject> {
    val list = snap?.optJSONArray("trips")
    if (list != null && list.length() > 0) return (0 until list.length()).mapNotNull { list.optJSONObject(it) }
    return listOfNotNull(snap?.optJSONObject("upcomingTrip"))
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_PREV || intent.action == ACTION_NEXT) {
      val count = allTrips(readSnapshot(context)).size
      if (count > 1) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val delta = if (intent.action == ACTION_NEXT) 1 else -1
        prefs.edit().putInt(KEY_INDEX, (prefs.getInt(KEY_INDEX, 0) + delta + count * 10) % count).apply()
      }
      val manager = AppWidgetManager.getInstance(context)
      val ids = manager.getAppWidgetIds(android.content.ComponentName(context, TripCountdownWidgetProvider::class.java))
      onUpdate(context, manager, ids)
    }
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it, manager.getAppWidgetOptions(it)) }
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id, newOptions)
  }

  private fun broadcastIntent(context: Context, action: String, reqCode: Int): PendingIntent {
    val intent = Intent(context, TripCountdownWidgetProvider::class.java).apply { this.action = action }
    return PendingIntent.getBroadcast(context, reqCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_card)
    views.removeAllViews(R.id.widget_rows)
    views.setViewVisibility(R.id.widget_rows, View.GONE)
    val snap = readSnapshot(context)
    val trips = allTrips(snap)
    val count = trips.size
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val idx = if (count > 0) ((prefs.getInt(KEY_INDEX, 0) % count) + count) % count else 0
    val trip = if (count > 0) trips[idx] else null
    val expanded = isExpandedWidget(options)

    val title = trip?.optString("name")?.takeIf { it.isNotBlank() } ?: "Plan your next trip"
    val days = if (trip != null && !trip.isNull("daysUntil")) trip.optInt("daysUntil") else -1
    val stopCount = trip?.optInt("stopCount", 5) ?: 5
    // past 99 days count months, not three digits of days (same wording as the iPhone widgets, Oliver 4 Dec)
    val months = if (days > 99) maxOf(4, Math.round(days / 30.44).toInt()) else -1
    val badge = if (months > 0) "${months}mo" else if (days >= 0) "${days}d" else "${stopCount} stops"

    val tripScore = if (trip != null && !trip.isNull("tripScore")) trip.optInt("tripScore") else -1
    // the next leg belongs to the upcoming trip only
    val isUpcoming = trip?.optString("id") == snap?.optJSONObject("upcomingTrip")?.optString("id")
    val nextLeg = if (isUpcoming) snap?.optJSONArray("legs")?.optJSONObject(0) else null
    // C+: times and days in departures-board amber (monospace); scores stay in the normal type
    val detail = android.text.SpannableStringBuilder().apply {
      fun amber(t: String) {
        val start = length
        append(t)
        setSpan(android.text.style.ForegroundColorSpan(0xFFFFC45C.toInt()), start, length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        setSpan(android.text.style.TypefaceSpan("monospace"), start, length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        setSpan(android.text.style.StyleSpan(android.graphics.Typeface.BOLD), start, length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      }
      if (months > 0) { append("In "); amber("$months"); append(" months · $stopCount stops") }
      else if (days >= 0) { append("In "); amber("$days"); append(if (days == 1) " day · $stopCount stops" else " days · $stopCount stops") }
      else append("$stopCount stops planned")
      if (tripScore > 0) append(" · Trip score $tripScore%")
      if (nextLeg != null) {
        val code = nextLeg.optString("flightCode")
        append("\nNext: ${listOf(code, nextLeg.optString("route"), nextLeg.optString("dateLabel")).filter { it.isNotBlank() }.joinToString(" · ")}")
        val dep = nextLeg.optString("departTime")
        if (dep.isNotBlank()) { append(" "); amber(dep) }
        val local = nextLeg.optString("arriveLocal")
        if (local.isNotBlank()) {
          val home = nextLeg.optString("arriveHome")
          val homeName = nextLeg.optString("homeName")
          val place = nextLeg.optString("arrivePlace")
          append("\nLands "); amber(local); append(if (place.isNotBlank()) " $place" else "")
          if (home.isNotBlank() && home != local) { append(" · "); amber(home); append(if (homeName.isNotBlank()) " $homeName" else "") }
        }
      }
      if (false && expanded && trip != null) {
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

    applyBackdrop(views, context, trip?.optString("imageKey"), regionArtFor(context, trip?.optString("regionKey"), R.drawable.widget_neutral))
    applyBrandLogo(views, context, trip?.optJSONArray("stops")?.optJSONObject(0)?.optString("logoKey"))
    applyFlightLogos(views, context, nextLeg)
    views.setTextViewText(R.id.widget_eyebrow, "TRIP PLANNER")
    views.setTextViewText(R.id.widget_title, title)
    views.setTextViewText(R.id.widget_badge, badge)
    views.setTextViewText(R.id.widget_detail, detail)
    views.setViewVisibility(R.id.widget_detail, View.VISIBLE)
    applyCardScale(views, options)
    if (expanded && trip != null) {
      // the trip's hotels as rows (score, name, logo) under the summary, as many as fit
      // N81 (Oliver 9 Dec, Pixel Fold): the "Lands …" line was cut in half by the hotel row. Count each text line at the
      // size applyCardScale really uses, plus the airline logo row above the title.
      val summaryLines = detail.count { it == '\n' } + 1
      val hDp = widgetHeightDp(options)
      val lineDp = if (hDp >= 260) 23 else if (hDp >= 170) 20 else 18
      val logoRowDp = if (nextLeg != null) 40 else 0
      fillHotelRows(context, views, jsonList(trip.optJSONArray("stops")), options, 3300, reserveDp = summaryLines * lineDp + 6 + logoRowDp + (if (count > 1) 30 else 0))
    }
    if (count > 1) {
      views.setViewVisibility(R.id.widget_nav_bar, View.VISIBLE)
      views.setTextViewText(R.id.widget_page_label, "${idx + 1} / $count")
      views.setOnClickPendingIntent(R.id.widget_prev_btn, broadcastIntent(context, ACTION_PREV, 111))
      views.setOnClickPendingIntent(R.id.widget_next_btn, broadcastIntent(context, ACTION_NEXT, 112))
    } else {
      views.setViewVisibility(R.id.widget_nav_bar, View.GONE)
    }
    views.setOnClickPendingIntent(R.id.widget_root, deepLinkPendingIntent(context, "stayodds://trips", 101))
    manager.updateAppWidget(id, views)
  }
}

class PinnedHotelWidgetProvider : AppWidgetProvider() {
  companion object {
    const val ACTION_PREV = "com.stayodds.app.widgets.PINNED_PREV"
    const val ACTION_NEXT = "com.stayodds.app.widgets.PINNED_NEXT"
    /** each widget keeps its own hotel, so 5 widgets can show 5 different pinned hotels (1.3.0) */
    private fun keyFor(id: Int) = "stayodds_pinned_hotel_$id"
    /** set by the app's "Add to Home Screen": the next new widget shows this hotel */
    const val KEY_PENDING = "stayodds_pinned_hotel_pending"
  }

  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    if (intent.action == ACTION_PREV || intent.action == ACTION_NEXT) {
      val widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
      val list = jsonList(readSnapshot(context)?.optJSONArray("shortlist"))
      if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID && list.size > 1) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val cur = list.indexOfFirst { it.optString("id") == prefs.getString(keyFor(widgetId), null) }.coerceAtLeast(0)
        val delta = if (intent.action == ACTION_NEXT) 1 else -1
        val next = (cur + delta + list.size * 10) % list.size
        prefs.edit().putString(keyFor(widgetId), list[next].optString("id")).apply()
      }
      val manager = AppWidgetManager.getInstance(context)
      if (widgetId != AppWidgetManager.INVALID_APPWIDGET_ID) render(context, manager, widgetId, manager.getAppWidgetOptions(widgetId))
    }
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it, manager.getAppWidgetOptions(it)) }
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id, newOptions)
  }

  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    val e = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
    appWidgetIds.forEach { e.remove(keyFor(it)) }
    e.apply()
  }

  /** This widget's hotel: its saved one, else the hotel the app asked for, else the newest pinned hotel no other widget shows. */
  private fun hotelFor(context: Context, manager: AppWidgetManager, id: Int, list: List<JSONObject>, pinned: List<String>): JSONObject? {
    if (list.isEmpty()) return null
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    prefs.getString(keyFor(id), null)?.let { saved -> list.firstOrNull { it.optString("id") == saved }?.let { return it } }
    val others = manager.getAppWidgetIds(android.content.ComponentName(context, PinnedHotelWidgetProvider::class.java))
      .filter { it != id }.mapNotNull { prefs.getString(keyFor(it), null) }.toSet()
    val pending = prefs.getString(KEY_PENDING, null)
    val pickId = pending?.takeIf { p -> list.any { it.optString("id") == p } }
      ?: pinned.firstOrNull { p -> p !in others && list.any { it.optString("id") == p } }
      ?: list.firstOrNull { it.optString("id") !in others }?.optString("id")
      ?: list[0].optString("id")
    val editor = prefs.edit().putString(keyFor(id), pickId)
    if (pending != null) editor.remove(KEY_PENDING)
    editor.apply()
    return list.firstOrNull { it.optString("id") == pickId } ?: list[0]
  }

  private fun broadcastIntent(context: Context, action: String, reqCode: Int, widgetId: Int): PendingIntent {
    val intent = Intent(context, PinnedHotelWidgetProvider::class.java).apply {
      this.action = action
      putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
      data = Uri.parse("stayodds-widget://pinned/$widgetId/$action")
    }
    return PendingIntent.getBroadcast(
      context,
      reqCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_card)
    views.removeAllViews(R.id.widget_rows)
    views.setViewVisibility(R.id.widget_rows, View.GONE)
    val snap = readSnapshot(context)
    val list = jsonList(snap?.optJSONArray("shortlist"))
    val pinnedArr = snap?.optJSONArray("pinnedIds")
    val pinned = if (pinnedArr == null) emptyList() else (0 until pinnedArr.length()).map { pinnedArr.optString(it) }
    val count = list.size
    val hotel = hotelFor(context, manager, id, list, pinned)
    val idx = if (hotel != null) list.indexOf(hotel).coerceAtLeast(0) else 0
    val expanded = isExpandedWidget(options)

    val name = hotel?.optString("name")?.takeIf { it.isNotBlank() } ?: "Capella Bangkok"
    val country = hotel?.optString("country")?.takeIf { it.isNotBlank() } ?: "Thailand"
    val odds = if (hotel != null && !hotel.isNull("stayOdds")) "${hotel.optInt("stayOdds")}%" else "97%"
    // N60 (Oliver 5 Dec): one reason line instead of "Guests 99% · Critics —": your stay, else an award,
    // else the critics' score, else nothing. Never repeats the big number, never shows a dash.
    val ourStay = hotel?.optString("ourStay")?.takeIf { it.isNotBlank() && it != "null" }
    val award = hotel?.optString("awardLabel")?.takeIf { it.isNotBlank() && it != "null" }
    val criticPct = if (hotel != null && !hotel.isNull("criticScore")) hotel.optInt("criticScore") else null
    val reason = when {
      ourStay != null -> "★ You stayed · $ourStay"
      award != null -> "🏅 $award"
      criticPct != null -> "Critics $criticPct%"
      else -> ""
    }
    val gap = hotel?.optString("gapLabel")?.takeIf { it.isNotBlank() } ?: ""
    val link = hotel?.optString("deepLink")?.takeIf { it.isNotBlank() } ?: "stayodds://explore"

    val detail = if (expanded) {
      "$country${if (gap.isNotEmpty()) " · $gap" else ""}${if (reason.isNotEmpty()) "\n\n$reason" else ""}"
    } else {
      "$country${if (gap.isNotEmpty()) " · $gap" else ""}"
    }

    applyBackdrop(views, context, hotel?.optString("imageKey"), regionArtFor(context, hotel?.optString("regionKey"), R.drawable.widget_neutral))
    applyBrandLogo(views, context, hotel?.optString("logoKey"))
    views.setTextViewText(R.id.widget_eyebrow, "SCORECARD")
    views.setTextViewText(R.id.widget_title, name)
    views.setTextViewText(R.id.widget_badge, odds)
    views.setTextViewText(R.id.widget_detail, detail)
    if (count > 1) {
      views.setViewVisibility(R.id.widget_nav_bar, View.VISIBLE)
      views.setTextViewText(R.id.widget_page_label, "${idx + 1} / $count")
      views.setOnClickPendingIntent(R.id.widget_prev_btn, broadcastIntent(context, ACTION_PREV, 20000 + id * 2, id))
      views.setOnClickPendingIntent(R.id.widget_next_btn, broadcastIntent(context, ACTION_NEXT, 20001 + id * 2, id))
    } else {
      views.setViewVisibility(R.id.widget_nav_bar, View.GONE)
    }
    views.setOnClickPendingIntent(R.id.widget_root, deepLinkPendingIntent(context, link, 10200 + id))
    applyCardScale(views, options)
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
    views.removeAllViews(R.id.widget_rows)
    views.setViewVisibility(R.id.widget_rows, View.GONE)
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

    val firstSaved = list?.optJSONObject(0)
    applyBackdrop(views, context, firstSaved?.optString("imageKey"), regionArtFor(context, firstSaved?.optString("regionKey"), R.drawable.widget_neutral))
    applyBrandLogo(views, context, firstSaved?.optString("logoKey"))
    views.setTextViewText(R.id.widget_eyebrow, "WATCHLIST")
    views.setTextViewText(R.id.widget_title, "Top Saved Resorts")
    views.setTextViewText(R.id.widget_badge, if (count > 0) "$count" else "VS")
    views.setTextViewText(R.id.widget_detail, lines)
    applyCardScale(views, options)
    // saved hotels as rows with their scores and brand logos, as many as fit
    val rowsShown = fillHotelRows(context, views, jsonList(list), options, 3100)
    views.setViewVisibility(R.id.widget_detail, if (rowsShown) View.GONE else View.VISIBLE)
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
    views.removeAllViews(R.id.widget_rows)
    views.setViewVisibility(R.id.widget_rows, View.GONE)
    val film = readSnapshot(context)?.optJSONObject("latestFilm")

    val title = film?.optString("title")?.takeIf { it.isNotBlank() } ?: "Latest Uncharted Itinerary Stay"
    val odds = if (film != null && !film.isNull("stayOdds")) "${film.optInt("stayOdds")}%" else "▶"
    val link = film?.optString("deepLink")?.takeIf { it.isNotBlank() } ?: "stayodds://watch"

    // the film's own hotel photo when it's saved, else the brand colour (no stand-in Bali beach, Oliver 4 Dec)
    val filmId = film?.optString("hotelId")?.takeIf { it.isNotBlank() }
    applyBackdrop(views, context, filmId?.let { "h_" + it.replace(Regex("[^A-Za-z0-9_-]"), "_").take(70) }, R.drawable.widget_neutral)
    views.setTextViewText(R.id.widget_eyebrow, "NEW FILM")
    views.setTextViewText(R.id.widget_title, title)
    views.setTextViewText(R.id.widget_badge, odds)
    views.setTextViewText(R.id.widget_detail, "▶ Watch our latest luxury hotel review")
    views.setOnClickPendingIntent(R.id.widget_root, deepLinkPendingIntent(context, link, 104))
    applyCardScale(views, options)
    manager.updateAppWidget(id, views)
  }
}

/**
 * N5: "Drive to your hotel". One tap starts Google Maps turn-by-turn navigation to the next hotel on your trip
 * (any maps app if Google Maps isn't installed). Shows the hotel's photo, score and check-in date.
 */
class DriveHotelWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it) }
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id)
  }

  private fun navigationIntent(context: Context, lat: Double, lng: Double, name: String, reqCode: Int): PendingIntent {
    // google.navigation: starts turn-by-turn in Google Maps; the maps/dir link works without package checks
    // (Android 11+ package visibility) and opens Google Maps navigation, or the browser if Maps isn't installed
    val intent = Intent(
      Intent.ACTION_VIEW,
      Uri.parse("https://www.google.com/maps/dir/?api=1&destination=$lat,$lng&travelmode=driving&dir_action=navigate")
    ).apply { flags = Intent.FLAG_ACTIVITY_NEW_TASK }
    return PendingIntent.getActivity(context, reqCode, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int) {
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_card)
    views.removeAllViews(R.id.widget_rows)
    views.setViewVisibility(R.id.widget_rows, View.GONE)
    val trip = readSnapshot(context)?.optJSONObject("upcomingTrip")
    val stops = trip?.optJSONArray("stops")
    // the next stay: the first stop whose check-in is today or later (else the first stop)
    var stop: org.json.JSONObject? = null
    val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
    if (stops != null) {
      for (i in 0 until stops.length()) {
        val s = stops.getJSONObject(i)
        val iso = s.optString("checkInISO")
        if (iso.isBlank() || iso >= today) { stop = s; break }
      }
      if (stop == null && stops.length() > 0) stop = stops.getJSONObject(0)
    }
    val name = stop?.optString("name")?.takeIf { it.isNotBlank() } ?: "Your next hotel"
    applyBackdrop(views, context, stop?.optString("imageKey"), regionArtFor(context, stop?.optString("regionKey"), R.drawable.widget_neutral))
    applyBrandLogo(views, context, stop?.optString("logoKey"))
    views.setTextViewText(R.id.widget_eyebrow, "DRIVE TO YOUR HOTEL")
    views.setTextViewText(R.id.widget_title, name)
    views.setTextViewText(R.id.widget_badge, if (stop != null && !stop.isNull("stayOdds")) "${stop.optInt("stayOdds")}%" else "🚗")
    views.setTextViewText(
      R.id.widget_detail,
      if (stop == null) "Add a hotel to a trip in StayOdds"
      else listOfNotNull(stop.optString("checkInLabel").takeIf { it.isNotBlank() }?.let { "Check-in $it" }, "Tap to drive there").joinToString("\n")
    )
    val lat = stop?.optDouble("lat", Double.NaN) ?: Double.NaN
    val lng = stop?.optDouble("lng", Double.NaN) ?: Double.NaN
    val click = if (!lat.isNaN() && !lng.isNaN() && !(lat == 0.0 && lng == 0.0)) navigationIntent(context, lat, lng, name, 106)
      else deepLinkPendingIntent(context, "stayodds://trips", 106)
    views.setOnClickPendingIntent(R.id.widget_root, click)
    applyCardScale(views, manager.getAppWidgetOptions(id))
    manager.updateAppWidget(id, views)
  }
}

/**
 * 1.3.5 Flight board widget: the next or current flight like the tent board (lib/flightBoardWidget.ts writes
 * `flightBoard` into the snapshot). The stage comes from the times, so it moves on with the app closed: the countdown
 * is a Chronometer that ticks by itself, and an alarm redraws the arc and the plane every few minutes in the air and
 * at boarding, take-off and landing. Small (2x2) and medium (4x2) layouts with the same ids.
 */
class FlightBoardWidgetProvider : AppWidgetProvider() {
  companion object {
    private const val ON_TIME = 0xFF34C76F.toInt()
    private const val LATE = 0xFFFFA31A.toInt()
    private const val BAD = 0xFFFF5147.toInt()
    private const val SUB = 0xFFC9BFB3.toInt()
    private const val APRICOT = 0xFFFF8C5A.toInt()
    private const val TIME = 0xFFFF8B5E.toInt()
    private const val MIN = 60_000L
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it) }
    scheduleNext(context, ids)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id)
  }

  override fun onDisabled(context: Context) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as? android.app.AlarmManager ?: return
    am.cancel(tickIntent(context, intArrayOf()))
  }

  private fun tickIntent(context: Context, ids: IntArray): PendingIntent {
    val intent = Intent(context, FlightBoardWidgetProvider::class.java).apply {
      action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
      putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
    }
    return PendingIntent.getBroadcast(context, 7431, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /** Inexact alarm (no exact-alarm permission): every 5 min in the air, else at boarding, take-off, landing and the end. */
  private fun scheduleNext(context: Context, ids: IntArray) {
    val am = context.getSystemService(Context.ALARM_SERVICE) as? android.app.AlarmManager ?: return
    val b = readSnapshot(context)?.optJSONObject("flightBoard")
    val now = System.currentTimeMillis()
    if (b == null || ids.isEmpty()) {
      am.cancel(tickIntent(context, ids))
      return
    }
    val dep = b.optDouble("departEpochMs", 0.0).toLong()
    val arr = b.optDouble("arriveEpochMs", 0.0).toLong()
    val marks = listOf(dep - 45 * MIN, dep, arr, arr + 180 * MIN).filter { it > now }
    var next = marks.minOrNull() ?: return
    if (now in dep until arr) next = minOf(next, now + 5 * MIN)
    else if (dep - now in 1 until 24 * 60 * MIN) next = minOf(next, now + 30 * MIN)
    am.set(android.app.AlarmManager.RTC, next, tickIntent(context, ids))
  }

  private fun s(b: JSONObject, k: String): String? = b.optString(k).takeIf { it.isNotBlank() && it != "null" }

  private fun hm(ms: Long): String {
    val m = maxOf(0L, ms / MIN)
    return if (m >= 60) "${m / 60}h ${"%02d".format(m % 60)}m" else "${m}m"
  }

  private fun plate(context: Context, key: String?, heightDp: Float, maxWidthDp: Float): Bitmap? {
    val res = if (key.isNullOrBlank()) 0 else context.resources.getIdentifier(key, "drawable", context.packageName)
    return if (res != 0) logoPlate(context, res, heightDp, maxWidthDp) else null
  }

  /** The arc between the airports with the flown part in the flight colour and the plane on it (the tent board's curve). */
  private fun track(context: Context, widthDp: Int, heightDp: Int, progress: Float, landed: Boolean, color: Int): Bitmap? {
    return try {
      val d = context.resources.displayMetrics.density
      // at most 1000 px wide: sharp, and far under the RemoteViews bitmap limit
      val scale = minOf(d, 1000f / maxOf(1, widthDp))
      val w = maxOf(40, (widthDp * scale).toInt())
      val h = maxOf(12, (heightDp * scale).toInt())
      val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
      val c = Canvas(out)
      val pad = 5f * scale
      val y0 = h - 3.5f * scale
      val path = android.graphics.Path().apply {
        moveTo(pad, y0)
        quadTo(w / 2f, -h * 0.55f, w - pad, y0)
      }
      val faint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeWidth = 2.5f * scale; strokeCap = Paint.Cap.ROUND
        this.color = 0x47FFFFFF
        pathEffect = android.graphics.DashPathEffect(floatArrayOf(1f * scale, 5f * scale), 0f)
      }
      c.drawPath(path, faint)
      val pm = android.graphics.PathMeasure(path, false)
      val t = if (landed) 1f else progress.coerceIn(0.005f, 0.995f)
      val flown = android.graphics.Path()
      pm.getSegment(0f, pm.length * t, flown, true)
      val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 3f * scale; strokeCap = Paint.Cap.ROUND; this.color = color }
      c.drawPath(flown, line)
      val dot = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }
      c.drawCircle(pad, y0, 3.5f * scale, dot)
      c.drawCircle(w - pad, y0, 3.5f * scale, if (landed) dot else Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = 0x80FFFFFF.toInt() })
      if (!landed) {
        val pos = FloatArray(2)
        val tan = FloatArray(2)
        pm.getPosTan(pm.length * t, pos, tan)
        val r = 10f * scale
        val disc = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = 0xFFFFFFFF.toInt(); setShadowLayer(2f * scale, 0f, 0f, 0x66000000) }
        c.drawCircle(pos[0], pos[1], r, disc)
        val plane = context.getDrawable(R.drawable.stayodds_plane)?.mutate()
        if (plane != null) {
          plane.setTint(color)
          val pr = (7f * scale).toInt()
          c.save()
          c.rotate(Math.toDegrees(kotlin.math.atan2(tan[1].toDouble(), tan[0].toDouble())).toFloat(), pos[0], pos[1])
          plane.setBounds((pos[0] - pr).toInt(), (pos[1] - pr).toInt(), (pos[0] + pr).toInt(), (pos[1] + pr).toInt())
          plane.draw(c)
          c.restore()
        }
      }
      out
    } catch (_: Throwable) {
      null
    }
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int) {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0)?.takeIf { it > 0 }
      ?: options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250) ?: 250
    val small = widthDp < 230
    val views = RemoteViews(context.packageName, if (small) R.layout.stayodds_widget_flight_board_small else R.layout.stayodds_widget_flight_board)
    val now = System.currentTimeMillis()
    val b = readSnapshot(context)?.optJSONObject("flightBoard")
    val dep = b?.optDouble("departEpochMs", 0.0)?.toLong() ?: 0L
    val arr = b?.optDouble("arriveEpochMs", 0.0)?.toLong() ?: 0L
    if (b == null || arr + 180 * MIN < now) {
      applyBackdrop(views, context, null, R.drawable.widget_neutral)
      views.setTextViewText(R.id.fb_code, "Flight board")
      views.setTextViewText(R.id.fb_status, "Add a flight to a trip and it shows here, live")
      views.setTextViewText(R.id.fb_from, "")
      views.setTextViewText(R.id.fb_to, "")
      views.setTextViewText(R.id.fb_hero, "✈")
      views.setViewVisibility(R.id.fb_hero_timer, View.GONE)
      views.setViewVisibility(R.id.fb_track, View.GONE)
      views.setViewVisibility(R.id.fb_pct, View.GONE)
      views.setViewVisibility(R.id.fb_hotel_logo, View.GONE)
      views.setViewVisibility(R.id.fb_airline, View.GONE)
      if (!small) {
        views.setTextViewText(R.id.fb_dep_time, "")
        views.setTextViewText(R.id.fb_arr_time, "")
        views.setTextViewText(R.id.fb_caption, "")
        views.setTextViewText(R.id.fb_facts, "Open StayOdds to add one")
      }
      views.setOnClickPendingIntent(R.id.fb_root, deepLinkPendingIntent(context, "stayodds://my-trips", 107))
      manager.updateAppWidget(id, views)
      return
    }

    val stage = when {
      now >= arr -> "landed"
      now >= dep -> "air"
      now >= dep - 45 * MIN -> "boarding"
      else -> "before"
    }
    val cancelled = b.optBoolean("cancelled", false)
    val delay = b.optInt("delayMinutes", 0)
    val color = when {
      cancelled || delay >= 45 -> BAD
      delay >= 15 -> LATE
      else -> ON_TIME
    }
    val toCity = s(b, "toCity") ?: s(b, "toCode") ?: ""
    val gate = s(b, "gate")
    val belt = s(b, "baggage")
    val status = when {
      cancelled -> "Cancelled"
      stage == "before" -> if (delay >= 5) "Delayed ${delay}m" else "On time"
      stage == "boarding" -> if (gate != null) "Boarding · Gate $gate" else "Boarding soon"
      stage == "air" -> "In the air"
      else -> if (belt != null) "Landed · Belt $belt" else "Landed"
    }
    val statusText = android.text.SpannableString("● ${if (b.optBoolean("demo", false)) "Demo · " else ""}$status").apply {
      setSpan(android.text.style.ForegroundColorSpan(color), 0, 1, 0)
    }

    applyBackdrop(views, context, s(b, "imageKey"), regionArtFor(context, s(b, "regionKey"), R.drawable.widget_neutral))
    val airline = plate(context, s(b, "airlineLogoKey"), if (small) 15f else 17f, if (small) 60f else 80f)
    if (airline != null) views.setImageViewBitmap(R.id.fb_airline, airline)
    views.setViewVisibility(R.id.fb_airline, if (airline != null) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.fb_code, s(b, "flightCode") ?: "Flight")
    views.setTextViewText(R.id.fb_status, statusText)
    views.setTextViewText(R.id.fb_from, s(b, "fromCode") ?: "")
    views.setTextViewText(R.id.fb_to, s(b, "toCode") ?: "")

    // the hotel this flight takes you to: its brand logo on a plate and its StayOdds %
    val hotel = plate(context, s(b, "hotelLogoKey"), if (small) 15f else 16f, if (small) 74f else 84f)
    if (hotel != null) views.setImageViewBitmap(R.id.fb_hotel_logo, hotel)
    views.setViewVisibility(R.id.fb_hotel_logo, if (hotel != null) View.VISIBLE else View.GONE)
    val pct = if (b.has("stayOdds") && !b.isNull("stayOdds")) "${b.optInt("stayOdds")}%" else null
    views.setTextViewText(R.id.fb_pct, pct ?: (if (hotel == null) s(b, "hotelName") ?: "" else ""))
    views.setViewVisibility(R.id.fb_pct, if (pct != null || (hotel == null && s(b, "hotelName") != null)) View.VISIBLE else View.GONE)

    // the big number: a ticking countdown on the day, "In 3 days" before, Landed after
    val target = if (stage == "air") arr else dep
    val live = stage != "landed" && target - now in 1 until 24 * 60 * MIN
    if (live) {
      views.setChronometer(R.id.fb_hero_timer, android.os.SystemClock.elapsedRealtime() + (target - now), null, true)
      views.setChronometerCountDown(R.id.fb_hero_timer, true)
    }
    views.setViewVisibility(R.id.fb_hero_timer, if (live) View.VISIBLE else View.GONE)
    views.setViewVisibility(R.id.fb_hero, if (live) View.GONE else View.VISIBLE)
    val days = ((dep - now) / (24 * 60 * MIN)).toInt()
    views.setTextViewText(R.id.fb_hero, if (stage == "landed") "Landed" else if (days >= 1) "In $days ${if (days == 1) "day" else "days"}" else hm(target - now))

    val progress = if (arr > dep) ((now - dep).toFloat() / (arr - dep)).coerceIn(0f, 1f) else 0f
    val trackBmp = track(context, maxOf(80, widthDp - if (small) 26 else 32), if (small) 20 else 26, progress, stage == "landed", color)
    if (trackBmp != null) views.setImageViewBitmap(R.id.fb_track, trackBmp)
    views.setViewVisibility(R.id.fb_track, View.VISIBLE)

    if (!small) {
      val was = s(b, "departWas")
      val depTime = s(b, "departTime") ?: "--:--"
      views.setTextViewText(
        R.id.fb_dep_time,
        if (was != null) android.text.SpannableString("$was $depTime").apply {
          setSpan(android.text.style.StrikethroughSpan(), 0, was.length, 0)
          setSpan(android.text.style.ForegroundColorSpan(SUB), 0, was.length, 0)
          setSpan(android.text.style.RelativeSizeSpan(0.75f), 0, was.length, 0)
        } else depTime
      )
      views.setTextColor(R.id.fb_dep_time, if (was != null) LATE else TIME)
      views.setTextViewText(R.id.fb_arr_time, s(b, "arriveTime") ?: "--:--")
      views.setTextViewText(R.id.fb_caption, when (stage) {
        "air" -> "to $toCity"
        "landed" -> "in $toCity"
        else -> if (days >= 1) "leaves ${s(b, "departTime") ?: ""}" else "to take-off"
      })
      // the facts for the stage, labels small and grey, values big and white (the belt in the brand colour)
      val facts = mutableListOf<Pair<String, String>>()
      when (stage) {
        "before", "boarding" -> {
          s(b, "terminal")?.let { facts.add("TERMINAL" to it.removePrefix("Terminal ")) }
          facts.add("GATE" to (gate ?: "TBC"))
          s(b, "seat")?.let { facts.add("SEAT" to it) }
        }
        "air" -> {
          s(b, "seat")?.let { facts.add("SEAT" to it) }
          s(b, "arriveTime")?.let { facts.add("LANDS" to it) }
          facts.add("LEFT" to hm(arr - now))
        }
        else -> {
          facts.add("BELT" to (belt ?: "TBC"))
          s(b, "arriveTerminal")?.let { facts.add("TERMINAL" to it) }
          s(b, "hotelName")?.let { facts.add("NEXT" to it) }
        }
      }
      val sb = android.text.SpannableStringBuilder()
      facts.forEachIndexed { i, (k, v) ->
        if (i > 0) sb.append("     ")
        val ks = sb.length
        sb.append(k).append(" ")
        sb.setSpan(android.text.style.ForegroundColorSpan(SUB), ks, sb.length, 0)
        sb.setSpan(android.text.style.RelativeSizeSpan(0.8f), ks, sb.length, 0)
        val vs = sb.length
        sb.append(v)
        if (k == "BELT" && belt != null) sb.setSpan(android.text.style.ForegroundColorSpan(APRICOT), vs, sb.length, 0)
      }
      views.setTextViewText(R.id.fb_facts, sb)
    }

    views.setOnClickPendingIntent(R.id.fb_root, deepLinkPendingIntent(context, s(b, "deepLink") ?: "stayodds://my-trips", 107))
    manager.updateAppWidget(id, views)
  }
}


/** 1.4.2 Trip weather: the stop you're at today (else the next one), its hotel, today's weather and the days to come */
class TripWeatherWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it) }
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id)
  }

  private fun emoji(code: Int): String = when {
    code >= 95 -> "⛈️"
    code == 85 || code == 86 || code in 71..77 -> "❄️"
    code in 80..82 -> "🌦️"
    code in 51..67 -> "🌧️"
    code == 45 || code == 48 -> "🌫️"
    code == 3 -> "☁️"
    code == 2 -> "⛅"
    code == 1 -> "🌤️"
    else -> "☀️"
  }

  private fun words(code: Int): String = when {
    code >= 95 -> "Storms"
    code == 85 || code == 86 || code in 71..77 -> "Snow"
    code == 65 || code == 82 -> "Heavy rain"
    code in 80..81 -> "Showers"
    code in 61..67 -> "Rain"
    code in 51..57 -> "Drizzle"
    code == 45 || code == 48 -> "Fog"
    code == 3 -> "Cloudy"
    code == 2 -> "Partly cloudy"
    code == 1 -> "Mostly sunny"
    else -> "Sunny"
  }

  private fun dayName(iso: String): String = try {
    val f = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
    val o = java.text.SimpleDateFormat("EEE", java.util.Locale.getDefault()).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
    o.format(f.parse(iso)!!)
  } catch (_: Throwable) { "" }

  private fun render(context: Context, manager: AppWidgetManager, id: Int) {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0)?.takeIf { it > 0 }
      ?: options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250) ?: 250
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_weather)
    val wx = readSnapshot(context)?.optJSONObject("tripWeather")
    val stops = jsonList(wx?.optJSONArray("stops"))
    val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
    val stop = stops.firstOrNull { it.optString("checkIn") <= today && it.optString("checkOut") > today }
      ?: stops.firstOrNull { it.optString("checkIn") > today } ?: stops.lastOrNull()
    views.setOnClickPendingIntent(R.id.wx_root, deepLinkPendingIntent(context, "stayodds://trip-weather", 141))
    if (wx == null || stop == null) {
      applyBackdrop(views, context, null, R.drawable.widget_neutral)
      views.setTextViewText(R.id.wx_place, "Trip weather")
      views.setTextViewText(R.id.wx_hotel, "Add a hotel with dates to a trip")
      views.setTextViewText(R.id.wx_temp, "")
      views.setTextViewText(R.id.wx_icon, "⛅")
      views.setTextViewText(R.id.wx_words, "")
      views.setTextViewText(R.id.wx_hilo, "Open StayOdds to plan one")
      views.setViewVisibility(R.id.wx_logo, View.GONE)
      views.setViewVisibility(R.id.wx_strip, View.GONE)
      manager.updateAppWidget(id, views)
      return
    }
    val f = wx.optBoolean("fahrenheit", false)
    fun temp(c: Double): String = "${Math.round(if (f) c * 9 / 5 + 32 else c)}°"
    val all = jsonList(stop.optJSONArray("days"))
    val ahead = all.filter { it.optString("date") >= today }.ifEmpty { all }

    applyBackdrop(views, context, stop.optString("imageKey").takeIf { it.isNotBlank() }, regionArtFor(context, stop.optString("regionKey").takeIf { it.isNotBlank() }, R.drawable.widget_neutral))
    views.setTextViewText(R.id.wx_place, stop.optString("place"))
    val logoKey = stop.optString("logoKey").takeIf { it.isNotBlank() }
    val res = if (logoKey == null) 0 else context.resources.getIdentifier(logoKey, "drawable", context.packageName)
    val plate = if (res != 0) logoPlate(context, res, 14f, 70f) else null
    if (plate != null) views.setImageViewBitmap(R.id.wx_logo, plate)
    views.setViewVisibility(R.id.wx_logo, if (plate != null) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.wx_hotel, if (plate != null) stop.optString("dates") else listOf(stop.optString("hotel"), stop.optString("dates")).filter { it.isNotBlank() }.joinToString(" · "))

    val d = ahead.firstOrNull()
    if (d != null) {
      views.setTextViewText(R.id.wx_temp, temp(d.optDouble("hi")))
      views.setTextViewText(R.id.wx_icon, emoji(d.optInt("code")))
      views.setTextViewText(R.id.wx_words, words(d.optInt("code")))
      val sea = if (stop.has("sea")) "  ·  Sea ${temp(stop.optDouble("sea"))}" else ""
      views.setTextViewText(R.id.wx_hilo, "H:${temp(d.optDouble("hi"))}  L:${temp(d.optDouble("lo"))}$sea")
    }

    // the days to come, when there's room for them
    val showStrip = widthDp >= 230 && ahead.size > 1
    views.setViewVisibility(R.id.wx_strip, if (showStrip) View.VISIBLE else View.GONE)
    if (showStrip) {
      val cols = listOf(
        listOf(R.id.wx_d0, R.id.wx_d0_day, R.id.wx_d0_icon, R.id.wx_d0_rain, R.id.wx_d0_hi, R.id.wx_d0_lo),
        listOf(R.id.wx_d1, R.id.wx_d1_day, R.id.wx_d1_icon, R.id.wx_d1_rain, R.id.wx_d1_hi, R.id.wx_d1_lo),
        listOf(R.id.wx_d2, R.id.wx_d2_day, R.id.wx_d2_icon, R.id.wx_d2_rain, R.id.wx_d2_hi, R.id.wx_d2_lo),
        listOf(R.id.wx_d3, R.id.wx_d3_day, R.id.wx_d3_icon, R.id.wx_d3_rain, R.id.wx_d3_hi, R.id.wx_d3_lo),
        listOf(R.id.wx_d4, R.id.wx_d4_day, R.id.wx_d4_icon, R.id.wx_d4_rain, R.id.wx_d4_hi, R.id.wx_d4_lo),
      )
      val n = if (widthDp >= 300) 5 else 4
      cols.forEachIndexed { i, c ->
        val day = ahead.getOrNull(i)
        if (day == null || i >= n) {
          views.setViewVisibility(c[0], View.GONE)
        } else {
          views.setViewVisibility(c[0], View.VISIBLE)
          views.setTextViewText(c[1], dayName(day.optString("date")))
          views.setTextViewText(c[2], emoji(day.optInt("code")))
          val rain = day.optInt("rain")
          views.setTextViewText(c[3], if (rain >= 30) "${rain / 10 * 10}%" else " ")
          views.setTextViewText(c[4], temp(day.optDouble("hi")))
          views.setTextViewText(c[5], temp(day.optDouble("lo")))
        }
      }
    }
    manager.updateAppWidget(id, views)
  }
}
