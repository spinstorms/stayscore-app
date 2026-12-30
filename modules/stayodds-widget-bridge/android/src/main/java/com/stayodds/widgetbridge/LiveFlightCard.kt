@file:android.annotation.SuppressLint("MissingPermission", "NewApi")

package com.stayodds.widgetbridge

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import java.io.File
import org.json.JSONObject

/** What the flight card says right now, the same words on every Android version (N92, N257 to N259). */
internal class FlightWords(private val p: Map<String, Any?>, val now: Long) {
  private val own = try { JSONObject((p["words"] as? String) ?: "{}") } catch (_: Throwable) { JSONObject() }
  /** in the app's language: lib/widgetSync.ts sends the words, English when it doesn't */
  fun w(key: String, english: String, vararg v: Pair<String, Any>): String {
    var t = own.optString(key).ifBlank { english }
    for ((k, x) in v) t = t.replace("{$k}", x.toString())
    return t
  }
  fun s(k: String) = (p[k] as? String)?.takeIf { it.isNotBlank() && it != "null" }
  private fun ms(k: String) = (p[k] as? Number)?.toLong()?.takeIf { it > 0 }

  val departMs = ms("departAtMs") ?: 0L
  /** null when the timetable has no landing time: nothing is made up */
  val arriveMs = ms("arriveAtMs")?.takeIf { it > departMs }
  /** when the card is over: two hours after landing */
  val endMs = (arriveMs ?: (departMs + 12 * 3_600_000L)) + 2 * 3_600_000L
  val demo = s("statusLabel")?.uppercase() == "DEMO"
  val cancelled = p["cancelled"] == true
  val phase = when {
    now < departMs - 45 * 60_000L -> "before"
    now < departMs -> "boarding"
    // while the flight data still says it is in the air, never "Landed" for the first 20 minutes past the landing time
    s("phase") == "landed" || (arriveMs != null && now >= arriveMs + (if (s("phase") == "air") 20 * 60_000L else 0L)) -> "landed"
    else -> "air"
  }
  val from = s("fromCode").orEmpty()
  val to = s("toCode").orEmpty()
  val code = s("flightCode") ?: w("yourFlight", "Your flight")
  private val hotel = s("hotelName")
  private val toCity = s("toCity")
  private val route = if (from.isNotEmpty() && to.isNotEmpty()) "$from → $to" else null

  /** minutes late against the timetable: leaving before take-off, landing after it */
  val late: Int = run {
    val sched = ms(if (now < departMs) "schedDepartAtMs" else "schedArriveAtMs")
    val t = if (now < departMs) departMs else arriveMs
    if (sched != null && t != null) ((t - sched) / 60_000L).toInt() else 0
  }
  /** one flight colour everywhere (Oliver 20 Dec): green, amber 15+ minutes late, red 45+ or cancelled */
  val color: Int = when {
    cancelled || late >= 45 -> Color.parseColor("#FF5147")
    late >= 15 -> Color.parseColor("#FFA31A")
    // only the timetable so far: no flight colour, as on the iPhone's card and the widgets (N254)
    late < 5 && now < departMs && !demo && p["liveKnown"] != true -> Color.parseColor("#6B5C4F")
    else -> Color.parseColor("#34C76F")
  }
  private fun mins(m: Int) = if (m >= 60) "${m / 60}h ${m % 60}m" else "${m}m"
  private val lateWords = if (late >= 5) w("late", "{time} late", "time" to mins(late)) else null
  private fun terminal(t: String) = w("terminal", "Terminal {n}", "n" to t.removePrefix("T").trim())

  val title: String
  val text: String
  /** the status bar's pill: Android shows it whole only up to 7 letters */
  val chip: String?

