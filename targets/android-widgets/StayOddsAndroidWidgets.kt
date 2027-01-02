package com.stayodds.app.widgets

import android.app.PendingIntent
import com.stayodds.widgetbridge.FlightFacts
import com.stayodds.widgetbridge.FlightStage
import com.stayodds.widgetbridge.TimeLeft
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
  applyPhoto(views, R.id.widget_bg_art, context, imageKey, fallbackRes)
}

/** A hotel photo saved by the app (widget-images/<key>.jpg), decoded at most `maxPx` wide/high, else null. */
internal fun loadWidgetPhoto(context: Context, imageKey: String?, maxPx: Int = 1000): Bitmap? {
  if (imageKey.isNullOrBlank()) return null
  return try {
    val file = File(File(context.filesDir, "widget-images"), "$imageKey.jpg")
    if (!file.exists()) return null
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, bounds)
    var sample = 1
    // keep the decoded photo at most ~1000 px wide/high: sharp, and well under the widget bitmap
    // memory limit on small-screen phones (a too-large bitmap makes the launcher show "Can't load widget")
    while (bounds.outWidth / sample > maxPx || bounds.outHeight / sample > maxPx) sample *= 2
    BitmapFactory.decodeFile(file.path, BitmapFactory.Options().apply { inSampleSize = sample })
  } catch (_: Throwable) {
    null
  }
}

/** A straight route line: dashed ahead, the flown part solid, and the plane (or boat, train, car) in a white disc where
 *  you are now. The Next flight widget's version of the Flight board's arc (Oliver 20 Dec). */
internal fun lineTrack(context: Context, widthDp: Int, progress: Float, color: Int, mode: String?): Bitmap? {
  return try {
    val d = context.resources.displayMetrics.density
    val scale = minOf(d, 1000f / maxOf(1, widthDp))
    val w = maxOf(60, (widthDp * scale).toInt())
    val h = (24 * scale).toInt()
    val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val c = Canvas(out)
    val r = 10f * scale
    val y = h / 2f
    val x0 = r
    val x1 = w - r
    val x = x0 + (x1 - x0) * progress.coerceIn(0f, 1f)
    val faint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
      style = Paint.Style.STROKE; strokeWidth = 2.5f * scale; strokeCap = Paint.Cap.ROUND; this.color = 0x59FFFFFF
      pathEffect = android.graphics.DashPathEffect(floatArrayOf(1f * scale, 5f * scale), 0f)
    }
    c.drawLine(x, y, x1, y, faint)
    val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 3.5f * scale; strokeCap = Paint.Cap.ROUND; this.color = color }
    c.drawLine(x0, y, x, y, line)
    c.drawCircle(x0, y, 3.5f * scale, Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color })
    c.drawCircle(x1, y, 3.5f * scale, Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = 0x80FFFFFF.toInt() })
    c.drawCircle(x, y, r, Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = 0xFFFFFFFF.toInt(); setShadowLayer(2f * scale, 0f, 0f, 0x66000000) })
    val vehicle = when (mode) {
      "boat" -> R.drawable.stayodds_mode_boat
      "train" -> R.drawable.stayodds_mode_train
      "transfer" -> R.drawable.stayodds_mode_car
      else -> R.drawable.stayodds_plane
    }
    context.getDrawable(vehicle)?.mutate()?.let { v ->
      v.setTint(color)
      val pr = (7f * scale).toInt()
      v.setBounds((x - pr).toInt(), (y - pr).toInt(), (x + pr).toInt(), (y + pr).toInt())
      v.draw(c)
    }
    out
  } catch (_: Throwable) {
    null
  }
}

/** The photo into any ImageView of the widget (two hotels side by side use smaller copies), else the fallback art. */
internal fun applyPhoto(views: RemoteViews, viewId: Int, context: Context, imageKey: String?, fallbackRes: Int, maxPx: Int = 1000) {
  val bmp = loadWidgetPhoto(context, imageKey, maxPx)
  if (bmp != null) views.setImageViewBitmap(viewId, bmp) else views.setImageViewResource(viewId, fallbackRes)
}

/** A bundled logo (logo_<slug>, logo_h_<id>, airline_<iata>) on its white plate, or null when the app has none. */
internal fun logoPlateFor(context: Context, key: String?, heightDp: Float, maxWidthDp: Float): Bitmap? {
  val res = if (key.isNullOrBlank()) 0 else context.resources.getIdentifier(key, "drawable", context.packageName)
  return if (res != 0) logoPlate(context, res, heightDp, maxWidthDp) else null
}

/** A hotel's logo key, found by its id wherever the app sent it (saved hotels, trips, near you). */
internal fun logoKeyOf(snap: JSONObject?, id: String): String? {
  if (snap == null) return null
  val trip = snap.optJSONObject("upcomingTrip")
  val lists = listOf(snap.optJSONArray("shortlist"), trip?.optJSONArray("stops"), snap.optJSONObject("tripWeather")?.optJSONArray("stops"), snap.optJSONArray("nearby"))
  for (l in lists) for (h in jsonList(l)) {
    val key = h.optString("logoKey")
    if (key.isNotBlank() && !h.isNull("logoKey") && (h.optString("id") == id || h.optString("hotelId") == id)) return key
  }
  return null
}

/** A logo plate into an ImageView, hidden when there is no logo. */
internal fun applyLogo(views: RemoteViews, viewId: Int, context: Context, key: String?, heightDp: Float, maxWidthDp: Float): Boolean {
  val plate = logoPlateFor(context, key, heightDp, maxWidthDp)
  if (plate != null) views.setImageViewBitmap(viewId, plate)
  views.setViewVisibility(viewId, if (plate != null) View.VISIBLE else View.GONE)
  return plate != null
}

/**
 * The widget's width in dp as it is drawn on an upright phone. Android gives MIN_WIDTH for portrait and MAX_WIDTH for
 * landscape, so MAX_WIDTH made every widget think it was wider than it is: on Oliver's phone (22 Dec) the Flight board
 * never switched to its small layout and the countdown ran into the airport codes. Use the portrait width.
 */
internal fun widgetWidthDp(options: Bundle?): Int =
  options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)?.takeIf { it > 0 }
    ?: options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0)?.takeIf { it > 0 } ?: 250

/**
 * lib/countdown.ts farOff: days up to two calendar months, then whole months, then years (Oliver, 27 Dec 2026: "don't show
 * 194 days. Show it as 2 months or 3 months or 1 year"). Never rounded up.
 */
internal fun farOff(days: Int): Pair<Int, String> {
  val a = java.util.Calendar.getInstance()
  val b = (a.clone() as java.util.Calendar).apply { add(java.util.Calendar.DAY_OF_YEAR, days) }
  val y = java.util.Calendar.YEAR; val mo = java.util.Calendar.MONTH; val d = java.util.Calendar.DAY_OF_MONTH
  val months = (b[y] - a[y]) * 12 + b[mo] - a[mo] - (if (b[d] < a[d]) 1 else 0)
  return when {
    months < 2 -> days to "days"
    months == 12 -> 1 to "year"
    months < 24 -> months to "months"
    else -> months / 12 to "years"
  }
}
/** a boat, a train or a car arrives; only a plane or a seaplane lands */
internal fun arrivesWord(leg: JSONObject?): String = if (leg?.optString("mode") in setOf("boat", "train", "transfer")) "Arrives" else "Lands"
/** "45 days", "6 months", "1 year" */
internal fun farWords(days: Int): String = farOff(days).let { "${it.first} ${it.second}" }
/** "45d", "6mo", "1y" */
internal fun farShort(days: Int): String = farOff(days).let { "${it.first}${when (it.second) { "days" -> "d"; "months" -> "mo"; else -> "y" }}" }

/**
 * N210 (Oliver 22 Dec): one-line big text sized to the room it has (about 0.6 em a character in the black font), so a
 * long value shrinks instead of running off the edge. autoSizeTextType does not work with wrap_content heights.
 */
internal fun fitTextSp(views: RemoteViews, viewId: Int, text: String, boxDp: Float, maxSp: Float, minSp: Float = 14f) {
  val sp = (boxDp / (maxOf(1, text.length) * 0.6f)).coerceIn(minSp, maxSp)
  views.setTextViewTextSize(viewId, TypedValue.COMPLEX_UNIT_SP, sp)
}

/** A string field, null when missing, blank or "null". */
internal fun jstr(o: JSONObject?, k: String): String? =
  o?.optString(k)?.takeIf { it.isNotBlank() && it != "null" }

/** A number field (epoch ms and the like), null when missing. */
internal fun jlong(o: JSONObject?, k: String): Long? {
  if (o == null || !o.has(k) || o.isNull(k)) return null
  val v = o.optDouble(k)
  return if (v.isNaN()) null else v.toLong()
}

internal fun pctText(o: JSONObject?): String =
  if (o != null && o.has("stayOdds") && !o.isNull("stayOdds")) "${o.optInt("stayOdds")}%" else ""

/** "£7,349" */
internal fun moneyText(symbol: String, amount: Int): String = symbol + String.format(java.util.Locale.UK, "%,d", amount)

/** The file name the app saves a hotel's photo under (lib/widgetSync.ts widgetImageKey) */
internal fun hotelImageKey(id: String?): String? =
  id?.takeIf { it.isNotBlank() }?.let { "h_" + it.replace(Regex("[^A-Za-z0-9_-]"), "_").take(70) }

/** every journey of the plan that has a time, with what is known of it (FlightFacts, shared with the flight notification) */
private fun timedLegs(snap: JSONObject?, flightsOnly: Boolean = false): List<Pair<JSONObject, FlightFacts>> {
  if (snap == null) return emptyList()
  val b = snap.optJSONObject("flightBoard")
  return jsonList(if (snap.has("legs") && !snap.isNull("legs")) snap.optJSONArray("legs") else snap.optJSONArray("flights")).mapNotNull { l ->
    val f = FlightFacts.ofLeg(l) ?: return@mapNotNull null
    // a landing the leg only guesses at comes from the board of the same flight
    (l to if (f.arrive == null && b != null && sameFlight(b, l)) f.copy(arrive = FlightFacts.ofBoard(b).arrive) else f).takeIf { !flightsOnly || f.isFlight }
  }
}

/** a board and a leg of the plan about one flight: a delay moves both */
private fun sameFlight(b: JSONObject, l: JSONObject): Boolean =
  FlightFacts.bare(jstr(b, "flightCode")) == FlightFacts.bare(jstr(l, "flightCode")) && (jstr(l, "fromCode") ?: jstr(b, "fromCode")).equals(jstr(b, "fromCode"), true) &&
    Math.abs((jlong(b, "departEpochMs") ?: 0L) - (jlong(l, "departureEpochMs") ?: 0L)) < 12 * 3_600_000L

/** The leg to show now (FlightFacts.shown, the iPhone snapshot's `nextLeg`): a connection takes over once the first has landed; else the first leg with no time. */
internal fun nextLegOf(snap: JSONObject?, now: Long = System.currentTimeMillis()): JSONObject? {
  if (snap == null) return null
  val timed = timedLegs(snap)
  timed.getOrNull(FlightFacts.shown(timed.map { it.second }, now))?.let { return it.first }
  return jsonList(if (snap.has("legs") && !snap.isNull("legs")) snap.optJSONArray("legs") else snap.optJSONArray("flights")).firstOrNull { jlong(it, "departureEpochMs") == null }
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
  views.setTextViewTextSize(R.id.widget_eyebrow, TypedValue.COMPLEX_UNIT_SP, if (big) 12f else 11f)
  views.setTextViewTextSize(R.id.widget_badge, TypedValue.COMPLEX_UNIT_SP, if (big) 24f else 18f)
  // Oliver, 9 Dec 2026 (Pixel Fold): on 2x2 widgets the label shrank to "…" between the logo and the score
  val w = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) ?: 0
  if (h < 150) views.setInt(R.id.widget_title, "setMaxLines", 2)
  views.setViewVisibility(R.id.widget_eyebrow, if (w in 1..219) View.INVISIBLE else View.VISIBLE)
  // N210 (Oliver 22 Dec): the title used to shrink itself to tiny type on narrow widgets (smaller than the line under
  // it); now it keeps a readable size and wraps to three lines
  if (w in 1..219) {
    views.setTextViewTextSize(R.id.widget_title, TypedValue.COMPLEX_UNIT_SP, if (big) 18f else 15f)
    views.setTextViewTextSize(R.id.widget_detail, TypedValue.COMPLEX_UNIT_SP, if (big) 13.5f else 12f)
  }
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
  // N210: on a narrow widget a name can take two lines
  val rowH = (if (big) 52 else 44) + (if (widgetWidthDp(options) < 220) 10 else 0)
  // room under the top row and the title (and anything the caller keeps above the rows)
  // N210 (22 Dec): 16 dp more margin; on a 4x3 the third row's lower half was cut off
  val free = h - 28 - 26 - (if (big) 34 else 26) - reserveDp - 16
  // N81: with text kept above (reserveDp), only add rows that really fit; forcing one row hid the last text line
  // N221: one row more than the estimate is offered; the size check (StayOddsWidgetFit) takes out what does not fit
  val n = if (reserveDp > 0) minOf(items.size, 6, maxOf(0, free / rowH)) else maxOf(1, minOf(items.size, 6, free / rowH + 1))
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
    if (widgetWidthDp(options) < 170) {
      row.setInt(R.id.row_pct, "setMinWidth", 0)
    }
    val key = item.optString("logoKey")
    val res = if (key.isBlank()) 0 else context.resources.getIdentifier(key, "drawable", context.packageName)
    // N210 (Oliver 22 Dec): on a narrow widget the logo squeezed the name to a letter a line ("Capell / a Bang")
    val rowPlate = if (res != 0 && widgetWidthDp(options) >= 220) logoPlate(context, res, 15f, 70f) else null
    if (rowPlate != null) {
      row.setImageViewBitmap(R.id.row_logo, rowPlate)
      row.setViewVisibility(R.id.row_logo_plate, View.VISIBLE)
    } else {
      row.setViewVisibility(R.id.row_logo_plate, View.GONE)
    }
    val link = item.optString("deepLink")
    if (link.isNotBlank()) row.setOnClickPendingIntent(R.id.row_root, deepLinkPendingIntent(context, link, reqBase + i))
    addFitRow(views, R.id.widget_rows, row)
  }
  views.setViewVisibility(R.id.widget_rows, View.VISIBLE)
  // each row carries its own logo, so the single logo under the top line would repeat the first one
  views.setViewVisibility(R.id.widget_brand_plate, View.GONE)
  return true
}

internal fun jsonList(arr: org.json.JSONArray?): List<JSONObject> =
  if (arr == null) emptyList() else (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }

/** N353: days until you leave home, on the phone's own clock: 0 while away, -1 once it is over. The number the app saved stood still while it was closed. */
internal fun daysLeft(trip: JSONObject?): Int {
  if (trip == null) return -1
  val stored = if (trip.isNull("daysUntil")) -1 else trip.optInt("daysUntil")
  return try {
    val iso = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
    val from = java.text.SimpleDateFormat("d MMM yyyy", java.util.Locale.ENGLISH).parse(jstr(trip, "startLabel") ?: return stored)!!
    val today = iso.parse(iso.format(java.util.Date()))!!
    val n = Math.round((from.time - today.time) / 86_400_000.0).toInt()
    if (n > 0) return n
    val end = jsonList(trip.optJSONArray("stops")).mapNotNull { s ->
      jstr(s, "checkInISO")?.let { d -> java.util.Calendar.getInstance().apply { time = iso.parse(d)!!; add(java.util.Calendar.DATE, maxOf(1, s.optInt("nights", 1))) }.timeInMillis }
    }.maxOrNull() ?: return minOf(stored, 0)
    if (today.time > end) -1 else 0
  } catch (_: Throwable) { stored }
}

private fun isFlight(x: JSONObject): Boolean = jstr(x, "mode").let { it == null || it == "flight" }

/** one of your own flights as a board of its own, for when the saved board is about another */
private fun legBoard(snap: JSONObject, l: JSONObject): JSONObject {
  // another trip's board may be about this very flight, with its hotel and gate
  if (isFlight(l)) snap.optJSONObject("flightBoardByTrip")?.let { m -> m.keys().asSequence().mapNotNull { m.optJSONObject(it) }.firstOrNull { sameFlight(it, l) }?.let { return it } }
  val o = JSONObject()
  for (k in listOf("flightCode", "airlineLogoKey", "fromCode", "toCode", "departTime", "terminal", "seat", "gate", "baggage", "arriveTerminal", "regionKey", "delayMinutes", "departWas", "arriveWas", "liveKnown", "cancelled",
    "diverted", "divertedTo", "divertedCity", "plane", "downAt", "leftAt", "landedAt")) if (l.has(k) && !l.isNull(k)) o.put(k, l.get(k))
  jstr(l, "mode")?.takeIf { it != "flight" }?.let { o.put("mode", it) }
  jstr(l, "arrivePlace")?.let { o.put("toCity", it) }
  jstr(l, "arriveLocal")?.let { o.put("arriveTime", it.substringBefore(" ")) }
  // home's clock where it differs from the one you land to
  if (isFlight(l) && jstr(l, "arriveHome") != null && jstr(l, "arriveHome") != jstr(l, "arriveLocal")) for (k in listOf("homeTz", "homeName")) jstr(l, k)?.let { o.put(k, it) }
  val dep = jlong(l, "departureEpochMs")!!
  val arr = jlong(l, "arrivalEpochMs")
  // a leg does not say when it was due, so nothing can say it was on time
  if (jstr(l, "arriveWas") == null) o.put("fromLeg", true)
  return o.put("departEpochMs", dep).put("arriveEpochMs", arr ?: (dep + 3_600_000L)).put("arriveUnknown", arr == null)
}

/** the saved board, and your other timed flights as boards */
private fun boardsOf(snap: JSONObject?): List<JSONObject> {
  val b = snap?.optJSONObject("flightBoard")
  if (b?.optBoolean("demo", false) == true) return listOf(b)
  val own = timedLegs(snap).map { it.first }.filter { l -> jstr(l, "fromCode") != null && jstr(l, "toCode") != null && (b == null || !sameFlight(b, l)) }
  return listOfNotNull(b) + own.map { legBoard(snap!!, it) }
}

/** N353: the board to show at a moment: the one the app chose, or one of your own flights when that one is over or another is due. null for none */
internal fun boardOf(snap: JSONObject?, now: Long): JSONObject? {
  val all = boardsOf(snap)
  if (all.isNotEmpty() && all.none { isFlight(it) }) {
    // only boats, trains and cars: the board the app chose, until it is over
    val b = snap?.optJSONObject("flightBoard") ?: return null
    if (FlightFacts.ofBoard(b).stage(now) != FlightStage.OVER) return b
    return jsonList(snap.optJSONArray("legs"))
      .filter { (jlong(it, "arrivalEpochMs") ?: 0L) + 3 * 3_600_000L > now && jlong(it, "departureEpochMs") != null && jstr(it, "fromCode") != null && jstr(it, "toCode") != null }
      .minByOrNull { jlong(it, "departureEpochMs") ?: Long.MAX_VALUE }?.let { legBoard(snap, it) }
  }
  return all.getOrNull(FlightFacts.shown(boardFacts(snap, all), now))
}

/** what is known of each board's flight; one that is in none of your trips is a friend's */
private fun boardFacts(snap: JSONObject?, boards: List<JSONObject>): List<FlightFacts> {
  val own = timedLegs(snap).map { it.first } + (snap?.optJSONObject("legsByTrip")?.let { m -> m.keys().asSequence().flatMap { jsonList(m.optJSONArray(it)) }.toList() } ?: emptyList())
  return boards.map { b -> FlightFacts.ofBoard(b).let { f -> if (b.optBoolean("demo", false) || own.any { sameFlight(b, it) }) f else f.copy(mine = false) } }
}

/** when a flight widget needs drawing again: the next change of stage or of flight, and as the time left moves on. null when nothing is coming */
internal fun nextFlightTurn(snap: JSONObject?, now: Long, held: Boolean = false, carded: Boolean = false): Long? {
  val boards = boardFacts(snap, boardsOf(snap))
  val legs = timedLegs(snap).map { it.second }
  val on = boards.getOrNull(FlightFacts.shown(boards, now)) ?: legs.getOrNull(FlightFacts.shown(legs, now))
  val turn = listOfNotNull(FlightFacts.changes(boards, now).firstOrNull(), FlightFacts.changes(legs, now).firstOrNull()).minOrNull()
  // in battery saver the flight notification, when there is one, keeps the time for the widgets too: together they would use up what the phone allows
  if (carded) return turn?.plus(1_000L)
  val left = on?.left(now)
  // days away it says "In 3 days": once every six hours is enough
  val words = if (left == null) null else if (left < 24 * 3_600_000L) now + (if (held) 3_600_000L else TimeLeft.again(left)) else minOf(now + 6 * 3_600_000L, now + left - 24 * 3_600_000L + 1_000L)
  return listOfNotNull(turn?.let { TimeLeft.step(now, it, 6 * 3_600_000L) }, words).minOrNull()
}

/** Battery saver lets an app redraw a few times an hour at most, so a time left would stand still: the flight widgets then say the time
 *  it leaves or lands instead (Oliver, 1 Jan 2027). A widget on the Home Screen is otherwise never held back while the phone is in use. */
internal fun redrawsHeld(context: Context): Boolean = try { (context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager)?.isPowerSaveMode == true } catch (_: Throwable) { false }

/** battery saver holds this one until it is switched off: the time left comes back then */
internal fun redrawAfterSaver(context: Context, cls: Class<*>, req: Int, ids: IntArray, held: Boolean) {
  val am = context.getSystemService(Context.ALARM_SERVICE) as? android.app.AlarmManager ?: return
  val intent = Intent(context, cls).apply { action = AppWidgetManager.ACTION_APPWIDGET_UPDATE; putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids) }
  val pending = PendingIntent.getBroadcast(context, req, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  if (!held || ids.isEmpty()) am.cancel(pending) else am.set(android.app.AlarmManager.RTC, System.currentTimeMillis() + 3 * 60_000L, pending)
}

/** a widget's own alarm to draw itself again: inexact, and it waits for the phone to be picked up */
internal fun redrawAt(context: Context, cls: Class<*>, req: Int, ids: IntArray, at: Long?) {
  val am = context.getSystemService(Context.ALARM_SERVICE) as? android.app.AlarmManager ?: return
  val intent = Intent(context, cls).apply { action = AppWidgetManager.ACTION_APPWIDGET_UPDATE; putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids) }
  val pending = PendingIntent.getBroadcast(context, req, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  if (at == null || ids.isEmpty()) am.cancel(pending) else am.setAndAllowWhileIdle(android.app.AlarmManager.RTC, at, pending)
}
/** just after midnight, when "In 3 days" becomes "In 2 days" */
internal fun midnight(): Long = java.util.Calendar.getInstance().apply { add(java.util.Calendar.DATE, 1); set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0); set(java.util.Calendar.SECOND, 5) }.timeInMillis

/** the clock a leg or a board lands at, without its day */
private fun landClock(x: JSONObject): String? = (jstr(x, "arriveTime") ?: jstr(x, "arriveLocal"))?.substringBefore(" ")

