package com.stayodds.widgetbridge

import org.json.JSONObject

/**
 * One flight, one answer (1 Jan 2027, the iPhone's N367 in targets/widgets/StayOddsSnapshot.swift): where a flight is, for the live
 * notification and every Home Screen widget. Nobody works it out for themselves. Plain Kotlin with no Android in it, so
 * src/test/FlightStageTest.kt runs on the Mac. Public: the widgets (targets/android-widgets) use it too.
 */
enum class FlightStage {
  BEFORE, BOARDING,
  /** past its time and known to be still on the ground */
  WAITING,
  /** heard to have left */
  AIR,
  /** past its leaving time and nobody has heard anything, until its landing time: "Due to land 20:40", never "Lands in" */
  DUE,
  /** about to land, or up to five minutes late and heard in the air in the last ten */
  LANDING_NOW,
  /** down: heard to be, or its landing time has come and nobody says it is still up (FlightFacts.landedAt is null then) */
  LANDED,
  CANCELLED, DIVERTED,
  /** time to make way for the next flight, the hotel or the trip */
  OVER
}

/** What is known of a flight. Everything heard carries its moment, so old news never stands as new. All times in ms. */
data class FlightFacts(
  val depart: Long,
  /** null when nobody knows when it lands */
  val arrive: Long? = null,
  /** a boat, a train or a car: nobody hears those, so they go by the clock alone */
  val isFlight: Boolean = true,
  val cancelled: Boolean = false,
  val diverted: Boolean = false,
  /** last known to be on the ground where it leaves from */
  val downAt: Long? = null,
  /** when it took off, or was first said to be up */
  val leftAt: Long? = null,
  val landedAt: Long? = null,
  /** last heard in the air */
  val planeAt: Long? = null,
  /** with no arrival time: the guess the app saved, when it makes way and nothing more */
  val guess: Long? = null,
  /** false for a friend's or family's flight that is followed */
  val mine: Boolean = true,
) {
  /** the same number flies every day: only what was heard since this one left */
  private val heardUp: Long? = planeAt?.takeIf { it >= depart - 15 * MIN }
  /** it was heard in the air or taking off: a landing nobody heard keeps the colour it had then */
  val wasUp: Boolean = heardUp != null || leftAt != null
  /** the newest word that it is up, by `now` */
  private fun up(now: Long): Long? = listOfNotNull(heardUp, leftAt).filter { it <= now + MIN }.maxOrNull()
  /** until when a word from the ground holds: 30 minutes, or 15 past the leaving time when it is from before that */
  private val groundUntil: Long? = downAt?.let { if (it < depart) minOf(it + 30 * MIN, depart + 15 * MIN) else it + 30 * MIN }
  /** "Landing now" past the landing time: only for a plane heard in the air in the last ten minutes, and at most five past the landing
   *  time or that last word (Oliver, 1 Jan 2027: with nothing heard it says "Landed" at the landing time) */
  private val landingUntil: Long? = if (arrive == null || heardUp == null) arrive else maxOf(arrive, minOf(maxOf(arrive, heardUp) + 5 * MIN, heardUp + 10 * MIN))

  /** when it makes way: 60 minutes after a landing that was heard, 30 after one that is only assumed */
  val ends: Long = run {
    val lastUp = listOfNotNull(heardUp, leftAt).maxOrNull()
    when {
      landedAt != null -> landedAt + HOUR
      cancelled -> minOf(depart + 3 * HOUR, arrive?.plus(HOUR) ?: Long.MAX_VALUE)
      !isFlight -> arrive?.plus(3 * HOUR) ?: guess ?: (depart + HOUR)
      diverted -> (arrive ?: (depart + 5 * HOUR)) + HOUR
      else -> listOfNotNull(
        arrive?.let { maxOf(it, heardUp ?: it) + 30 * MIN } ?: lastUp?.plus(16 * HOUR) ?: (depart + 5 * HOUR),
        groundUntil?.takeIf { downAt != null && downAt > (up(downAt) ?: Long.MIN_VALUE) && downAt > (heardUp ?: Long.MIN_VALUE) },
      ).max()
    }
  }

  fun stage(now: Long): FlightStage {
    if (now >= ends) return FlightStage.OVER
    if (cancelled) return FlightStage.CANCELLED
    if (diverted) return FlightStage.DIVERTED
    if (landedAt != null && now >= landedAt - 5 * MIN) return FlightStage.LANDED
    val up = if (isFlight) up(now) else null
    if (now < depart && up == null) return if (now >= depart - 45 * MIN) FlightStage.BOARDING else FlightStage.BEFORE
    if (!isFlight) return if (arrive != null && now >= arrive) FlightStage.LANDED else FlightStage.AIR
    if (downAt != null && now < (groundUntil ?: downAt) && downAt <= now + 5 * MIN && downAt > (up ?: Long.MIN_VALUE)) return FlightStage.WAITING
    // it has left its gate, and nothing is in the air ten minutes after that
    if (leftAt != null && leftAt > now && leftAt - now <= 30 * MIN && up == null) return FlightStage.WAITING
    if (arrive != null && now >= (landingUntil ?: arrive)) return FlightStage.LANDED
    if (up == null) return FlightStage.DUE
    return if (arrive == null || now < arrive - MIN) FlightStage.AIR else FlightStage.LANDING_NOW
  }

  /** down by the clock alone: it names no landed time and no belt */
  fun assumed(now: Long): Boolean = isFlight && landedAt == null && stage(now) == FlightStage.LANDED

  /** every later moment the stage changes by the clock alone, with no internet */
  fun turns(now: Long): List<Long> =
    listOfNotNull(depart - 45 * MIN, depart, ends, arrive?.minus(MIN), arrive, leftAt, heardUp, groundUntil, landingUntil, landedAt)
      .distinct().filter { it > now && stage(it) != stage(it - 1) }.sorted()

  /** nothing more to follow: it is down, heard or assumed, or will not go */
  fun done(now: Long): Boolean = when (stage(now)) {
    FlightStage.LANDED, FlightStage.OVER -> true
    FlightStage.CANCELLED -> now >= depart
    FlightStage.DIVERTED -> (landedAt ?: arrive)?.let { now >= it } ?: false
    else -> false
  }

  /** the time still to go to leaving, or to landing; null when there is nothing true to count to. Never zero or less */
  fun left(now: Long): Long? = when (stage(now)) {
    FlightStage.BEFORE, FlightStage.BOARDING -> depart - now
    FlightStage.AIR, FlightStage.DUE -> arrive?.minus(now)
    else -> null
  }?.takeIf { it > 0 }

  companion object {
    private const val MIN = 60_000L
    private const val HOUR = 60 * MIN

    /** the server says again what it said before (within three minutes): a time set by hand since then stands. The same rule as the
     *  app's own, lib/flightStatus.ts */
    fun sameAsTold(dep: Long?, arr: Long?, toldDep: Long, toldArr: Long): Boolean =
      (dep == null || toldDep == 0L || Math.abs(dep - toldDep) < 3 * MIN) && (arr == null || toldArr == 0L || Math.abs(arr - toldArr) < 3 * MIN)

    private fun clock(t: String?): Int? = Regex("^(\\d{1,2}):(\\d{2})").find(t.orEmpty())?.let { it.groupValues[1].toInt() * 60 + it.groupValues[2].toInt() }
    /** Minutes late for the flight colour (Oliver, 1 Jan 2027: FR 9887 left on time and landed 19 minutes late): how late it leaves until it
     *  is up, then how late it lands. `delay` is the board's own, which is about leaving. */
    fun lateNow(at: FlightStage, delay: Int, arriveTime: String?, arriveWas: String?, departWas: String?): Int {
      if (at == FlightStage.BEFORE || at == FlightStage.BOARDING || at == FlightStage.WAITING) return delay
      val lands = clock(arriveTime) ?: return delay
      // no older landing time beside a new leaving time: it left late and still lands on time
      val was = clock(arriveWas) ?: return if (clock(departWas) != null) 0 else delay
      // the short way round midnight: 23:55 to 00:14 is 19 minutes
      return (lands - was + 2160) % 1440 - 720
    }

    /** How a heard landing went. "On time" only when that is known of the landing itself: `known` from live data, with a board that says when
     *  it was due, and not heard down five minutes or more after the time shown (1 Jan 2027: it left on time, landed 19 late, said "On time") */
    fun howLanded(known: Boolean, late: Int, landedAt: Long?, arrive: Long?): String =
      if (late >= 5) "${late}m late" else if (known && (landedAt == null || arrive == null || landedAt - arrive < 5 * MIN)) "On time" else "Welcome"

    /** how far along the line it is, 0 to 1: the time flown over the newest leaving and landing times, worked out afresh each time */
    fun along(depart: Long, arrive: Long, now: Long): Double = if (arrive <= depart) 0.0 else ((now - depart).toDouble() / (arrive - depart)).coerceIn(0.0, 1.0)

    /**
     * Which of several to show. One that has not landed comes first when it is under way or leaves within 12 hours, as in
     * lib/flightNow.ts, so a connection takes over the moment the first flight is down. A boat or a car waits for the belt: it takes
     * over 15 minutes before it leaves. Otherwise the one just landed, until it is over, then the next. -1 for none.
     * Your own come first while one is under way, just landed or within a week, as in lib/flightBoardWidget.ts: a friend's earlier
     * flight never takes the place of the one you are about to fly.
     */
    fun shown(all: List<FlightFacts>, now: Long): Int {
      val own = all.indices.filter { all[it].mine }
      if (own.size < all.size) pick(all, own, now).let { if (it >= 0 && all[it].depart - now < 7 * 24 * HOUR) return it }
      return pick(all, all.indices.toList(), now)
    }
    private fun pick(all: List<FlightFacts>, among: List<Int>, now: Long): Int {
      val live = among.filter { all[it].stage(now) != FlightStage.OVER }
      // no flight among them: the first to leave, until it is over
      if (all.none { it.isFlight }) return live.minByOrNull { all[it].depart } ?: -1
      val ahead = live.filter { !all[it].done(now) }.minByOrNull { all[it].depart }
      val down = live.filter { all[it].done(now) }.maxByOrNull { all[it].landedAt ?: all[it].arrive ?: all[it].depart }
      if (ahead == null || down == null) return ahead ?: down ?: -1
      val wait = if (all[ahead].isFlight || !all[down].isFlight) 12 * HOUR else 15 * MIN
      return if (all[ahead].depart - now < wait) ahead else down
    }

    /** every later moment one of them says something else, or another takes over */
    fun changes(all: List<FlightFacts>, now: Long): List<Long> {
      val turns = all.flatMap { it.turns(now) }.toSet()
      val at = turns + all.flatMap { listOf(it.depart - 15 * MIN, it.depart - 12 * HOUR, it.depart - 7 * 24 * HOUR + 1) }
      return at.filter { it > now && (it in turns || shown(all, it) != shown(all, it - 1)) }.sorted()
    }

    /** "am 8" and "AM8" are one flight */
    fun bare(number: String?): String = number.orEmpty().substringBefore(" · ").replace(" ", "").uppercase().takeIf { it != "NULL" }.orEmpty()

    private fun ms(o: JSONObject, k: String): Long? = if (!o.has(k) || o.isNull(k)) null else o.optDouble(k).takeIf { !it.isNaN() && it > 0 }?.toLong()
    private fun planeAt(o: JSONObject): Long? = when (val p = o.opt("plane")) {
      is JSONObject -> ms(p, "at")
      is String -> try { ms(JSONObject(p), "at") } catch (_: Throwable) { null }
      else -> null
    }
    private fun of(o: JSONObject, depart: Long, arrive: Long?, demo: Boolean): FlightFacts {
      val lands = arrive?.takeIf { it > depart }
      val mode = o.optString("mode")
      return FlightFacts(
        depart, lands, isFlight = mode.isBlank() || mode == "null" || mode == "flight", cancelled = o.optBoolean("cancelled"), diverted = o.optBoolean("diverted"),
        downAt = ms(o, "downAt"),
        // the example flight plays its stages by the clock
        leftAt = ms(o, "leftAt") ?: depart.takeIf { demo }, landedAt = ms(o, "landedAt") ?: lands.takeIf { demo }, planeAt = planeAt(o),
      )
    }
    /** the live card's saved flight (LiveFlightTicker) */
    fun ofCard(o: JSONObject): FlightFacts = of(o, ms(o, "departAtMs") ?: 0L, ms(o, "arriveAtMs"), o.optString("statusLabel").uppercase() == "DEMO")
    /** the snapshot's flightBoard. With no landing time known the app saves a guess four hours on, without its clock: never shown */
    fun ofBoard(o: JSONObject): FlightFacts {
      val land = o.optString("arriveTime"); val mode = o.optString("mode"); val flight = mode.isBlank() || mode == "null" || mode == "flight"
      return of(o, ms(o, "departEpochMs") ?: 0L, ms(o, "arriveEpochMs")?.takeIf { !o.optBoolean("arriveUnknown") && (!flight || (land.isNotBlank() && land != "null")) }, o.optBoolean("demo"))
        .let { if (flight) it else it.copy(guess = ms(o, "arriveEpochMs")) }
    }
    /** one of the snapshot's legs; null while nobody knows when it leaves */
    fun ofLeg(o: JSONObject): FlightFacts? = ms(o, "departureEpochMs")?.let { of(o, it, ms(o, "arrivalEpochMs"), false) }
  }
}