  init {
    val departs = s("departTime")?.let { w("departs", "Departs {time}", "time" to it) }
    val gate = s("gate")?.let { w("gate", "Gate {n}", "n" to it) }
    val seat = s("seat")?.let { w("seat", "Seat {n}", "n" to it) }
    val belt = s("baggage")?.let { w("belt", "Belt {n}", "n" to it) }
    val land = s("arriveTime")
    fun row(vararg x: String?) = x.filterNotNull().filter { it.isNotBlank() }.joinToString(" · ")
    if (cancelled) {
      title = row(code, w("cancelled", "Cancelled"))
      text = row(w("cancelledMore", "Check the airline app for your new flight"), route)
      chip = null
    } else when (phase) {
      "before" -> {
        title = row(code, departs ?: route)
        // the line above is the trip's name: "London to Mexico City" over "to Mexico City" said it twice (Oliver's Pixel, 29 Dec 2026)
        val named = toCity != null && s("tripName")?.contains(toCity, ignoreCase = true) == true
        val going = if (named && land != null) w("lands", "Lands {time}", "time" to land) else toCity?.let { w("toCity", "to {city}", "city" to it) } ?: route
        text = row(lateWords, going, s("terminal")?.let { terminal(it) }, gate, seat)
        chip = s("departTime")
      }
      "boarding" -> {
        title = row(w("boarding", "Boarding soon"), gate ?: code)
        text = row(lateWords, departs, if (gate != null) code else null, s("terminal")?.let { terminal(it) }, seat)
        chip = s("departTime")
      }
      "air" -> {
        title = row(code, route)
        // N250: where it is, how high and how fast, on its own line
        val lands = row(land?.let { w("lands", "Lands {time}", "time" to it) + (toCity?.let { c -> " $c" } ?: "") }, lateWords, s("arriveTerminal")?.let { terminal(it) }, s("homeArrive"))
        text = PlaneHeard.read(p["plane"], now)?.line(46)?.let { listOf(it, lands).filter { x -> x.isNotEmpty() }.joinToString("\n") } ?: lands.ifEmpty { w("inAir", "In the air") }
        chip = land // the time alone: "Lands 21:35" was too long, so Android showed an empty chip
      }
      else -> {
        val away = p["leftAirport"] == true && hotel != null
        title = if (away) w("onTheWay", "On the way to {hotel}", "hotel" to hotel!!) else toCity?.let { w("welcome", "Welcome to {city}", "city" to it) } ?: row(code, w("landed", "Landed"))
        text = if (away) row(land?.let { w("landedAt", "Landed {time}", "time" to it) }, toCity)
          else row(belt, land?.let { w("landedAt", "Landed {time}", "time" to it) }, s("arriveTerminal")?.let { terminal(it) }, hotel?.let { w("next", "Next: {hotel}", "hotel" to it) })
        chip = if (away) null else belt?.takeIf { it.length <= 7 }
      }
    }
  }