// MARK: N149 (Oliver 14 Dec): long-press a widget, tap the pencil, choose what this one widget shows.
// Each widget keeps choosing by itself ("automatic", as before 1.4.3) until you pick a trip, a hotel, two hotels or a
// watched stay in StayOddsWidgetConfigActivity. The choice is kept per appWidgetId; the providers draw from
// scopedSnapshot(context, id), a copy of the snapshot narrowed to that choice (same rules as the iPhone WidgetScope).

private const val CHOICE_PREFS = "stayodds_widget_choices"

/** N149 (Oliver 14 Dec): one widget's choice; all null/false means "automatic". */
internal data class WidgetChoice(
  val tripId: String? = null,
  /** a hotel stop of a trip (Drive to your hotel): its trip becomes the trip and the stop goes first */
  val stopId: String? = null,
  /** only this trip's hotels in the shortlist (Top pick, Shortlist) */
  val tripHotelsOnly: Boolean = false,
  val compareA: String? = null,
  val compareB: String? = null,
  /** a watched stay, "hotelId|checkIn|checkOut" */
  val watchKey: String? = null,
  /** N152 My Widget: which made widget (id from snapshot.customWidgets) */
  val customId: String? = null,
) {
  val isAutomatic: Boolean get() = this == WidgetChoice()
}

/** N149 (Oliver 14 Dec): what this widget was set to, automatic when nothing was chosen. */
internal fun readWidgetChoice(context: Context, appWidgetId: Int): WidgetChoice {
  val raw = context.getSharedPreferences(CHOICE_PREFS, Context.MODE_PRIVATE).getString("w_$appWidgetId", null)
    ?: return WidgetChoice()
  return try {
    val o = JSONObject(raw)
    WidgetChoice(
      tripId = jstr(o, "tripId"),
      stopId = jstr(o, "stopId"),
      tripHotelsOnly = o.optBoolean("tripHotelsOnly", false),
      compareA = jstr(o, "compareA"),
      compareB = jstr(o, "compareB"),
      watchKey = jstr(o, "watchKey"),
      customId = jstr(o, "customId"),
    )
  } catch (_: Throwable) {
    WidgetChoice()
  }
}

/** N149 (Oliver 14 Dec): keep one widget's choice (automatic removes it). */
internal fun saveWidgetChoice(context: Context, appWidgetId: Int, choice: WidgetChoice) {
  val edit = context.getSharedPreferences(CHOICE_PREFS, Context.MODE_PRIVATE).edit()
  if (choice.isAutomatic) {
    edit.remove("w_$appWidgetId")
  } else {
    val o = JSONObject()
    choice.tripId?.let { o.put("tripId", it) }
    choice.stopId?.let { o.put("stopId", it) }
    if (choice.tripHotelsOnly) o.put("tripHotelsOnly", true)
    choice.compareA?.let { o.put("compareA", it) }
    choice.compareB?.let { o.put("compareB", it) }
    choice.watchKey?.let { o.put("watchKey", it) }
    choice.customId?.let { o.put("customId", it) }
    edit.putString("w_$appWidgetId", o.toString())
  }
  edit.apply()
}

/** N149 (Oliver 14 Dec): forget the choices of removed widgets (called from each provider's onDeleted). */
internal fun clearWidgetChoices(context: Context, appWidgetIds: IntArray) {
  val edit = context.getSharedPreferences(CHOICE_PREFS, Context.MODE_PRIVATE).edit()
  appWidgetIds.forEach { edit.remove("w_$it") }
  edit.apply()
}

/** every trip: the list when the app sent one, else just the upcoming trip */
internal fun allTripsOf(snap: JSONObject?): List<JSONObject> {
  val list = jsonList(snap?.optJSONArray("trips"))
  return if (list.isNotEmpty()) list else listOfNotNull(snap?.optJSONObject("upcomingTrip"))
}

/** N149: a watched stay's key, "hotelId|checkIn|checkOut" (as the iPhone WidgetPriceWatch.watchKey) */
internal fun priceWatchKey(w: JSONObject): String =
  "${w.optString("hotelId")}|${w.optString("checkIn")}|${w.optString("checkOut")}"

/** N149: a trip's hotels as shortlist entries, in trip order (the iPhone onlyCurrentTrip); the shortlist when none. */
internal fun tripHotelsAsShortlist(snap: JSONObject, trip: JSONObject): org.json.JSONArray {
  val byId = jsonList(snap.optJSONArray("shortlist")).associateBy { it.optString("id") }
  val seen = HashSet<String>()
  val hotels = ArrayList<JSONObject>()
  for (stop in jsonList(trip.optJSONArray("stops"))) {
    val base = stop.optString("id").substringBefore("~r")
    if (base.isBlank() || !seen.add(base)) continue
    val known = byId[base]
    if (known != null) {
      hotels.add(known)
      continue
    }
    val h = JSONObject(stop.toString())
    h.put("id", base)
    if (jstr(h, "deepLink") == null) h.put("deepLink", "stayodds://hotel/$base")
    hotels.add(h)
  }
  return if (hotels.isEmpty()) (snap.optJSONArray("shortlist") ?: org.json.JSONArray()) else org.json.JSONArray(hotels)
}

/** N149 (Oliver 14 Dec): the snapshot as this widget was set up (automatic = the snapshot as it is). */
internal fun scopedSnapshot(context: Context, appWidgetId: Int): JSONObject? {
  val snap = readSnapshot(context) ?: return null
  return try {
    scopeSnapshot(snap, readWidgetChoice(context, appWidgetId))
  } catch (_: Throwable) {
    snap
  }
}

/**
 * N149 (Oliver 14 Dec): its trip in place of the next one (with that trip's journeys, board, weather and packing, and
 * first in `trips`), its hotel stop first, only its trip's hotels, its two hotels to compare, its watched stay.
 * Anything chosen that no longer exists falls back to automatic.
 */
internal fun scopeSnapshot(snap: JSONObject, s: WidgetChoice): JSONObject {
  if (s.isAutomatic) return snap
  val out = JSONObject(snap.toString())
  val trips = allTripsOf(snap)
  var tripId = s.tripId
  if (s.stopId != null) {
    trips.firstOrNull { t -> jsonList(t.optJSONArray("stops")).any { it.optString("id") == s.stopId } }
      ?.let { tripId = it.optString("id") }
  }
  val id = tripId
  val trip = if (id != null) trips.firstOrNull { it.optString("id") == id } else null
  if (id != null && trip != null) {
    val t = JSONObject(trip.toString())
    if (s.stopId != null) {
      val stops = jsonList(t.optJSONArray("stops"))
      val chosen = stops.firstOrNull { it.optString("id") == s.stopId }
      if (chosen != null) t.put("stops", org.json.JSONArray(listOf(chosen) + stops.filter { it !== chosen }))
    }
    val isNext = id == snap.optJSONObject("upcomingTrip")?.optString("id")
    out.put("upcomingTrip", t)
    val rest = jsonList(snap.optJSONArray("trips")).filter { it.optString("id") != id }
    out.put("trips", org.json.JSONArray(listOf(t) + rest))
    if (!isNext) {
      val legs = snap.optJSONObject("legsByTrip")?.optJSONArray(id) ?: org.json.JSONArray()
      out.put("legs", legs)
      out.put("flights", org.json.JSONArray(jsonList(legs).filter { val m = jstr(it, "mode"); m == null || m == "flight" }))
      for ((key, byTrip) in listOf(
        "flightBoard" to "flightBoardByTrip",
        "tripWeather" to "tripWeatherByTrip",
        "packing" to "packingByTrip",
      )) {
        val v = snap.optJSONObject(byTrip)?.optJSONObject(id)
        if (v != null) out.put(key, v) else out.remove(key)
      }
    }
    if (s.tripHotelsOnly) out.put("shortlist", tripHotelsAsShortlist(snap, t))
  }
  val a = s.compareA
  val b = s.compareB
  if (a != null && b != null && a != b) {
    val pool = jsonList(snap.optJSONArray("shortlist")) + trips.mapNotNull { it.optJSONObject("topRated") }
    val ha = pool.firstOrNull { it.optString("id") == a }
    val hb = pool.firstOrNull { it.optString("id") == b }
    if (ha != null && hb != null) {
      val was = snap.optJSONObject("compare")
      val same = was != null && setOf(was.optJSONObject("a")?.optString("id"), was.optJSONObject("b")?.optString("id")) == setOf(ha.optString("id"), hb.optString("id"))
      out.put("compare", JSONObject().put("a", ha).put("b", hb).apply { if (same) put("closest", was?.optJSONObject("closest")) })
    }
  }
  val k = s.watchKey
  if (k != null) {
    jsonList(snap.optJSONArray("priceWatches")).firstOrNull { priceWatchKey(it) == k }?.let { out.put("priceWatch", it) }
  }
  return out
}

/**
 * A brand logo on its white plate, drawn here as one bitmap (Oliver, 9 Dec 2026: on the Pixel Fold the plates were
 * rounded at the top and cut off at the bottom, and tall logos like Capella lost their lower half in the 14dp slot).
 * The logo is fitted whole inside `heightDp` (at most `maxWidthDp` wide), with even padding and all four corners rounded.
 */
