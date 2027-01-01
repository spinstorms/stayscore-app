package com.stayodds.app.wear

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** S10: "Running late?" on the watch, with the phone in touch, out of reach, and after it has taken the delay in */
class ManualDelayTest {
    private val min = FlightFacts.MIN
    private val dep = 1_800_000_000_000L; private val arr = dep + 180 * min
    private fun phone(out: Int = 0, land: Int = 0, late: Int = 0, extra: String = "") = JSONObject("""{
        "legs":[{"flightCode":"TG 917","departureEpochMs":${dep + out * min},"arrivalEpochMs":${arr + land * min},"departTime":"10:00","arriveLocal":"23:30","arriveHome":"13:00","delayMinutes":$late$extra}],
        "flightBoard":{"flightCode":"TG917","departEpochMs":${dep + out * min},"arriveEpochMs":${arr + land * min},"departTime":"10:00","arriveTime":"23:30","delayMinutes":$late$extra}}""")
    private fun JSONObject.leg() = getJSONArray("legs").getJSONObject(0)
    /** minutes the leaving and the landing stand from the timetable, on the journey and on the board */
    private fun after(p: JSONObject, e: JSONObject?, now: Long): Pair<Long, Long> {
        ManualDelay.apply(p, JSONObject().apply { if (e != null) put("TG917", e) }, now)
        val l = p.leg(); val b = p.getJSONObject("flightBoard")
        assertEquals(l.getLong("departureEpochMs"), b.getLong("departEpochMs")); assertEquals(l.getLong("arrivalEpochMs"), b.getLong("arriveEpochMs"))
        return (l.getLong("departureEpochMs") - dep) / min to (l.getLong("arrivalEpochMs") - arr) / min
    }
    private fun press(p: JSONObject, before: JSONObject?, minutes: Int, more: Int, ground: Boolean) = ManualDelay.entry(p, before, "TG 917", dep, minutes, more, ground)

    @Test fun `S10 before leaving the whole flight moves, with the phone out of reach`() {
        val e = press(phone(), null, 30, 30, true)
        assertEquals(30L to 30L, after(phone(), e, dep - 20 * min))
        // the same old message drawn again later, past the old leaving time: it does not jump back
        assertEquals(30L to 30L, after(phone(), e, dep + 10 * min))
        val p = phone(); after(p, e, dep - 20 * min)
        assertEquals("10:30", p.leg().getString("departTime")); assertEquals("00:00 +1d", p.leg().getString("arriveLocal")); assertEquals("10:00", p.getJSONObject("flightBoard").getString("departWas"))
    }
    @Test fun `S10 in the air only the landing moves`() = assertEquals(0L to 30L, after(phone(), press(phone(), null, 30, 30, false), dep + 60 * min))
    @Test fun `S10 pressed twice, on the ground and then in the air`() {
        val a = press(phone(), null, 30, 30, true); val b = press(phone(), a, 45, 15, false)
        assertEquals(30L to 45L, after(phone(), b, dep + 60 * min))
    }
    @Test fun `S10 the phone has taken it in, and it is not added twice`() {
        val g = press(phone(), null, 30, 30, true); assertEquals(30L to 30L, after(phone(30, 30, 30), g, dep - 5 * min))
        // a landing set in the air comes back without delayMinutes
        val a = press(phone(), null, 45, 45, false); assertEquals(0L to 45L, after(phone(0, 45, 0), a, dep + 60 * min))
    }
    @Test fun `S10 on top of a delay the airline gave`() = assertEquals(50L to 65L, after(phone(50, 50, 50), press(phone(50, 50, 50), null, 65, 15, false), dep + 90 * min))
    @Test fun `S8 newer news from the phone wins over the button`() = assertEquals(0L to -12L, after(phone(0, -12), press(phone(), null, 30, 30, false), dep + 90 * min))
    @Test fun `heard to have left, the leaving time is no longer yours`() =
        assertEquals(0L to 30L, after(phone(extra = ",\"leftAt\":${dep + 4 * min}"), press(phone(), null, 30, 30, true), dep + 60 * min))
    @Test fun `heard to have landed, nothing moves`() =
        assertEquals(0L to 0L, after(phone(extra = ",\"landedAt\":${arr - 4 * min}"), press(phone(), null, 30, 30, false), arr))
    @Test fun `S10 taken off again`() {
        val a = press(phone(), null, 30, 30, true); assertNull(press(phone(), a, 0, 0, true))
        // the phone had already moved it and is out of reach now: back at once on the watch, and right once the phone moves it back
        val b = press(phone(30, 30, 30), a, 0, 0, true); assertEquals(0L to 0L, after(phone(30, 30, 30), b, dep - 5 * min)); assertEquals(0L to 0L, after(phone(), b, dep - 5 * min))
    }
    @Test fun `tomorrow's flight with the same number is left alone`() {
        val p = phone(24 * 60, 24 * 60); assertEquals(1440L to 1440L, after(p, press(phone(), null, 30, 30, true), dep))
    }