  /**
   * The card since 1.8.8 (Oliver chose it on 30 Dec 2026): what matters now as the heading, the flight under it, then two lines.
   * Android draws at most two lines of text, ignores big or coloured letters, and one picture, so the picture says it large:
   * a gate sign, the plane, a belt sign, the place you land.
   */
  class Look(val head: String, val under: String, val first: String, val second: String, val chip: String?, val sign: Pair<String, String>? = null, val care: Boolean = false, val picture: String = "plane")
  val look: Look = run {
    fun row(vararg x: String?) = x.filterNotNull().filter { it.isNotBlank() }.joinToString(" · ")
    val under = row(code.takeIf { s("flightCode") != null }, route)
    val leaves = s("departTime")?.let { w("leaves", "Leaves {time}", "time" to it) }
    val gate = s("gate")
    val was = s("gateWas")?.takeIf { gate != null && it != gate }
    val how = lateWords ?: if (p["liveKnown"] == true && late > -5) w("onTime", "On time") else null
    val from2 = row(s("terminal")?.let { terminal(it) }, s("seat")?.let { w("seat", "Seat {n}", "n" to it) })
    val land = s("arriveTime")
    val landT = s("arriveTerminal")?.let { terminal(it) }
    val toTheCity = toCity?.let { w("toCity", "to {city}", "city" to it) }
    val sign = gate?.let { w("gateSign", "Gate") to it }
    val chipGate = gate?.takeIf { it.length <= 7 } ?: s("departTime")
    val belt = s("baggage")
    when {
      cancelled -> Look(w("cancelled", "Cancelled"), under, w("cancelledMore", "Check the airline app for your new flight"), "", null, picture = "place")
      phase == "before" && gate == null -> Look(leaves ?: toTheCity ?: under, under, row(how, if (departMs - now < 4 * 3_600_000L) w("noGate", "Gate not shown yet") else land?.let { w("lands", "Lands {time}", "time" to it) }), from2, s("departTime"))
      phase == "before" -> Look(
        if (was != null) w("newGate", "New gate {n}", "n" to gate!!) else if (departMs - now < 2 * 3_600_000L) w("goGate", "Go to gate {n}", "n" to gate!!) else w("gate", "Gate {n}", "n" to gate!!),
        under, row(leaves, how), row(from2, was?.let { w("wasGate", "was {n}", "n" to it) }), chipGate, sign, care = was != null)
      phase == "boarding" -> Look(row(w("boarding", "Boarding soon"), gate), under, row(leaves, how), from2, chipGate, sign)
      phase == "air" -> Look(land?.let { w("lands", "Lands {time}", "time" to it) } ?: w("inAir", "In the air"), under,
        PlaneHeard.read(p["plane"], now)?.line(44) ?: row(if (land != null) w("inAir", "In the air") else null, toTheCity), row(lateWords, landT, s("homeArrive")), land)
      p["leftAirport"] == true && hotel != null -> Look(w("onTheWay", "On the way to {hotel}", "hotel" to hotel), under, land?.let { w("landedAt", "Landed {time}", "time" to it) }.orEmpty(), toCity.orEmpty(), null, picture = "place")
      else -> {
        val hello = toCity?.let { w("welcome", "Welcome to {city}", "city" to it) } ?: w("landed", "Landed")
        val end = row(landT, land?.let { w("landedAt", "Landed {time}", "time" to it) })
        if (belt != null) Look(w("bags", "Bags on belt {n}", "n" to belt), under, hello, end, w("belt", "Belt {n}", "n" to belt).takeIf { it.length <= 7 }, w("beltSign", "Belt") to belt)
        else Look(hello, under, end, hotel?.let { w("next", "Next: {hotel}", "hotel" to it) }.orEmpty(), null, picture = "place")
      }
    }
  }
  val lines get() = listOf(look.first, look.second).filter { it.isNotBlank() }.joinToString("\n")
}