/** N215: a white or pale logo (The Ungasan) can't be read on a white plate, so it goes on a dark one, as in the app */
internal fun isPaleLogo(src: Bitmap): Boolean {
  val b = Bitmap.createScaledBitmap(src, 48, 24, true)
  var ink = 0
  var light = 0.0
  for (y in 0 until b.height) for (x in 0 until b.width) {
    val p = b.getPixel(x, y)
    if ((p ushr 24) < 110) continue
    ink++
    light += (0.299 * ((p shr 16) and 255) + 0.587 * ((p shr 8) and 255) + 0.114 * (p and 255)) / 255
  }
  // a badge that fills its whole picture brings its own background
  return ink in 1..(b.width * b.height * 9 / 10) && light / ink > 0.63
}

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
    val plate = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = if (isPaleLogo(src)) 0xF71D1916.toInt() else 0xF7FFFFFF.toInt() }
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
    // the rows are the next hotels, so the best one keeps its own logo (Oliver, 28 Dec 2026: logos missing beside long names)
    if (nearRows) applyBrandLogo(views, context, top?.optString("logoKey"))
    val link = top?.optString("deepLink")?.takeIf { it.isNotBlank() } ?: "stayodds://explore"
    views.setOnClickPendingIntent(R.id.widget_root, deepLinkPendingIntent(context, link, 105))
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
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
    val now = System.currentTimeMillis()
    // its flight's line, and the day count at midnight
    redrawAt(context, TripCountdownWidgetProvider::class.java, 7451, ids, ids.toList().mapNotNull { nextFlightTurn(scopedSnapshot(context, it), now, true, redrawsHeld(context) && com.stayodds.widgetbridge.flightCardOn(context)) }.plus(midnight()).minOrNull())
  }

  override fun onDisabled(context: Context) = redrawAt(context, TripCountdownWidgetProvider::class.java, 7451, intArrayOf(), null)

  // N149 (Oliver 14 Dec): forget this widget's choice when it is removed
  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    clearWidgetChoices(context, appWidgetIds)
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
    // N149 (Oliver 14 Dec): a widget set to one trip shows that trip, with no ‹ › flipper
    val snap = scopedSnapshot(context, id)
    val chosenTripId = readWidgetChoice(context, id).tripId
    val everyTrip = allTrips(snap)
    val trips = if (chosenTripId != null && everyTrip.firstOrNull()?.optString("id") == chosenTripId) everyTrip.take(1) else everyTrip
    val count = trips.size
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val idx = if (count > 0) ((prefs.getInt(KEY_INDEX, 0) % count) + count) % count else 0
    val trip = if (count > 0) trips[idx] else null
    val expanded = isExpandedWidget(options)

    // no trip yet: a saved (or top scored) hotel on its own photo, like the iPhone's (N135). Never an invented "5 stops"
    // (28 Dec 2026: found on the finished 1.8.1, once the example trip stopped being added for everyone)
    val idea = if (trip == null) jsonList(snap?.optJSONArray("shortlist")).firstOrNull() ?: jsonList(snap?.optJSONArray("nearby")).firstOrNull() else null
    val title = trip?.optString("name")?.takeIf { it.isNotBlank() } ?: jstr(idea, "name") ?: "Plan your next trip"
    val days = daysLeft(trip)
    // N280: the day you leave home (days stays 0 for the whole trip)
    val leavesToday = days == 0 && jstr(trip, "startLabel") == java.text.SimpleDateFormat("d MMM yyyy", java.util.Locale.ENGLISH).format(java.util.Date())
    val stopCount = trip?.optInt("stopCount", 0) ?: 0
    val stopWord = if (stopCount == 1) "stop" else "stops"
    val ideaScore = if (idea != null && !idea.isNull("stayOdds")) "${idea.optInt("stayOdds")}%" else ""
    // two months or more away: months, then years, as in the app (Oliver, 27 Dec 2026: "don't show 194 days")
    val far = farOff(days).takeIf { it.second != "days" }
    val badge = if (trip == null) ideaScore else if (far != null) farShort(days) else if (days > 0) "${days}d" else if (leavesToday) "Today" else if (days == 0) "Now" else if (stopCount > 0) "$stopCount $stopWord" else ""

    val tripScore = if (trip != null && !trip.isNull("tripScore")) trip.optInt("tripScore") else -1
    // the next leg belongs to the upcoming trip only
    val isUpcoming = trip?.optString("id") == snap?.optJSONObject("upcomingTrip")?.optString("id")
    // a journey still to come or under way; one that has landed, or that nobody heard land, makes way for the one after it
    val now = System.currentTimeMillis()
    val legs = if (isUpcoming) timedLegs(snap).filter { !it.second.done(now) && it.second.stage(now) != FlightStage.OVER }.sortedBy { it.second.depart } else emptyList()
    val nextLeg = (legs.firstOrNull { it.second.stage(now) != FlightStage.CANCELLED } ?: legs.firstOrNull())?.let { soon ->
      // a cancelled one stays in sight until its time, unless another leaves first
      legs.firstOrNull { it.second.cancelled && it.second.depart < soon.second.depart } ?: soon
    }?.first ?: if (isUpcoming) nextLegOf(snap)?.takeIf { jlong(it, "departureEpochMs") == null } else null
    val legStage = legs.firstOrNull { it.first === nextLeg }?.second?.stage(now)
    // C+: times and days in departures-board amber (monospace); scores stay in the normal type
    val detail = android.text.SpannableStringBuilder().apply {
      fun amber(t: String) {
        val start = length
        append(t)
        setSpan(android.text.style.ForegroundColorSpan(0xFFFFC45C.toInt()), start, length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        setSpan(android.text.style.TypefaceSpan("monospace"), start, length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        setSpan(android.text.style.StyleSpan(android.graphics.Typeface.BOLD), start, length, android.text.Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      }
      if (trip == null) append(if (idea != null) "Plan a trip around it" else "Add a hotel or a flight in StayOdds")
      else if (far != null) { append("In "); amber("${far.first}"); append(" ${far.second} · $stopCount ${if (stopCount == 1) "stop" else "stops"}") }
      else if (days == 0) append("${if (leavesToday) "Today" else "On now"} · $stopCount ${if (stopCount == 1) "stop" else "stops"}")
      else if (days > 0) { append("In "); amber("$days"); append(if (days == 1) " day" else " days"); append(" · $stopCount ${if (stopCount == 1) "stop" else "stops"}") }
      else append(if (stopCount > 0) "$stopCount $stopWord planned" else "Add a hotel or a flight")
      // one hotel: its own score is on its row already
      if (tripScore > 0 && stopCount > 1) append(" · Trip score $tripScore%")
      if (nextLeg != null) {
        val code = nextLeg.optString("flightCode")
        val called = legStage == FlightStage.CANCELLED || legStage == FlightStage.DIVERTED
        val ahead = !isFlight(nextLeg) || legStage == null || legStage == FlightStage.BEFORE || legStage == FlightStage.BOARDING
        append("\n${if (ahead) "Next: " else ""}${listOf(code, nextLeg.optString("route"), if (ahead) nextLeg.optString("dateLabel") else "").filter { it.isNotBlank() }.joinToString(" · ")}")
        val dep = nextLeg.optString("departTime")
        if (ahead && dep.isNotBlank()) { append(" "); amber(dep) }
        val local = nextLeg.optString("arriveLocal")
        if (called) append("\n" + (if (legStage == FlightStage.CANCELLED) "Cancelled" else "Diverted" + ((jstr(nextLeg, "divertedCity") ?: jstr(nextLeg, "divertedTo"))?.let { " to $it" } ?: "")))
        else {
          val flight = nextLeg.optString("mode").let { it.isBlank() || it == "flight" }
          if (legStage == FlightStage.WAITING) append("\nWaiting to take off")
          else if (legStage == FlightStage.LANDING_NOW) append("\nLanding now")
          if (local.isNotBlank() && legStage != FlightStage.LANDING_NOW) {
            val home = nextLeg.optString("arriveHome")
            val homeName = nextLeg.optString("homeName")
            val place = nextLeg.optString("arrivePlace")
            append("\n${if (flight && (legStage == FlightStage.DUE || legStage == FlightStage.WAITING)) "Due to land" else arrivesWord(nextLeg)} "); amber(local); append(if (place.isNotBlank()) " $place" else "")
            if (home.isNotBlank() && home != local) { append(" · "); amber(home); append(if (homeName.isNotBlank()) " $homeName" else "") }
          }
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

    applyBackdrop(views, context, (trip ?: idea)?.optString("imageKey"), regionArtFor(context, (trip ?: idea)?.optString("regionKey"), R.drawable.widget_neutral))
    applyBrandLogo(views, context, if (trip != null) trip.optJSONArray("stops")?.optJSONObject(0)?.optString("logoKey") else jstr(idea, "logoKey"))
    // only the hotel's logo here: the airline is on the flight widgets, the aircraft in the app (Oliver, 28 Dec 2026)
    applyFlightLogos(views, context, null)
    views.setTextViewText(R.id.widget_eyebrow, "")
    views.setTextViewText(R.id.widget_title, title)
    views.setTextViewText(R.id.widget_badge, badge)
    views.setTextViewText(R.id.widget_detail, detail)
    views.setViewVisibility(R.id.widget_detail, View.VISIBLE)
    applyCardScale(views, options)
    if (expanded && trip != null) {
      // the trip's hotels as rows (score, name, logo) under the summary, as many as fit
      // N81 (Oliver 9 Dec, Pixel Fold): the "Lands …" line was cut in half by the hotel row. Count each text line at the
      // size applyCardScale really uses, plus the airline logo row above the title.
      // N210 (Oliver 22 Dec): count the lines the title and summary really wrap to at this width, or the last hotel row
      // is cut off at the bottom on narrow, tall widgets
      val hDp = widgetHeightDp(options)
      val textW = maxOf(80, widgetWidthDp(options) - 28).toFloat()
      val narrow = widgetWidthDp(options) < 220
      val detailSp = if (hDp >= 260) (if (narrow) 13.5f else 15.5f) else if (hDp >= 170) (if (narrow) 12f else 13.5f) else 12f
      val titleSp = if (hDp >= 260) (if (narrow) 18f else 22f) else if (hDp >= 170) (if (narrow) 15f else 19f) else 16f
      fun wrapped(t: String, sp: Float) = t.split('\n').sumOf { line -> maxOf(1, kotlin.math.ceil(line.length * sp * 0.55f / textW).toInt()) }
      val summaryLines = wrapped(detail.toString(), detailSp)
      val titleExtra = (minOf(3, wrapped(title, titleSp)) - 1) * (titleSp * 1.35f).toInt()
      val lineDp = if (hDp >= 260) 23 else if (hDp >= 170) 20 else 18
      val logoRowDp = 0
      fillHotelRows(context, views, jsonList(trip.optJSONArray("stops")), options, 3300, reserveDp = summaryLines * lineDp + 6 + logoRowDp + titleExtra + (if (count > 1) 30 else 0))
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
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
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
    val country = jstr(hotel, "country") ?: "Thailand"
    val odds = if (hotel != null && !hotel.isNull("stayOdds")) "${hotel.optInt("stayOdds")}%" else "97%"
    // N60 (Oliver 5 Dec): one reason line instead of "Guests 99% · Critics —": your stay, else an award,
    // else the critics' score, else nothing. Never repeats the big number, never shows a dash.
    val ourStay = hotel?.optString("ourStay")?.takeIf { it.isNotBlank() && it != "null" }
    val award = hotel?.optString("awardLabel")?.takeIf { it.isNotBlank() && it != "null" }
    val criticPct = if (hotel != null && !hotel.isNull("criticScore")) hotel.optInt("criticScore") else null
    val reason = when {
      ourStay != null -> "★\u00a0We stayed · $ourStay"
      award != null -> "🏅 $award"
      criticPct != null -> "Critics $criticPct%"
      else -> ""
    }
    // N212 (Oliver 22 Dec, Moxy Tromsø "Norway · null"): a JSON null reads as the word "null"
    val gap = jstr(hotel, "gapLabel") ?: ""
    val link = hotel?.optString("deepLink")?.takeIf { it.isNotBlank() } ?: "stayodds://explore"

    val detail = if (expanded) {
      "$country${if (gap.isNotEmpty()) " · $gap" else ""}${if (reason.isNotEmpty()) "\n\n$reason" else ""}"
    } else {
      "$country${if (gap.isNotEmpty()) " · $gap" else ""}"
    }

    applyBackdrop(views, context, hotel?.optString("imageKey"), regionArtFor(context, hotel?.optString("regionKey"), R.drawable.widget_neutral))
    applyBrandLogo(views, context, hotel?.optString("logoKey"))
    views.setTextViewText(R.id.widget_eyebrow, "")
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
    // N212 (Oliver 22 Dec, "Hyatt Place Bangkok Sukhumvit" on a 2x2): with the arrows at the bottom a three-line name
    // pushed the country line out of sight; two lines on all but the tallest widgets (N221: said shorter, never "…")
    if (count > 1 && widgetHeightDp(options) < 260) views.setInt(R.id.widget_title, "setMaxLines", 2)
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
  }
}

class ShortlistWatchlistWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it, manager.getAppWidgetOptions(it)) }
  }

  // N149 (Oliver 14 Dec): forget this widget's choice when it is removed
  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    clearWidgetChoices(context, appWidgetIds)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id, newOptions)
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_card)
    views.removeAllViews(R.id.widget_rows)
    views.setViewVisibility(R.id.widget_rows, View.GONE)
    val list = scopedSnapshot(context, id)?.optJSONArray("shortlist") // N149 (Oliver 14 Dec): this widget's hotels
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
        append("Tap the heart on a hotel in StayOdds")
      }
    }

    val firstSaved = list?.optJSONObject(0)
    applyBackdrop(views, context, firstSaved?.optString("imageKey"), regionArtFor(context, firstSaved?.optString("regionKey"), R.drawable.widget_neutral))
    applyBrandLogo(views, context, firstSaved?.optString("logoKey"))
    views.setTextViewText(R.id.widget_eyebrow, "")
    views.setTextViewText(R.id.widget_title, if (count > 0) "Hotels to compare" else "Save hotels to compare")
    views.setTextViewText(R.id.widget_badge, if (count > 0) "$count" else "VS")
    views.setTextViewText(R.id.widget_detail, lines)
    applyCardScale(views, options)
    // saved hotels as rows with their scores and brand logos, as many as fit
    // N221: too narrow for a row (score, name, logo), so it shows the first saved hotel large
    val slim = widgetWidthDp(options) < 150 && firstSaved != null
    if (slim) {
      views.setTextViewText(R.id.widget_title, firstSaved!!.optString("name"))
      views.setTextViewText(R.id.widget_badge, pctText(firstSaved))
      views.setTextViewText(R.id.widget_detail, if (count > 1) "First of your $count saved" else "On your shortlist")
    }
    val rowsShown = !slim && fillHotelRows(context, views, jsonList(list), options, 3100)
    views.setViewVisibility(R.id.widget_detail, if (rowsShown) View.GONE else View.VISIBLE)
    views.setOnClickPendingIntent(R.id.widget_root, deepLinkPendingIntent(context, "stayodds://compare", 103))
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id), if (slim || count == 0) R.id.widget_aircraft_plate else R.id.widget_title))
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

    val title = film?.optString("title")?.takeIf { it.isNotBlank() }?.replace(Regex("\\s*(…|\\.\\.\\.)\\s*"), ", ") ?: "Latest Uncharted Itinerary Stay"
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
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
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

  // N149 (Oliver 14 Dec): forget this widget's choice when it is removed
  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    clearWidgetChoices(context, appWidgetIds)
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
    // N149 (Oliver 14 Dec): the hotel chosen for this widget (its trip, that stop first), else the next stay
    val trip = scopedSnapshot(context, id)?.optJSONObject("upcomingTrip")
    val stops = trip?.optJSONArray("stops")
    val chosenStopId = readWidgetChoice(context, id).stopId
    // the next stay: the first stop whose check-in is today or later (else the first stop)
    var stop: org.json.JSONObject? = jsonList(stops).firstOrNull { chosenStopId != null && it.optString("id") == chosenStopId }
    val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
    if (stops != null && stop == null) {
      for (i in 0 until stops.length()) {
        val s = stops.getJSONObject(i)
        val iso = s.optString("checkInISO")
        if (iso.isBlank() || iso >= today) { stop = s; break }
      }
      if (stop == null && stops.length() > 0) stop = stops.getJSONObject(0)
    }
    val name = stop?.optString("name")?.takeIf { it.isNotBlank() } ?: "Your next hotel"
    applyBackdrop(views, context, stop?.optString("imageKey"), regionArtFor(context, jstr(stop, "regionKey") ?: "bali", R.drawable.widget_neutral))
    applyBrandLogo(views, context, stop?.optString("logoKey"))
    views.setTextViewText(R.id.widget_eyebrow, "")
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
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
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
    private const val PLAIN = 0xFFF5F2EC.toInt()
    private const val PLAIN_TRACK = 0xFF8A7F75.toInt()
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

  // N149 (Oliver 14 Dec): forget this widget's choice when it is removed
  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    clearWidgetChoices(context, appWidgetIds)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id)
  }

  override fun onDisabled(context: Context) { redrawAt(context, FlightBoardWidgetProvider::class.java, 7431, intArrayOf(), null); redrawAfterSaver(context, FlightBoardWidgetProvider::class.java, 7432, intArrayOf(), false) }

  private fun scheduleNext(context: Context, ids: IntArray) {
    val now = System.currentTimeMillis()
    // N149 (Oliver 14 Dec): each widget may follow a different trip's board; wake for the soonest of them
    val held = redrawsHeld(context)
    val next = ids.toList().mapNotNull { nextFlightTurn(scopedSnapshot(context, it), now, held, held && com.stayodds.widgetbridge.flightCardOn(context)) }.minOrNull()
    redrawAt(context, FlightBoardWidgetProvider::class.java, 7431, ids, next)
    redrawAfterSaver(context, FlightBoardWidgetProvider::class.java, 7432, ids, held && next != null)
  }

  /** how wide words are in dp, in the widget's own type */
  private fun wide(context: Context, text: String, sp: Float, black: Boolean = false): Float {
    val dm = context.resources.displayMetrics
    val p = Paint().apply {
      typeface = if (black) android.graphics.Typeface.create("sans-serif-black", android.graphics.Typeface.NORMAL) else android.graphics.Typeface.DEFAULT_BOLD
      textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, sp, dm)
    }
    return p.measureText(text) / dm.density
  }

  /** "KOH PHANGAN" on two lines, broken where the longer line is shortest */
  private fun twoLines(name: String): String {
    val w = name.split(" ").filter { it.isNotEmpty() }
    if (w.size < 2) return name
    return (1 until w.size).map { w.take(it).joinToString(" ") + "\n" + w.drop(it).joinToString(" ") }.minByOrNull { t -> t.split("\n").maxOf { it.length } } ?: name
  }

  /** the largest size, down to `least`, at which every line fits `room` dp; null when none does */
  private fun sizeFor(context: Context, names: List<String>, room: Float, most: Float, least: Float): Float? {
    val lines = names.flatMap { it.split("\n") }
    var sp = most
    while (sp >= least) {
      if (lines.all { wide(context, it, sp, true) <= room }) return sp
      sp -= 0.5f
    }
    return null
  }

  private fun dayOf(ms: Long): Int = java.util.Calendar.getInstance().run {
    timeInMillis = ms
    ((ms + get(java.util.Calendar.ZONE_OFFSET) + get(java.util.Calendar.DST_OFFSET)) / (24 * 60 * MIN)).toInt()
  }

  private fun s(b: JSONObject, k: String): String? = b.optString(k).takeIf { it.isNotBlank() && it != "null" }
  /** "Terminal 1" and "1" read "T1" */
  private fun terminal(t: String): String = t.replace("Terminal ", "T").let { if (it.first().isDigit()) "T$it" else it }

  private fun plate(context: Context, key: String?, heightDp: Float, maxWidthDp: Float): Bitmap? {
    val res = if (key.isNullOrBlank()) 0 else context.resources.getIdentifier(key, "drawable", context.packageName)
    return if (res != 0) logoPlate(context, res, heightDp, maxWidthDp) else null
  }

  /** The arc between the airports with the flown part in the flight colour and the plane on it (the tent board's curve). */
  private fun track(context: Context, widthDp: Int, heightDp: Int, progress: Float, landed: Boolean, color: Int, mode: String? = null): Bitmap? {
    return try {
      val d = context.resources.displayMetrics.density
      // at most 1000 px wide: sharp, and far under the RemoteViews bitmap limit
      val scale = minOf(d, 1000f / maxOf(1, widthDp))
      val w = maxOf(40, (widthDp * scale).toInt())
      val h = maxOf(12, (heightDp * scale).toInt())
      val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
      val c = Canvas(out)
      // the plane's white disc (radius 10) must fit inside the picture at every point of the arc: at the start it sat
      // 3.5 px from the bottom and 5 px from the left, so the widget cut the circle in half before take-off (Oliver
      // 22 Dec, Pixel Fold, BR 68 board). Ends and top of the arc are kept a disc's width from every edge.
      // the small board has a lower strip, so a smaller disc (24 Dec: at 20 dp the disc was still cut at the top)
      val r = (if (heightDp < 26) 8f else 10f) * scale
      val edge = r + 2.5f * scale
      val pad = edge
      val y0 = h - edge
      val apex = maxOf(edge, h * 0.225f - 1.75f * scale)
      val path = android.graphics.Path().apply {
        moveTo(pad, y0)
        // a quadratic's middle sits halfway between its ends and its control point
        quadTo(w / 2f, 2f * apex - y0, w - pad, y0)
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
        val disc = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = 0xFFFFFFFF.toInt(); setShadowLayer(2f * scale, 0f, 0f, 0x66000000) }
        c.drawCircle(pos[0], pos[1], r, disc)
        // a plane points along the arc; a boat, train or car (1.4.2: the board shows any journey) stays upright
        val vehicle = when (mode) {
          "boat" -> R.drawable.stayodds_mode_boat
          "train" -> R.drawable.stayodds_mode_train
          "transfer" -> R.drawable.stayodds_mode_car
          else -> R.drawable.stayodds_plane
        }
        val plane = context.getDrawable(vehicle)?.mutate()
        if (plane != null) {
          plane.setTint(color)
          val pr = (r * 0.7f).toInt()
          c.save()
          if (vehicle == R.drawable.stayodds_plane) c.rotate(Math.toDegrees(kotlin.math.atan2(tan[1].toDouble(), tan[0].toDouble())).toFloat(), pos[0], pos[1])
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

  internal fun render(context: Context, manager: AppWidgetManager, id: Int) {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = widgetWidthDp(options)
    val small = widthDp < 230
    val views = RemoteViews(context.packageName, if (small) R.layout.stayodds_widget_flight_board_small else R.layout.stayodds_widget_flight_board)
    val now = System.currentTimeMillis()
    val b = boardOf(scopedSnapshot(context, id), now) // N149 (Oliver 14 Dec): this widget's trip
    val dep = b?.optDouble("departEpochMs", 0.0)?.toLong() ?: 0L
    val arr = b?.optDouble("arriveEpochMs", 0.0)?.toLong() ?: 0L
    // N266: no arrival time was entered (a boat, a car): "On the way", never a countdown to a guess
    val facts = b?.let { FlightFacts.ofBoard(it) }
    val unknown = facts?.arrive == null
    // a boat, train or car keeps its ticking countdown (Oliver, 1 Jan 2027: nothing outside a flight changes)
    val ticks = b != null && facts != null && !facts.isFlight && facts.stage(now).let { it != FlightStage.LANDED && !(it == FlightStage.AIR && unknown) } && (if (now >= dep) arr else dep) - now in 1 until 24 * 60 * MIN
    if (b == null || facts == null) {
      // a real photo while it waits for a flight, the iPhone's own (never a plain black box)
      applyBackdrop(views, context, null, regionArtFor(context, "iceland", R.drawable.widget_neutral))
      if (!small) { views.setViewVisibility(R.id.fb_hotel_logo2, View.GONE); views.setViewVisibility(R.id.fb_pct2, View.GONE) }
      views.setTextViewText(R.id.fb_code, "Flight board")
      views.setTextViewText(R.id.fb_status, "Add a flight or transfer to a trip and it shows here, live")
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
        views.setViewVisibility(R.id.fb_facts, View.VISIBLE)
        views.setViewVisibility(R.id.fb_facts_row, View.GONE)
      }
      views.setOnClickPendingIntent(R.id.fb_root, deepLinkPendingIntent(context, "stayodds://my-trips", 107))
      manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
      return
    }

    // the same answer as the notification's (FlightStage.kt)
    val at = facts.stage(now)
    val before = at == FlightStage.BEFORE || at == FlightStage.BOARDING
    val landed = at == FlightStage.LANDED
    // by the clock alone: no landed time and no belt are claimed
    val assumed = facts.assumed(now)
    val left = facts.left(now)
    val diverted = at == FlightStage.DIVERTED
    val cancelled = b.optBoolean("cancelled", false)
    val delay = b.optInt("delayMinutes", 0)
    val late = if (isFlight(b)) FlightFacts.lateNow(at, delay, s(b, "arriveTime"), s(b, "arriveWas"), s(b, "departWas")) else delay
    // N254: before take-off with nothing from live data yet: "Scheduled", in no flight colour (Oliver: no guesses ever)
    val planMode = s(b, "mode")
    // (a boat, train or car has no live data at all, so it never claims "On time")
    val scheduled = (at == FlightStage.BEFORE || at == FlightStage.DUE || (assumed && !facts.wasUp)) && !cancelled && maxOf(delay, late) < 5 && !(b.optBoolean("liveKnown", false) && (planMode == null || planMode == "flight"))
    val color = when {
      cancelled || diverted || late >= 45 -> BAD
      late >= 15 -> LATE
      scheduled -> PLAIN
      else -> ON_TIME
    }
    val toCity = s(b, "toCity") ?: s(b, "toCode") ?: ""
    // nil for a flight; seaplane, boat, train or transfer
    val mode = s(b, "mode")
    val flight = mode == null || mode == "flight"
    val gate = s(b, "gate")
    val belt = s(b, "baggage")?.takeIf { !assumed }
    val land = landClock(b)
    val newPlace = jstr(b, "divertedCity") ?: jstr(b, "divertedTo")
    val status = when (at) {
      // the big word says it: this says what to do
      FlightStage.CANCELLED, FlightStage.DIVERTED -> if (small) "See the airline app" else "Check the airline app"
      FlightStage.BEFORE -> if (delay >= 5) "Delayed ${delay}m" else if (scheduled) "Scheduled" else "On time"
      FlightStage.BOARDING -> if (!flight) (if (mode == "train") "Leaving soon" else "Boarding soon") else if (gate != null) "Boarding · Gate $gate" else "Boarding soon"
      FlightStage.WAITING -> if (small) "to take off" else if (delay >= 5) "Delayed ${delay}m" else "On the ground"
      // never the big word's own time again
      FlightStage.DUE -> if (land != null) (if (left != null && redrawsHeld(context)) "No news yet" else if (small) left?.let { "${TimeLeft.words(it)} left" } else null) ?: "Due to land $land" else "Due out ${s(b, "departTime") ?: ""}".trim()
      FlightStage.LANDING_NOW -> "In the air"
      FlightStage.AIR -> if (unknown && s(b, "departTime") != null) "Left ${s(b, "departTime")}" else when (mode) { "boat" -> "At sea"; "train", "transfer" -> "On the way"; else -> "In the air" }
      // the big word says Landed and the belt has its own place: this says how on time, when live data knows
      // a boat or a train: the big word has said "Arrived" already (it stood there twice, 2 Jan 2027)
      else -> if (!flight) "" else if (assumed) (if (small) "in $toCity" else "Welcome") else if (small) listOfNotNull(belt?.let { "Belt $it" }, s(b, "arriveTerminal")?.let { terminal(it) }).joinToString(" · ").ifEmpty { land?.let { "at $it" } ?: toCity }
        else FlightFacts.howLanded(b.optBoolean("liveKnown", false) && !b.optBoolean("fromLeg", false), late, facts.landedAt, facts.arrive)
    }
    // under the big word on a small board it reads on from it, with no dot
    val readsOn = small && (at == FlightStage.WAITING || (landed && flight))
    val statusText = android.text.SpannableString(if (readsOn) status else "● ${if (b.optBoolean("demo", false)) "Demo · " else ""}$status").apply {
      if (!readsOn) setSpan(android.text.style.ForegroundColorSpan(color), 0, 1, 0)
    }

    applyBackdrop(views, context, s(b, "imageKey"), regionArtFor(context, s(b, "regionKey"), R.drawable.widget_neutral))
    val airline = plate(context, s(b, "airlineLogoKey"), if (small) 15f else 17f, if (small) (if (widthDp < 150) 46f else 60f) else 80f)
    if (airline != null) views.setImageViewBitmap(R.id.fb_airline, airline)
    views.setViewVisibility(R.id.fb_airline, if (airline != null) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.fb_code, s(b, "flightCode") ?: "Flight")
    views.setTextViewText(R.id.fb_status, statusText)
    // a short small board keeps the flight, the plane and the countdown whole, and drops the lines there is no room for
    val heightDp = widgetHeightDp(options)
    if (small) { val d = context.resources.displayMetrics.density; val v = ((if (heightDp < 125) 6 else 11) * d).toInt(); views.setViewPadding(R.id.fb_pad, (13 * d).toInt(), v, (13 * d).toInt(), v) }
    if (small && flight && at == FlightStage.AIR) com.stayodds.widgetbridge.PlaneHeard.read(b.optJSONObject("plane"), now)?.line(((widthDp - 26) / 6.4f).toInt())?.let { views.setTextViewText(R.id.fb_status, it) }
    views.setViewVisibility(R.id.fb_status, if (status.isNullOrEmpty() && !b.optBoolean("demo", false)) View.GONE else if (!small || heightDp >= 160) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.fb_from, s(b, "fromCode") ?: "")
    views.setTextViewText(R.id.fb_to, (if (diverted) s(b, "divertedTo") else null) ?: s(b, "toCode") ?: "")

    // the hotel this journey takes you to: its brand logo on a plate (its name when there is none) and its StayOdds %.
    // Wide: at the end of the facts, as on the iPhone; up beside the status when that row says where the plane is, or
    // when the widget is too low to have it. It never squeezes the status: the logo goes first.
    val medium = !small && widthDp < 320
    val pct = if (b.has("stayOdds") && !b.isNull("stayOdds")) "${b.optInt("stayOdds")}%" else null
    val planeNow = if (flight && at == FlightStage.AIR) com.stayodds.widgetbridge.PlaneHeard.read(b.optJSONObject("plane"), now) else null
    val hotelBelow = !small && planeNow == null && heightDp >= 150
    val plateW = if (small) 74f else 84f
    val statusWide = wide(context, statusText.toString(), 13f)
    val topLeft = widthDp - 32 - (if (airline != null) airline.width / context.resources.displayMetrics.density + 7 else 0f) - wide(context, s(b, "flightCode") ?: "Flight", 16f, true) - 8 - statusWide - 8
    var hotel = if (small && heightDp < 150) null else plate(context, s(b, "hotelLogoKey"), if (small) 15f else 16f, plateW)
    if (!small && !hotelBelow && hotel != null && hotel.width / context.resources.displayMetrics.density + 12 + wide(context, pct ?: "", 16f, true) > topLeft) hotel = null
    val hotelWords = android.text.SpannableStringBuilder().apply {
      val name = s(b, "hotelName")
      val roomFor = if (small) widthDp - 30 - (if (pct != null) wide(context, "  $pct", 15f, true) else 0f) else (widthDp - 32) * 0.5f
      val short = if (name != null && wide(context, name, 13.5f, true) > roomFor) FitWords.briefer(name) ?: name else name
      if (hotel == null && short != null && (hotelBelow || (small && heightDp >= 150 && wide(context, short, 13.5f, true) <= roomFor))) {
        append(short); setSpan(android.text.style.ForegroundColorSpan(0xFFFFFFFF.toInt()), 0, length, 0); setSpan(android.text.style.RelativeSizeSpan(0.85f), 0, length, 0)
        if (pct != null) append("  ")
      }
      if (pct != null) append(pct)
    }
    for ((logo, words, here) in listOf(Triple(R.id.fb_hotel_logo, R.id.fb_pct, !hotelBelow), Triple(R.id.fb_hotel_logo2, R.id.fb_pct2, hotelBelow))) {
      if (small && logo == R.id.fb_hotel_logo2) continue
      val on = here && !(small && heightDp < 150)
      if (on && hotel != null) views.setImageViewBitmap(logo, hotel)
      views.setViewVisibility(logo, if (on && hotel != null) View.VISIBLE else View.GONE)
      views.setTextViewText(words, hotelWords)
      views.setViewVisibility(words, if (on && hotelWords.isNotEmpty()) View.VISIBLE else View.GONE)
    }
    val hotelWide = if (!hotelBelow) 0f else (if (hotel != null) hotel.width / context.resources.displayMetrics.density + 14 else 6f) + wide(context, hotelWords.toString(), 16f, true)

    // the big words: the time left ("2 hr 5 min", never ticking, never below zero), "In 3 days" before, what happened after
    if (ticks) {
      views.setChronometer(R.id.fb_hero_timer, android.os.SystemClock.elapsedRealtime() + ((if (now >= dep) arr else dep) - now), null, true)
      views.setChronometerCountDown(R.id.fb_hero_timer, true)
      views.setTextColor(R.id.fb_hero_timer, color)
    }
    views.setViewVisibility(R.id.fb_hero_timer, if (ticks) View.VISIBLE else View.GONE)
    views.setViewVisibility(R.id.fb_hero, if (ticks) View.GONE else View.VISIBLE)
    val clock = flight && left != null && redrawsHeld(context) && (if (now < dep) s(b, "departTime") else land) != null
    // calendar days, in the iPhone board's words: "Tomorrow", "In 3 days"
    val days = if (dep - now < 24 * 60 * MIN) 0 else dayOf(dep) - dayOf(now)
    val heroText = when {
      at == FlightStage.CANCELLED -> "Cancelled"
      diverted -> "Diverted"
      landed -> if (flight) "Landed" else "Arrived"
      at == FlightStage.WAITING -> "Waiting"
      at == FlightStage.LANDING_NOW -> "Landing now"
      // nobody knows if it has left: a small board has no other line to say so
      at == FlightStage.DUE && land != null && (small || left == null || clock) -> "Due $land"
      at == FlightStage.DUE && left == null -> s(b, "departTime")?.let { "Due out" } ?: "On its way"
      at == FlightStage.AIR && left == null -> if (flight) "In the air" else if (mode == "boat") "At sea" else "On the way"
      days == 1 -> "Tomorrow"
      days > 1 -> "In ${farWords(days)}"
      clock -> if (now < dep) "Leaves ${s(b, "departTime")}" else "Lands $land"
      else -> TimeLeft.words(left ?: MIN)
    }
    views.setTextViewText(R.id.fb_hero, heroText)
    views.setTextColor(R.id.fb_hero, if (cancelled || diverted || ((landed || at == FlightStage.LANDING_NOW) && flight) || (left != null && days == 0)) color else 0xFFFFFFFF.toInt())
    val fromName = s(b, "fromCode") ?: ""
    val toName = s(b, "toCode") ?: ""
    // a boat or a car goes between places, not airports: "KOH SAMUI" to "KOH PHANGAN" ran into each other
    val places = fromName.length > 4 || toName.length > 4
    var codeWide = 0f
    var fromShown = true
    if (places) {
      val two = listOf(twoLines(fromName), twoLines(toName))
      val row = widthDp - (if (small) 26 else 32).toFloat()
      val room = if (small) (row - 10) / 2 else (row - wide(context, if (ticks) "0:00:00" else heroText, 17f) - 20) / 2
      val sp = sizeFor(context, listOf(fromName, toName), room, if (small) 17f else 22f, 15f)?.let { it to listOf(fromName, toName) }
        ?: sizeFor(context, two, room, if (small) 16f else 20f, 12f)?.let { it to two }
      // too narrow for both: where it is going
      val goal = "→ $toName"
      val rest = if (small) row else row - wide(context, if (ticks) "0:00:00" else heroText, 17f) - 16
      val alone = if (sp == null) (sizeFor(context, listOf(goal), rest, 17f, 13f)?.let { it to goal } ?: twoLines(goal).let { (sizeFor(context, listOf(it), rest, 16f, 11f) ?: 11f) to it }) else null
      // its own departure time says nothing with no place over it
      if (!small) views.setViewVisibility(R.id.fb_dep_time, if (sp != null) View.VISIBLE else View.GONE)
      views.setTextViewText(R.id.fb_from, sp?.second?.get(0) ?: "")
      views.setTextViewText(R.id.fb_to, sp?.second?.get(1) ?: alone!!.second)
      views.setViewVisibility(R.id.fb_from, if (sp != null) View.VISIBLE else View.GONE)
      views.setInt(R.id.fb_to, "setGravity", if (sp != null) android.view.Gravity.END else android.view.Gravity.START)
      fromShown = sp != null
      val size = sp?.first ?: alone!!.first
      for (v in listOf(R.id.fb_from, R.id.fb_to)) views.setTextViewTextSize(v, TypedValue.COMPLEX_UNIT_SP, size)
      codeWide = (sp?.second ?: listOf(alone!!.second)).flatMap { it.split("\n") }.maxOf { wide(context, it, size, true) }
    }
    if (small) {
      val len = if (ticks) 8 else heroText.length
      val heroSp = ((widthDp - 28) / (len * 0.6f)).coerceIn(14f, if (heightDp < 125) 16f else 20f)
      views.setTextViewTextSize(R.id.fb_hero, TypedValue.COMPLEX_UNIT_SP, heroSp)
      if (ticks) views.setTextViewTextSize(R.id.fb_hero_timer, TypedValue.COMPLEX_UNIT_SP, heroSp)
    } else {
      // N210 (Oliver 22 Dec): the big countdown sits between the two airport codes; size the codes and the countdown to
      // the width so "In 24 days" never runs into LHR or BKK
      val codeSp = if (medium) 24f else 30f
      val avail = if (places) widthDp - 32 - (if (fromShown) 2 else 1) * codeWide - 14 else widthDp - 32 - 2 * codeSp * 2.05f - 14
      val len = if (ticks) 8 else heroText.length
      val heroSp = (avail / (len * 0.6f)).coerceIn(14f, if (medium) 22f else 28f)
      if (!places) {
        views.setTextViewTextSize(R.id.fb_from, TypedValue.COMPLEX_UNIT_SP, codeSp)
        views.setTextViewTextSize(R.id.fb_to, TypedValue.COMPLEX_UNIT_SP, codeSp)
      }
      views.setTextViewTextSize(R.id.fb_hero, TypedValue.COMPLEX_UNIT_SP, heroSp)
      if (ticks) views.setTextViewTextSize(R.id.fb_hero_timer, TypedValue.COMPLEX_UNIT_SP, heroSp)
      if (medium) {
        views.setTextViewTextSize(R.id.fb_dep_time, TypedValue.COMPLEX_UNIT_SP, 14f)
        views.setTextViewTextSize(R.id.fb_arr_time, TypedValue.COMPLEX_UNIT_SP, 14f)
        views.setTextViewTextSize(R.id.fb_code, TypedValue.COMPLEX_UNIT_SP, 15f)
      }
    }

    // a plane that has not left has not moved
    val progress = if (before || cancelled || at == FlightStage.WAITING) 0f else if (unknown) 0.5f else if (arr > dep) ((now - dep).toFloat() / (arr - dep)).coerceIn(0f, 1f) else 0f
    val trackBmp = track(context, maxOf(80, widthDp - if (small) 26 else 32), if (small) 24 else 26, progress, landed, if (scheduled) PLAIN_TRACK else color, mode)
    if (trackBmp != null) views.setImageViewBitmap(R.id.fb_track, trackBmp)
    views.setViewVisibility(R.id.fb_track, View.VISIBLE)

    if (!small) {
      val was = s(b, "departWas")
      val depTime = s(b, "departTime") ?: if (flight) "" else "--:--"
      views.setTextViewText(
        R.id.fb_dep_time,
        if (was != null) android.text.SpannableString("$was $depTime").apply {
          setSpan(android.text.style.StrikethroughSpan(), 0, was.length, 0)
          setSpan(android.text.style.ForegroundColorSpan(SUB), 0, was.length, 0)
          setSpan(android.text.style.RelativeSizeSpan(0.75f), 0, was.length, 0)
        } else depTime
      )
      views.setTextColor(R.id.fb_dep_time, color)
      views.setTextViewText(R.id.fb_arr_time, (if (diverted) null else s(b, "arriveTime")) ?: " ")
      views.setTextColor(R.id.fb_arr_time, color)
      // the landing on home's clock too, worked out from the landing itself so a new time moves it
      val atHome = s(b, "homeTz")?.takeIf { !unknown && !cancelled && !diverted }?.let { z ->
        val f = java.text.SimpleDateFormat("HH:mm", java.util.Locale.UK).apply { timeZone = java.util.TimeZone.getTimeZone(z) }
        " · ${f.format(java.util.Date(arr))} ${s(b, "homeName") ?: "home"}"
      } ?: ""
      views.setTextViewText(R.id.fb_caption, when (at) {
        // N250: with the terminal it lands at, as the row below says where the plane is
        FlightStage.AIR, FlightStage.LANDING_NOW -> "to $toCity" + (if (flight && planeNow != null) s(b, "arriveTerminal")?.let { " " + terminal(it) } ?: "" else "") + atHome
        FlightStage.DUE -> if (land == null) s(b, "departTime") ?: "to $toCity" else "to $toCity$atHome"
        FlightStage.WAITING -> "to take off"
        FlightStage.LANDED -> "in $toCity$atHome"
        FlightStage.DIVERTED -> if (newPlace != null) "to $newPlace" else "was going to $toCity"
        FlightStage.CANCELLED -> "to $toCity"
        else -> if (days >= 1) java.text.SimpleDateFormat("EEE d MMM", java.util.Locale.UK).format(java.util.Date(dep)) else if (clock) "to $toCity" else if (flight) "to take-off" else "to departure"
      })
      // the facts for the stage, labels small and grey, values big and white (the belt in the brand colour)
      val rows = mutableListOf<Pair<String, String>>()
      // a boat, train or car has no gate or belt: its seat when booked, then the hotel it takes you to
      if (!flight) {
        s(b, "seat")?.let { rows.add("SEAT" to it) }
      } else when (at) {
        FlightStage.BEFORE, FlightStage.BOARDING, FlightStage.WAITING -> {
          s(b, "terminal")?.let { rows.add("TERMINAL" to it.removePrefix("Terminal ")) }
          gate?.let { rows.add("GATE" to it) }
          s(b, "seat")?.let { rows.add("SEAT" to it) }
        }
        FlightStage.AIR, FlightStage.DUE, FlightStage.LANDING_NOW -> {
          s(b, "seat")?.let { rows.add("SEAT" to it) }
          // the landing time and the time left are above already
          s(b, "arriveTerminal")?.let { rows.add("ARRIVES" to it.replace("Terminal ", "T")) }
        }
        FlightStage.CANCELLED, FlightStage.DIVERTED -> Unit
        else -> {
          belt?.let { rows.add("BELT" to it) }
          s(b, "arriveTerminal")?.let { rows.add("TERMINAL" to it.removePrefix("Terminal ").let { t -> if (t.length in 2..3 && t[0] == 'T') t.drop(1) else t }) }
        }
      }
      // N250: in the air, where the plane is, how high and how fast. The landing time and the time left are above already
      val heard = if (flight && at == FlightStage.AIR) planeNow?.line(((widthDp - 32) / 7.4f).toInt()) else null
      if (heard != null) rows.clear()
      // beside the hotel there is room for so much: the first fact goes before any is cut
      while (rows.size > 1 && rows.sumOf { (k, v) -> (wide(context, "$k ", 11.2f) + wide(context, v, 14f)).toDouble() } + (rows.size - 1) * 18 > widthDp - 32 - hotelWide - 8) rows.removeAt(0)
      fun fact(f: Pair<String, String>): CharSequence {
        val sb = android.text.SpannableStringBuilder(f.first).append(" ")
        sb.setSpan(android.text.style.ForegroundColorSpan(SUB), 0, sb.length, 0)
        sb.setSpan(android.text.style.RelativeSizeSpan(0.8f), 0, sb.length, 0)
        val vs = sb.length
        sb.append(f.second)
        if (f.first == "BELT" && belt != null) sb.setSpan(android.text.style.ForegroundColorSpan(APRICOT), vs, sb.length, 0)
        return sb
      }
      // two or three facts run from edge to edge, the last under where it lands or beside the hotel (N347, Oliver 31 Dec 2026)
      val spread = rows.size in 2..3
      views.setViewVisibility(R.id.fb_facts, if (spread) View.GONE else View.VISIBLE)
      views.setViewVisibility(R.id.fb_facts_row, if (spread) View.VISIBLE else View.GONE)
      if (spread) {
        val three = rows.size == 3
        views.setTextViewText(R.id.fb_fact1, fact(rows[0]))
        views.setTextViewText(R.id.fb_fact2, if (three) fact(rows[1]) else "")
        views.setTextViewText(R.id.fb_fact3, fact(rows.last()))
        views.setViewVisibility(R.id.fb_fact2, if (three) View.VISIBLE else View.GONE)
        views.setViewVisibility(R.id.fb_gap2, if (three) View.VISIBLE else View.GONE)
        views.setViewVisibility(R.id.fb_gap3, if (hotelBelow && (hotel != null || hotelWords.isNotEmpty())) View.VISIBLE else View.GONE)
      }
      val sb = android.text.SpannableStringBuilder(heard ?: "")
      rows.forEachIndexed { i, f -> if (i > 0) sb.append("     "); sb.append(fact(f)) }
      views.setTextViewText(R.id.fb_facts, sb)
    }

    views.setOnClickPendingIntent(R.id.fb_root, deepLinkPendingIntent(context, s(b, "deepLink") ?: "stayodds://my-trips", 107))
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
  }
}


/** 1.4.2 Trip weather: the stop you're at today (else the next one), its hotel, today's weather and the days to come */
class TripWeatherWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it) }
  }

  // N149 (Oliver 14 Dec): forget this widget's choice when it is removed
  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    clearWidgetChoices(context, appWidgetIds)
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
    val widthDp = widgetWidthDp(options)
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_weather)
    val wx = scopedSnapshot(context, id)?.optJSONObject("tripWeather") // N149 (Oliver 14 Dec): this widget's trip
    val stops = jsonList(wx?.optJSONArray("stops"))
    val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
    val stop = stops.firstOrNull { it.optString("checkIn") <= today && it.optString("checkOut") > today }
      ?: stops.firstOrNull { it.optString("checkIn") > today } ?: stops.lastOrNull()
    views.setOnClickPendingIntent(R.id.wx_root, deepLinkPendingIntent(context, "stayodds://trip-weather", 141))
    if (wx == null || stop == null) {
      applyBackdrop(views, context, null, regionArtFor(context, "seychelles", R.drawable.widget_neutral))
      views.setTextViewText(R.id.wx_place, "Trip weather")
      views.setTextViewText(R.id.wx_hotel, "Add a hotel with dates to a trip")
      views.setTextViewText(R.id.wx_temp, "")
      views.setTextViewText(R.id.wx_icon, "⛅")
      views.setTextViewText(R.id.wx_words, "")
      views.setTextViewText(R.id.wx_hilo, "Open StayOdds to plan one")
      views.setViewVisibility(R.id.wx_logo, View.GONE)
      views.setViewVisibility(R.id.wx_strip, View.GONE)
      manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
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
    // the days beside it start with today's high and low: said once (the sea stays)
    if (showStrip) {
      if (stop.has("sea")) views.setTextViewText(R.id.wx_hilo, "Sea ${temp(stop.optDouble("sea"))}") else views.setViewVisibility(R.id.wx_hilo, View.GONE)
    } else views.setViewVisibility(R.id.wx_hilo, View.VISIBLE)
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
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
  }
}

