package com.stayodds.widgetbridge

import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * N250 (Oliver 27 Dec 2026): what the plane itself was last heard to be doing: where, how high, how fast, how far to go. It
 * comes with every flight push (JSON made by supabase/functions/_shared/onboard.ts), so it gets through a plane's free
 * messaging Wi-Fi, and only ever says what was heard. The iPhone's PlaneHeard (StayOddsSnapshot.swift) says it the same way.
 * Public: the Home Screen widgets (targets/android-widgets) use it too.
 */
class PlaneHeard private constructor(private val o: JSONObject, private val now: Long) {
  private val at = o.optLong("at", 0L)
  /** out of every receiver's hearing for a while (an ocean, or no Wi-Fi on board): the time it was heard goes with it */
  val old = now - at > 12 * 60_000L
  private val miles = Locale.getDefault().country in setOf("GB", "US", "LR", "MM")
  private fun v(k: String): Double? = if (o.has(k) && !o.isNull(k)) o.optDouble(k).takeIf { !it.isNaN() } else null
  /** N377: "11.900 m" in German: with the English comma it read as 11.9 m. Arabic and Persian keep the figures used everywhere else */
  private val figures = Locale.getDefault().let { if (it.language in setOf("ar", "fa")) Locale.UK else it }
  private fun n(x: Double, step: Int) = String.format(figures, "%,d", Math.round(x / step) * step)
  val height = v("altM")?.takeIf { it > 30 }?.let { if (miles) "${n(it * 3.28084, 100)} ft" else "${n(it, 100)} m" }
  val speed = v("kmh")?.takeIf { it > 30 }?.let { if (miles) "${n(it / 1.609344, 1)} mph" else "${n(it, 1)} km/h" }
  val toGo = v("left")?.takeIf { it > 5 && !old }?.let { (if (miles) "${n(it / 1.609344, 1)} mi" else "${n(it, 1)} km") + " to go" }
  /** "↗" while it climbs, "↘" while it comes down */
  val way = v("climbM")?.takeIf { !old && Math.abs(it) >= 90 }?.let { if (it > 0) "↗ " else "↘ " } ?: ""
  /** "at 14:05" when it was a while ago, else null */
  private val heardAt = if (old) "at " + SimpleDateFormat("HH:mm", Locale.UK).format(Date(at)) else null
  val place = o.optString("over").takeIf { it.isNotBlank() }?.let {
    val short = mapOf("the United Arab Emirates" to "the UAE", "the United Kingdom" to "the UK", "the United States" to "the US")[it] ?: it
    listOfNotNull("Over $short", heardAt).joinToString(" ")
  }

  /** the longest line first, each a fact shorter: where it is matters most, then height, speed, the way still to go. A figure
   *  from a while ago never stands without its time */
  fun lines(): List<String> {
    val h = height?.let { way + it }
    val withPlace = if (place != null || heardAt == null) listOf(listOf(place, h, speed, toGo), listOf(place, h, speed), listOf(place, height)) else emptyList()
    val bare = if (heardAt == null) listOf(listOf(height, speed), listOf(place), listOf(height)) else listOf(listOf(place), listOf(height?.let { "$it $heardAt" }))
    return (withPlace + bare).map { it.filterNotNull().joinToString(" · ") }.filter { it.isNotEmpty() }.distinct()
  }

  /** the longest that is at most this many letters, or null */
  fun line(max: Int): String? = lines().firstOrNull { it.length <= max }

  companion object {
    /** from the push's text or the snapshot's object; null when there is none, or it is over three hours old */
    @JvmStatic fun read(plane: Any?, now: Long = System.currentTimeMillis()): PlaneHeard? = try {
      val o = when (plane) { is JSONObject -> plane; is String -> if (plane.isBlank()) null else JSONObject(plane); else -> null }
      o?.takeIf { now - it.optLong("at", 0L) < 3 * 3_600_000L }?.let { PlaneHeard(it, now) }
    } catch (_: Throwable) { null }
  }
}
