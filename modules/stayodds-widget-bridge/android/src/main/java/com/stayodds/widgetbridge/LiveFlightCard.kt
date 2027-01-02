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
  val over = f.landed || f.stage == FlightStage.CANCELLED || f.stage == FlightStage.DIVERTED
  // the belt and the way out: the card stays open for the first 45 minutes on the ground, then it can be swiped away; so can one
  // with no landing time, or whose landing is only assumed
  val quiet = f.cancelled || f.stage == FlightStage.DIVERTED || (f.landed && (f.assumed || payload["leftAirport"] == true || now - (f.facts.landedAt ?: now) > 45 * 60_000L)) ||
    (now >= f.departMs && !f.landed && f.arriveMs == null)
  // to take-off, then to landing; nothing when there is nothing true to count to
  val goal = f.left?.let { now + it }
  // the time left only when it can be kept right; else Android's own "in 2h", which it moves on by itself and has no seconds
  val steady = LiveFlightTicker.steady(context)
  // calendar days, midnight to midnight, as the app and the widgets count them: at 23:00 a flight at 10:00 three days on read
  // "in 2 days" (28 Dec 2026). The last 24 hours say the time left in words.
  val midnight = { ms: Long -> java.util.Calendar.getInstance().apply { timeInMillis = ms; set(java.util.Calendar.HOUR_OF_DAY, 0); set(java.util.Calendar.MINUTE, 0); set(java.util.Calendar.SECOND, 0); set(java.util.Calendar.MILLISECOND, 0) }.timeInMillis }
  val days = goal?.let { if (it - now < 24 * 3_600_000L) 0 else Math.round((midnight(it) - midnight(now)) / 86_400_000.0).toInt() } ?: 0
  // a day or more out: "in 2 days", as the iPhone's island says it (a ticking clock read "49:12:03", Oliver 14 Dec)
  val sub = listOfNotNull(f.look.under.ifEmpty { f.s("tripName") ?: "StayOdds" }, if (days == 1) f.w("inDay", "in 1 day") else if (days > 1) f.w("inDays", "in {n} days", "n" to days) else f.leftWords.takeIf { steady }).joinToString(" · ")
  // N378: with the phone's letters very large the heading ends in "..." and took the landing time with it: the time goes first then
  val head = f.look.head.let { h ->
    val time = if (context.resources.configuration.fontScale >= 1.5f) Regex("\\d{1,2}:\\d{2}").find(h) else null
    if (time == null || time.range.first == 0) h else "${time.value} · " + h.removeRange(time.range).trim().replace(Regex("[:\\s]+$"), "").replace(Regex("\\s+(à|às|a las|alle|um)$"), "")
  }
  val title = if (f.demo) "DEMO · $head" else head
  val text = f.lines.ifEmpty { f.s("subtitle").orEmpty() }
  // Android takes it away by itself, also when StayOdds is not running or has no internet
  val timeout = (f.endMs - now).coerceAtLeast(1_000L)
  val total = 1000
  // a plane still on the ground has not moved along its line
  val progress = if (f.stage == FlightStage.WAITING) 0 else f.arriveMs?.let { (FlightFacts.along(f.departMs, it, now) * total).toInt() }
  val large = flightLargeIcon(context, f)

  if (Build.VERSION.SDK_INT >= 36 && progress != null && !f.cancelled && f.stage != FlightStage.DIVERTED) {
    val style = android.app.Notification.ProgressStyle()
      .setStyledByProgress(true)
      .setProgressSegments(listOf(android.app.Notification.ProgressStyle.Segment(total).setColor(f.color)))
      .setProgressPoints(listOf(0, total).map { android.app.Notification.ProgressStyle.Point(it).setColor(Color.parseColor("#FF8C5A")) })
      .setProgress(if (f.landed) total else progress)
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
    // never Android's ticking clock: it counts seconds and carries on below zero
    if (goal != null && days == 0 && !steady) b.setWhen(goal).setShowWhen(true) else b.setShowWhen(false)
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
    .setOngoing(!over && !quiet)
    .setOnlyAlertOnce(true)
    .setSilent(true)
    .setContentIntent(pending)
    .setDeleteIntent(gone)
    .setCategory(NotificationCompat.CATEGORY_PROGRESS)
    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
    .setTimeoutAfter(timeout)
    // with StayOdds on the watch, the watch shows its own Ongoing Activity instead of this copy (targets/wear FlightOngoing.kt)
    .extend(NotificationCompat.WearableExtender().setBridgeTag("stayodds_flight"))
  if (progress != null && f.stage in setOf(FlightStage.AIR, FlightStage.DUE, FlightStage.LANDING_NOW)) b.setProgress(total, progress, false)
  if (goal != null && days == 0 && !steady) b.setWhen(goal).setShowWhen(true) else b.setShowWhen(false)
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