private const val APRICOT_TEXT = 0xFFFF8C5A.toInt()
private const val AMBER_TEXT = 0xFFFFC45C.toInt()
private const val GREEN_TEXT = 0xFF34C76F.toInt()
private const val WHITE_TEXT = 0xFFFFFFFF.toInt()

/** 1.4.2 Top pick: your highest-scoring saved hotel on its own photo with its logo and StayOdds %; wide adds the runners-up */
class TopPickWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it, manager.getAppWidgetOptions(it)) }
  }

  // N149 (Oliver 14 Dec): forget this widget's choice when it is removed
  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    clearWidgetChoices(context, appWidgetIds)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id, newOptions)
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
    val widthDp = widgetWidthDp(options)
    val heightDp = widgetHeightDp(options)
    // tall: the next hotels under the best one, across the whole width, as on iPhone
    val tall = heightDp >= 260 && widthDp in 250..599
    val views = RemoteViews(context.packageName, if (tall) R.layout.stayodds_widget_top_pick_tall else R.layout.stayodds_widget_top_pick)
    val list = jsonList(scopedSnapshot(context, id)?.optJSONArray("shortlist")) // N149 (Oliver 14 Dec): this widget's hotels
    // the best score first (as the iPhone TopPick), ties keep the shortlist order
    val ranked = list.sortedByDescending { if (it.isNull("stayOdds")) -1 else it.optInt("stayOdds", -1) }
    val h = ranked.firstOrNull()
    views.removeAllViews(R.id.tp_rows)
    if (h == null) {
      applyBackdrop(views, context, null, R.drawable.widget_neutral)
      views.setViewVisibility(R.id.tp_logo, View.GONE)
      views.setTextViewText(R.id.tp_score, "★")
      views.setTextViewText(R.id.tp_name, "Your top pick")
      views.setTextViewText(R.id.tp_detail, "Save a hotel in StayOdds and the best one shows here")
      views.setViewVisibility(R.id.tp_detail, View.VISIBLE)
      views.setViewVisibility(R.id.tp_more, View.GONE)
      views.setOnClickPendingIntent(R.id.tp_root, deepLinkPendingIntent(context, "stayodds://explore", 161))
      manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
      return
    }
    applyBackdrop(views, context, jstr(h, "imageKey"), regionArtFor(context, jstr(h, "regionKey"), R.drawable.widget_neutral))
    applyLogo(views, R.id.tp_logo, context, jstr(h, "logoKey"), 16f, 76f)
    // N210 (Oliver 22 Dec): on a 2-column widget the logo leaves "T…" of TOP PICK, so the logo speaks for itself
    views.setViewVisibility(R.id.tp_eyebrow, if (widthDp < 220) View.INVISIBLE else View.VISIBLE)
    val big = heightDp >= 200
    views.setTextViewText(R.id.tp_score, pctText(h))
    views.setTextViewTextSize(R.id.tp_score, TypedValue.COMPLEX_UNIT_SP, if (big) 52f else 40f)
    views.setTextViewText(R.id.tp_name, h.optString("name"))
    views.setTextViewTextSize(R.id.tp_name, TypedValue.COMPLEX_UNIT_SP, if (big) 19f else 16f)
    // one reason line, as the pinned hotel widget: your stay, else an award, else the critics' score
    val reason = jstr(h, "ourStay")?.let { "★\u00a0We stayed · $it" }
      ?: jstr(h, "awardLabel")?.let { "🏅 $it" }
      ?: if (!h.isNull("criticScore") && h.has("criticScore")) "Critics ${h.optInt("criticScore")}%" else null
    val detail = listOfNotNull(jstr(h, "country"), if (widthDp >= 180 || big) reason else null).joinToString(" · ")
    views.setTextViewText(R.id.tp_detail, detail)
    views.setViewVisibility(R.id.tp_detail, if (detail.isNotEmpty()) View.VISIBLE else View.GONE)

    // wide: the next saved hotels as rows beside the winner
    val others = ranked.drop(1)
    val rowsFit = maxOf(0, minOf(others.size, (heightDp - 28 - 18 - if (tall) 130 else 0) / (if (tall) 48 else 44), 4))
    val showMore = widthDp >= 250 && rowsFit > 0
    views.setViewVisibility(R.id.tp_more, if (showMore) View.VISIBLE else View.GONE)
    if (showMore) {
      for (i in 0 until rowsFit) {
        val o = others[i]
        val row = RemoteViews(context.packageName, R.layout.stayodds_widget_row)
        row.setTextViewText(R.id.row_pct, pctText(o))
        row.setTextViewText(R.id.row_name, o.optString("name"))
        row.setTextViewTextSize(R.id.row_name, TypedValue.COMPLEX_UNIT_SP, 13f)
        if (widthDp < 300) row.setInt(R.id.row_pct, "setMinWidth", 0)
        row.setTextViewTextSize(R.id.row_pct, TypedValue.COMPLEX_UNIT_SP, 14f)
        // half a small widget is too narrow for a long name and its logo: none there rather than on some rows only
        val plate = if (tall || widthDp >= 520) logoPlateFor(context, jstr(o, "logoKey"), 14f, 62f) else null
        if (plate != null) {
          row.setImageViewBitmap(R.id.row_logo, plate)
          row.setViewVisibility(R.id.row_logo_plate, View.VISIBLE)
        } else {
          row.setViewVisibility(R.id.row_logo_plate, View.GONE)
        }
        jstr(o, "deepLink")?.let { row.setOnClickPendingIntent(R.id.row_root, deepLinkPendingIntent(context, it, 16100 + id * 8 + i)) }
        addFitRow(views, R.id.tp_rows, row)
      }
    }
    val link = jstr(h, "deepLink") ?: "stayodds://hotel/${h.optString("id")}"
    views.setOnClickPendingIntent(R.id.tp_root, deepLinkPendingIntent(context, link, 16000 + id))
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
  }
}

/**
 * 1.4.2 Next leg: the next flight, seaplane, boat, train or transfer (the iPhone NextLegWidget, same "next" rule):
 * what and when, the route, the departure time, a countdown that ticks by itself, and in the air a lands-in timer and a
 * bar. An alarm redraws it at take-off, landing and when the next leg takes over.
 */
