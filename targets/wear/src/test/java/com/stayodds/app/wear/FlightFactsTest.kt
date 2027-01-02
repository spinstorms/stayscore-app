package com.stayodds.app.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneOffset

/** Every stage of a flight, with news, without, and with old news: named after flight-scenarios-1jan.md (S1 to S17) */
class FlightFactsTest {
    /** minutes on a clock that starts at midnight; past 1440 is the next day */
    private fun at(h: Int, m: Int = 0) = LocalDateTime.of(2027, 1, 1, 0, 0).toInstant(ZoneOffset.UTC).toEpochMilli() + (h * 60 + m) * FlightFacts.MIN
    private val dep = at(10); private val arr = at(13)
    private fun f(vararg said: Pair<String, Long>, arrive: Long? = arr, flight: Boolean = true, cancelled: Boolean = false, diverted: Boolean = false) = said.toMap().let {
        FlightFacts(dep, arrive, flight, cancelled, diverted, it["down"], it["left"], it["landed"], it["plane"])
    }
    private fun FlightFacts.says(vararg x: Pair<Long, Stage>) = x.forEach { (t, s) -> assertEquals("at ${(t - at(0)) / FlightFacts.MIN / 60.0} h", s, stage(t)) }

    @Test fun `S1 news all the way`() = f("left" to at(10, 12), "plane" to at(12, 40), "landed" to at(12, 55)).says(
        at(7) to Stage.BEFORE, at(9, 14) to Stage.BEFORE, at(9, 15) to Stage.BOARDING, at(9, 59) to Stage.BOARDING, at(10, 5) to Stage.WAITING,
        at(10, 12) to Stage.AIR, at(12) to Stage.AIR, at(12, 49) to Stage.AIR, at(12, 50) to Stage.LANDED, at(12, 55) to Stage.LANDED, at(13, 54) to Stage.LANDED, at(13, 55) to Stage.OVER)

    @Test fun `S2 saved then no internet, and S6 online but nobody hears it`() {
        f().says(at(6) to Stage.BEFORE, at(9, 30) to Stage.BOARDING, at(10) to Stage.DUE, at(12, 59) to Stage.DUE, at(13) to Stage.LANDED, at(13, 29) to Stage.LANDED, at(13, 30) to Stage.OVER)
        assertTrue(f().assumed(at(13, 5))); assertFalse(f("landed" to at(13)).assumed(at(13, 5)))
    }

    @Test fun `S3 news until boarding then none`() = f("down" to at(9, 20)).says(
        at(9, 30) to Stage.BOARDING, at(10) to Stage.DUE, at(13) to Stage.LANDED, at(13, 30) to Stage.OVER)

    @Test fun `S4 drops in and out`() {
        // heard to have left, then silence: still counts to the landing, then landed by the clock
        val gone = f("left" to at(10, 12), "plane" to at(11))
        gone.says(at(12) to Stage.AIR, at(12, 59) to Stage.LANDING, at(13) to Stage.LANDED, at(13, 30) to Stage.OVER)
        // news is back after the landing time: it is still up, with a new landing time
        gone.copy(arrive = at(13, 40), planeAt = at(13, 10)).says(at(13, 11) to Stage.AIR, at(13, 40) to Stage.LANDED)
        // or it had landed: the real time, for an hour
        gone.copy(landedAt = at(12, 50)).says(at(13, 10) to Stage.LANDED, at(13, 50) to Stage.OVER)
        assertFalse(gone.copy(landedAt = at(12, 50)).assumed(at(13, 10)))
    }

    @Test fun `S5 free messaging Wi-Fi only, a push is news like any other`() = f("left" to at(10, 12)).says(at(11) to Stage.AIR, at(13) to Stage.LANDED)

    @Test fun `S7 late before leaving, S8 and S9 the landing time moves`() {
        f("down" to at(10, 10)).copy(depart = at(11), arrive = at(14)).says(at(10, 20) to Stage.BOARDING, at(13, 30) to Stage.DUE, at(14) to Stage.LANDED)
        f("left" to at(10, 5)).copy(arrive = at(12, 30)).says(at(12, 20) to Stage.AIR, at(12, 30) to Stage.LANDED, at(13) to Stage.OVER)
        f().copy(arrive = at(13, 45)).says(at(13, 30) to Stage.DUE, at(13, 45) to Stage.LANDED, at(14, 15) to Stage.OVER)
    }