/** Time left in words (Oliver, 1 Jan 2027: "8 minutes", no ticking seconds), never "0". */
object TimeLeft {
  /** hours and minutes still to go. Six hours or more in tens, as it is not redrawn every minute */
  fun parts(left: Long): Pair<Int, Int> {
    val m = maxOf(1L, left / 60_000L).toInt()
    return if (m >= 360) m / 60 to m % 60 / 10 * 10 else m / 60 to m % 60
  }
  fun words(left: Long): String {
    val (h, m) = parts(left)
    return if (h == 0) (if (m == 1) "1 minute" else "$m minutes") else if (m == 0) "$h hr" else "$h hr $m min"
  }
  /** When to look again so that `turn` is met on time. The phone may bring an alarm late by three quarters of the time it was set ahead (one
   *  set three hours ahead: an hour late), so it is set again on the way there, each time well before, and for the moment itself from four
   *  minutes before: at most three minutes late. Battery saver allows seven alarms an hour; this takes five. */
  fun step(now: Long, turn: Long, most: Long): Long = if (turn - now <= 4 * 60_000L) turn + 1_000L else now + minOf(most, ((turn - now) / 1.75).toLong())
  /** how long until the words need writing again */
  fun again(left: Long): Long = (if (left > 6 * 3_600_000L) 5 else 2) * 60_000L
}