class NextLegWidgetProvider : AppWidgetProvider() {
  companion object {
    private const val MIN = 60_000L
    private const val DAY = 24 * 60 * MIN
  }

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it) }
    scheduleNext(context, ids)
  }

  // N149 (Oliver 14 Dec): forget this widget's choice when it is removed
  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    clearWidgetChoices(context, appWidgetIds)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id)
  }

  override fun onDisabled(context: Context) { redrawAt(context, NextLegWidgetProvider::class.java, 7441, intArrayOf(), null); redrawAfterSaver(context, NextLegWidgetProvider::class.java, 7442, intArrayOf(), false) }

  private fun scheduleNext(context: Context, ids: IntArray) {
    val now = System.currentTimeMillis()
    // N149 (Oliver 14 Dec): each widget may follow a different trip; wake for the soonest of their legs
    val held = redrawsHeld(context)
    val next = ids.toList().mapNotNull { nextFlightTurn(scopedSnapshot(context, it), now, held, held && com.stayodds.widgetbridge.flightCardOn(context)) }.minOrNull()
    redrawAt(context, NextLegWidgetProvider::class.java, 7441, ids, next)
    redrawAfterSaver(context, NextLegWidgetProvider::class.java, 7442, ids, held && next != null)
  }

  private fun boardLeads(snap: JSONObject?, leg: JSONObject?, now: Long): Boolean {
    val b = boardOf(snap, now) ?: return false
    val dep = leg?.let { jlong(it, "departureEpochMs") }
    return !(leg != null && jstr(leg, "departTime") == null && dep != null && dep < b.optDouble("departEpochMs", 0.0).toLong())
  }

  /** the flight colour for the time left on the day, and for bad news */
  private fun cancelledOrOnTheDay(at: FlightStage, left: Long?): Boolean = at == FlightStage.CANCELLED || at == FlightStage.DIVERTED || at == FlightStage.LANDED || at == FlightStage.LANDING_NOW || (left != null && left < DAY)

  private fun modeEmoji(mode: String?): String = when (mode) {
    "seaplane" -> "🛩"
    "boat" -> "⛴"
    "train" -> "🚆"
    "transfer" -> "🚗"
    else -> "✈"
  }

  private fun modeLabel(mode: String?): String = when (mode) {
    "seaplane" -> "Seaplane"
    "boat" -> "Boat"
    "train" -> "Train"
    "transfer" -> "Transfer"
    else -> "Flight"
  }

  /** "Lands 16:00 +1d Bangkok · 09:00 +1d UK" (the iPhone landingLine) */
  private fun landingLine(leg: JSONObject): String? {
    val local = jstr(leg, "arriveLocal") ?: return null
    var s = "${arrivesWord(leg)} $local"
    jstr(leg, "arrivePlace")?.let { s += " $it" }
    val home = jstr(leg, "arriveHome")
    val name = jstr(leg, "homeName")
    if (home != null && name != null && home != local) s += " · $home $name"
    return s
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int) {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = widgetWidthDp(options)
    val heightDp = widgetHeightDp(options)
    val small = widthDp < 230
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_next_leg)
    val snap = scopedSnapshot(context, id) // N149 (Oliver 14 Dec): this widget's trip
    val now = System.currentTimeMillis()
    val leg = nextLegOf(snap, now)
    // N266 (Oliver 28 Dec: "exactly the same information"): whatever the journey, this widget is the Flight board, with the
    // plane, boat, train or car on the line. The layout below is left for a journey with no time of its own yet.
    if (boardLeads(snap, leg, now)) {
      FlightBoardWidgetProvider().render(context, manager, id)
      return
    }
    val trip = snap?.optJSONObject("upcomingTrip")
    applyBackdrop(views, context, jstr(trip, "imageKey"), regionArtFor(context, jstr(trip, "regionKey") ?: "iceland", R.drawable.widget_neutral))
    views.setOnClickPendingIntent(R.id.nl_root, deepLinkPendingIntent(context, "stayodds://trips", 151))
    views.setViewVisibility(R.id.nl_timer, View.GONE)
    views.setViewVisibility(R.id.nl_progress, View.GONE)
    views.setViewVisibility(R.id.nl_track, View.GONE)

    if (leg == null) {
      views.setTextViewText(R.id.nl_eyebrow, "✈ NEXT FLIGHT OR TRANSFER")
      views.setViewVisibility(R.id.nl_airline, View.GONE)
      views.setTextViewText(R.id.nl_route, if (widthDp < 140) "No flight yet" else "Nothing booked yet") // the long line was cut at 110 dp
      views.setTextViewTextSize(R.id.nl_route, TypedValue.COMPLEX_UNIT_SP, if (small) 16f else 20f)
      views.setTextViewText(R.id.nl_landing, "Add a flight, boat or transfer to your trip and it shows here")
      views.setViewVisibility(R.id.nl_landing, View.VISIBLE)
      views.setViewVisibility(R.id.nl_dep_box, View.GONE)
      views.setViewVisibility(R.id.nl_time_small, View.GONE)
      views.setTextViewText(R.id.nl_facts, "")
      views.setViewVisibility(R.id.nl_when, View.GONE)
      manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
      return
    }

    val mode = jstr(leg, "mode")
    val dep = jlong(leg, "departureEpochMs")
    val arr = jlong(leg, "arrivalEpochMs")
    val known = FlightFacts.ofLeg(leg)
    val at = known?.stage(now) ?: FlightStage.BEFORE
    val before = at == FlightStage.BEFORE || at == FlightStage.BOARDING
    // a boat, train or car keeps the words and the ticking countdown it had
    val other = !isFlight(leg); val gone = other && arr == null && at == FlightStage.AIR
    val code = jstr(leg, "flightCode")?.takeIf { it != modeLabel(mode) } ?: modeLabel(mode)
    // the flight colour for the times, countdown and route line: green on time, amber 15+ min late, red 45+, from the
    // live board when it is this flight (Oliver 20 Dec: "those colors should be used with the times, not just white")
    val board = snap?.optJSONObject("flightBoard")?.takeIf { jstr(it, "flightCode")?.replace(" ", "") == jstr(leg, "flightCode")?.replace(" ", "") }
    val delay = board?.optInt("delayMinutes", 0)?.let { if (other) it else FlightFacts.lateNow(at, it, jstr(board, "arriveTime"), jstr(board, "arriveWas"), jstr(board, "departWas")) } ?: 0
    val tint = when {
      at == FlightStage.CANCELLED || at == FlightStage.DIVERTED || board?.optBoolean("cancelled", false) == true || delay >= 45 -> 0xFFFF5147.toInt()
      delay >= 15 -> 0xFFFFA31A.toInt()
      else -> 0xFF34C76F.toInt()
    }
    views.setTextColor(R.id.nl_timer, tint)
    views.setTextColor(R.id.nl_dep_time, tint)
    views.setTextColor(R.id.nl_time_small, tint)
    val tag = if (gone) jstr(leg, "dateLabel") else when (at) {
      // N250: the seat stays up here when the bottom row says where the plane is
      FlightStage.AIR, FlightStage.LANDING_NOW -> if (mode == null || mode == "flight" || mode == "seaplane") "In the air" + (if (!small && leg.optJSONObject("plane") != null) jstr(leg, "seat")?.let { " · Seat $it" } ?: "" else "") else "On the way"
      FlightStage.LANDED -> "Arrived"
      else -> jstr(leg, "dateLabel")
    }
    views.setTextViewText(R.id.nl_eyebrow, "${modeEmoji(mode)} ${listOfNotNull(code, tag).joinToString(" · ").uppercase()}")
    applyLogo(views, R.id.nl_airline, context, jstr(leg, "airlineLogoKey"), if (small) 14f else 16f, if (small) 60f else 80f)

    val from = jstr(leg, "fromCode")
    val to = jstr(leg, "toCode")
    val route = jstr(leg, "route") ?: listOfNotNull(from, to).joinToString(" → ")
    views.setTextViewText(R.id.nl_route, route)
    views.setTextViewTextSize(R.id.nl_route, TypedValue.COMPLEX_UNIT_SP, if (small) 17f else if (heightDp >= 200) 26f else 22f)
    val landing = landingLine(leg)
    val showLanding = landing != null && (!small || heightDp >= 170)
    val localLand = jstr(leg, "arriveLocal")
    views.setTextViewText(R.id.nl_landing, if (landing != null && localLand != null && landing.indexOf(localLand) >= 0) android.text.SpannableString(landing).apply {
      val i = landing.indexOf(localLand)
      setSpan(android.text.style.ForegroundColorSpan(tint), i, i + localLand.length, 0)
      setSpan(android.text.style.StyleSpan(android.graphics.Typeface.BOLD), i, i + localLand.length, 0)
    } else landing ?: "")
    views.setViewVisibility(R.id.nl_landing, if (showLanding) View.VISIBLE else View.GONE)

    val departTime = jstr(leg, "departTime")
    views.setViewVisibility(R.id.nl_dep_box, if (!small && departTime != null && before) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.nl_dep_time, departTime ?: "")
    views.setViewVisibility(R.id.nl_time_small, if (small && departTime != null && before) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.nl_time_small, departTime ?: "")

    val heard = if (at == FlightStage.AIR) com.stayodds.widgetbridge.PlaneHeard.read(leg.optJSONObject("plane"), now) else null
    val facts = if (small) heard?.takeIf { heightDp >= 170 }?.line(((widthDp - 28) / 6.6f).toInt()) ?: "" else heard?.line(((widthDp - 28) / 7f).toInt()) ?: listOfNotNull(
      jstr(leg, "seat")?.let { "Seat $it" },
      jstr(leg, "terminal")?.let { "T" + it.removePrefix("Terminal ").removePrefix("T") },
      jstr(leg, "duration"),
    ).joinToString("   ")
    views.setTextViewText(R.id.nl_facts, facts)

    // the time left in words, and a bar in the air; what happened after
    val left = known?.left(now)
    val clock = !other && left != null && left < DAY && redrawsHeld(context)
    var whenText: String? = when (at) {
      FlightStage.BEFORE, FlightStage.BOARDING -> left?.let { l -> (l / DAY).toInt().let { days -> "In " + if (days >= 1) (if (days == 1) "1 day" else farWords(days)) else TimeLeft.words(l) } }?.let { w -> jstr(leg, "departTime")?.takeIf { clock }?.let { "Leaves $it" } ?: w }
      FlightStage.WAITING -> "Waiting to take off"
      FlightStage.AIR -> landClock(leg)?.takeIf { clock }?.let { "Lands $it" } ?: left?.let { "Lands in ${TimeLeft.words(it)}" } ?: "On the way"
      FlightStage.DUE -> landClock(leg)?.let { "Due to land $it" }
      FlightStage.LANDING_NOW -> "Landing now"
      FlightStage.CANCELLED -> "Cancelled"
      FlightStage.DIVERTED -> (jstr(leg, "divertedCity") ?: jstr(leg, "divertedTo"))?.let { "Diverted to $it" } ?: "Diverted"
      else -> if (to != null) "Welcome to $to" else "Landed"
    }
    if (dep != null && arr != null && arr > dep && at in setOf(FlightStage.AIR, FlightStage.DUE, FlightStage.LANDING_NOW)) {
      val p = (((now - dep).toFloat() / (arr - dep)) * 1000).toInt().coerceIn(0, 1000)
      // the plane moving along the route, as on the iPhone widget (Oliver 20 Dec: "where's the little aeroplane moving
      // across it"). The plain bar stays only if the drawing fails.
      // portrait phones lay the widget out at its MIN width: draw to that so the disc stays round
      val trackW = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)?.takeIf { it > 0 } ?: widthDp
      val track = lineTrack(context, trackW - 28, p / 1000f, tint, mode)
      if (track != null) {
        views.setImageViewBitmap(R.id.nl_track, track)
        views.setViewVisibility(R.id.nl_track, View.VISIBLE)
      } else {
        views.setProgressBar(R.id.nl_progress, 1000, p, false)
        views.setViewVisibility(R.id.nl_progress, View.VISIBLE)
      }
    }
    // the smallest box has room for about eleven letters: the time alone, the whole of it
    if (widthDp < 140 && !other) whenText = when (at) {
      FlightStage.AIR -> if (left == null || clock) whenText else TimeLeft.words(left)
      FlightStage.WAITING -> "Waiting"
      FlightStage.DUE -> landClock(leg)?.let { "Due $it" }
      FlightStage.DIVERTED -> "Diverted"
      FlightStage.LANDED -> "Landed"
      else -> whenText
    }
    val ticks = other && left != null && left < DAY
    if (ticks) {
      views.setChronometer(R.id.nl_timer, android.os.SystemClock.elapsedRealtime() + (left ?: 0L), if (before) "in %s" else "lands in %s", true)
      views.setChronometerCountDown(R.id.nl_timer, true)
      views.setViewVisibility(R.id.nl_timer, View.VISIBLE)
      whenText = null
    }
    views.setTextViewText(R.id.nl_when, whenText ?: "")
    if (!other && cancelledOrOnTheDay(at, left)) views.setTextColor(R.id.nl_when, tint)
    views.setViewVisibility(R.id.nl_when, if (whenText != null) View.VISIBLE else View.GONE)
    // in the air while away: home's clock, ticking by itself (a TextClock on the home zone), smaller than the landing
    // time (Oliver 20 Dec: "the whole point was for me to know what time it is at home when crossing time zones")
    val homeTz = jstr(leg, "homeTz")
    val homeAway = leg.optBoolean("homeAway", false)
    val showHome = at == FlightStage.AIR && !gone && homeAway && homeTz != null && !small
    if (showHome) {
      views.setString(R.id.nl_home_clock, "setTimeZone", homeTz)
      views.setTextViewText(R.id.nl_home_label, "${jstr(leg, "homeName") ?: "Home"} now")
    }
    views.setViewVisibility(R.id.nl_home_label, if (showHome) View.VISIBLE else View.GONE)
    views.setViewVisibility(R.id.nl_home_clock, if (showHome) View.VISIBLE else View.GONE)
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
  }
}

/** 1.4.2 Head-to-head: the two hotels you last compared on their photos, the winner's score in apricot and its lead */
class HeadToHeadWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it) }
  }

  // N149 (Oliver 14 Dec): forget this widget's choice when it is removed
  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    clearWidgetChoices(context, appWidgetIds)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id)
  }

  private fun score(h: JSONObject): Int = if (h.isNull("stayOdds")) 0 else h.optInt("stayOdds", 0)

  private fun render(context: Context, manager: AppWidgetManager, id: Int) {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = widgetWidthDp(options)
    val heightDp = widgetHeightDp(options)
    val small = widthDp < 230
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_head_to_head)
    views.setOnClickPendingIntent(R.id.h2h_root, deepLinkPendingIntent(context, "stayodds://compare", 171))
    val pair = scopedSnapshot(context, id)?.optJSONObject("compare") // N149 (Oliver 14 Dec): this widget's two hotels
    val a = pair?.optJSONObject("a")
    val b = pair?.optJSONObject("b")
    if (a == null || b == null) {
      views.setImageViewResource(R.id.h2h_a_art, R.drawable.widget_neutral)
      views.setViewVisibility(R.id.h2h_eyebrow, View.VISIBLE)
      views.setViewVisibility(R.id.h2h_a_logo, View.GONE)
      views.setTextViewText(R.id.h2h_a_score, "VS")
      views.setTextColor(R.id.h2h_a_score, APRICOT_TEXT)
      views.setTextViewText(R.id.h2h_a_name, "Compare two hotels in StayOdds and the winner shows here")
      views.setViewVisibility(R.id.h2h_vs_line, View.GONE)
      views.setViewVisibility(R.id.h2h_a_lead, View.GONE)
      views.setViewVisibility(R.id.h2h_divider, View.GONE)
      views.setViewVisibility(R.id.h2h_b, View.GONE)
      views.setViewVisibility(R.id.h2h_vs, View.GONE)
      manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
      return
    }
    val aWins = score(a) >= score(b)
    val lead = kotlin.math.abs(score(a) - score(b))
    val leadText = if (lead > 0) "+$lead ${if (lead == 1) "pt" else "pts"} ahead" else "Level"
    val big = heightDp >= 200
    val scoreSp = if (big) 34f else 28f
    val nameSp = if (big) 15f else 13f

    if (small) {
      // the winner's half only, with the other hotel underneath (iPhone small widget)
      val win = if (aWins) a else b
      val lose = if (aWins) b else a
      applyPhoto(views, R.id.h2h_a_art, context, jstr(win, "imageKey"), regionArtFor(context, jstr(win, "regionKey"), R.drawable.widget_neutral))
      // N210 (22 Dec): the small orange label could not be read over the photo; the VS line says what it is
      views.setViewVisibility(R.id.h2h_eyebrow, View.GONE)
      views.setViewVisibility(R.id.h2h_a_logo, View.GONE)
      views.setTextViewText(R.id.h2h_a_score, pctText(win))
      views.setTextColor(R.id.h2h_a_score, APRICOT_TEXT)
      views.setTextViewTextSize(R.id.h2h_a_score, TypedValue.COMPLEX_UNIT_SP, scoreSp)
      views.setTextViewText(R.id.h2h_a_name, win.optString("name"))
      views.setTextViewTextSize(R.id.h2h_a_name, TypedValue.COMPLEX_UNIT_SP, nameSp)
      views.setTextViewText(R.id.h2h_vs_line, "VS ${lose.optString("name")} ${pctText(lose)}")
      views.setViewVisibility(R.id.h2h_vs_line, View.VISIBLE)
      views.setTextViewText(R.id.h2h_a_lead, leadText)
      views.setViewVisibility(R.id.h2h_a_lead, if (lead > 0) View.VISIBLE else View.GONE)
      views.setViewVisibility(R.id.h2h_divider, View.GONE)
      views.setViewVisibility(R.id.h2h_b, View.GONE)
      views.setViewVisibility(R.id.h2h_vs, View.GONE)
      manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
      return
    }

    // two halves: smaller photo copies, so the pair stays well inside the widget bitmap limit
    fun side(h: JSONObject, winner: Boolean, art: Int, logo: Int, scoreId: Int, nameId: Int, leadId: Int, half: Int, req: Int) {
      applyPhoto(views, art, context, jstr(h, "imageKey"), regionArtFor(context, jstr(h, "regionKey"), R.drawable.widget_neutral), 700)
      applyLogo(views, logo, context, jstr(h, "logoKey"), 16f, 72f)
      views.setTextViewText(scoreId, pctText(h))
      views.setTextColor(scoreId, if (winner) APRICOT_TEXT else WHITE_TEXT)
      views.setTextViewTextSize(scoreId, TypedValue.COMPLEX_UNIT_SP, scoreSp)
      views.setTextViewText(nameId, h.optString("name"))
      views.setTextViewTextSize(nameId, TypedValue.COMPLEX_UNIT_SP, nameSp)
      views.setTextViewText(leadId, leadText)
      views.setViewVisibility(leadId, if (winner && lead > 0) View.VISIBLE else View.GONE)
      // each half opens its own hotel
      val link = jstr(h, "deepLink") ?: "stayodds://compare"
      views.setOnClickPendingIntent(half, deepLinkPendingIntent(context, link, req))
    }
    views.setViewVisibility(R.id.h2h_eyebrow, View.GONE)
    views.setViewVisibility(R.id.h2h_vs_line, View.GONE)
    views.setViewVisibility(R.id.h2h_b, View.VISIBLE)
    views.setViewVisibility(R.id.h2h_divider, View.VISIBLE)
    views.setViewVisibility(R.id.h2h_vs, View.VISIBLE)
    side(a, aWins, R.id.h2h_a_art, R.id.h2h_a_logo, R.id.h2h_a_score, R.id.h2h_a_name, R.id.h2h_a_lead, R.id.h2h_a, 17100 + id * 2)
    side(b, !aWins, R.id.h2h_b_art, R.id.h2h_b_logo, R.id.h2h_b_score, R.id.h2h_b_name, R.id.h2h_b_lead, R.id.h2h_b, 17101 + id * 2)
    views.setOnClickPendingIntent(R.id.h2h_vs, deepLinkPendingIntent(context, "stayodds://compare", 171))
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
  }
}

/** 1.4.2 Passport: your year in the air: miles, times round the world, flights, hours, airports, the route flown */
class PassportWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it) }
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id)
  }

  private fun num(n: Int): String = String.format(java.util.Locale.UK, "%,d", n)

  private fun lapsText(laps: Double): String = when {
    laps >= 1.0 -> "${if (laps % 1.0 == 0.0) laps.toInt().toString() else String.format(java.util.Locale.UK, "%.1f", laps)} ${if (laps == 1.0) "time" else "times"} round the world"
    laps > 0.0 -> "${Math.round(laps * 100)}% of the way round the world"
    else -> ""
  }

  /** The airports in the order flown as dots on an amber dashed line, each code underneath. */
  private fun routeStrip(context: Context, codes: List<String>, widthDp: Int, heightDp: Int): Bitmap? {
    if (codes.isEmpty()) return null
    return try {
      val d = context.resources.displayMetrics.density
      val scale = minOf(d, 1000f / maxOf(1, widthDp))
      val w = maxOf(40, (widthDp * scale).toInt())
      val h = maxOf(20, (heightDp * scale).toInt())
      val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
      val c = Canvas(out)
      val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = WHITE_TEXT; textSize = 11f * scale * context.resources.configuration.fontScale.coerceAtLeast(1f)
        typeface = android.graphics.Typeface.create("sans-serif-black", android.graphics.Typeface.NORMAL)
        textAlign = Paint.Align.CENTER
      }
      val pad = maxOf(text.measureText("WWW") / 2f + 2f * scale, 8f * scale)
      val y = 8f * scale
      val n = codes.size
      val xs = if (n == 1) listOf(w / 2f) else (0 until n).map { pad + (w - 2 * pad) * it / (n - 1) }
      if (n > 1) {
        val line = Paint(Paint.ANTI_ALIAS_FLAG).apply {
          style = Paint.Style.STROKE; strokeWidth = 2f * scale; strokeCap = Paint.Cap.ROUND; color = AMBER_TEXT
          pathEffect = android.graphics.DashPathEffect(floatArrayOf(4f * scale, 4f * scale), 0f)
        }
        c.drawLine(xs.first(), y, xs.last(), y, line)
      }
      val dot = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = WHITE_TEXT }
      val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFE8501A.toInt() }
      xs.forEachIndexed { i, x ->
        c.drawCircle(x, y, 4.5f * scale, ring)
        c.drawCircle(x, y, 2.5f * scale, dot)
        c.drawText(codes[i], x, h - 2f * scale, text)
      }
      out
    } catch (_: Throwable) {
      null
    }
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int) {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = widgetWidthDp(options)
    val heightDp = widgetHeightDp(options)
    val small = widthDp < 230
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_passport)
    val snap = readSnapshot(context)
    val p = snap?.optJSONObject("passport")
    val trip = snap?.optJSONObject("upcomingTrip")
    // your next trip's destination behind the numbers, else the plain brand colour
    applyBackdrop(views, context, jstr(trip, "imageKey"), regionArtFor(context, jstr(trip, "regionKey") ?: "bora_bora", R.drawable.widget_neutral))
    views.setOnClickPendingIntent(R.id.pp_root, deepLinkPendingIntent(context, "stayodds://flights", 181))
    val year = java.util.Calendar.getInstance().get(java.util.Calendar.YEAR)
    if (p == null || p.optInt("flights", 0) <= 0) {
      views.setTextViewText(R.id.pp_eyebrow, "✈ $year IN THE AIR")
      views.setTextViewText(R.id.pp_miles, "0")
      views.setTextViewText(R.id.pp_miles_label, "miles flown")
      views.setTextViewText(R.id.pp_laps, "Add your flights in StayOdds and your year in the air shows here")
      views.setViewVisibility(R.id.pp_small_line, View.GONE)
      views.setViewVisibility(R.id.pp_stats, View.GONE)
      views.setViewVisibility(R.id.pp_route, View.GONE)
      manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
      return
    }
    val flights = p.optInt("flights")
    val flown = p.optInt("flown")
    val miles = p.optInt("miles")
    val hours = p.optInt("hours")
    views.setTextViewText(R.id.pp_eyebrow, "✈ ${p.optInt("year", year)} IN THE AIR")
    views.setTextViewText(R.id.pp_miles, num(miles))
    views.setTextViewTextSize(R.id.pp_miles, TypedValue.COMPLEX_UNIT_SP, if (heightDp >= 200) 40f else if (small) 28f else 32f)
    views.setTextViewText(R.id.pp_miles_label, if (flown < flights) "miles this year" else "miles flown")
    val laps = lapsText(p.optDouble("laps", 0.0))
    views.setTextViewText(R.id.pp_laps, laps)
    views.setViewVisibility(R.id.pp_laps, if (laps.isNotEmpty()) View.VISIBLE else View.GONE)

    views.setViewVisibility(R.id.pp_small_line, if (small) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.pp_small_line, "${num(flights)} ${if (flights == 1) "flight" else "flights"} · ${num(hours)} ${if (hours == 1) "hour" else "hours"}")
    views.setViewVisibility(R.id.pp_stats, if (small) View.GONE else View.VISIBLE)
    if (!small) {
      views.setTextViewText(R.id.pp_flights, num(flights))
      views.setTextViewText(R.id.pp_flights_label, if (flights == 1) "flight" else "flights")
      views.setTextViewText(R.id.pp_hours, num(hours))
      views.setTextViewText(R.id.pp_airports, num(p.optInt("airports")))
      views.setTextViewText(R.id.pp_flown, if (flown < flights) "$flown/$flights" else num(flown))
      views.setTextViewText(R.id.pp_flown_label, "flown")
    }

    // the route strip when there's room for it (wide, or a tall small widget)
    val arr = p.optJSONArray("route")
    val codes = if (arr == null) emptyList() else (0 until arr.length()).map { arr.optString(it) }.filter { it.isNotBlank() }
    val maxCodes = maxOf(2, (widthDp - 28) / 38)
    val shown = if (codes.size > maxCodes) codes.take(maxCodes) else codes
    val showRoute = shown.size >= 2 && (!small || heightDp >= 170)
    if (showRoute) {
      val bmp = routeStrip(context, shown, maxOf(80, widthDp - 28), 34)
      if (bmp != null) views.setImageViewBitmap(R.id.pp_route, bmp)
      views.setViewVisibility(R.id.pp_route, if (bmp != null) View.VISIBLE else View.GONE)
    } else {
      views.setViewVisibility(R.id.pp_route, View.GONE)
    }
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
  }
}

