package com.stayodds.widgetbridge

import org.json.JSONObject

/** What the flight card says right now, the same words on every Android version (N92, N257 to N259). The stage is FlightStage's, as in the
 *  widgets. No Android in here, so src/test/FlightStageTest.kt reads every card on the Mac. */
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
  val facts = FlightFacts.ofCard(JSONObject(p.filterValues { it != null }))
  val stage = facts.stage(now)
  /** when the card goes: 60 minutes after landing, 30 after a landing nobody heard */
  val endMs = facts.ends
  val over = stage == FlightStage.OVER
  val landed = stage == FlightStage.LANDED
  /** nobody heard it land */
  val assumed = facts.assumed(now)
  val demo = s("statusLabel")?.uppercase() == "DEMO"
  val cancelled = p["cancelled"] == true
  val from = s("fromCode").orEmpty()
  val to = s("toCode").orEmpty()
  val code = s("flightCode") ?: w("yourFlight", "Your flight")
  private val hotel = s("hotelName")
  private val toCity = s("toCity")
  private val route = if (from.isNotEmpty() && to.isNotEmpty()) "$from → $to" else null

  /** minutes late against the timetable: leaving before take-off, landing after it */
  val late: Int = run {
    val out = stage == FlightStage.BEFORE || stage == FlightStage.BOARDING || stage == FlightStage.WAITING
    val sched = ms(if (out) "schedDepartAtMs" else "schedArriveAtMs")
    val t = if (out) departMs else arriveMs
    if (sched != null && t != null) ((t - sched) / 60_000L).toInt() else 0
  }
  /** one flight colour everywhere (Oliver 20 Dec): green, amber 15+ minutes late, red 45+, cancelled or diverted */
  val color: Int = when {
    cancelled || late >= 45 || stage == FlightStage.DIVERTED -> 0xFFFF5147.toInt()
    late >= 15 -> 0xFFFFA31A.toInt()
    // only the timetable so far: no flight colour, as on the iPhone's card and the widgets (N254)
    late < 5 && !demo && p["liveKnown"] != true && (now < departMs || stage == FlightStage.DUE || (assumed && !facts.wasUp)) -> 0xFF6B5C4F.toInt()
    else -> 0xFF34C76F.toInt()
  }
  private fun mins(m: Int) = if (m >= 60) "${m / 60}h ${m % 60}m" else "${m}m"
  private val lateWords = if (late >= 5) w("late", "{time} late", "time" to mins(late)) else null
  private fun terminal(t: String) = w("terminal", "Terminal {n}", "n" to t.removePrefix("T").trim())

  /** what there is still to count to: leaving, then landing; null once it is down, late to leave or called off */
  val left: Long? = facts.left(now)
  /** "8 minutes", "2 hr 5 min" */
  val leftWords: String? = left?.takeIf { it < 24 * 3_600_000L }?.let {
    val (h, m) = TimeLeft.parts(it)
    if (h == 0) (if (m == 1) w("oneMinute", "1 minute") else w("minutes", "{n} minutes", "n" to m)) else if (m == 0) w("hours", "{h} hr", "h" to h) else w("hourMin", "{h} hr {m} min", "h" to h, "m" to m)
  }

  private fun row(vararg x: String?) = x.filterNotNull().filter { it.isNotBlank() }.joinToString(" · ")
  /** the "Boarding soon" message: what to know on the way to the gate */
  val boarding: String = row(lateWords, s("departTime")?.let { w("departs", "Departs {time}", "time" to it) }, s("gate")?.let { code }, s("terminal")?.let { terminal(it) }, s("seat")?.let { w("seat", "Seat {n}", "n" to it) })

  /**
   * The card since 1.8.8 (Oliver chose it on 30 Dec 2026): what matters now as the heading, the flight under it, then two lines.
   * Android draws at most two lines of text, ignores big or coloured letters, and one picture, so the picture says it large:
   * a gate sign, the plane, a belt sign, the place you land.
   */
  class Look(val head: String, val under: String, val first: String, val second: String, val chip: String?, val sign: Pair<String, String>? = null, val care: Boolean = false, val picture: String = "plane")
  val look: Look = run {
    val under = row(code.takeIf { s("flightCode") != null }, route)
    val leaves = s("departTime")?.let { w("leaves", "Leaves {time}", "time" to it) }
    val gate = s("gate")
    val was = s("gateWas")?.takeIf { gate != null && it != gate }
    val how = lateWords ?: if (p["liveKnown"] == true && late > -5) w("onTime", "On time") else null
    val from2 = row(s("terminal")?.let { terminal(it) }, s("seat")?.let { w("seat", "Seat {n}", "n" to it) })
    val land = s("arriveTime")
    val landT = s("arriveTerminal")?.let { terminal(it) }
    val home = s("homeArrive")
    val lands = land?.let { w("lands", "Lands {time}", "time" to it) }
    val due = land?.let { w("dueLand", "Due to land {time}", "time" to it) }
    val toTheCity = toCity?.let { w("toCity", "to {city}", "city" to it) }
    val sign = gate?.let { w("gateSign", "Gate") to it }
    val chipGate = gate?.takeIf { it.length <= 7 } ?: s("departTime")
    val belt = s("baggage")
    when (stage) {
      FlightStage.CANCELLED -> Look(w("cancelled", "Cancelled"), under, w("cancelledMore", "Check the airline app for your new flight"), "", null, picture = "place")
      FlightStage.DIVERTED -> Look((s("divertedCity") ?: s("divertedTo"))?.let { w("divertedTo", "Diverted to {city}", "city" to it) } ?: w("diverted", "Diverted"), under, w("cancelledMore", "Check the airline app for your new flight"), "", null)
      FlightStage.BEFORE -> if (gate == null) Look(leaves ?: toTheCity ?: under, under, row(how, if (p["liveKnown"] == true && departMs - now < 4 * 3_600_000L) w("noGate", "Gate not shown yet") else lands), from2, s("departTime"))
        else Look(
          if (was != null) w("newGate", "New gate {n}", "n" to gate) else if (departMs - now < 2 * 3_600_000L) w("goGate", "Go to gate {n}", "n" to gate) else w("gate", "Gate {n}", "n" to gate),
          under, row(leaves, how), row(from2, was?.let { w("wasGate", "was {n}", "n" to it) }), chipGate, sign, care = was != null)
      FlightStage.BOARDING -> Look(row(w("boarding", "Boarding soon"), gate), under, row(leaves, how), from2, chipGate, sign)
      FlightStage.WAITING -> Look(w("waiting", "Waiting to take off"), under, due ?: toTheCity.orEmpty(), row(lateWords, landT, home), land)
      FlightStage.AIR -> Look(lands ?: w("inAir", "In the air"), under,
        PlaneHeard.read(p["plane"], now)?.line(44) ?: row(if (land != null) w("inAir", "In the air") else null, toTheCity), row(lateWords, landT, home), land)
      FlightStage.DUE -> Look(due ?: toTheCity ?: under, under, if (due != null) toTheCity.orEmpty() else leaves.orEmpty(), row(lateWords, landT, home), land)
      FlightStage.LANDING_NOW -> Look(w("landingNow", "Landing now"), under, row(toTheCity), row(landT, home), null)
      else -> if (assumed) Look(w("landed", "Landed"), under, toCity?.let { w("welcome", "Welcome to {city}", "city" to it) }.orEmpty(), home.orEmpty(), null, picture = "place")
      else if (p["leftAirport"] == true && hotel != null) Look(w("onTheWay", "On the way to {hotel}", "hotel" to hotel), under, land?.let { w("landedAt", "Landed {time}", "time" to it) }.orEmpty(), toCity.orEmpty(), null, picture = "place")
      else {
        // "Landed" stands once: with no city to welcome you to, the time is beside it in the heading
        val landedAt = land?.let { w("landedAt", "Landed {time}", "time" to it) }
        val welcome = toCity?.let { w("welcome", "Welcome to {city}", "city" to it) }
        val hello = welcome ?: if (belt != null && landedAt != null) "" else landedAt ?: w("landed", "Landed")
        // home's clock stays when it differs (1 Jan 2027)
        val end = row(landT, landedAt?.takeIf { it != hello }, home)
        if (belt != null) Look(w("bags", "Bags on belt {n}", "n" to belt), under, hello, end, w("belt", "Belt {n}", "n" to belt).takeIf { it.length <= 7 }, w("beltSign", "Belt") to belt)
        else Look(hello, under, end, hotel?.let { w("next", "Next: {hotel}", "hotel" to it) }.orEmpty(), null, picture = "place")
      }
    }
  }
  val lines get() = listOf(look.first, look.second).filter { it.isNotBlank() }.joinToString("\n")
}
