package com.stayodds.widgetbridge

import com.stayodds.widgetbridge.FlightStage.*
import org.json.JSONObject
import java.util.Calendar

/** Every stage of a flight, as the notification and the widgets say it. Run with run.sh beside this file. */
private const val MIN = 60_000L
private const val H = 60 * MIN
private var bad = 0
private var ran = 0
private fun <T> check(what: String, got: T, want: T) {
  ran++
  if (got == want) println("ok    $what") else { bad++; println("WRONG $what: got $got, want $want") }
}

fun main() {
  // 22:30 on the phone, landing 06:30 the next day: every sum crosses midnight
  val dep = Calendar.getInstance().apply { set(2027, 0, 1, 22, 30, 0); set(Calendar.MILLISECOND, 0) }.timeInMillis
  val arr = dep + 8 * H
  val plan = FlightFacts(dep, arr)
  val up = plan.copy(leftAt = dep + 12 * MIN)

  println("-- no internet from the gate on")
  check("the day before", plan.stage(dep - 20 * H), BEFORE)
  check("46 minutes before", plan.stage(dep - 46 * MIN), BEFORE)
  check("45 minutes before", plan.stage(dep - 45 * MIN), BOARDING)
  check("leaving time, nobody heard", plan.stage(dep), DUE)
  check("after midnight, nobody heard", plan.stage(dep + 3 * H), DUE)
  check("a minute before landing, nobody heard: never Landing now", plan.stage(arr - MIN), DUE)
  check("S2 landing time, nobody heard: Landed", plan.stage(arr), LANDED)
  check("S2 and it is known to be assumed", plan.assumed(arr), true)
  check("S2 29 minutes past", plan.stage(arr + 29 * MIN), LANDED)
  check("S2 30 minutes past: gone", plan.stage(arr + 30 * MIN), OVER)

  println("-- on the ground")
  val ground = plan.copy(downAt = dep + 20 * MIN)
  check("heard on the ground", ground.stage(dep + 21 * MIN), WAITING)
  check("29 minutes later", ground.stage(dep + 49 * MIN), WAITING)
  check("30 minutes later, silence", ground.stage(dep + 50 * MIN), DUE)
  check("heard on the ground before its time holds 15 minutes past it", plan.copy(downAt = dep - 5 * MIN).stage(dep + 14 * MIN), WAITING)
  check("and no longer", plan.copy(downAt = dep - 5 * MIN).stage(dep + 15 * MIN), DUE)
  check("then heard to have left", ground.copy(leftAt = dep + 30 * MIN).stage(dep + 31 * MIN), AIR)

  println("-- with news")
  check("heard to have left", up.stage(dep + 13 * MIN), AIR)
  check("silent over an ocean for hours", up.stage(dep + 6 * H), AIR)
  check("a minute away", up.stage(arr - MIN), LANDING_NOW)
  check("landing time, known to have left but the plane not heard for hours: Landed", up.stage(arr), LANDED)
  val heard = up.copy(planeAt = arr - 3 * MIN)
  check("heard three minutes before landing: four minutes past", heard.stage(arr + 4 * MIN), LANDING_NOW)
  check("five minutes past with no word: Landed", heard.stage(arr + 5 * MIN), LANDED)
  check("heard eight minutes before landing: two minutes past, ten since the last word", up.copy(planeAt = arr - 8 * MIN).stage(arr + 2 * MIN), LANDED)
  check("heard eleven minutes before landing", up.copy(planeAt = arr - 11 * MIN).stage(arr), LANDED)
  check("still heard in the air ten minutes past", up.copy(planeAt = arr + 10 * MIN).stage(arr + 11 * MIN), LANDING_NOW)
  check("and Landed five minutes after its last word", up.copy(planeAt = arr + 10 * MIN).stage(arr + 15 * MIN), LANDED)
  check("a heard landing is not assumed", up.copy(landedAt = arr).assumed(arr + MIN), false)
  check("yesterday's plane with the same number", plan.copy(planeAt = dep - 10 * H).stage(dep + H), DUE)
  val down = up.copy(landedAt = arr - 9 * MIN)
  check("landed early", down.stage(arr - 8 * MIN), LANDED)
  check("59 minutes on the ground", down.stage(arr + 50 * MIN), LANDED)
  check("an hour on the ground: gone", down.stage(arr + 51 * MIN), OVER)

  println("-- cancelled, diverted, no landing time, a boat")
  val off = plan.copy(cancelled = true)
  check("cancelled", off.stage(dep - 2 * H), CANCELLED)
  check("cancelled never flies", off.stage(dep + H), CANCELLED)
  check("cancelled, three hours after its time: gone", off.stage(dep + 3 * H), OVER)
  check("cancelled counts to nothing", off.left(dep - 2 * H), null)
  val away = up.copy(diverted = true)
  check("diverted", away.stage(dep + 3 * H), DIVERTED)
  check("diverted never lands at the old place", away.stage(arr), DIVERTED)
  check("diverted counts to nothing", away.left(dep + 3 * H), null)
  check("no landing time, silent: gone after five hours", FlightFacts(dep).stage(dep + 5 * H), OVER)
  check("no landing time, heard up", FlightFacts(dep, leftAt = dep).stage(dep + 9 * H), AIR)
  check("a boat goes by the clock", FlightFacts(dep, dep + H, isFlight = false).stage(dep + H), LANDED)
  check("a boat with no arrival is under way for an hour", FlightFacts(dep, isFlight = false).stage(dep + H), OVER)

  println("-- two flights")
  val next = FlightFacts(arr + 3 * H, arr + 5 * H)
  check("the first while it flies", FlightFacts.shown(listOf(up, next), arr - H), 0)
  check("the next one as soon as the first is down", FlightFacts.shown(listOf(down, next), arr), 1)
  check("S14 nobody heard it land: the next one at its landing time", FlightFacts.shown(listOf(plan, next), arr), 1)
  check("S14 not before", FlightFacts.shown(listOf(plan, next), arr - MIN), 0)
  check("the next one is days away: the belt first", FlightFacts.shown(listOf(down, FlightFacts(arr + 72 * H, arr + 80 * H)), arr), 0)
  check("and then the next one", FlightFacts.shown(listOf(down, FlightFacts(arr + 72 * H, arr + 80 * H)), arr + 52 * MIN), 1)
  check("a boat that is in says so for three hours, as before", FlightFacts(dep, dep + H, isFlight = false).stage(dep + 4 * H - 1), LANDED)
  check("and then goes", FlightFacts(dep, dep + H, isFlight = false).stage(dep + 4 * H), OVER)
  check("no flight at all: a car leaving in five minutes waits for the boat, as before", FlightFacts.shown(listOf(FlightFacts(dep, dep + H, isFlight = false), FlightFacts(dep + 2 * H, dep + 3 * H, isFlight = false)), dep + 115 * MIN), 0)
  // the phone may bring an alarm late by 75% of the time it was set ahead: met within three minutes, with at most seven alarms an hour
  for (early in listOf(true, false)) for (ahead in listOf(3 * MIN, 9 * MIN, 50 * MIN, 3 * H, 14 * H)) {
    val turn = dep + ahead; var t = dep; val used = mutableListOf<Long>()
    while (t < turn) { val at = TimeLeft.step(t, turn, 30 * MIN); t = if (early) at else at + (at - t) * 3 / 4; used.add(t) }
    check("S15 met on time, ${ahead / MIN} min ahead, alarms ${if (early) "prompt" else "as late as allowed"}", t - turn <= 3 * MIN + 2_000, true)
    check("S15 and inside battery saver's seven an hour", used.maxOf { u -> used.count { it > u - H && it <= u } } <= 7, true)
  }
  // FR 9887, 1 Jan 2027: left on time at 22:15, due 00:05, landing 00:24
  check("FR 9887 before take-off goes by leaving: on time", FlightFacts.lateNow(BOARDING, 0, "00:24", "00:05", null), 0)
  check("FR 9887 in the air is 19 minutes late: amber", FlightFacts.lateNow(AIR, 0, "00:24", "00:05", null), 19)
  check("across midnight, 23:55 to 00:14", FlightFacts.lateNow(AIR, 0, "00:14", "23:55", null), 19)
  check("early across midnight, 00:05 to 23:50", FlightFacts.lateNow(AIR, 20, "23:50", "00:05", "22:15"), -15)
  check("left 20 late, lands on time: green", FlightFacts.lateNow(AIR, 20, "00:05", null, "22:15"), 0)
  check("left 20 late, before it is up: amber", FlightFacts.lateNow(WAITING, 20, "00:05", null, "22:15"), 20)
  check("left 40 late, still at the gate: amber", FlightFacts.lateNow(BOARDING, 40, "00:05", null, "21:35"), 40)
  check("left 40 late, lands on time: green once it is up", FlightFacts.lateNow(AIR, 40, "00:05", null, "21:35"), 0)
  check("left 40 late, its old landing time the same: green", FlightFacts.lateNow(AIR, 40, "00:05", "00:05", "21:35"), 0)
  check("lands 50 late: red", FlightFacts.lateNow(AIR, 0, "00:55", "00:05", null), 50)
  check("lands 50 late past midnight: red", FlightFacts.lateNow(AIR, 10, "00:35", "23:45", "21:35"), 50)
  check("the landing colour holds when nobody hears it and at the landing", listOf(DUE, LANDING_NOW, LANDED).map { FlightFacts.lateNow(it, 0, "00:24", "00:05", null) }, listOf(19, 19, 19))
  check("landed 19 late after leaving on time never says on time", FlightFacts.howLanded(true, FlightFacts.lateNow(LANDED, 0, "00:24", "00:05", null), arr, arr), "19m late")
  check("left 40 late, landed on time", FlightFacts.howLanded(true, FlightFacts.lateNow(LANDED, 40, "00:05", null, "21:35"), arr, arr), "On time")
  check("heard down 19 minutes after the time shown: no claim", FlightFacts.howLanded(true, 0, arr + 19 * MIN, arr), "Welcome")
  check("nothing known of it: no claim", FlightFacts.howLanded(false, 0, arr, arr), "Welcome")
  check("an older snapshot with no such times keeps its delay", FlightFacts.lateNow(AIR, 20, "00:05", null, null), 20)
  check("nothing known at all", FlightFacts.lateNow(AIR, 20, null, "TBC", ""), 20)
  check("a car waits for the belt", FlightFacts.shown(listOf(down, FlightFacts(arr + H, arr + 2 * H, isFlight = false)), arr), 0)
  check("a cancelled one makes way at its time", FlightFacts.shown(listOf(off, next), dep), 1)
  check("nothing left", FlightFacts.shown(listOf(plan), arr + 2 * H), -1)

  val friend = FlightFacts(dep - H, arr + 2 * H, leftAt = dep - H, mine = false)
  check("mine first, though a friend's left before it", FlightFacts.shown(listOf(friend, up), dep + H), 1)
  check("mine first at the gate too", FlightFacts.shown(listOf(friend, plan), dep - 30 * MIN), 1)
  check("mine just landed before a friend's in the air", FlightFacts.shown(listOf(friend, down), arr), 1)
  check("the friend's once mine is over", FlightFacts.shown(listOf(friend, down), arr + 52 * MIN), 0)
  check("the friend's while mine is over a week away", FlightFacts.shown(listOf(friend, FlightFacts(dep + 10 * 24 * H, dep + 10 * 24 * H + 8 * H)), dep), 0)

  println("-- time left")
  check("hours and minutes", TimeLeft.words(125 * MIN), "2 hr 5 min")
  check("minutes", TimeLeft.words(8 * MIN + 59_000), "8 minutes")
  check("one", TimeLeft.words(MIN), "1 minute")
  check("never zero", TimeLeft.words(200), "1 minute")
  check("even hours", TimeLeft.words(3 * H), "3 hr")
  check("the clock alone finds every change", plan.turns(dep - H), listOf(dep - 45 * MIN, dep, arr, arr + 30 * MIN))
  check("and with news", up.turns(dep + H), listOf(arr - MIN, arr, arr + 30 * MIN))
  for (f in listOf(plan, ground, up, down, off, away)) {
    var t = dep - 14 * H
    while (t < arr + 3 * H) { val l = f.left(t); if (l != null && l <= 0) { check("time left at $t", l, 1L) }; t += 7_000 }
  }
  ran++; println("ok    never below zero at any moment of six flights")

  println("-- the card's words")
  val card = mapOf<String, Any?>("flightCode" to "QF 1", "fromCode" to "SYD", "toCode" to "SIN", "toCity" to "Singapore", "departTime" to "22:30", "arriveTime" to "06:30", "departAtMs" to dep, "arriveAtMs" to arr,
    "schedDepartAtMs" to dep, "schedArriveAtMs" to arr, "homeArrive" to "22:30 at home", "hotelName" to "Raffles Singapore", "seat" to "14A", "terminal" to "1")
  fun says(at: Long, vararg more: Pair<String, Any?>) = FlightWords(card + more, at).let { listOf(it.look.head, it.lines.replace("\n", " / "), it.leftWords.orEmpty()).joinToString(" | ") }
  val news = "liveKnown" to true
  check("no gate and no news: no word of a gate", says(dep - 2 * H), "Leaves 22:30 | Lands 06:30 / Terminal 1 · Seat 14A | 2 hr")
  check("no gate, with news", says(dep - 2 * H, news), "Leaves 22:30 | On time · Gate not shown yet / Terminal 1 · Seat 14A | 2 hr")
  check("waiting", says(dep + 21 * MIN, news, "downAt" to dep + 20 * MIN), "Waiting to take off | Due to land 06:30 / 22:30 at home | ")
  check("no internet in the air", says(dep + 2 * H), "Due to land 06:30 | to Singapore / 22:30 at home | 6 hr")
  check("in the air", says(dep + 2 * H + 5 * MIN, news, "leftAt" to dep), "Lands 06:30 | In the air · to Singapore / 22:30 at home | 5 hr 55 min")
  check("landing", says(arr - MIN / 2, news, "leftAt" to dep), "Landing now | to Singapore / 22:30 at home | ")
  check("S2 past landing with no news: no landed time, no belt", says(arr + 12 * MIN, "baggage" to "7"), "Landed | Welcome to Singapore / 22:30 at home | ")
  check("landed with a belt", says(arr + 9 * MIN, news, "landedAt" to arr, "baggage" to "7", "arriveTerminal" to "T1"), "Bags on belt 7 | Welcome to Singapore / Terminal 1 · Landed 06:30 · 22:30 at home | ")
  check("landed without one", says(arr + 9 * MIN, news, "landedAt" to arr), "Welcome to Singapore | Landed 06:30 · 22:30 at home / Next: Raffles Singapore | ")
  check("cancelled", says(dep - H, news, "cancelled" to true), "Cancelled | Check the airline app for your new flight | ")
  check("diverted, where to is known", says(dep + H, news, "diverted" to true, "divertedCity" to "Kuala Lumpur"), "Diverted to Kuala Lumpur | Check the airline app for your new flight | ")
  check("diverted, where to is not", says(dep + H, news, "diverted" to true), "Diverted | Check the airline app for your new flight | ")
  check("no landing time", says(dep + H, "arriveAtMs" to null, "arriveTime" to null, "homeArrive" to null), "to Singapore | Leaves 22:30 | ")
  for (city in listOf("Singapore", null)) for (belt in listOf("7", null)) for (time in listOf("06:30", null)) {
    val l = FlightWords(card + listOf("toCity" to city, "baggage" to belt, "arriveTime" to time, "landedAt" to arr), arr + 5 * MIN).let { it.look.head + " | " + it.lines.replace("\n", " / ") }
    check("Landed stands once: $l", Regex("Landed").findAll(l).count() <= 1, true)
  }
  val green = 0xFF34C76F.toInt(); val amber = 0xFFFFA31A.toInt(); val red = 0xFFFF5147.toInt()
  fun colours(vararg more: Pair<String, Any?>) = listOf(arr - 60 * MIN, arr + 5 * MIN).map { FlightWords(card + more, it).color }
  fun up(late: Int) = arrayOf<Pair<String, Any?>>("liveKnown" to true, "leftAt" to dep, "schedDepartAtMs" to dep, "schedArriveAtMs" to arr - late * MIN)
  check("the card: on time, and still green once landed by the clock", colours(*up(0)), listOf(green, green))
  check("the card: 19 late, and Landed stays amber by the clock", colours(*up(19)), listOf(amber, amber))
  check("the card: 19 late, and Landed stays amber when heard", colours(*up(19), "landedAt" to arr), listOf(amber, amber))
  check("the card: 50 late, red and red", colours(*up(50), "landedAt" to arr), listOf(red, red))
  check("the card: left 40 late, lands on time: green and green", colours(*up(0), "schedDepartAtMs" to dep - 40 * MIN), listOf(green, green))
  check("the card: heard in the air with nothing else known, the landing keeps green", colours("liveKnown" to null, "leftAt" to dep, "schedArriveAtMs" to arr), listOf(green, green))
  check("in the app's language", FlightWords(card + ("words" to """{"dueLand":"Landung um {time} geplant","minutes":"{n} Minuten"}"""), arr - 8 * MIN).let { it.look.head + " | " + it.leftWords }, "Landung um 06:30 geplant | 8 Minuten")

  println("-- the scenarios of 1 Jan 2027, by name: what is shown from the day before to two hours after")
  /** the stages in order, each with the minutes from leaving at which it starts */
  fun run(f: FlightFacts) = (-300..700).map { it to f.stage(dep + it * MIN) }.fold(listOf<Pair<Int, FlightStage>>()) { l, x -> if (l.lastOrNull()?.second == x.second) l else l + x }.joinToString(" ") { "${it.first}:${it.second}" }
  check("S1 news all the way", run(up.copy(planeAt = arr - 2 * MIN, landedAt = arr + 3 * MIN)), "-300:BEFORE -45:BOARDING 0:WAITING 11:AIR 478:LANDED 543:OVER")
  check("S2 saved, then no internet at all", run(plan), "-300:BEFORE -45:BOARDING 0:DUE 480:LANDED 510:OVER")
  check("S3 news until boarding keeps the gate", says(dep - 20 * MIN, news, "gate" to "24"), "Boarding soon · 24 | Leaves 22:30 · On time / Terminal 1 · Seat 14A | 20 minutes")
  check("S3 and then as S2", says(arr + MIN, news, "gate" to "24"), "Landed | Welcome to Singapore / 22:30 at home | ")
  check("S4 silence, then heard flying past its time: back in the air", plan.copy(arrive = arr + 40 * MIN, planeAt = arr + 9 * MIN).stage(arr + 10 * MIN), AIR)
  check("S4 silence, then the real landing", says(arr + 12 * MIN, news, "landedAt" to arr + 8 * MIN, "arriveTime" to "06:38", "baggage" to "7"), "Bags on belt 7 | Welcome to Singapore / Landed 06:38 · 22:30 at home | ")
  check("S5 pushes only: the same as news", up.copy(planeAt = dep + 3 * H).stage(dep + 3 * H + 5 * MIN), AIR)
  check("S6 online, the plane never heard, the airline says it left", run(up), "-300:BEFORE -45:BOARDING 0:WAITING 11:AIR 479:LANDING_NOW 480:LANDED 510:OVER")
  val late = FlightFacts(dep + 50 * MIN, arr + 50 * MIN)
  check("S7 late before leaving: everything moves", run(late), "-300:BEFORE 5:BOARDING 50:DUE 530:LANDED 560:OVER")
  check("S7 heard waiting", late.copy(downAt = dep + 55 * MIN).stage(dep + 56 * MIN), WAITING)
  check("S8 lands 35 minutes later", run(plan.copy(arrive = arr + 35 * MIN)), "-300:BEFORE -45:BOARDING 0:DUE 515:LANDED 545:OVER")
  check("S8 lands 20 minutes early", run(plan.copy(arrive = arr - 20 * MIN)), "-300:BEFORE -45:BOARDING 0:DUE 460:LANDED 490:OVER")
  check("S9 S10 a landing time set by hand, no internet", says(arr, "arriveAtMs" to arr + 25 * MIN, "arriveTime" to "06:55", "homeArrive" to "22:55 at home"), "Due to land 06:55 | to Singapore / 25m late · 22:55 at home | 25 minutes")
  check("S11 no belt known: no word of one", says(arr + 9 * MIN, news, "landedAt" to arr).contains("elt"), false)
  check("S12 cancelled, then gone", run(off), "-300:CANCELLED 180:OVER")
  check("S13 diverted", says(dep + H, news, "diverted" to true, "divertedCity" to "Perth").substringBefore(" |"), "Diverted to Perth")
  check("S14 the next takes over from a landing heard", FlightFacts.shown(listOf(down, next), arr), 1)
  check("S15 after a restart the clock alone says the same", FlightFacts.ofCard(JSONObject(mapOf("departAtMs" to dep, "arriveAtMs" to arr))).stage(arr + 20 * MIN), LANDED)
  check("S16 fourteen hours, over midnight", run(FlightFacts(dep - 10 * H, dep + 4 * H)), "-300:DUE 240:LANDED 270:OVER")
  check("S17 no flight at all", FlightFacts.shown(emptyList(), dep), -1)

  println("-- hand-set times and repeated news; the line")
  check("S10 the server repeats the timetable: the time set by hand stands", FlightFacts.sameAsTold(dep, arr, dep, arr), true)
  check("S10 two minutes' wobble is no news", FlightFacts.sameAsTold(dep, arr + 2 * MIN, dep, arr), true)
  check("S8 S10 three minutes is news, and wins", FlightFacts.sameAsTold(dep, arr + 3 * MIN, dep, arr), false)
  check("S10 it wobbles two minutes at a time: still measured from what was first said", FlightFacts.sameAsTold(dep, arr + 4 * MIN, dep, arr), false)
  check("S8 half way", FlightFacts.along(dep, arr, dep + 4 * H), 0.5)
  check("S8 an hour later to land: time flown over the new time", FlightFacts.along(dep, arr + H, dep + 4 * H), 4.0 / 9)
  check("the line never runs back as time passes", (0..480).map { FlightFacts.along(dep, arr, dep + it * MIN) }.zipWithNext().all { (a, b) -> b >= a }, true)

  println("-- from the saved plan")
  val leg = JSONObject("""{"departureEpochMs":$dep,"arrivalEpochMs":$arr,"mode":"flight","plane":{"at":${dep + H}}}""")
  check("a leg with a plane heard", FlightFacts.ofLeg(leg)!!.stage(dep + 2 * H), AIR)
  val board = JSONObject("""{"departEpochMs":$dep,"arriveEpochMs":${dep + 4 * H},"arriveUnknown":null}""")
  check("a board whose landing the app only guessed has none", FlightFacts.ofBoard(board).arrive, null)
  check("the example flight goes by the clock", FlightFacts.ofBoard(JSONObject("""{"departEpochMs":$dep,"arriveEpochMs":$arr,"arriveTime":"06:30","demo":true}""")).stage(arr + MIN), LANDED)
  check("one number, two ways to write it", FlightFacts.bare("am 8 · BOEING"), "AM8")

  println("\n$ran checks, $bad wrong")
  if (bad > 0) kotlin.system.exitProcess(1)
}