/** 1.7.0 Window seat: which side of the plane to sit on for the next flight, and what goes past (lib/widgetExtras.ts) */
class WindowSeatWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it) }
    // a flight that has landed goes at once, not up to six hours later
    redrawAt(context, WindowSeatWidgetProvider::class.java, 7461, ids, jlong(readSnapshot(context)?.optJSONObject("windowSeat"), "arrMs")?.takeIf { it > System.currentTimeMillis() }?.plus(1_000L))
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id)
  }

  /** the view as a small icon beside the flight, the same five as on the iPhone */
  private fun icon(kind: String?): Int = when (kind) {
    "sunset", "sunrise" -> R.drawable.ws_sun
    "night" -> R.drawable.ws_moon
    "sight" -> R.drawable.ws_mountain
    "shade" -> R.drawable.ws_shades
    else -> R.drawable.ws_plane
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int) {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = widgetWidthDp(options)
    val heightDp = widgetHeightDp(options)
    val small = widthDp < 230
    val views = RemoteViews(context.packageName, if (small) R.layout.stayodds_widget_window_seat_small else R.layout.stayodds_widget_window_seat)
    val w = readSnapshot(context)?.optJSONObject("windowSeat")?.takeIf { it.optDouble("arrMs", 0.0) > System.currentTimeMillis() }
    val see = w?.optJSONArray("see")
    val first = see?.optJSONObject(0)
    applyBackdrop(views, context, null, regionArtFor(context, jstr(w, "regionKey") ?: "iceland", R.drawable.widget_neutral))
    val carrier = jstr(w, "carrier")
    val date = jstr(w, "date")
    val link = if (carrier.isNullOrBlank() || date.isNullOrBlank()) "stayodds://flights" else "stayodds://flights?carrier=${Uri.encode(carrier)}&date=${Uri.encode(date)}"
    views.setOnClickPendingIntent(R.id.ws_root, deepLinkPendingIntent(context, link, 188))
    views.setImageViewResource(R.id.ws_icon, icon(jstr(first, "kind")))
    if (w == null || first == null) {
      views.setTextViewText(R.id.ws_flight, "")
      val tiny = small && heightDp < 150
      views.setTextViewText(R.id.ws_title, if (tiny) "Window seat" else "The best window seat")
      views.setTextViewText(R.id.ws_first, if (tiny) "Add a flight" else "Add a flight to see which side to sit on")
      for (v in listOf(R.id.ws_logo, R.id.ws_time, R.id.ws_more, R.id.ws_seat)) views.setViewVisibility(v, View.GONE)
      manager.updateAppWidget(id, fitWidget(context, views, options, R.id.ws_first, R.id.ws_icon))
      return
    }
    views.setTextViewText(R.id.ws_flight, if (small) jstr(w, "flight") else "${jstr(w, "flight")}  ${jstr(w, "from")} → ${jstr(w, "to")}")
    // the narrowest has room for the flight only; a middling one leaves the little picture out so flight and logo stay whole
    val logo = widthDp >= 140 && applyLogo(views, R.id.ws_logo, context, jstr(w, "airlineLogoKey"), if (small) 13f else 15f, if (small) 52f else 76f)
    views.setViewVisibility(R.id.ws_logo, if (logo) View.VISIBLE else View.GONE)
    views.setViewVisibility(R.id.ws_icon, if (logo && widthDp < 300) View.GONE else View.VISIBLE)
    if (widthDp < 140 && heightDp >= 150) views.setInt(R.id.ws_title, "setMaxLines", 4)
    // the smallest size has no room for a long sentence ("Auf der rechten Seite sitzen"): the side alone ("Rechts")
    val side = jstr(w, "title") ?: ""
    views.setTextViewText(R.id.ws_title, if (widthDp < 140 && heightDp < 150 && side.length > 17) jstr(w, "short") ?: side else side)
    views.setTextViewTextSize(R.id.ws_title, TypedValue.COMPLEX_UNIT_SP, if (small) 17f else 22f)
    views.setTextViewText(R.id.ws_first, jstr(first, "name"))
    // one long word ("Sonnenuntergang") stays whole on the narrowest size
    val longest = (jstr(first, "name") ?: "").split(" ").maxOfOrNull { it.length } ?: 0
    if (small && longest > 0) views.setTextViewTextSize(R.id.ws_first, TypedValue.COMPLEX_UNIT_SP, minOf(15f, maxOf(11f, (widthDp - 30) / (longest * 0.62f))))
    if (small && longest * 0.62f * 11f > widthDp - 28) views.setViewVisibility(R.id.ws_first, View.GONE)
    val time = jstr(first, "time")
    views.setTextViewText(R.id.ws_time, time ?: "")
    views.setViewVisibility(R.id.ws_time, if (time.isNullOrBlank()) View.GONE else View.VISIBLE)
    val next = if (small) null else see.optJSONObject(1)
    views.setTextViewText(R.id.ws_more, next?.let { listOfNotNull(jstr(it, "name"), jstr(it, "time")).joinToString("  ") } ?: "")
    views.setViewVisibility(R.id.ws_more, if (next == null) View.GONE else View.VISIBLE)
    val seat = if (small) null else jstr(w, "seat")
    views.setTextViewText(R.id.ws_seat, seat ?: "")
    views.setViewVisibility(R.id.ws_seat, if (seat.isNullOrBlank()) View.GONE else View.VISIBLE)
    manager.updateAppWidget(id, fitWidget(context, views, options, R.id.ws_seat, R.id.ws_more, R.id.ws_time, R.id.ws_logo, R.id.ws_icon))
  }
}

/** 1.4.2 Price watch: a watched or booked stay's photo, today's price and how much less than when you started (or paid) */
class PriceWatchWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it) }
  }

  // N149 (Oliver 14 Dec): forget this widget's choice when it is removed
  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    clearWidgetChoices(context, appWidgetIds)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id)
  }

  /** "20 to 24 Jan · 4 nights", "30 Jan to 3 Feb" */
  private fun datesText(checkIn: String?, checkOut: String?, withNights: Boolean): String {
    return try {
      val f = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
      val a = f.parse(checkIn ?: return "")!!
      val b = f.parse(checkOut ?: return "")!!
      val day = java.text.SimpleDateFormat("d", java.util.Locale.UK).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
      val dayMon = java.text.SimpleDateFormat("d MMM", java.util.Locale.UK).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
      val mon = java.text.SimpleDateFormat("MMM", java.util.Locale.UK)
        .apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
      val span = if (mon.format(a) == mon.format(b)) "${day.format(a)} to ${dayMon.format(b)}" else "${dayMon.format(a)} to ${dayMon.format(b)}"
      val nights = ((b.time - a.time) / 86_400_000L).toInt()
      if (withNights && nights > 0) "$span · $nights ${if (nights == 1) "night" else "nights"}" else span
    } catch (_: Throwable) {
      ""
    }
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int) {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = widgetWidthDp(options)
    val heightDp = widgetHeightDp(options)
    val wide = widthDp >= 230
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_price_watch)
    val w = scopedSnapshot(context, id)?.optJSONObject("priceWatch") // N149 (Oliver 14 Dec): this widget's watched stay
    val hotelId = jstr(w, "hotelId")
    if (w == null || hotelId == null || w.optInt("total", 0) <= 0) {
      applyBackdrop(views, context, null, regionArtFor(context, "maldives", R.drawable.widget_neutral))
      views.setTextViewText(R.id.pw_eyebrow, "PRICE WATCH")
      views.setViewVisibility(R.id.pw_logo, View.GONE)
      views.setTextViewText(R.id.pw_name, "No prices watched yet")
      views.setTextViewText(R.id.pw_dates, "")
      views.setViewVisibility(R.id.pw_dates, View.GONE)
      views.setTextViewText(R.id.pw_price, "£")
      views.setViewVisibility(R.id.pw_was, View.GONE)
      views.setTextViewText(R.id.pw_saving, "Watch a hotel's price in StayOdds and drops show here")
      views.setTextColor(R.id.pw_saving, 0xD9FFFFFF.toInt())
      views.setOnClickPendingIntent(R.id.pw_root, deepLinkPendingIntent(context, "stayodds://explore", 191))
      manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
      return
    }
    val symbol = jstr(w, "symbol") ?: "£"
    val total = w.optInt("total")
    val start = w.optInt("startTotal")
    val booked = w.optBoolean("booked", false)
    val suggest = w.optBoolean("suggest", false)
    val dropFrom = if (w.has("dropFrom") && !w.isNull("dropFrom")) w.optInt("dropFrom") else null
    val photoKey = hotelImageKey(hotelId)
    applyBackdrop(views, context, photoKey, R.drawable.widget_neutral)
    // the hotel's own logo, else its brand's, as the app sent it with the trip or the saved hotels
    val hasLogo = applyLogo(views, R.id.pw_logo, context, "logo_h_" + hotelId.replace('-', '_'), 15f, 70f) || applyLogo(views, R.id.pw_logo, context, logoKeyOf(readSnapshot(context), hotelId), 15f, 70f)
    views.setTextViewText(R.id.pw_eyebrow, when {
      suggest -> "NEXT STAY · PRICE TODAY"
      dropFrom != null && dropFrom > total -> "📉 NEW LOW"
      booked -> "BOOKED · PRICE WATCH"
      else -> "PRICE WATCH"
    })
    // good news is green, on every phone (Oliver 28 Dec 2026)
    views.setTextColor(R.id.pw_eyebrow, if (!suggest && dropFrom != null && dropFrom > total) GREEN_TEXT else 0xFFFF8C5A.toInt())
    views.setTextViewText(R.id.pw_name, jstr(w, "hotelName") ?: "Your hotel")
    views.setTextViewTextSize(R.id.pw_name, TypedValue.COMPLEX_UNIT_SP, if (heightDp >= 200) 17f else 15f)
    // the name already says the hotel; with no logo there's room for both lines either way
    views.setTextViewText(R.id.pw_dates, datesText(jstr(w, "checkIn"), jstr(w, "checkOut"), wide || hasLogo.not()))
    views.setViewVisibility(R.id.pw_dates, View.VISIBLE)
    views.setTextViewText(R.id.pw_price, moneyText(symbol, total))
    views.setTextViewTextSize(R.id.pw_price, TypedValue.COMPLEX_UNIT_SP, if (heightDp >= 200) 34f else if (wide) 30f else 26f)

    val diff = start - total
    val against = if (booked) "than you paid" else "than when you started watching"
    val (line, colour) = when {
      suggest -> "Tap to watch this price" to 0xD9FFFFFF.toInt()
      diff > 0 -> "${moneyText(symbol, diff)} less $against" to GREEN_TEXT
      diff < 0 -> "${moneyText(symbol, -diff)} more $against" to AMBER_TEXT
      booked -> "The same as you paid" to 0xD9FFFFFF.toInt()
      else -> "The same as when you started watching" to 0xD9FFFFFF.toInt()
    }
    views.setTextViewText(R.id.pw_saving, line)
    views.setTextColor(R.id.pw_saving, colour)
    // wide: the price it was before, crossed out
    val was = if (suggest) null else if (dropFrom != null && dropFrom > total) dropFrom else if (diff > 0) start else null
    if (wide && was != null) {
      val s = "was ${moneyText(symbol, was)}"
      views.setTextViewText(R.id.pw_was, android.text.SpannableString(s).apply {
        setSpan(android.text.style.StrikethroughSpan(), 4, s.length, 0)
      })
      views.setViewVisibility(R.id.pw_was, View.VISIBLE)
    } else {
      views.setViewVisibility(R.id.pw_was, View.GONE)
    }
    views.setOnClickPendingIntent(R.id.pw_root, deepLinkPendingIntent(context, "stayodds://hotel/$hotelId", 19000 + id))
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
  }
}

/** 1.4.2 Packing: your next trip, how much is packed (a bar in StayOdds orange) and how many days to go */
class PackingWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    ids.forEach { render(context, manager, it) }
  }

  // N149 (Oliver 14 Dec): forget this widget's choice when it is removed
  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    clearWidgetChoices(context, appWidgetIds)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    render(context, manager, id)
  }

  /** days to the trip from its start date (so it moves on with the app closed), else the app's count */
  private fun daysTo(start: String?, fallback: Int): Int {
    return try {
      val f = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
      val s = f.parse(start ?: return fallback)!!
      val today = f.parse(f.format(java.util.Date()))!!
      Math.round((s.time - today.time) / 86_400_000.0).toInt()
    } catch (_: Throwable) {
      fallback
    }
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int) {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = widgetWidthDp(options)
    val heightDp = widgetHeightDp(options)
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_packing)
    val snap = scopedSnapshot(context, id) // N149 (Oliver 14 Dec): this widget's trip
    val p = snap?.optJSONObject("packing")
    views.setOnClickPendingIntent(R.id.pk_root, deepLinkPendingIntent(context, "stayodds://my-trips", 201))
    if (p == null || p.optInt("total", 0) <= 0) {
      applyBackdrop(views, context, null, regionArtFor(context, "thailand", R.drawable.widget_neutral))
      views.setTextViewText(R.id.pk_trip, "Your next trip")
      views.setViewVisibility(R.id.pk_when, View.GONE)
      views.setTextViewText(R.id.pk_count, "Plan a trip in StayOdds and its packing list shows here")
      views.setTextViewTextSize(R.id.pk_count, TypedValue.COMPLEX_UNIT_SP, 12f)
      views.setViewVisibility(R.id.pk_pct, View.GONE)
      views.setProgressBar(R.id.pk_progress, 100, 0, false)
      views.setViewVisibility(R.id.pk_left, View.GONE)
      manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
      return
    }
    // the trip's own photo when the snapshot carries it
    val tripId = jstr(p, "tripId")
    val trips = jsonList(snap?.optJSONArray("trips")) + listOfNotNull(snap?.optJSONObject("upcomingTrip"))
    val trip = trips.firstOrNull { it.optString("id") == tripId }
    applyBackdrop(views, context, jstr(trip, "imageKey"), regionArtFor(context, jstr(trip, "regionKey"), R.drawable.widget_neutral))

    val done = p.optInt("done").coerceAtLeast(0)
    val total = p.optInt("total")
    val pct = (done * 100 / total).coerceIn(0, 100)
    val days = daysTo(jstr(p, "start"), p.optInt("inDays"))
    val whenText = when {
      days <= 0 -> "Today"
      days == 1 -> "Tomorrow"
      else -> "In ${farWords(days)}"
    }
    views.setTextViewText(R.id.pk_when, whenText)
    views.setViewVisibility(R.id.pk_when, View.VISIBLE)
    views.setTextViewText(R.id.pk_trip, jstr(p, "tripName") ?: "Your trip")
    views.setTextViewTextSize(R.id.pk_trip, TypedValue.COMPLEX_UNIT_SP, if (heightDp >= 200) 22f else 18f)
    views.setTextViewText(R.id.pk_count, if (done >= total) "All $total packed ✓" else "$done of $total packed")
    views.setTextViewTextSize(R.id.pk_count, TypedValue.COMPLEX_UNIT_SP, if (heightDp >= 200) 17f else 15f)
    views.setProgressBar(R.id.pk_progress, 100, pct, false)
    val roomy = widthDp >= 230 || heightDp >= 170
    views.setTextViewText(R.id.pk_pct, "$pct%")
    // "3 of 7 packed" and the bar say it once: no percentage and no count of what is left beside them
    views.setViewVisibility(R.id.pk_pct, View.GONE)
    val left = total - done
    views.setTextViewText(R.id.pk_left, if (left == 1) "1 thing left to pack" else "$left things left to pack")
    views.setViewVisibility(R.id.pk_left, View.GONE)
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
  }
}


// MARK: N215 Comparison map (Oliver 24 Dec 2026: "Could we make a widget out of this as well?"), and My Widget's map look.
// The hotels' logos and scores on a satellite picture, how far apart they are and which is closest to the airport. The
// picture is stitched once from EOxCloudless 2016 tiles (CC BY 4.0, the only year free for a commercial app; the later
// years are non-commercial), kept in the cache, and never zooms or moves.
internal class MapPin(val id: String, val name: String, val logoKey: String?, val score: Int?, val lat: Double, val lng: Double)

internal fun mapPinsOf(list: List<JSONObject>): List<MapPin> = list.mapNotNull { h ->
  val la = h.optDouble("lat", Double.NaN)
  val ln = h.optDouble("lng", Double.NaN)
  if (la.isNaN() || ln.isNaN()) return@mapNotNull null
  val score = listOf("score", "stayOdds").firstOrNull { h.has(it) && !h.isNull(it) }?.let { h.optInt(it) }
  MapPin(h.optString("id"), h.optString("name").substringBefore(",").trim(), jstr(h, "logoKey"), score, la, ln)
}

internal object WidgetMap {
  private const val TILES = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g"

  private fun mx(lng: Double) = (lng + 180.0) / 360.0
  private fun my(lat: Double): Double {
    val s = Math.sin(Math.toRadians(lat.coerceIn(-85.0, 85.0)))
    return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)
  }

  /** a hotel's logo and score on its white plate */
  private fun plate(context: Context, p: MapPin, best: Boolean, small: Boolean, s: Float): Bitmap {
    val h = (if (small) 23f else 30f) * s
    val pad = (if (small) 6f else 8f) * s
    val logoH = (if (small) 12f else 16f) * s
    val maxLogo = (if (small) 58f else 84f) * s
    val res = if (p.logoKey.isNullOrBlank()) 0 else context.resources.getIdentifier(p.logoKey, "drawable", context.packageName)
    val logo = if (res != 0) BitmapFactory.decodeResource(context.resources, res) else null
    val name = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF000000.toInt(); textSize = (if (small) 10.5f else 12.5f) * s; typeface = android.graphics.Typeface.create("sans-serif-black", android.graphics.Typeface.NORMAL) }
    val text = Paint(name).apply { color = if (best) 0xFFE8501A.toInt() else 0xFF6B5C4F.toInt(); textSize = (if (small) 12.5f else 16.5f) * s }
    val label = android.text.TextUtils.ellipsize(p.name, android.text.TextPaint(name), (if (small) 82f else 120f) * s, android.text.TextUtils.TruncateAt.END).toString()
    var lw = name.measureText(label)
    var lh = 0f
    if (logo != null && logo.width > 0 && logo.height > 0) {
      val k = minOf(logoH / logo.height, maxLogo / logo.width)
      lw = logo.width * k
      lh = logo.height * k
    }
    val score = p.score?.let { "$it%" }
    val gap = if (score != null) 4f * s else 0f
    val sw = if (score != null) text.measureText(score) else 0f
    // a pale logo stands on a dark chip inside the white plate, as in the app
    val pale = lh > 0f && logo != null && isPaleLogo(logo)
    val chip = if (pale) 3.5f * s else 0f
    lw += 2 * chip
    val out = Bitmap.createBitmap(Math.ceil((lw + gap + sw + 2 * pad).toDouble()).toInt(), h.toInt(), Bitmap.Config.ARGB_8888)
    val c = Canvas(out)
    val r = (if (small) 7f else 9f) * s
    c.drawRoundRect(RectF(0f, 0f, out.width.toFloat(), out.height.toFloat()), r, r, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFFFFF.toInt() })
    fun mid(t: Paint) = out.height / 2f - (t.ascent() + t.descent()) / 2f
    if (pale) c.drawRoundRect(RectF(pad - s, 4 * s, pad + lw, out.height - 4 * s), 4 * s, 4 * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF1D1916.toInt() })
    if (lh > 0f && logo != null) c.drawBitmap(logo, null, RectF(pad + chip, (out.height - lh) / 2f, pad + lw - chip, (out.height + lh) / 2f), Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
    else c.drawText(label, pad, mid(name), name)
    if (score != null) c.drawText(score, pad + lw + gap, mid(text), text)
    return out
  }

  /** a plate that would cover another stands higher on a stem; the southern hotel keeps its place (as on the iPhone) */
  private fun lifts(at: List<FloatArray>, plates: List<Bitmap>, tip: Float, s: Float): FloatArray {
    val out = FloatArray(at.size)
    val set = ArrayList<Int>()
    for (i in at.indices.sortedByDescending { at[it][1] }) {
      var l = 0f
      for (o in set.sortedByDescending { at[it][1] - out[it] }) {
        val foot = at[o][1] - out[o]
        val top = foot - plates[o].height - tip
        if (Math.abs(at[o][0] - at[i][0]) < (plates[o].width + plates[i].width) / 2f + 5 * s && at[i][1] - l > top - 4 * s && at[i][1] - l - plates[i].height - tip < foot + 4 * s) l = at[i][1] - (top - 4 * s)
      }
      out[i] = l
      set.add(i)
    }
    return out
  }

  /**
   * The finished picture, or null when its satellite tiles aren't saved yet and `fetch` is off (or there is no
   * network). Only call with `fetch` on a background thread.
   */
  fun draw(context: Context, pins: List<MapPin>, wDp: Int, hDp: Int, small: Boolean, fetch: Boolean): Bitmap? = try {
    if (pins.isEmpty() || wDp < 40 || hDp < 70) null else make(context, pins, wDp, hDp, small, fetch)
  } catch (_: Throwable) {
    null
  }

  private fun make(context: Context, pins: List<MapPin>, wDp: Int, hDp: Int, small: Boolean, fetch: Boolean): Bitmap? {
    // at most 1000 px across, so it stays well inside the widget picture limit
    val s = minOf(context.resources.displayMetrics.density, 1000f / wDp, 1000f / hDp)
    val w = (wDp * s).toInt()
    val h = (hDp * s).toInt()
    val top = pins.mapNotNull { it.score }.maxOrNull()
    val plates = pins.map { plate(context, it, it.score == null || it.score == top, small, s) }
    val tip = 5f * s
    var xs = pins.map { mx(it.lng) }
    val ys = pins.map { my(it.lat) }
    // hotels either side of the date line: go the short way round
    if (xs.max() - xs.min() > 0.5) xs = xs.map { if (it < 0.5) it + 1 else it }
    val side = maxOf(14f * s, plates.maxOf { it.width } / 2f + 5 * s)
    // the pictures are 10 m a dot: never closer than about 5 m a pixel, or it turns to mush
    val closest = 5.0 / (40_075_017.0 * Math.cos(Math.toRadians(pins[0].lat)))
    fun fit(up: Float): DoubleArray {
      val head = plates.maxOf { it.height } + tip + 6 * s + up
      val foot = 20f * s
      val iw = maxOf(20f, w - 2 * side).toDouble()
      val ih = maxOf(16f, h - head - foot).toDouble()
      val k = maxOf((xs.max() - xs.min()) / iw, (ys.max() - ys.min()) / ih, closest).coerceAtMost(1.0 / maxOf(w, h))
      return doubleArrayOf(k, (xs.max() + xs.min()) / 2 - k * w / 2, (ys.max() + ys.min()) / 2 - k * (head + ih / 2))
    }
    fun place(f: DoubleArray) = pins.indices.map { floatArrayOf(((xs[it] - f[1]) / f[0]).toFloat(), ((ys[it] - f[2]) / f[0]).toFloat()) }
    var f = fit(0f)
    val up = lifts(place(f), plates, tip, s).max()
    if (up > 0f) f = fit(minOf(up, h * 0.3f))
    f[2] = f[2].coerceIn(0.0, maxOf(0.0, 1.0 - f[0] * h))
    var at = place(f)
    var lift = lifts(at, plates, tip, s)
    // N221: no hotel's logo is ever cut at the top: the map moves down until the highest one is whole
    val over = 3 * s - pins.indices.minOf { at[it][1] - lift[it] - tip - plates[it].height }
    if (over > 0) { f[2] = (f[2] - f[0] * over).coerceAtLeast(0.0); at = place(f); lift = lifts(at, plates, tip, s) }

    val base = base(context, f, w, h, fetch) ?: return null
    val out = base.copy(Bitmap.Config.ARGB_8888, true)
    val c = Canvas(out)
    val white = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFFFFF.toInt(); setShadowLayer(3 * s, 0f, s, 0x59000000) }
    for (i in pins.indices.sortedBy { at[it][1] }) {
      val x = at[i][0]
      val y = at[i][1]
      val foot = y - lift[i]
      if (lift[i] > 0) c.drawRoundRect(RectF(x - 1.3f * s, foot - 2 * s, x + 1.3f * s, y), s, s, white)
      c.drawPath(android.graphics.Path().apply { moveTo(x - 5 * s, foot - tip - 0.5f * s); lineTo(x + 5 * s, foot - tip - 0.5f * s); lineTo(x, foot); close() }, white)
      val left = (x - plates[i].width / 2f).coerceIn(2 * s, maxOf(2 * s, w - plates[i].width - 2 * s))
      val t = foot - tip - plates[i].height
      c.drawRoundRect(RectF(left, t, left + plates[i].width, t + plates[i].height), 8 * s, 8 * s, white)
      c.drawBitmap(plates[i], left, t, null)
    }
    return out
  }

  private fun base(context: Context, f: DoubleArray, w: Int, h: Int, fetch: Boolean): Bitmap? {
    val dir = File(context.cacheDir, "widget-maps").apply { mkdirs() }
    val file = File(dir, "v1_" + "$w,$h,${f.joinToString(",") { "%.9f".format(java.util.Locale.ROOT, it) }}".hashCode().toUInt().toString(16) + ".jpg")
    if (file.exists()) BitmapFactory.decodeFile(file.path)?.let { return it }
    if (!fetch) return null
    val z = Math.ceil(Math.log(1.0 / (256 * f[0])) / Math.log(2.0) - 0.3).toInt().coerceIn(1, 14)
    val n = 1 shl z
    val t0x = Math.floor(f[1] * n).toInt()
    val t1x = Math.floor((f[1] + f[0] * w) * n).toInt()
    val t0y = Math.floor(f[2] * n).toInt().coerceAtLeast(0)
    val t1y = Math.floor((f[2] + f[0] * h) * n).toInt().coerceAtMost(n - 1)
    val pool = java.util.concurrent.Executors.newFixedThreadPool(6)
    try {
      val jobs = (t0y..t1y).flatMap { y -> (t0x..t1x).map { x -> Triple(x, y, pool.submit<Bitmap?> { tile(z, Math.floorMod(x, n), y) }) } }
      val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
      val c = Canvas(out)
      val paint = Paint(Paint.FILTER_BITMAP_FLAG)
      val size = 1.0 / n / f[0]
      for ((x, y, job) in jobs) {
        val b = job.get(8, java.util.concurrent.TimeUnit.SECONDS) ?: return null // a hole in the map is worse than waiting
        val l = Math.round((x.toDouble() / n - f[1]) / f[0]).toFloat()
        val t = Math.round((y.toDouble() / n - f[2]) / f[0]).toFloat()
        c.drawBitmap(b, null, RectF(l, t, Math.round((x + 1.0) / n / f[0] - f[1] / f[0]).toFloat(), Math.round(t + size).toFloat() + 1f), paint)
      }
      dir.listFiles()?.sortedByDescending { it.lastModified() }?.drop(20)?.forEach { it.delete() }
      file.outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 90, it) }
      return out
    } finally {
      pool.shutdownNow()
    }
  }

  private fun tile(z: Int, x: Int, y: Int): Bitmap? = try {
    val c = java.net.URL("$TILES/$z/$y/$x.jpg").openConnection() as java.net.HttpURLConnection
    c.connectTimeout = 5000
    c.readTimeout = 6000
    try { if (c.responseCode == 200) c.inputStream.use { BitmapFactory.decodeStream(it) } else null } finally { c.disconnect() }
  } catch (_: Throwable) {
    null
  }

  /** under the map; a fixed height (Android 12+), so the picture is made for exactly what is left */
  fun fixPanel(views: RemoteViews, dp: Int) {
    if (android.os.Build.VERSION.SDK_INT >= 31) views.setViewLayoutHeight(R.id.wm_panel, dp.toFloat(), TypedValue.COMPLEX_UNIT_DIP)
  }

  class Block(val label: String, val value: String, val detail: String? = null)

  fun panelDp(heightDp: Int, small: Boolean, title: Boolean): Int = when {
    small -> if (heightDp < 170) 64 else 76
    heightDp >= 240 -> if (title) 114 else 94
    else -> 52
  }

  fun panel(context: Context, views: RemoteViews, title: String?, blocks: List<Block>, small: Boolean, tall: Boolean, widthDp: Int, accent: Int) {
    val ids = listOf(
      listOf(R.id.wm_b1, R.id.wm_b1_label, R.id.wm_b1_value, R.id.wm_b1_detail),
      listOf(R.id.wm_b2, R.id.wm_b2_label, R.id.wm_b2_value, R.id.wm_b2_detail),
      listOf(R.id.wm_b3, R.id.wm_b3_label, R.id.wm_b3_value, R.id.wm_b3_detail),
    )
    views.setViewVisibility(R.id.wm_title, if (title != null && (tall || small)) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.wm_title, title ?: "")
    if (small) { val d = context.resources.displayMetrics.density; views.setViewPadding(R.id.wm_panel, (14 * d).toInt(), (6 * d).toInt(), (14 * d).toInt(), (7 * d).toInt()) }
    val room = if (small) 1 else if (tall || widthDp >= 480) 3 else 2
    val shown = blocks.take(room)
    // no name is ever cut short: its size follows the width of its column (1 for the first, 1.7 for the others)
    val columns = 1f + 1.7f * (shown.size - 1)
    ids.forEachIndexed { i, v ->
      val b = shown.getOrNull(i)
      views.setViewVisibility(v[0], if (b != null) View.VISIBLE else View.GONE)
      if (b == null) return@forEachIndexed
      // one line on a small widget: "Apart 3.0 km" under the name, or the value over its detail
      views.setTextViewText(v[1], b.label)
      views.setViewVisibility(v[1], if (small && (title != null || b.detail == null)) View.GONE else View.VISIBLE)
      views.setTextViewText(v[2], if (small && title != null) "${b.label} ${b.value}" else b.value)
      val text = if (small && title != null) "${b.label} ${b.value}" else b.value
      val box = (widthDp - 28f - 10f * (shown.size - 1)) * (if (i == 0) 1f else 1.7f) / columns
      fitTextSp(views, v[2], text, box * (if (tall) 1.7f else 1.05f), if (small) (if (title != null) 13f else 16f) else if (tall) 17f else 16f, 11f)
      // the small widget's line runs over two rows, so it may be nearly twice as long
      if (b.detail != null) fitTextSp(views, v[3], b.detail, box * (if (small) 1.75f else 1.1f), if (small) 11.5f else 12.5f, 10f)
      views.setInt(v[3], "setMaxLines", if (small) 2 else 1)
      views.setInt(v[2], "setMaxLines", if (tall) 2 else 1)
      views.setTextViewText(v[3], b.detail ?: "")
      views.setTextColor(v[3], accent)
      views.setViewVisibility(v[3], if (b.detail != null && (tall || (small && title == null))) View.VISIBLE else View.GONE)
    }
  }
}