    @Test fun `nothing in the air after the landing time without the plane's own word`() {
        for (x in listOf(f(), f("left" to at(10, 5)), f("plane" to at(12)), f("down" to at(9, 50)))) for (m in 0..300)
            assertTrue(x.stage(arr + m * FlightFacts.MIN) in setOf(Stage.LANDED, Stage.OVER))
    }

    @Test fun `known to be on the ground past its landing time is never called landed`() = f("down" to at(12, 50)).says(at(12, 55) to Stage.WAITING, at(13, 10) to Stage.WAITING, at(13, 20) to Stage.OVER)

    @Test fun `on the ground past its time`() = f("down" to at(10, 10)).says(
        at(10, 11) to Stage.WAITING, at(10, 39) to Stage.WAITING, at(10, 40) to Stage.DUE)

    @Test fun `word from the ground before its time holds for a quarter of an hour`() = f("down" to at(9, 50)).says(
        at(9, 55) to Stage.BOARDING, at(10, 5) to Stage.WAITING, at(10, 15) to Stage.DUE)

    @Test fun `heard in the air after the ground`() = f("down" to at(10, 10), "plane" to at(10, 20)).says(at(10, 15) to Stage.WAITING, at(10, 25) to Stage.AIR)

    @Test fun `back on the ground after a look that said it was up`() = f("left" to at(10, 5), "down" to at(10, 20)).says(at(10, 21) to Stage.WAITING)

    @Test fun `landing now only while the plane was heard in the last ten minutes`() {
        f("plane" to at(12, 58)).says(at(12, 59) to Stage.LANDING, at(13, 4) to Stage.LANDING, at(13, 5) to Stage.LANDED, at(13, 30) to Stage.OVER)
        f("plane" to at(12, 52)).says(at(13, 1) to Stage.LANDING, at(13, 2) to Stage.LANDED)
        f("plane" to at(12, 40)).says(at(12, 59) to Stage.LANDING, at(13) to Stage.LANDED)
        // still heard after its landing time: five minutes past the last word
        f("plane" to at(13, 20)).says(at(13, 24) to Stage.LANDING, at(13, 25) to Stage.LANDED, at(13, 50) to Stage.OVER)
    }

    @Test fun `yesterday's plane with the same number says nothing`() = f("plane" to at(8)).says(at(10, 30) to Stage.DUE)

    @Test fun `left early`() = f("plane" to at(9, 50)).says(at(9, 45) to Stage.BOARDING, at(9, 52) to Stage.AIR)

    @Test fun `S12 cancelled`() = f(cancelled = true).says(at(6) to Stage.CANCELLED, at(10, 30) to Stage.CANCELLED, at(12, 59) to Stage.CANCELLED, at(13) to Stage.OVER)

    @Test fun `S13 diverted`() = f("left" to at(10, 5), diverted = true).says(at(11) to Stage.DIVERTED, at(13, 30) to Stage.DIVERTED, at(14) to Stage.OVER)

    @Test fun `no landing time`() {
        f(arrive = null).says(at(10, 30) to Stage.DUE, at(14, 59) to Stage.DUE, at(15) to Stage.OVER)
        f("left" to at(10, 10), arrive = null).says(at(11) to Stage.AIR, at(20) to Stage.AIR)
    }

    @Test fun `a boat goes by the clock`() = f(flight = false).says(at(9, 30) to Stage.BOARDING, at(11) to Stage.AIR, at(13) to Stage.LANDED, at(14) to Stage.OVER)

    @Test fun `S16 after midnight`() {
        val g = FlightFacts(at(22), at(30, 30), planeAt = at(23))
        assertEquals(Stage.AIR, g.stage(at(24, 1))); assertEquals(Stage.LANDED, g.stage(at(30, 31))); assertEquals(Stage.OVER, g.stage(at(31)))
    }

