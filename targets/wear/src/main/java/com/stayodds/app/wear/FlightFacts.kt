package com.stayodds.app.wear

// One flight, one answer (N367, 1 Jan 2027): the same rules, word for word, as FlightFacts in targets/widgets/StayOddsSnapshot.swift, so the
// app, tiles, complications, the ongoing activity and My Widget never say different things about one plane. No Android in here: the
// tests in src/test run on the Mac (./gradlew :wear:testDebugUnitTest).

/** where a flight is */
enum class Stage {
    BEFORE, BOARDING,
    /** past its time and known to be still on the ground */
    WAITING,
    /** heard to have left */
    AIR,
    /** past its time and nobody has heard anything: "Due to land 20:40", never "Lands in"; at its landing time it is "Landed" */
    DUE,
    /** heard in the air, and the landing is a minute away or up to five minutes late */
    LANDING,
    /** heard to have landed, or its landing time has come and nobody knows better (Oliver, 1 Jan 2027; see FlightFacts.assumed) */
    LANDED,
    CANCELLED, DIVERTED,
    /** time to make way for the next flight, the hotel or the trip */
    OVER,
}

/** What is known of a flight, every moment in ms. What was heard carries its moment, so old news never stands as new. */
data class FlightFacts(
    val depart: Long,
    /** null when nobody knows when it lands */
    val arrive: Long?,
    /** a boat, a train or a car: nobody hears those, so they go by the clock alone */
    val isFlight: Boolean = true,
    val cancelled: Boolean = false,
    val diverted: Boolean = false,
    /** last known to be on the ground where it leaves from */
    val downAt: Long? = null,
    /** when it took off; when only leaving the gate is known, ten minutes after that */
    val leftAt: Long? = null,
    val landedAt: Long? = null,
    /** last heard in the air */
    val planeAt: Long? = null,
) {
    /** the same number flies every day: only what was heard since this one left */
    private val heardUp: Long? get() = planeAt?.takeIf { it >= depart - 15 * MIN }

    /** the newest word that it is up, by `now`; the watch's own clock may be a little behind */
    private fun up(now: Long): Long? = listOfNotNull(heardUp, leftAt).filter { it <= now + MIN }.maxOrNull()

    /** until when a word from the ground holds: 30 minutes, or 15 past the leaving time when it is from before that */
    private val groundUntil: Long? get() = downAt?.let { if (it < depart) minOf(it + 30 * MIN, depart + 15 * MIN) else it + 30 * MIN }

    /** "Landing now" past the landing time: only while the plane itself was heard in the air in the last ten minutes, and for at most
     *  five minutes past that time or the last word from it, whichever is later */
    private val landingUntil: Long? get() = arrive?.let { a -> heardUp?.let { h -> maxOf(a, minOf(maxOf(a, h) + 5 * MIN, h + 10 * MIN)) } ?: a }

    /** known to be on the ground where it leaves from until after its landing time: it cannot have landed then */
    private val groundPast: Boolean get() { val d = downAt; val g = groundUntil; return arrive != null && d != null && g != null && g > arrive && d > (listOfNotNull(heardUp, leftAt).maxOrNull() ?: Long.MIN_VALUE) }

    /** when it makes way: 60 minutes after a landing that was heard, 30 after one nobody heard */
    val ends: Long
        get() {
            landedAt?.let { return it + HOUR }
            if (cancelled) return minOf(depart + 3 * HOUR, arrive?.plus(HOUR) ?: Long.MAX_VALUE)
            if (!isFlight) return (arrive ?: depart) + HOUR
            if (diverted) return (arrive ?: (depart + 5 * HOUR)) + HOUR
            groundUntil?.takeIf { groundPast }?.let { return it }
            if (arrive != null) return maxOf(arrive, heardUp ?: arrive) + 30 * MIN
            return maxOf(listOfNotNull(heardUp, leftAt).maxOrNull()?.plus(16 * HOUR) ?: (depart + 5 * HOUR), groundUntil ?: 0L)
        }

    /** down by the clock alone: nobody said so, so no landed time and no belt go with it */
    fun assumed(now: Long): Boolean = isFlight && stage(now) == Stage.LANDED && !(landedAt != null && now >= landedAt - 5 * MIN)

    fun stage(now: Long): Stage {
        if (now >= ends) return Stage.OVER
        if (cancelled) return Stage.CANCELLED
        if (diverted) return Stage.DIVERTED
        if (landedAt != null && now >= landedAt - 5 * MIN) return Stage.LANDED
        val up = if (isFlight) up(now) else null
        if (now < depart && up == null) return if (now >= depart - 45 * MIN) Stage.BOARDING else Stage.BEFORE
        if (!isFlight) return if (arrive != null && now >= arrive) Stage.LANDED else Stage.AIR
        val until = groundUntil
        if (downAt != null && until != null && now < until && downAt <= now + 5 * MIN && downAt > (up ?: Long.MIN_VALUE)) return Stage.WAITING
        // it has left its gate, and nothing is in the air ten minutes after that
        if (leftAt != null && leftAt > now && leftAt - now <= 30 * MIN && up == null) return Stage.WAITING
        if (arrive != null && now >= arrive) return if (now < (landingUntil ?: arrive)) Stage.LANDING else Stage.LANDED
        if (up == null) return Stage.DUE
        return if (arrive == null || now < arrive - MIN) Stage.AIR else Stage.LANDING
    }

    /** every later moment the stage changes by the clock alone: drawn ahead or woken for, so it works with no internet */
    fun turns(now: Long): List<Long> =
        (listOfNotNull(depart - 45 * MIN, depart, ends, arrive?.minus(MIN), arrive, leftAt?.minus(MIN), heardUp?.minus(MIN), groundUntil, landingUntil, landedAt?.minus(5 * MIN)))
            .distinct().filter { it > now && stage(it) != stage(it - 1) }.sorted()

    /** nothing more to follow: it is down, will not go, or is taken to be down */
    private fun done(now: Long): Boolean = when (stage(now)) {
        Stage.LANDED, Stage.OVER -> true
        Stage.CANCELLED -> now >= depart
        Stage.DIVERTED -> (landedAt ?: arrive)?.let { now >= it } ?: false
        else -> false
    }

    companion object {
        const val MIN = 60_000L
        const val HOUR = 60 * MIN

        /**
         * Which of several to show at `now`. One that has not landed comes first when it is under way or leaves within 12 hours, as in
         * lib/flightNow.ts, so a connection takes over the moment the first flight is down. A boat or a car waits for the belt: it takes
         * over 15 minutes before it leaves. Otherwise the one just landed, until it is over, then the next.
         */
        fun shown(all: List<FlightFacts>, now: Long): Int? {
            val live = all.indices.filter { all[it].stage(now) != Stage.OVER }
            val ahead = live.filter { !all[it].done(now) }.minByOrNull { all[it].depart }
            val down = live.filter { all[it].done(now) }.maxByOrNull { all[it].run { landedAt ?: arrive ?: depart } }
            if (ahead == null || down == null) return ahead ?: down
            val wait = if (all[ahead].isFlight || !all[down].isFlight) 12 * HOUR else 15 * MIN
            return if (all[ahead].depart - now <= wait) ahead else down
        }

        /** every later moment another one takes over */
        fun changes(all: List<FlightFacts>, now: Long): List<Long> =
            all.flatMap { f -> f.turns(now) + listOf(f.depart - 15 * MIN, f.depart - 12 * HOUR, f.arrive ?: f.depart) }
                .distinct().filter { it > now && shown(all, it) != shown(all, it - 1) }.sorted()
    }
}