/** Draw what is saved now; the maps that aren't there yet are fetched off the main thread, then drawn. */
internal fun AppWidgetProvider.renderWithMaps(ids: IntArray, render: (id: Int, fetch: Boolean) -> Boolean) {
  val waiting = ids.filter { !render(it, false) }
  if (waiting.isEmpty()) return
  val pending = goAsync()
  Thread {
    try {
      waiting.forEach { render(it, true) }
    } catch (_: Throwable) {
      // the photo stays until the next update
    } finally {
      pending?.finish()
    }
  }.start()
}

class CompareMapWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) =
    renderWithMaps(ids) { id, fetch -> render(context, manager, id, fetch) }

  override fun onDeleted(context: Context, appWidgetIds: IntArray) = clearWidgetChoices(context, appWidgetIds)

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) =
    renderWithMaps(intArrayOf(id)) { i, fetch -> render(context, manager, i, fetch) }

  private fun apart(a: MapPin, b: MapPin, miles: Boolean): String {
    val d = FloatArray(1)
    android.location.Location.distanceBetween(a.lat, a.lng, b.lat, b.lng, d)
    val v = d[0] / 1000.0 / (if (miles) 1.609344 else 1.0)
    return (if (v < 10) "%.1f".format(java.util.Locale.UK, v) else "%,d".format(java.util.Locale.UK, Math.round(v))) + (if (miles) " mi" else " km")
  }

  /** false when the satellite picture still has to be fetched */
  private fun render(context: Context, manager: AppWidgetManager, id: Int, fetch: Boolean): Boolean {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = widgetWidthDp(options)
    val heightDp = widgetHeightDp(options)
    val small = widthDp < 230
    val tall = heightDp >= 240 && !small
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_compare_map)
    views.setOnClickPendingIntent(R.id.wm_root, deepLinkPendingIntent(context, "stayodds://compare", 173))
    val snap = scopedSnapshot(context, id)
    val pair = snap?.optJSONObject("compare")
    val a = pair?.optJSONObject("a")
    val b = pair?.optJSONObject("b")
    if (a == null || b == null) {
      views.setViewVisibility(R.id.wm_credit, View.GONE)
      views.setImageViewResource(R.id.wm_map, R.drawable.widget_neutral)
      WidgetMap.panel(context, views, null, listOf(WidgetMap.Block("Comparison map", "Compare two hotels", "in StayOdds to see them here")), small, tall, widthDp, APRICOT_TEXT)
      manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
      return true
    }
    val pins = mapPinsOf(listOf(a, b))
    val sa = a.optInt("stayOdds", 0)
    val sb = b.optInt("stayOdds", 0)
    val lead = if (sa >= sb) a else b
    fun short(h: JSONObject) = h.optString("name").substringBefore(",").trim()
    val pts = Math.abs(sa - sb)
    val closest = pair.optJSONObject("closest")
    val blocks = ArrayList<WidgetMap.Block>()
    val near = closest?.let { short(if (it.optString("id") == a.optString("id")) a else b) }
    if (pins.size == 2) {
      val far = apart(pins[0], pins[1], snap.optBoolean("miles", false))
      // small: "1.9 mi apart", the hotel, why it is named
      if (small) blocks.add(when {
        // the narrowest has no room for "nearer the airport": the winner's points instead
        near != null && widthDp < 135 && pts > 0 && !closest.optString("label").startsWith("Shorter") -> WidgetMap.Block("$far apart", short(lead), "+$pts ${if (pts == 1) "point" else "points"}")
        near != null -> WidgetMap.Block("$far apart", near, if (closest.optString("label").startsWith("Shorter")) "shorter flight" else "nearer the airport")
        pts > 0 -> WidgetMap.Block("$far apart", short(lead), "+$pts ${if (pts == 1) "point" else "points"}")
        else -> WidgetMap.Block("Apart", far, "Level on StayOdds")
      })
      else blocks.add(WidgetMap.Block("Apart", far))
    }
    if (closest != null) blocks.add(WidgetMap.Block(closest.optString("label") + if (tall) "" else ", ${closest.optString("detail")}", near ?: "", closest.optString("detail")))
    if (sa > 0 || sb > 0) blocks.add(if (pts > 0) WidgetMap.Block("StayOdds winner", short(lead), "+$pts ${if (pts == 1) "point" else "points"}") else WidgetMap.Block("StayOdds", "Both $sa%", "Level"))
    WidgetMap.panel(context, views, null, blocks, small, tall, widthDp, APRICOT_TEXT)
    WidgetMap.fixPanel(views, WidgetMap.panelDp(heightDp, small, false))
    val map = if (pins.size == 2) WidgetMap.draw(context, pins, widthDp, heightDp - WidgetMap.panelDp(heightDp, small, false), small, fetch) else null
    views.setViewVisibility(R.id.wm_credit, if (map != null) View.VISIBLE else View.GONE)
    if (small) views.setTextViewText(R.id.wm_credit, "EOxCloudless 2016 by EOX, Copernicus")
    if (map != null) views.setImageViewBitmap(R.id.wm_map, map)
    else applyPhoto(views, R.id.wm_map, context, jstr(lead, "imageKey"), regionArtFor(context, jstr(lead, "regionKey"), R.drawable.widget_neutral))
    views.setContentDescription(R.id.wm_map, "${short(a)} ${pctText(a)}, ${short(b)} ${pctText(b)}")
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
    return map != null || pins.size != 2 || fetch || heightDp - WidgetMap.panelDp(heightDp, small, false) < 70
  }
}