/** The flight's notification: Android 16 draws the plane on a progress bar, older versions the same words with a plain bar. */
internal fun buildFlightNotification(context: Context, payload: Map<String, Any?>, now: Long = System.currentTimeMillis()): android.app.Notification {
  liveChannel(context) // a push or the ticker can be first after an update
  val f = FlightWords(payload, now)
  val open = Intent(Intent.ACTION_VIEW, Uri.parse(f.s("deepLink") ?: "stayodds://flights")).apply {
    setPackage(context.packageName)
    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
  }
  val pending = PendingIntent.getActivity(context, LIVE_NOTIFICATION_ID, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  val gone = LiveFlightTicker.swiped(context)
  val over = f.cancelled || f.phase == "landed"
  // the belt and the way out: the card stays open for the first 45 minutes on the ground, then it can be swiped away
  val quiet = f.cancelled || (f.phase == "landed" && (payload["leftAirport"] == true || now - (f.arriveMs ?: now) > 45 * 60_000L))
  // counts down to take-off, then to landing; no clock when there is nothing to count to
  val goal = if (over) null else if (now < f.departMs) f.departMs else f.arriveMs
  // calendar days, midnight to midnight, as the app and the widgets count them: at 23:00 a flight at 10:00 three days on read
  // "in 2 days" (28 Dec 2026). The last 24 hours keep the ticking clock.
  val midnight = { ms: Long -> java.util.Calendar.getInstance().apply { timeInMillis = ms; set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0); set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0) }.timeInMillis }
  val days = goal?.let { if (it - now < 24 * 3_600_000L) 0 else Math.round((midnight(it) - midnight(now)) / 86_400_000.0).toInt() } ?: 0
  // a day or more out: "in 2 days", as the iPhone's island says it (a ticking clock read "49:12:03", Oliver 14 Dec)
  val sub = listOfNotNull(f.look.under.ifEmpty { f.s("tripName") ?: "StayOdds" }, if (days == 1) f.w("inDay", "in 1 day") else if (days > 1) f.w("inDays", "in {n} days", "n" to days) else null).joinToString(" · ")
  val title = if (f.demo) "DEMO · ${f.look.head}" else f.look.head
  val text = f.lines.ifEmpty { f.s("subtitle").orEmpty() }
  val timeout = if (over) 2 * 3_600_000L else (f.endMs - now).coerceAtLeast(60_000L)
  val total = 1000
  val progress = f.arriveMs?.let { (((now - f.departMs).toDouble() / (it - f.departMs)) * total).toInt().coerceIn(0, total) }
  val large = flightLargeIcon(context, f)

  if (Build.VERSION.SDK_INT >= 36 && progress != null && !f.cancelled) {
    val style = android.app.Notification.ProgressStyle()
      .setStyledByProgress(true)
      .setProgressSegments(listOf(android.app.Notification.ProgressStyle.Segment(total).setColor(f.color)))
      .setProgressPoints(listOf(0, total).map { android.app.Notification.ProgressStyle.Point(it).setColor(Color.parseColor("#FF8C5A")) })
      .setProgress(if (f.phase == "landed") total else progress)
    val plane = context.resources.getIdentifier("stayodds_plane", "drawable", context.packageName)
    // the plane on a circle with a white rim, so it stands apart from the bar in the same colour (Oliver 19 Dec)
    if (plane != 0) {
      try { style.setProgressTrackerIcon(android.graphics.drawable.Icon.createWithBitmap(planeBadge(context, plane, f.color))) }
      catch (_: Throwable) { style.setProgressTrackerIcon(android.graphics.drawable.Icon.createWithResource(context, plane)) }
    }
    // the big airport codes at each end of the bar, as on the iPhone card
    try {
      if (f.from.isNotEmpty()) style.setProgressStartIcon(android.graphics.drawable.Icon.createWithBitmap(codeBadge(f.from, f.color)))
      if (f.to.isNotEmpty()) style.setProgressEndIcon(android.graphics.drawable.Icon.createWithBitmap(codeBadge(f.to, f.color)))
    } catch (_: Throwable) {}
    val b = android.app.Notification.Builder(context, LIVE_CHANNEL_ID)
      .setSmallIcon(R.drawable.stayodds_stat_plane)
      .setContentTitle(title)
      .setContentText(text)
      .setSubText(sub)
      .setColor(f.color)
      .setOngoing(!quiet)
      .setOnlyAlertOnce(true)
      .setContentIntent(pending)
      .setDeleteIntent(gone)
      .setCategory(android.app.Notification.CATEGORY_PROGRESS)
      .setVisibility(android.app.Notification.VISIBILITY_PUBLIC)
      .setStyle(style)
      .setTimeoutAfter(timeout)
    @Suppress("DEPRECATION")
    b.extend(android.app.Notification.WearableExtender().setBridgeTag("stayodds_flight"))
    if (goal != null && days == 0) b.setWhen(goal).setUsesChronometer(true).setChronometerCountDown(true).setShowWhen(true) else b.setShowWhen(false)
    // the status-bar chip (Android 16 Live Updates): the next time that matters
    if (f.look.chip != null) try { b.setShortCriticalText(f.look.chip) } catch (_: Throwable) {}
    b.extras.putBoolean("android.requestPromotedOngoing", true)
    if (large != null) b.setLargeIcon(sharpIcon(large))
    return b.build()
  }

  val b = NotificationCompat.Builder(context, LIVE_CHANNEL_ID)
    .setSmallIcon(R.drawable.stayodds_stat_plane)
    .setContentTitle(title)
    .setContentText(text.replace("\n", " · "))
    .setStyle(NotificationCompat.BigTextStyle().bigText(text))
    .setSubText(sub)
    .setColor(f.color)
    .setOngoing(!over)
    .setOnlyAlertOnce(true)
    .setSilent(true)
    .setContentIntent(pending)
    .setDeleteIntent(gone)
    .setCategory(NotificationCompat.CATEGORY_PROGRESS)
    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
    .setTimeoutAfter(timeout)
    // with StayOdds on the watch, the watch shows its own Ongoing Activity instead of this copy (targets/wear FlightOngoing.kt)
    .extend(NotificationCompat.WearableExtender().setBridgeTag("stayodds_flight"))
  if (progress != null && f.phase == "air" && !f.cancelled) b.setProgress(total, progress, false)
  if (goal != null && days == 0) {
    b.setWhen(goal).setShowWhen(true).setUsesChronometer(true)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) b.setChronometerCountDown(true)
  } else b.setShowWhen(false)
  if (large != null) b.setLargeIcon(sharpIcon(large))
  return b.build()
}