/**
 * "Running late?" on the watch against what the phone says (S10). The newer word wins: a time the phone has not touched since the
 * button was pressed moves by what was asked, any other time is newer news, or the same delay already taken in, and stands.
 */
object LateRule {
    private fun same(a: Long, b: Long) = Math.abs(a - b) <= FlightFacts.MIN
    /** how much to move `time`; `was` are the phone's times when the button was pressed */
    fun shift(time: Long, was: List<Long>, by: Long): Long = if (was.any { same(it, time) }) by else 0L
    /** the leaving time: a smaller delay from the airline does not undo a longer one you know of, as on the phone */
    fun leaving(time: Long, was: List<Long>, by: Long): Long =
        if (was.any { same(it, time) }) by else was.minOrNull()?.let { (it + by - time).takeIf { left -> left in 1 until by } } ?: 0L
}

/** how late it LANDS, for the colour once the plane is up (FR 9887, 1 Jan 2027: left on time, 19 minutes late at the other end) */
object LandsLate {
    private val CLOCK = Regex("(\\d{1,2}):(\\d{2})")
    private fun minutes(s: String?): Int? = s?.let { CLOCK.find(it) }?.destructured?.let { (h, m) -> h.toInt() * 60 + m.toInt() }

    /** minutes from the timetable's landing to the one expected, the short way round midnight; below 0 when early. [same]: the phone's own
     *  board gives the old time only when the landing moved, so without one it lands on time. Nothing to go by: how late it left */
    fun by(was: String?, lands: String?, same: Boolean, delay: Int?): Int {
        val a = minutes(was); val b = minutes(lands)
        return if (a != null && b != null) Math.floorMod(b - a + 720, 1440) - 720 else if (same && b != null) 0 else delay ?: 0
    }
}