// MARK: N152 My Widget: widgets the user made in the app (lib/widgetMaker.ts). The app filled every value; this only
// draws the finished card from snapshot.customWidgets (the same card the iPhone's MyWidgetView draws).
class MyWidgetProvider : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    renderWithMaps(ids) { id, fetch -> render(context, manager, id, fetch) }
    val now = System.currentTimeMillis()
    val snap = readSnapshot(context)
    // only for a widget that shows a flight; every other number moves on at midnight
    val flying = jsonList(snap?.optJSONArray("customWidgets")).any { w -> (listOfNotNull(w.optJSONObject("hero")) + jsonList(w.optJSONArray("tiles"))).any { isFlightTile(it) } }
    redrawAt(context, MyWidgetProvider::class.java, 7471, ids, listOfNotNull(midnight(), if (flying) nextFlightTurn(snap, now, redrawsHeld(context), redrawsHeld(context) && com.stayodds.widgetbridge.flightCardOn(context)) else null).minOrNull())
    redrawAfterSaver(context, MyWidgetProvider::class.java, 7472, ids, flying && redrawsHeld(context))
  }

  override fun onDisabled(context: Context) { redrawAt(context, MyWidgetProvider::class.java, 7471, intArrayOf(), null); redrawAfterSaver(context, MyWidgetProvider::class.java, 7472, intArrayOf(), false) }

  /** the flight's own block (lib/widgetMaker.ts flightTile) */
  private fun isFlightTile(t: JSONObject?): Boolean = jstr(t, "symbol") in setOf("airplane", "airplane.departure") && (jstr(t, "label") in setOf("Lands in", "In the air", "Next flight"))

  /** The flight block as it is now: the app wrote it when it was last open, so it stood at "Lands in AM 8" after the landing. null when its
   *  flights are all over. `big` is the widget's one large number */
  private fun flightNow(snap: JSONObject, t: JSONObject, big: Boolean, now: Long, held: Boolean): JSONObject? {
    val said = "${jstr(t, "value")} ${jstr(t, "detail")}"
    val lists = listOf(snap.optJSONArray("legs") ?: snap.optJSONArray("flights")) + (snap.optJSONObject("legsByTrip")?.let { m -> m.keys().asSequence().map { m.optJSONArray(it) }.toList() } ?: emptyList())
    val mine = lists.firstOrNull { l -> jsonList(l).any { x -> jstr(x, "flightCode")?.let { said.contains(it) } == true } } ?: return t
    val legs = timedLegs(JSONObject().put("legs", mine).put("flightBoard", snap.optJSONObject("flightBoard")), flightsOnly = true)
    val (l, f) = legs.getOrNull(FlightFacts.shown(legs.map { it.second }, now)) ?: return null
    val code = jstr(l, "flightCode") ?: "Flight"
    val route = jstr(l, "route")
    val land = landClock(l)
    val o = JSONObject(t.toString()).apply { remove("countdownMs") }
    fun say(label: String, value: String, vararg detail: String?) = o.put("label", label).put("value", value).put("detail", detail.filterNotNull().joinToString(" · "))
    val at = f.stage(now)
    if (big && held && f.left(now)?.let { it < 86_400_000L } == true) {
      if (at == FlightStage.BEFORE || at == FlightStage.BOARDING) jstr(l, "departTime")?.let { return say("Leaves", it, code, route) }
      if (at == FlightStage.AIR && land != null) return say("Lands", land, code, route)
    }
    return when (at) {
      FlightStage.BEFORE, FlightStage.BOARDING -> say("Next flight", if (big) code else listOfNotNull(code, jstr(l, "departTime")).joinToString(" · "), if (big) code else null, route, if (big) jstr(l, "departTime") else null).apply { if (big) put("countdownMs", f.depart) }
      FlightStage.WAITING -> say(code, "Waiting to take off", route, land?.let { "Due to land $it" })
      FlightStage.AIR -> if (big && f.arrive != null) say("Lands in", code, code, route, land).put("countdownMs", f.arrive) else say("In the air", listOfNotNull(code, land).joinToString(" · "), route)
      FlightStage.DUE -> if (land != null) say("Due to land", if (big) land else "$code · $land", if (big) code else null, route) else say("Due out", listOfNotNull(code, jstr(l, "departTime")).joinToString(" · "), route)
      FlightStage.LANDING_NOW -> say(code, "Landing now", route)
      FlightStage.CANCELLED -> say(code, "Cancelled", route)
      FlightStage.DIVERTED -> say(code, (jstr(l, "divertedCity") ?: jstr(l, "divertedTo"))?.let { "Diverted to $it" } ?: "Diverted", route)
      else -> {
        val assumed = f.assumed(now)
        val belt = if (assumed) null else jstr(l, "baggage") ?: snap.optJSONObject("flightBoard")?.takeIf { sameFlight(it, l) }?.let { jstr(it, "baggage") }
        // home's clock too, where it differs
        val home = jstr(l, "arriveHome")?.takeIf { it != jstr(l, "arriveLocal") }?.let { h -> jstr(l, "homeName")?.let { "${h.substringBefore(" ")} $it" } }
        if (belt != null) say("Landed", "Belt $belt", code, land, home) else say("Landed", if (big) jstr(l, "arrivePlace") ?: code else code, if (big) code else null, land.takeIf { !assumed }, home)
      }
    }
  }

  /** the made widget with its flight blocks brought up to now */
  private fun upToNow(snap: JSONObject?, w: JSONObject, held: Boolean): JSONObject {
    val hero = w.optJSONObject("hero")
    val tiles = jsonList(w.optJSONArray("tiles"))
    if (snap == null || (listOfNotNull(hero) + tiles).none { isFlightTile(it) }) return w
    val now = System.currentTimeMillis()
    val o = JSONObject(w.toString())
    if (hero != null && isFlightTile(hero)) flightNow(snap, hero, true, now, held)?.let { o.put("hero", it) } ?: o.remove("hero")
    return o.put("tiles", org.json.JSONArray(tiles.mapNotNull { if (isFlightTile(it)) flightNow(snap, it, false, now, held) else it }))
  }

  override fun onDeleted(context: Context, appWidgetIds: IntArray) {
    clearWidgetChoices(context, appWidgetIds)
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, newOptions: Bundle) {
    renderWithMaps(intArrayOf(id)) { i, fetch -> render(context, manager, i, fetch) }
  }

  private fun accent(name: String?): Int = when (name) {
    "navy" -> 0xFF6B99FA.toInt()
    "gold" -> 0xFFFFC45C.toInt()
    "sea" -> 0xFF4DD9D9.toInt()
    "forest" -> 0xFF73D980.toInt()
    "plum" -> 0xFFDB8CFA.toInt()
    else -> 0xFFFF8C5A.toInt()
  }

  /** 1.4.6 the "colour" look: a bright shade of the accent, washed into its deep shade */
  private fun bright(name: String?): Int = when (name) {
    "navy" -> 0xFF2F5FD0.toInt()
    "gold" -> 0xFFD9941A.toInt()
    "sea" -> 0xFF13A3A8.toInt()
    "forest" -> 0xFF2E9E4A.toInt()
    "plum" -> 0xFF9B3FC9.toInt()
    else -> 0xFFE8501A.toInt()
  }

  private fun deep(name: String?): Int = when (name) {
    "navy" -> 0xFF0D1A3D.toInt()
    "gold" -> 0xFF382908.toInt()
    "sea" -> 0xFF052E38.toInt()
    "forest" -> 0xFF0D2E1A.toInt()
    "plum" -> 0xFF2E123D.toInt()
    else -> 0xFF1D1916.toInt()
  }

  /** a tile's value, with a countdown worked out now so it moves on with the app closed */
  private fun valueOf(t: JSONObject?): String {
    val v = jstr(t, "value") ?: ""
    val ms = t?.optDouble("countdownMs", Double.NaN) ?: Double.NaN
    if (ms.isNaN()) return v
    val left = ms.toLong() - System.currentTimeMillis()
    if (left <= 0) return v
    if (left >= 7 * 86_400_000L) {
      // calendar days, the count every screen uses: rounding up said a day more in the evening (Oliver 27 Dec 2026)
      val f = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
      val gap = f.parse(f.format(java.util.Date(ms.toLong())))!!.time - f.parse(f.format(java.util.Date()))!!.time
      return farWords(Math.round(gap / 86_400_000.0).toInt())
    }
    // a day to a week: "2d 10h", as the phone's Flights page and the watches (Oliver 20 Dec)
    if (left >= 86_400_000L) { val hrs = left / 3_600_000L; return if (hrs % 24 == 0L) "${hrs / 24}d" else "${hrs / 24}d ${hrs % 24}h" }
    // N376: being at the airport in words too
    if (isFlightTile(t) || jstr(t, "label") in setOf("Be at the airport", "Leave for the airport", "Flight leaves")) return TimeLeft.words(left)
    val h = left / 3_600_000L
    val m = (left % 3_600_000L) / 60_000L
    return if (h > 0) "$h hr $m min" else "$m min"
  }

  /** 1.6.6 the map look: the hotels on the satellite picture, the name and blocks under it */
  private fun renderMap(context: Context, manager: AppWidgetManager, id: Int, w: JSONObject, pins: List<MapPin>, fetch: Boolean): Boolean {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = widgetWidthDp(options)
    val heightDp = widgetHeightDp(options)
    val small = widthDp < 230
    val tall = heightDp >= 240 && !small
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_compare_map)
    views.setOnClickPendingIntent(R.id.wm_root, deepLinkPendingIntent(context, jstr(w, "deepLink") ?: "stayodds://", 260 + (id % 1000)))
    val title = jstr(w, "title") ?: jstr(w, "name") ?: "My widget"
    val all = listOfNotNull(w.optJSONObject("hero")) + jsonList(w.optJSONArray("tiles"))
    val blocks = all.map { WidgetMap.Block(jstr(it, "label") ?: "", valueOf(it), jstr(it, "detail")) }
    // a short wide widget has no line for the name: it goes first, beside the blocks
    // no blocks asked for: the hotels on the map by name (their scores are on the map)
    val names = if (blocks.isEmpty() && tall) pins.take(3).map { WidgetMap.Block("", it.name) } else emptyList()
    val shown = if (names.isNotEmpty()) names else if (!small && !tall && blocks.size < 2) listOf(WidgetMap.Block(jstr(w, "subtitle") ?: "StayOdds", title)) + blocks else blocks
    WidgetMap.panel(context, views, title, shown, small, tall, widthDp, accent(jstr(w, "accent")))
    WidgetMap.fixPanel(views, WidgetMap.panelDp(heightDp, small, true))
    val map = WidgetMap.draw(context, pins, widthDp, heightDp - WidgetMap.panelDp(heightDp, small, true), small, fetch)
    views.setViewVisibility(R.id.wm_credit, if (map != null) View.VISIBLE else View.GONE)
    if (small) views.setTextViewText(R.id.wm_credit, "EOxCloudless 2016 by EOX, Copernicus")
    if (map != null) views.setImageViewBitmap(R.id.wm_map, map)
    else applyPhoto(views, R.id.wm_map, context, jstr(w, "imageKey"), regionArtFor(context, jstr(w, "regionKey"), R.drawable.widget_neutral))
    views.setContentDescription(R.id.wm_map, pins.joinToString { it.name })
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
    return map != null || fetch
  }

  /**
   * Large and extra large (Oliver, 28 Dec 2026: "we definitely want extra large widgets so you can add a lot of information
   * to them"): the photo with the big number, then a panel with every block and the hotels, as on the iPhone. False when
   * the widget is smaller, or has one fact only, which the plain photo shows best.
   */
  private fun renderLarge(context: Context, manager: AppWidgetManager, id: Int, w: JSONObject, look: String, widthDp: Int, heightDp: Int): Boolean {
    val wide = widthDp >= 480 && heightDp >= 230
    val tall = !wide && widthDp >= 300 && heightDp >= 320
    val tiles = jsonList(w.optJSONArray("tiles"))
    val hero = w.optJSONObject("hero") ?: tiles.firstOrNull()
    val blocks = (if (w.has("hero")) tiles else tiles.drop(1)).take(4)
    val hotels = jsonList(w.optJSONArray("rows"))
    if ((!wide && !tall) || (blocks.isEmpty() && hotels.isEmpty())) return false
    val light = look == "light"
    val acc = accent(jstr(w, "accent"))
    val panelAcc = if (light) 0xFFC2410C.toInt() else acc
    val ink = if (light) 0xFF15110F.toInt() else 0xFFFFFFFF.toInt()
    val soft = if (light) 0xFF4A443C.toInt() else 0xE6FFFFFF.toInt()
    val views = RemoteViews(context.packageName, if (wide) R.layout.stayodds_widget_custom_wide else R.layout.stayodds_widget_custom_tall)
    views.setOnClickPendingIntent(R.id.cw_root, deepLinkPendingIntent(context, jstr(w, "deepLink") ?: "stayodds://", 260 + (id % 1000)))
    applyBackdrop(views, context, jstr(w, "imageKey"), regionArtFor(context, jstr(w, "regionKey"), R.drawable.widget_neutral))
    val photoW = if (wide) widthDp * 0.475f - 32f else widthDp - 32f
    val panelW = (if (wide) widthDp * 0.525f else widthDp.toFloat()) - 24f
    val panelH = (if (wide) heightDp.toFloat() else heightDp * 1.1f / 2.1f) - 18f

    views.setViewVisibility(R.id.cw_logo, if (applyLogo(views, R.id.cw_logo, context, jstr(w, "logoKey"), 22f, 120f)) View.VISIBLE else View.GONE)
    fun words(v: RemoteViews, viewId: Int, text: String?, colour: Int? = null) {
      v.setTextViewText(viewId, text ?: "")
      v.setViewVisibility(viewId, if (text.isNullOrEmpty()) View.GONE else View.VISIBLE)
      if (colour != null) v.setTextColor(viewId, colour)
    }
    words(views, R.id.cw_title, jstr(w, "title") ?: jstr(w, "name") ?: "My widget")
    words(views, R.id.cw_sub, jstr(w, "subtitle"))
    words(views, R.id.cw_hero_value, hero?.let { valueOf(it) })
    fitTextSp(views, R.id.cw_hero_value, valueOf(hero), photoW, 48f, 20f)
    words(views, R.id.cw_hero_label, jstr(hero, "label"), acc)
    words(views, R.id.cw_hero_detail, jstr(hero, "detail"))

    val bg: Bitmap
    if (look == "colour") {
      bg = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888)
      val paint = Paint()
      paint.shader = android.graphics.LinearGradient(0f, 0f, 64f, 64f, bright(jstr(w, "accent")), deep(jstr(w, "accent")), android.graphics.Shader.TileMode.CLAMP)
      Canvas(bg).drawRect(0f, 0f, 64f, 64f, paint)
    } else {
      bg = Bitmap.createBitmap(4, 4, Bitmap.Config.ARGB_8888)
      bg.eraseColor(if (light) 0xFFFAF6F0.toInt() else 0xFF1D1916.toInt())
    }
    views.setImageViewBitmap(R.id.cwb_bg, bg)
    views.removeAllViews(R.id.cwb_panel)

    // the hotels first get their room (a row 46 dp, a photo card 84), then as many lines of blocks as still fit
    val cards = jstr(w, "rowStyle") == "cards"
    val rowDp = if (cards) 84f else 46f
    val linesOfHotels = if (cards) (hotels.size.coerceAtMost(4) + 1) / 2 else hotels.size.coerceAtMost(4)
    val oneEach = wide && hotels.isEmpty() && blocks.size <= 3
    val blockLines = if (oneEach) blocks.map { listOf(it) } else blocks.chunked(2)
    val lineDp = 62f
    val lines = if (hotels.isEmpty()) blockLines else blockLines.take(((panelH - rowDp * minOf(linesOfHotels, if (cards) 1 else 2)) / lineDp).toInt().coerceIn(0, 2))
    val hotelLines = minOf(linesOfHotels, ((panelH - lines.size * lineDp) / rowDp).toInt())
    val valueSp = if (oneEach) 32f else 26f
    lines.forEach { line ->
      val row = RemoteViews(context.packageName, R.layout.stayodds_widget_custom_tiles)
      listOf(
        listOf(R.id.cwt_a, R.id.cwt_a_label, R.id.cwt_a_value, R.id.cwt_a_detail),
        listOf(R.id.cwt_b, R.id.cwt_b_label, R.id.cwt_b_value, R.id.cwt_b_detail),
      ).forEachIndexed { i, v ->
        val b = line.getOrNull(i)
        row.setViewVisibility(v[0], if (b != null) View.VISIBLE else View.GONE)
        if (b == null) return@forEachIndexed
        row.setInt(v[0], "setBackgroundResource", if (light) R.drawable.stayodds_widget_tile_light else R.drawable.stayodds_widget_tile)
        words(row, v[1], jstr(b, "label"), panelAcc)
        words(row, v[2], valueOf(b), ink)
        fitTextSp(row, v[2], valueOf(b), panelW / line.size - 30f, valueSp, 14f)
        // the small line only where the block is tall enough for three
        val eachDp = if (hotels.isEmpty()) panelH / lines.size else lineDp
        words(row, v[3], if (eachDp >= 84f) jstr(b, "detail") else null, soft)
      }
      addFitRow(views, R.id.cwb_panel, row)
    }
    if (cards) hotels.take(hotelLines * 2).chunked(2).forEach { line ->
      val row = RemoteViews(context.packageName, R.layout.stayodds_widget_custom_cards)
      listOf(
        listOf(R.id.cwc_a, R.id.cwc_a_photo, R.id.cwc_a_logo, R.id.cwc_a_value, R.id.cwc_a_title),
        listOf(R.id.cwc_b, R.id.cwc_b_photo, R.id.cwc_b_logo, R.id.cwc_b_value, R.id.cwc_b_title),
      ).forEachIndexed { i, v ->
        val r = line.getOrNull(i)
        row.setViewVisibility(v[0], if (r != null) View.VISIBLE else View.GONE)
        if (r == null) return@forEachIndexed
        applyPhoto(row, v[1], context, jstr(r, "imageKey"), regionArtFor(context, jstr(r, "regionKey"), R.drawable.widget_neutral), 500)
        row.setViewVisibility(v[2], if (applyLogo(row, v[2], context, jstr(r, "logoKey"), 18f, (panelW / 2f - 92f).coerceIn(30f, 70f))) View.VISIBLE else View.GONE)
        words(row, v[3], jstr(r, "value"), acc)
        words(row, v[4], jstr(r, "title"))
      }
      addFitRow(views, R.id.cwb_panel, row)
    } else hotels.take(hotelLines).forEach { r ->
      val row = RemoteViews(context.packageName, R.layout.stayodds_widget_custom_hotel)
      applyPhoto(row, R.id.cwh_photo, context, jstr(r, "imageKey"), regionArtFor(context, jstr(r, "regionKey"), R.drawable.widget_neutral), 300)
      words(row, R.id.cwh_title, jstr(r, "title"), ink)
      words(row, R.id.cwh_detail, jstr(r, "detail"), soft)
      words(row, R.id.cwh_value, jstr(r, "value"), panelAcc)
      row.setViewVisibility(R.id.cwh_logo, if (panelW >= 280f && applyLogo(row, R.id.cwh_logo, context, jstr(r, "logoKey"), 22f, 84f)) View.VISIBLE else View.GONE)
      addFitRow(views, R.id.cwb_panel, row)
    }
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
    return true
  }

  private fun render(context: Context, manager: AppWidgetManager, id: Int, fetch: Boolean): Boolean {
    val options = manager.getAppWidgetOptions(id)
    val widthDp = widgetWidthDp(options)
    val heightDp = widgetHeightDp(options)
    val views = RemoteViews(context.packageName, R.layout.stayodds_widget_custom)
    val snap = readSnapshot(context)
    val all = jsonList(snap?.optJSONArray("customWidgets"))
    val choice = readWidgetChoice(context, id)
    val w = (all.firstOrNull { it.optString("id") == choice.customId } ?: all.firstOrNull())?.let { upToNow(snap, it, redrawsHeld(context)) }
    if (w == null) {
      applyBackdrop(views, context, null, regionArtFor(context, "maldives", R.drawable.widget_neutral))
      views.setTextViewText(R.id.cw_title, "Make your own widget")
      views.setTextViewText(R.id.cw_hero_label, "")
      views.setViewVisibility(R.id.cw_hero_label, View.GONE)
      views.setTextViewText(R.id.cw_hero_value, "Say what you want")
      fitTextSp(views, R.id.cw_hero_value, "Say what you want", widgetWidthDp(options) - 28f, 30f)
      views.setTextViewText(R.id.cw_hero_detail, "Open StayOdds, tap Make a widget")
      views.setViewVisibility(R.id.cw_hero_detail, View.VISIBLE)
      views.setOnClickPendingIntent(R.id.cw_root, deepLinkPendingIntent(context, "stayodds://widget-maker", 260))
      manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
      return true
    }
    // under 140 dp there is no room for a map and its words: the photo look instead
    val pins = if (jstr(w, "look") == "map" && heightDp >= 140) mapPinsOf(jsonList(w.optJSONArray("pins"))) else emptyList()
    if (pins.isNotEmpty()) return renderMap(context, manager, id, w, pins, fetch)
    val look = (jstr(w, "look") ?: "photo").let { if (it == "map") "photo" else it }
    if (renderLarge(context, manager, id, w, look, widthDp, heightDp)) return true
    val light = look == "light"
    val acc = if (light) 0xFFE8501A.toInt() else accent(jstr(w, "accent"))
    val ink = if (light) 0xFF000000.toInt() else 0xFFFFFFFF.toInt()
    val soft = if (light) 0x99000000.toInt() else 0xD9FFFFFF.toInt()
    views.setOnClickPendingIntent(R.id.cw_root, deepLinkPendingIntent(context, jstr(w, "deepLink") ?: "stayodds://", 260 + (id % 1000)))

    if (look == "photo") {
      applyBackdrop(views, context, jstr(w, "imageKey"), regionArtFor(context, jstr(w, "regionKey"), R.drawable.widget_neutral))
      views.setViewVisibility(R.id.cw_shade, View.VISIBLE)
    } else {
      val bmp: Bitmap
      if (look == "colour") {
        bmp = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888)
        val paint = android.graphics.Paint()
        paint.shader = android.graphics.LinearGradient(0f, 0f, 64f, 64f, bright(jstr(w, "accent")), deep(jstr(w, "accent")), android.graphics.Shader.TileMode.CLAMP)
        android.graphics.Canvas(bmp).drawRect(0f, 0f, 64f, 64f, paint)
      } else {
        bmp = Bitmap.createBitmap(4, 4, Bitmap.Config.ARGB_8888)
        bmp.eraseColor(if (light) 0xFFFAF6F0.toInt() else deep(jstr(w, "accent")))
      }
      views.setImageViewBitmap(R.id.widget_bg_art, bmp)
      views.setViewVisibility(R.id.cw_shade, View.GONE)
    }
    val hasLogo = look == "photo" && applyLogo(views, R.id.cw_logo, context, jstr(w, "logoKey"), 15f, 90f)
    views.setViewVisibility(R.id.cw_logo, if (hasLogo) View.VISIBLE else View.GONE)
    views.setTextViewText(R.id.cw_title, jstr(w, "title") ?: jstr(w, "name") ?: "My widget")
    views.setTextColor(R.id.cw_title, ink)
    val roomy = widthDp >= 230
    val tall = heightDp >= 200
    val sub = jstr(w, "subtitle")
    views.setTextViewText(R.id.cw_sub, sub ?: "")
    views.setTextColor(R.id.cw_sub, soft)
    views.setViewVisibility(R.id.cw_sub, if (roomy && sub != null) View.VISIBLE else View.GONE)

    val tiles = jsonList(w.optJSONArray("tiles"))
    val hero = w.optJSONObject("hero") ?: tiles.firstOrNull()
    val rest = if (w.has("hero")) tiles else tiles.drop(1)
    views.setTextViewText(R.id.cw_hero_label, (jstr(hero, "label") ?: "").uppercase())
    views.setTextColor(R.id.cw_hero_label, acc)
    views.setTextViewText(R.id.cw_hero_value, valueOf(hero))
    views.setTextColor(R.id.cw_hero_value, ink)
    val hd = jstr(hero, "detail")
    views.setTextViewText(R.id.cw_hero_detail, hd ?: "")
    views.setTextColor(R.id.cw_hero_detail, soft)
    views.setViewVisibility(R.id.cw_hero_detail, if (hd != null) View.VISIBLE else View.GONE)

    // wide: two blocks beside the big one; narrow: one short line under it; tall: a third block and the hotels
    val t1 = rest.getOrNull(0)
    val heroBox = if (roomy && t1 != null) (widthDp - 38f) * 1.3f / 2.3f else widthDp - 28f
    fitTextSp(views, R.id.cw_hero_value, valueOf(hero), heroBox, 34f, 16f)
    val t2 = rest.getOrNull(1)
    if (roomy && t1 != null) {
      views.setViewVisibility(R.id.cw_side, View.VISIBLE)
      views.setViewVisibility(R.id.cw_small_line, View.GONE)
      views.setTextViewText(R.id.cw_t1_label, (jstr(t1, "label") ?: "").uppercase())
      views.setTextColor(R.id.cw_t1_label, acc)
      views.setTextViewText(R.id.cw_t1_value, valueOf(t1))
      views.setTextColor(R.id.cw_t1_value, ink)
      val show2 = t2 != null
      views.setViewVisibility(R.id.cw_t2_label, if (show2) View.VISIBLE else View.GONE)
      views.setViewVisibility(R.id.cw_t2_value, if (show2) View.VISIBLE else View.GONE)
      if (t2 != null) {
        views.setTextViewText(R.id.cw_t2_label, (jstr(t2, "label") ?: "").uppercase())
        views.setTextColor(R.id.cw_t2_label, acc)
        views.setTextViewText(R.id.cw_t2_value, valueOf(t2))
        views.setTextColor(R.id.cw_t2_value, ink)
      }
    } else {
      views.setViewVisibility(R.id.cw_side, View.GONE)
      views.setViewVisibility(R.id.cw_small_line, if (t1 != null) View.VISIBLE else View.GONE)
      if (t1 != null) {
        views.setTextViewText(R.id.cw_small_line, "${jstr(t1, "label") ?: ""} ${valueOf(t1)}")
        views.setTextColor(R.id.cw_small_line, ink)
      }
    }
    val t3 = rest.getOrNull(2)
    views.setViewVisibility(R.id.cw_t3, if (tall && roomy && t3 != null) View.VISIBLE else View.GONE)
    if (t3 != null) {
      views.setTextViewText(R.id.cw_t3, "${jstr(t3, "label") ?: ""}  ${valueOf(t3)}")
      views.setTextColor(R.id.cw_t3, ink)
    }

    val rows = jsonList(w.optJSONArray("rows"))
    // 1.4.6: the hotels as big photo cards, on every size
    val cards = jstr(w, "rowStyle") == "cards" && rows.isNotEmpty()
    val noHero = hero == null
    views.setViewVisibility(R.id.cw_cards, if (cards) View.VISIBLE else View.GONE)
    views.setViewVisibility(R.id.cw_gap, if (cards) View.GONE else View.VISIBLE)
    views.setViewVisibility(R.id.cw_hero_box, if (cards || noHero) View.GONE else View.VISIBLE)
    if (cards) {
      views.setViewVisibility(R.id.cw_side, View.GONE)
      views.setViewVisibility(R.id.cw_small_line, View.GONE)
      views.setViewVisibility(R.id.cw_t3, View.GONE)
      val line = if (hero == null) null else listOfNotNull("${jstr(hero, "label") ?: ""} ${valueOf(hero)}", t1?.let { "${jstr(it, "label") ?: ""} ${valueOf(it)}" }).joinToString("  ·  ")
      views.setTextViewText(R.id.cw_summary, line ?: "")
      views.setTextColor(R.id.cw_summary, ink)
      views.setViewVisibility(R.id.cw_summary, if (line != null && roomy) View.VISIBLE else View.GONE)
      // wide and tall: two rows of two; wide: three in a row; narrow: one above the other
      val a = listOf(R.id.cw_ca1, R.id.cw_ca2, R.id.cw_ca3)
      val b = listOf(R.id.cw_cb1, R.id.cw_cb2)
      val photo = listOf(R.id.cw_ca1_photo, R.id.cw_ca2_photo, R.id.cw_ca3_photo, R.id.cw_cb1_photo, R.id.cw_cb2_photo)
      val title = listOf(R.id.cw_ca1_title, R.id.cw_ca2_title, R.id.cw_ca3_title, R.id.cw_cb1_title, R.id.cw_cb2_title)
      val value = listOf(R.id.cw_ca1_value, R.id.cw_ca2_value, R.id.cw_ca3_value, R.id.cw_cb1_value, R.id.cw_cb2_value)
      // N221: a card is never squashed to a strip: a short widget drops the line under the title, then the title, then the second card
      val short = heightDp < 150
      // large phone text: the cards need that line's height for a name of two lines under the score
      val large = context.resources.configuration.fontScale > 1.05f && heightDp < 200
      if (short || large) views.setViewVisibility(R.id.cw_summary, View.GONE)
      if (heightDp < (if (roomy) 130 else 105)) { views.setViewVisibility(R.id.cw_title, View.GONE); views.setViewVisibility(R.id.cw_sub, View.GONE) }
      val slots: List<Int?> = when {
        !roomy && (short || widthDp < 140) -> listOf(0, null, null, null, null)
        roomy && tall && rows.size > 2 -> listOf(0, 1, null, 2, 3)
        roomy && widthDp < 300 -> listOf(0, 1, null, null, null)
        roomy -> listOf(0, 1, 2, null, null)
        else -> listOf(0, null, null, 1, null)
      }
      (a + b).forEachIndexed { i, cardId ->
        val r = slots[i]?.let { rows.getOrNull(it) }
        if (r == null) {
          views.setViewVisibility(cardId, View.GONE)
        } else {
          views.setViewVisibility(cardId, View.VISIBLE)
          applyPhoto(views, photo[i], context, jstr(r, "imageKey"), regionArtFor(context, jstr(r, "regionKey"), R.drawable.widget_neutral), 500)
          views.setTextViewText(title[i], jstr(r, "title") ?: "")
          views.setFloat(title[i], "setTextSize", if (roomy && rows.size <= 2 && tall) 17f else 13f)
          val v = jstr(r, "value") ?: ""
          views.setTextViewText(value[i], v)
          views.setTextColor(value[i], acc)
          views.setViewVisibility(value[i], if (v.isNotEmpty()) View.VISIBLE else View.GONE)
          // two cards one above the other are low, so the name keeps clear of the score beside it
          val dp = context.resources.displayMetrics.density
          val low = short || (!roomy && heightDp < 230 && widthDp >= 140)
          if (short && widthDp < 140) views.setViewVisibility(value[i], View.GONE)
          views.setViewPadding(title[i], (8 * dp).toInt(), (4 * dp).toInt(), ((if (low && v.isNotEmpty() && !(short && widthDp < 140)) 46 else 8) * dp).toInt(), (6 * dp).toInt())
        }
      }
      views.setViewVisibility(R.id.cw_cards_b, if (slots.drop(3).any { it != null && rows.getOrNull(it) != null }) View.VISIBLE else View.GONE)
    } else {
      views.setViewVisibility(R.id.cw_summary, View.GONE)
    }
    // 1.4.7 small photos (Oliver 17 Dec: "the option of small or large"): on a short widget the hotels come first with
    // their pictures and the big block shrinks to one line under the name; on a tall one the blocks stay and the
    // hotels get big square pictures under them
    val photoList = !cards && rows.isNotEmpty() && !tall
    if (photoList) {
      views.setViewVisibility(R.id.cw_hero_box, View.GONE)
      views.setViewVisibility(R.id.cw_side, View.GONE)
      views.setViewVisibility(R.id.cw_small_line, View.GONE)
      views.setViewVisibility(R.id.cw_t3, View.GONE)
      val line = if (hero == null) null else listOfNotNull("${jstr(hero, "label") ?: ""} ${valueOf(hero)}", t1?.let { "${jstr(it, "label") ?: ""} ${valueOf(it)}" }).joinToString("  ·  ")
      views.setTextViewText(R.id.cw_summary, line ?: "")
      views.setTextColor(R.id.cw_summary, ink)
      views.setViewVisibility(R.id.cw_summary, if (line != null) View.VISIBLE else View.GONE)
    }
    val thumbDp = when {
      cards -> 34f
      photoList -> if (heightDp < 105) 32f else if (roomy) 50f else 40f
      rows.size <= 2 -> 72f
      else -> 52f
    }
    val rowIds = listOf(
      listOf(R.id.cw_r1, R.id.cw_r1_photo, R.id.cw_r1_title, R.id.cw_r1_detail, R.id.cw_r1_value),
      listOf(R.id.cw_r2, R.id.cw_r2_photo, R.id.cw_r2_title, R.id.cw_r2_detail, R.id.cw_r2_value),
      listOf(R.id.cw_r3, R.id.cw_r3_photo, R.id.cw_r3_title, R.id.cw_r3_detail, R.id.cw_r3_value),
    )
    // the list: on a tall widget under the blocks; on any size when the hotels are all it shows
    val showRows = !cards && rows.isNotEmpty()
    views.setViewVisibility(R.id.cw_rows, if (showRows) View.VISIBLE else View.GONE)
    rowIds.forEachIndexed { i, ids ->
      val r = rows.getOrNull(i)
      if (!showRows || r == null || (!tall && i >= 2)) {
        views.setViewVisibility(ids[0], View.GONE)
      } else {
        views.setViewVisibility(ids[0], View.VISIBLE)
        applyPhoto(views, ids[1], context, jstr(r, "imageKey"), regionArtFor(context, jstr(r, "regionKey"), R.drawable.widget_neutral), 300)
        if (android.os.Build.VERSION.SDK_INT >= 31) {
          views.setViewLayoutWidth(ids[1], thumbDp, android.util.TypedValue.COMPLEX_UNIT_DIP)
          views.setViewLayoutHeight(ids[1], thumbDp, android.util.TypedValue.COMPLEX_UNIT_DIP)
          views.setFloat(ids[2], "setTextSize", if (thumbDp >= 70f) 16f else 13f)
          views.setFloat(ids[4], "setTextSize", if (thumbDp >= 70f) 20f else 15f)
        }
        views.setViewVisibility(ids[3], if ((photoList && !roomy) || jstr(r, "detail") == null) View.GONE else View.VISIBLE)
        views.setTextViewText(ids[2], jstr(r, "title") ?: "")
        views.setTextColor(ids[2], ink)
        views.setTextViewText(ids[3], jstr(r, "detail") ?: "")
        views.setTextColor(ids[3], soft)
        views.setTextViewText(ids[4], jstr(r, "value") ?: "")
        views.setTextColor(ids[4], acc)
        // N249: on a narrow widget the score goes under the name, so the name has room and the photo can stay
        val under = photoList && !roomy && jstr(r, "value") != null
        views.setViewVisibility(ids[4], if (under) View.GONE else View.VISIBLE)
        if (under) {
          views.setViewVisibility(ids[3], View.VISIBLE)
          views.setTextViewText(ids[3], jstr(r, "value") ?: "")
          views.setTextColor(ids[3], acc)
          views.setTextViewTextSize(ids[2], android.util.TypedValue.COMPLEX_UNIT_SP, 12f)
          views.setTextViewTextSize(ids[3], android.util.TypedValue.COMPLEX_UNIT_SP, 13f)
        }
      }
    }
    if (photoList && !roomy) views.setInt(R.id.cw_title, "setMaxLines", 1)
    manager.updateAppWidget(id, fitWidget(context, views, manager.getAppWidgetOptions(id)))
    return true
  }
}