    /** what the face, tiles and app read, from a message as the watch keeps it */
    private fun seen(p: JSONObject): List<Long?> = Snapshot.parse(JSONObject(p.toString())).let { s -> listOf(s.board?.departMs, s.board?.arriveMs, s.legs[0].departMs, s.legs[0].arriveMs) }
    private fun min(out: Int, land: Int): List<Long?> = listOf(dep + out * min, arr + land * min, dep + out * min, arr + land * min)

    @Test fun `ten looks in a row at a late flight never move it again`() {
        // the airline's own 13 minutes, no button: delayMinutes is only for the colour and the words
        val p = phone(13, 13, 13)
        for (look in 1..10) { ManualDelay.apply(p, JSONObject(), dep + look * min); assertEquals(min(13, 13), seen(p)) }
    }
    @Test fun `a delay set by hand, then ten looks, moves it once`() {
        for (ground in listOf(true, false)) {
            val e = JSONObject().put("TG917", press(phone(), null, 30, 30, ground)); val want = if (ground) min(30, 30) else min(0, 30)
            val same = phone()
            for (look in 1..10) {
                // the same old message again, as the phone sends it
                val again = phone(); ManualDelay.apply(again, e, dep + look * min); assertEquals(want, seen(again))
                // and even on top of what was already moved
                ManualDelay.apply(same, e, dep + look * min); assertEquals(want, seen(same))
                // and once the phone has taken it in
                val took = if (ground) phone(30, 30, 30) else phone(0, 30, 0); ManualDelay.apply(took, e, dep + look * min); assertEquals(want, seen(took))
            }
        }
    }
    @Test fun `ten looks while the airline gives a smaller delay than yours`() {
        val e = JSONObject().put("TG917", press(phone(), null, 30, 30, true)); val p = phone(10, 10, 10)
        for (look in 1..10) { ManualDelay.apply(p, e, dep - look * min); assertEquals(dep + 30 * min, seen(p)[0]) }
    }

    @Test fun `an old phone without the new fields, and broken new fields, still draw`() {
        val names = listOf("downAt", "leftAt", "landedAt", "groundAtMs", "heardAt", "sentAtMs", "diverted", "divertedTo", "divertedCity", "flightNumber", "flightDate", "plane")
        val wrong = listOf("\"\"", "\"soon\"", "null", "[]", "{}", "-1", "true", "7", "1e99", "{\"at\":\"x\",\"lat\":\"y\"}")
        for (n in names + "") for (w in wrong) {
            val s = Snapshot.parse(phone(extra = if (n.isEmpty()) "" else ",\"$n\":$w"))
            for (m in -200..400 step 20) { val now = dep + m * min; s.flightTurns(now); s.boardNow(now)?.let { b -> b.stage(now); b.plane(now); b.belt(now); b.landedTime(now) }; s.ongoing(now); s.travelling(now) }
            assertEquals("TG917", s.board?.flightCode?.replace(" ", ""))
        }
    }
}