/** the card's one picture: a gate or belt sign, the airline's own plane, or the place you fly to; the airline's logo only when there is none */
private fun flightLargeIcon(context: Context, f: FlightWords): Bitmap? {
  f.look.sign?.let { (word, big) -> return signPicture(word, big, f.look.care) }
  fun plane() = f.s("planePhoto")?.let { k -> try { context.assets.open("plane-photos/$k.webp").use { wide(android.graphics.BitmapFactory.decodeStream(it, null, android.graphics.BitmapFactory.Options().apply { inSampleSize = 2 })) } } catch (_: Throwable) { null } }
  fun place() = wide(savedPhoto(context, f.s("imageKey"), 1))
  (if (f.look.picture == "plane") plane() ?: place() else place() ?: plane())?.let { return it }
  val res = f.s("airlineLogoKey")?.let { context.resources.getIdentifier(it, "drawable", context.packageName) } ?: 0
  return if (res != 0) logoTile(context, res) else null
}

/** Android shrinks a plain picture to 48 dp tall and then stretches it back on the card, so "B42" was blurry (Oliver's Pixel,
 *  30 Dec 2026). Handed over as a picture file it keeps every dot. */
internal fun sharpIcon(b: Bitmap): android.graphics.drawable.Icon {
  val out = java.io.ByteArrayOutputStream()
  if (Build.VERSION.SDK_INT >= 30) b.compress(Bitmap.CompressFormat.WEBP_LOSSY, 92, out) else b.compress(Bitmap.CompressFormat.PNG, 100, out)
  val d = out.toByteArray()
  return android.graphics.drawable.Icon.createWithData(d, 0, d.size)
}

private const val PIC_W = 480
private const val PIC_H = 300

/** the middle of a photo, in the card's own shape */
private fun wide(b: Bitmap?): Bitmap? {
  if (b == null) return null
  val scale = maxOf(PIC_W / b.width.toFloat(), PIC_H / b.height.toFloat())
  val w = b.width * scale; val h = b.height * scale
  val out = Bitmap.createBitmap(PIC_W, PIC_H, Bitmap.Config.ARGB_8888)
  android.graphics.Canvas(out).drawBitmap(b, null, android.graphics.RectF((PIC_W - w) / 2, (PIC_H - h) / 2, (PIC_W + w) / 2, (PIC_H + h) / 2), android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG))
  return out
}