    @Test fun `S14 a connection takes over as soon as the first is down`() {
        val a = f("left" to at(10, 5), "landed" to at(13)); val b = FlightFacts(at(15), at(18))
        assertEquals(0, FlightFacts.shown(listOf(a, b), at(12))); assertEquals(1, FlightFacts.shown(listOf(a, b), at(13, 1)))
        // nobody heard the first one land: at its landing time
        assertEquals(0, FlightFacts.shown(listOf(f(), b), at(12, 59))); assertEquals(1, FlightFacts.shown(listOf(f(), b), at(13)))
    }

    @Test fun `the belt stays for an hour when the next flight is days away or a boat follows`() {
        val a = f("landed" to at(13)); val home = FlightFacts(at(24 * 5), at(24 * 5 + 3)); val boat = FlightFacts(at(14), at(15), isFlight = false)
        assertEquals(0, FlightFacts.shown(listOf(a, home), at(13, 30))); assertEquals(1, FlightFacts.shown(listOf(a, home), at(14)))
        assertEquals(0, FlightFacts.shown(listOf(a, boat), at(13, 30))); assertEquals(1, FlightFacts.shown(listOf(a, boat), at(13, 46)))
    }

    @Test fun `a cancelled flight makes way for the one you are moved to`() {
        val b = FlightFacts(at(12), at(15))
        assertEquals(0, FlightFacts.shown(listOf(f(cancelled = true), b), at(9))); assertEquals(1, FlightFacts.shown(listOf(f(cancelled = true), b), at(10)))
    }

    @Test fun `S17 nothing left to show`() = assertEquals(null, FlightFacts.shown(listOf(f("landed" to at(13))), at(14)))

    /** the words change only at the moments the watch wakes for, or is given ahead of time: that is how it is right with no phone near */
    @Test fun `S15 alone by the clock, every change is a turn`() {
        val all = listOf(f(), f("down" to at(10, 10)), f("down" to at(9, 50)), f("left" to at(10, 12), "landed" to at(12, 55)), f("plane" to at(11)), f("plane" to at(13, 50)), f(cancelled = true), f(diverted = true), f(arrive = null), f(flight = false))
        for (x in all) {
            val from = x.downAt ?: at(6) // a word from the ground is only known once it is said
            val turns = x.turns(from).toSet(); var was = x.stage(from)
            for (m in 1..(18 * 60)) { val t = from + m * FlightFacts.MIN; val s = x.stage(t); if (s != was) assertTrue("$x at $m: $was to $s", turns.any { it in (t - FlightFacts.MIN + 1)..t }); was = s }
        }
        val two = listOf(f("left" to at(10, 5)), FlightFacts(at(15), at(18))); val turns = FlightFacts.changes(two, at(6))
        var was = FlightFacts.shown(two, at(6))
        for (m in 1..(14 * 60)) { val t = at(6) + m * FlightFacts.MIN; val s = FlightFacts.shown(two, t); if (s != was) assertTrue("shown at $m", turns.any { it in (t - FlightFacts.MIN + 1)..t }); was = s }
    }

    /** FR 9887, 1 Jan 2027: left on time at 22:15, due 00:05, landing 00:24: amber, not the green of its take-off */
    @Test fun `the colour in the air follows the landing, not the take-off`() {
        assertEquals(19, LandsLate.by("00:05", "00:24", true, 0)); assertEquals(AMBER, flightTint(LandsLate.by("00:05", "00:24", true, 0))); assertEquals(GREEN, flightTint(0))
        // over midnight, both ways; the day after a clock makes no difference
        assertEquals(19, LandsLate.by("23:55", "00:14", true, 0)); assertEquals(-10, LandsLate.by("00:05", "23:55", true, 30)); assertEquals(19, LandsLate.by("23:55", "00:14 +1d", true, 0))
        // 14, 15, 44 and 45 minutes
        assertEquals(listOf(GREEN, AMBER, AMBER, RED), listOf("10:14", "10:15", "10:44", "10:45").map { flightTint(LandsLate.by("10:00", it, true, 0)) })
        // left 50 late and made it up; only the timetable or the trip's own leg to go by; nothing, or nonsense
        assertEquals(0, LandsLate.by(null, "10:00", true, 50)); assertEquals(50, LandsLate.by(null, "10:00", false, 50)); assertEquals(0, LandsLate.by(null, null, true, null)); assertEquals(20, LandsLate.by("", "soon", true, 20))
    }
}