/** an airport sign: a small word over a large number. Travel's teal; the care colours when the gate has changed (DESIGN.md) */
private fun signPicture(word: String, big: String, care: Boolean): Bitmap {
  val out = Bitmap.createBitmap(PIC_W, PIC_H, Bitmap.Config.ARGB_8888)
  val c = android.graphics.Canvas(out)
  c.drawColor(Color.parseColor(if (care) "#FFE3B8" else "#0B6E73"))
  val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
  p.color = if (care) Color.parseColor("#5A2E05") else Color.WHITE
  p.textAlign = android.graphics.Paint.Align.CENTER
  p.typeface = android.graphics.Typeface.create("sans-serif-black", android.graphics.Typeface.BOLD)
  fun fit(t: String, size: Float) { p.textSize = size; val w = p.measureText(t); if (w > PIC_W * 0.88f) p.textSize = size * PIC_W * 0.88f / w }
  val top = word.uppercase()
  fit(top, 70f)
  c.drawText(top, PIC_W / 2f, 90f, p)
  fit(big, 195f)
  // in the middle of the room under the word, whatever its size
  c.drawText(big, PIC_W / 2f, 188f - (p.ascent() + p.descent()) / 2f, p)
  return out
}

/** a logo on a white tile with rounded corners */
internal fun logoTile(context: Context, res: Int): Bitmap? = try {
  android.graphics.BitmapFactory.decodeResource(context.resources, res)?.let { logo ->
    val size = 192
    val tile = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = android.graphics.Canvas(tile)
    val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.FILTER_BITMAP_FLAG)
    paint.color = Color.WHITE
    canvas.drawRoundRect(0f, 0f, size.toFloat(), size.toFloat(), 36f, 36f, paint)
    val pad = 22f
    val scale = minOf((size - 2 * pad) / logo.width, (size - 2 * pad) / logo.height)
    val w = logo.width * scale
    val h = logo.height * scale
    canvas.drawBitmap(logo, null, android.graphics.RectF((size - w) / 2f, (size - h) / 2f, (size + w) / 2f, (size + h) / 2f), paint)
    tile
  }
} catch (_: Throwable) { null }

/** a photo the app keeps for the widgets, by its key */
internal fun savedPhoto(context: Context, key: String?, sample: Int): Bitmap? {
  if (key.isNullOrBlank()) return null
  return try {
    val dir = File(context.filesDir, "widget-images")
    listOf(File(dir, "$key.jpg"), File(dir, "h_${key.replace(Regex("[^A-Za-z0-9_-]"), "_").take(70)}.jpg")).firstOrNull { it.exists() }
      ?.let { android.graphics.BitmapFactory.decodeFile(it.path, android.graphics.BitmapFactory.Options().apply { inSampleSize = sample }) }
  } catch (_: Throwable) { null }
}

/** A round badge with an airport code ("LHR") for each end of the progress bar. Android draws these in a square, so
 * the badge is square and the code is sized to fit (a wide badge came out squashed, "WAV", Oliver 19 Dec). */
private fun codeBadge(code: String, color: Int): android.graphics.Bitmap {
  val size = 96
  val bmp = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888)
  val c = android.graphics.Canvas(bmp)
  val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
  p.color = color
  c.drawCircle(size / 2f, size / 2f, size / 2f, p)
  p.color = Color.WHITE
  p.textAlign = android.graphics.Paint.Align.CENTER
  p.typeface = android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD)
  val text = code.take(4).uppercase()
  p.textSize = 34f
  val maxW = size * 0.78f
  val tw = p.measureText(text)
  if (tw > maxW) p.textSize = p.textSize * maxW / tw
  val y = size / 2f - (p.descent() + p.ascent()) / 2f
  c.drawText(text, size / 2f, y, p)
  return bmp
}

/** The moving plane: white plane on a circle in the flight colour, with a white rim. */
private fun planeBadge(context: android.content.Context, planeRes: Int, color: Int): android.graphics.Bitmap {
  val size = 96
  val bmp = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888)
  val c = android.graphics.Canvas(bmp)
  val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
  p.color = Color.WHITE
  c.drawCircle(size / 2f, size / 2f, size / 2f, p)
  p.color = color
  c.drawCircle(size / 2f, size / 2f, size / 2f - 7f, p)
  val d = context.resources.getDrawable(planeRes, null).mutate()
  d.setTint(Color.WHITE)
  val inset = 24
  d.setBounds(inset, inset, size - inset, size - inset)
  d.draw(c)
  return bmp
}
