package com.stayodds.app.wear

import androidx.wear.watchface.complications.data.TimeDifferenceStyle
import androidx.wear.watchface.complications.data.TimeFormatComplicationText
import androidx.wear.watchface.complications.data.ComplicationText
import java.time.LocalDate
import java.time.ZoneId

// The twelve StayOdds complications, one for each Apple Watch complication (targets/watch-widgets), same order.
// Before the phone has synced each says so, never sample data; the face editor's preview uses Samples.

private val NOT_SYNCED get() = t(R.string.c_not_synced)
private fun nextMidnight(now: Long): Long = LocalDate.ofInstant(java.time.Instant.ofEpochMilli(now), ZoneId.systemDefault()).plusDays(1)
    .atTime(0, 1).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()

/** 1. Trip countdown: days to your next trip and its StayOdds trip score (kept the 1.4.9 class name so faces keep it) */
class CountdownComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = snap?.upcomingTrip?.let { "trips" } ?: "trips"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun moments(snap: Snapshot?, now: Long) = listOfNotNull(snap?.upcomingTrip?.startMs(), nextMidnight(now))
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val trip = snap?.upcomingTrip
        if (trip == null) return Spec(plain(t(R.string.c_trip_word)), plain(t(R.string.c_plan)), plain(if (snap == null) NOT_SYNCED else t(R.string.c_plan_a_trip)), plain(t(R.string.c_stayodds_trip)),
            t(R.string.no_trip_planned), R.drawable.ic_suitcase)
        val start = trip.startMs()
        val stops = tq(R.plurals.stops, trip.stopCount)
        val pic = trip.cover
        return if (start != null && start > now) Spec(
            short = countdown(start, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain(t(R.string.c_trip)),
            long = countdown(start, t(R.string.c_in_t) + " · $stops"), longTitle = plain(FitWords.named(trip.name, trip.tripScore?.let { "$it%" }, FitWords.TITLE)),
            description = listOfNotNull(trip.name, trip.dayWords(now)).joinToString(", "), icon = R.drawable.ic_suitcase, pic = pic,
            ring = approachRing(start, now, 30 * 86_400_000L), ringText = countdown(start, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
        ) else {
            val days = trip.daysLeft(now)
            Spec(
                short = plain(days?.let { if (it > 0) shortDays(it) else t(R.string.short_now) } ?: pct(trip.tripScore)), shortTitle = plain(t(if (days != null) R.string.c_trip else R.string.c_score)),
                long = plain(FitWords.facts(listOf(trip.dayWords(now), stops), FitWords.LINE)), longTitle = plain(FitWords.named(trip.name, trip.tripScore?.let { "$it%" }, FitWords.TITLE)),
                description = trip.tripScore?.let { t(R.string.a11y_trip_score, it) } ?: trip.name, icon = R.drawable.ic_suitcase, pic = pic,
                ring = Ring((trip.tripScore ?: 0).toFloat(), 0f, 100f), ringText = plain(pct(trip.tripScore)),
            )
        }
    }
}

/** 2. Hotel score: your next trip's hotel, swapping every half hour with the best hotel near you */
class HotelScoreComplicationService : StayComplication() {
    private fun slot(now: Long) = ((now / 1_800_000L) % 2).toInt()
    override fun page(snap: Snapshot?, now: Long) = snap?.hotelPick(now, slot(now))?.id?.let { id -> if (snap.known(id) != null) "hotel:$id" else "trips" } ?: "trips"
    override fun sample(now: Long) = spec(Samples.snapshot(now), 0)
    override fun moments(snap: Snapshot?, now: Long) = (1..6).map { (now / 1_800_000L + it) * 1_800_000L }
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val h = snap?.hotelPick(now, slot(now))
            ?: return Spec(plain("-"), plain(t(R.string.c_odds)), plain(if (snap == null) NOT_SYNCED else t(R.string.its_score_here)), plain(if (snap == null) "StayOdds" else t(R.string.save_a_hotel)),
                t(R.string.no_hotel_yet), R.drawable.ic_star, ring = Ring(0f, 0f, 100f))
        return Spec(
            short = plain(pct(h.stayOdds)), shortTitle = plain(t(R.string.c_odds)),
            long = plain(FitWords.facts(h.detail.split(" · "), FitWords.LINE)), longTitle = plain(FitWords.named(h.name, h.stayOdds?.let { "$it%" }, FitWords.TITLE)),
            description = "${h.name}, " + (h.stayOdds?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score)), icon = R.drawable.ic_star, pic = h.pic,
            ring = Ring((h.stayOdds ?: 0).toFloat(), 0f, 100f), ringText = plain(h.stayOdds?.toString() ?: "-"),
        )
    }
}

/** the two moments a flight's photo and sign change (N354) */
private fun turns(dep: Long?, arr: Long?): List<Long> = if (dep == null || arr == null || arr <= dep) emptyList() else FlightPart.climb(dep, arr).let { listOf(dep + it, arr - it) }

/** 3. Next leg: count down to the next flight, seaplane, boat, train or drive; in the air a ring that fills by itself; then the hotel */
class NextLegComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "flights"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun moments(snap: Snapshot?, now: Long) = snap?.nextLeg(now)?.let { l -> listOfNotNull(l.departMs, l.arriveMs, l.arriveMs?.plus(45 * 60_000L)) + turns(l.departMs, l.arriveMs) }.orEmpty()
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val leg = snap?.nextLeg(now)
        val dep = leg?.departMs; val arr = leg?.arriveMs
        val icon = modeIcon(leg?.mode)
        val pic = snap?.upcomingTrip?.cover
        if (leg != null && dep != null && arr != null && arr > dep && now >= dep && now < arr) {
            val lands = leg.arriveLocal?.substringBefore(" ") ?: ""
            // both landing times: the destination's and the home clock's (Oliver 19 Dec)
            val home = homeLanding(leg, lands)
            // the status colour for the ring: the board's delay when it's this flight (Oliver 19 Dec)
            val sameBoard = snap?.board?.takeIf { it.flightCode.replace(" ", "") == leg.flightCode.replace(" ", "") }
            val tint = flightTint(sameBoard?.delayMinutes, sameBoard?.cancelled == true)
            return Spec(
                short = countdown(arr, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain(t(R.string.c_lands)),
                long = countdown(arr, airLine(leg.toCode, lands, home)), longTitle = homeNowTitle(leg.flightCode.ifBlank { t(R.string.st_in_air) }, leg),
                description = "${leg.flightCode}, " + t(R.string.st_in_air) + ", " + t(R.string.lands_x, lands), icon = (if (leg.isFlight) FlightPart.at(now, dep, arr).icon.takeIf { it != R.drawable.ic_plane } else modeIcon(leg.mode)) ?: R.drawable.ic_takeoff,
                pic = if (leg.isFlight) FlightPart.at(now, dep, arr).pic(leg.fromRegionKey, leg.regionKey) else pic,
                ring = Ring((now - dep) / 60_000f, 0f, (arr - dep) / 60_000f, intArrayOf(tint.toInt()), dep, arr), ringText = countdown(arr, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
            )
        }
        // the same as Flight board before take-off and for 45 min after landing (gate, drive, then the bags belt), then the
        // hotel (Oliver 20 Dec, as the Apple Watch's Next leg)
        val board = snap?.boardNow(now)?.takeIf { leg != null && it.flightCode.replace(" ", "") == leg.flightCode.replace(" ", "") }
        if (board != null && leg != null && (dep == null || now < dep || (arr != null && now >= arr && now < arr + 45 * 60_000L))) return boardSpec(snap, now)
        // N353: the hotel you check into the day it lands, or the next morning; none on the way home
        val stop = arr?.let { a -> val d = localDay(a); snap?.upcomingTrip?.stops?.firstOrNull { it.checkIn() == d || it.checkIn() == d.plusDays(1) } }
        if (leg != null && arr != null && now >= arr && stop != null) {
            val place = leg.arrivePlace ?: leg.toCode
            return Spec(
                short = plain(pct(stop.stayOdds)), shortTitle = plain(t(R.string.c_hotel)),
                long = plain(FitWords.named(stop.name, stop.stayOdds?.let { "$it%" }, FitWords.LINE)), longTitle = plain(place?.let { p -> t(R.string.welcome_to, p).takeIf { it.length <= FitWords.TITLE } ?: FitWords.within(p, FitWords.TITLE) } ?: t(R.string.your_hotel)),
                description = t(R.string.st_landed) + ". " + t(R.string.your_hotel) + ": ${stop.name}", icon = R.drawable.ic_bed, pic = stop.pic,
                ring = Ring((stop.stayOdds ?: 0).toFloat(), 0f, 100f), ringText = plain(pct(stop.stayOdds)),
            )
        }
        if (leg == null) return Spec(plain("-"), plain(t(R.string.c_next)), plain(if (snap == null) NOT_SYNCED else t(R.string.add_travel)), plain(t(R.string.next_leg)), t(R.string.no_travel), R.drawable.ic_takeoff)
        val detail = listOfNotNull(leg.dateLabel, leg.departTime, leg.seat?.let { t(R.string.seat_x, it) }).joinToString(" · ")
        val code = leg.flightCode.ifBlank { leg.modeLabel }
        return if (dep != null && dep > now) Spec(
            short = countdown(dep, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain(FitWords.code(code, t(R.string.c_next))),
            long = countdown(dep, FitWords.facts(listOf(leg.route), FitWords.LINE, t(R.string.c_in_t_lower))), longTitle = plain(FitWords.facts(listOf(code) + detail.split(" · "), FitWords.TITLE)),
            description = "$code ${leg.route}", icon = icon, pic = pic,
            ring = approachRing(dep, now, 24 * 3_600_000L), ringText = countdown(dep, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
        ) else Spec(plain(FitWords.code(code, t(R.string.c_next))), null, plain(FitWords.within(leg.route, FitWords.LINE) ?: leg.route), plain(FitWords.facts(detail.ifBlank { code }.split(" · "), FitWords.TITLE)), "$code ${leg.route}", icon, pic)
    }
}

/** 4. Best near you: the highest-scoring hotel near you */
class NearYouComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "nearby"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val h = snap?.nearby?.firstOrNull()
            ?: return Spec(plain("-"), plain(t(R.string.c_near)), plain(if (snap == null) NOT_SYNCED else t(R.string.turn_on_location)), plain(t(R.string.best_near_you)), t(R.string.no_near_yet), R.drawable.ic_near, ring = Ring(0f, 0f, 100f))
        return Spec(
            short = plain(pct(h.stayOdds)), shortTitle = plain(t(R.string.c_near)),
            long = plain(FitWords.within(h.name, FitWords.LINE) ?: h.name), longTitle = plain(FitWords.named(t(R.string.best_near_you), pct(h.stayOdds), FitWords.TITLE)),
            description = t(R.string.best_near_you) + ": ${h.name}, " + (h.stayOdds?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score)), icon = R.drawable.ic_near, pic = h.pic,
            ring = Ring((h.stayOdds ?: 0).toFloat(), 0f, 100f), ringText = plain(h.stayOdds?.toString() ?: "-"),
        )
    }
}

/** 5. Taxi card: one tap to tonight's hotel in the local language, ready for the driver */
class TaxiComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "taxi"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun moments(snap: Snapshot?, now: Long) = listOf(nextMidnight(now))
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val stop = snap?.currentStop(now, demo = false)
        val local = snap?.extras?.stay(stop?.id)?.localName
        return Spec(
            short = plain(t(R.string.c_taxi)), shortTitle = null,
            long = plain((local?.takeIf { it.length <= FitWords.LINE } ?: stop?.name)?.let { FitWords.within(it, FitWords.LINE) } ?: t(R.string.your_hotel)), longTitle = plain(t(R.string.page_taxi)),
            description = stop?.let { t(R.string.taxi_card_for, it.name) } ?: t(R.string.page_taxi), icon = R.drawable.ic_car, pic = stop?.pic,
        )
    }
}

/** 6. Trip weather: the weather at the hotel you're at, or the next one */
class WeatherComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "weather"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun moments(snap: Snapshot?, now: Long) = listOf(nextMidnight(now))
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val wx = snap?.tripWeather
        val stop = wx?.current(now)
        val day = if (wx != null && stop != null) wx.daysAhead(stop, now).firstOrNull() else null
        if (wx == null || stop == null || day == null) return Spec(plain("-"), plain(t(R.string.c_wx)), plain(if (snap == null) NOT_SYNCED else t(R.string.add_dates_short)), plain(t(R.string.trip_weather)), t(R.string.no_trip_weather), R.drawable.ic_wx_partly)
        val next = wx.daysAhead(stop, now).drop(1).take(2).joinToString("  ") { "${dayLetter(it.date)} ${wx.temp(it.hi)}" }
        return Spec(
            short = plain(wx.temp(day.hi)), shortTitle = plain(FitWords.tiny(stop.place, t(R.string.c_wx))),
            long = plain(FitWords.facts(listOf(Wx.words(day.code), next.ifEmpty { t(R.string.low_x, wx.temp(day.lo)) }), FitWords.LINE)), longTitle = plain(FitWords.named(stop.place, wx.temp(day.hi), FitWords.TITLE)),
            description = "${stop.place}: ${Wx.words(day.code)}, ${wx.temp(day.hi)}", icon = Wx.icon(day.code), pic = stop.pic,
        )
    }
}

/** 7. Top pick: the best-scoring hotel on your shortlist */
class TopPickComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = snap?.topPick()?.let { "hotel:${it.id}" } ?: "shortlist"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val h = snap?.topPick()
            ?: return Spec(plain("-"), plain(t(R.string.c_top)), plain(if (snap == null) NOT_SYNCED else t(R.string.best_saved_here)), plain(t(R.string.top_pick)), t(R.string.no_saved_yet), R.drawable.ic_crown, ring = Ring(0f, 0f, 100f))
        return Spec(
            short = plain(pct(h.stayOdds)), shortTitle = plain(t(R.string.c_top)),
            long = plain(FitWords.facts(listOf(h.location, h.awardLabel), FitWords.LINE).ifBlank { h.country }), longTitle = plain(FitWords.named(h.name, h.stayOdds?.let { "$it%" }, FitWords.TITLE)),
            description = t(R.string.top_pick) + ": ${h.name}, " + (h.stayOdds?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score)), icon = R.drawable.ic_crown, pic = h.pic,
            ring = Ring((h.stayOdds ?: 0).toFloat(), 0f, 100f), ringText = plain(h.stayOdds?.toString() ?: "-"),
        )
    }
}

/** 8. Flight board: gate, delays and status of the next or current flight, from boarding to the baggage belt */
class FlightBoardComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "flights"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun moments(snap: Snapshot?, now: Long) = snap?.boardNow(now)?.let { listOf(it.boardingMs, it.departMs, it.arriveMs, it.expiresMs) + turns(it.departMs, it.arriveMs) }.orEmpty()
    override fun spec(snap: Snapshot?, now: Long): Spec = boardSpec(snap, now)
}

/** Flight board: shared with Next leg, so both say the same before take-off and at the belt (Oliver 20 Dec) */
fun boardSpec(snap: Snapshot?, now: Long): Spec {
    val b = snap?.boardNow(now)
        ?: return Spec(plain("-"), plain(t(R.string.c_flight)), plain(if (snap == null) NOT_SYNCED else t(R.string.add_a_flight)), plain(t(R.string.no_flights_today)), t(R.string.no_flights_today), R.drawable.ic_takeoff)
    val st = boardStatus(b, now)
    val stage = b.stage(now)
    val route = "${b.fromCode} ${b.departTime ?: ""} → ${b.toCode} ${b.arriveTime ?: ""}".replace("  ", " ")
    val pic = b.pic
    return when (stage) {
        // in the air exactly what Next leg shows (Oliver 19 Dec: both the same when flying, a little plane and the
        // time left), so nobody wonders which one is right; mirrors the Apple Watch's InAirComplication
        Stage.AIR -> if (b.isFlight) {
          val same = snap?.legs?.firstOrNull { it.flightCode.replace(" ", "") == b.flightCode.replace(" ", "") && it.fromCode == b.fromCode }
          val home = homeLanding(same ?: snap?.nextLeg(now), b.arriveTime ?: "")
          Spec(
            short = countdown(b.arriveMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain(t(R.string.c_lands)),
            long = countdown(b.arriveMs, airLine(b.toCode, b.arriveTime ?: "", home)), longTitle = homeNowTitle(b.flightCode.ifBlank { t(R.string.st_in_air) }, same ?: snap?.nextLeg(now)),
            description = "${b.flightCode}, " + t(R.string.st_in_air) + ", " + t(R.string.lands_x, b.arriveTime ?: ""), icon = b.part(now)?.icon?.takeIf { it != R.drawable.ic_plane } ?: R.drawable.ic_takeoff, pic = snap?.airPic(b, now) ?: pic,
            ring = Ring((now - b.departMs) / 60_000f, 0f, (b.arriveMs - b.departMs) / 60_000f, intArrayOf(flightTint(b.delayMinutes, b.cancelled).toInt()), b.departMs, b.arriveMs),
            ringText = countdown(b.arriveMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
          )
        } else if (b.arriveUnknown) Spec(
            short = plain(t(R.string.short_now)), shortTitle = plain(FitWords.code(b.flightCode, t(R.string.c_next))),
            long = plain(FitWords.within("${b.fromCode} → ${b.toCode}", FitWords.LINE) ?: b.toCode), longTitle = plain(FitWords.facts(listOf(b.flightCode, st.words), FitWords.TITLE)),
            description = "${b.flightCode} ${st.words}", icon = st.icon, pic = pic,
            ring = Ring(0.5f, 0f, 1f, intArrayOf(GREEN.toInt())), ringText = plain(t(R.string.short_now)),
        ) else Spec(
            short = countdown(b.arriveMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain(t(R.string.c_arrives)),
            long = countdown(b.arriveMs, FitWords.facts(listOf("${b.fromCode} → ${b.toCode}"), FitWords.LINE, t(R.string.c_t_left))), longTitle = plain(FitWords.facts(listOf(b.flightCode, st.words), FitWords.TITLE)),
            description = "${b.flightCode} ${st.words}, " + t(R.string.lands_x, b.arriveTime ?: ""), icon = st.icon, pic = pic,
            ring = Ring((now - b.departMs) / 60_000f, 0f, (b.arriveMs - b.departMs) / 60_000f, intArrayOf(GREEN.toInt()), b.departMs, b.arriveMs),
            ringText = countdown(b.arriveMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
        )
        Stage.LANDED -> Spec(
            short = plain(b.baggage ?: t(R.string.c_landed)), shortTitle = plain(if (b.baggage != null) t(R.string.c_belt) else FitWords.code(b.flightCode, t(R.string.c_flight))),
            long = plain(FitWords.facts(listOf(b.arriveTerminal?.let { terminalShort(it) }, b.hotelName?.let { FitWords.within(it, 22) }), FitWords.LINE).ifBlank { route }), longTitle = plain(FitWords.facts(listOf(b.flightCode, st.words), FitWords.TITLE)),
            description = "${b.flightCode} ${st.words}", icon = st.icon, pic = pic,
            ring = Ring(1f, 0f, 1f, intArrayOf(GREEN.toInt())), ringText = plain(b.baggage ?: "✓"),
        )
        else -> {
            val gate = b.gate?.let { t(R.string.gate_x, it) }
            // the drive to the airport while you're on your way (Oliver 20 Dec), from the matching leg
val drive = snap?.legs?.firstOrNull { it.flightCode.replace(" ", "") == b.flightCode.replace(" ", "") }?.driveMinutes?.takeIf { it > 0 && b.departMs > now }
val detail = listOfNotNull(gate, drive?.let { t(R.string.drive_min_x, it) }, b.terminal?.let { terminalShort(it) }, if (drive == null) b.seat?.let { t(R.string.seat_x, it) } else null).joinToString(" · ")
            Spec(
                short = b.gate?.let { plain(it) } ?: countdown(b.departMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
                shortTitle = plain(if (b.gate != null) t(R.string.c_gate) else FitWords.code(b.flightCode, t(R.string.c_flight))),
                // the gate leads, then the drive; the route goes with them only when there is neither
                long = countdown(b.departMs, FitWords.facts(if (detail.isBlank()) listOf("${b.fromCode} → ${b.toCode}") else detail.split(" · "), FitWords.LINE, t(R.string.c_in_t_lower))),
                longTitle = plain(FitWords.facts(listOf(b.flightCode, st.words), FitWords.TITLE)),
                description = "${b.flightCode} ${st.words}${gate?.let { ", $it" } ?: ""}", icon = st.icon, pic = pic,
                ring = approachRing(b.departMs, now, 24 * 3_600_000L).copy(colors = intArrayOf(st.color.toInt())),
                ringText = countdown(b.departMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
            )
        }
    }
}

/** 9. Head to head: the two hotels you last compared, their scores and which one wins */
class CompareComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "compare"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val c = snap?.compare
            ?: return Spec(plain("-"), plain(t(R.string.c_h2h)), plain(if (snap == null) NOT_SYNCED else t(R.string.tap_compare)), plain(t(R.string.compare_two)), t(R.string.no_comparison), R.drawable.ic_compare)
        val sa = c.a.stayOdds ?: 0; val sb = c.b.stayOdds ?: 0
        val first = if (sb > sa) c.b else c.a
        val second = if (sb > sa) c.a else c.b
        val tie = sa == sb
        return Spec(
            short = plain(t(R.string.c_vs, first.stayOdds?.toString() ?: "-", second.stayOdds?.toString() ?: "-")), shortTitle = plain(if (tie) t(R.string.c_tie) else FitWords.tiny(shortName(first.name), t(R.string.c_h2h))),
            long = plain(vsLine(first, second)),
            longTitle = plain(FitWords.facts(listOf(FitWords.within(shortName(first.name), FitWords.TITLE)?.takeIf { vsLine(first, second).length < 14 } ?: CompareMap.apart(c, snap.miles)?.let { t(R.string.x_apart, it) } ?: t(R.string.head_to_head), if (tie) t(R.string.dead_heat) else "+${kotlin.math.abs(sa - sb)}"), FitWords.TITLE)),
            description = if (tie) t(R.string.dead_heat) else t(R.string.wins_by, shortName(first.name), kotlin.math.abs(sa - sb)), icon = R.drawable.ic_compare, pic = first.pic,
            ring = Ring((first.stayOdds ?: 0).toFloat(), 0f, 100f), ringText = plain("${first.stayOdds ?: "-"}"),
        )
    }
}

/** 10. Passport: your flights, miles and laps of the world this year */
class PassportComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "flights"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val p = snap?.passport
            ?: return Spec(plain("-"), plain(t(R.string.c_laps)), plain(if (snap == null) NOT_SYNCED else t(R.string.add_a_flight)), plain(t(R.string.year_in_flights)), t(R.string.no_flights_year), R.drawable.ic_globe)
        val goal = maxOf(1.0, Math.ceil(p.laps)).toFloat()
        return Spec(
            short = plain("${lapsText(p.laps)}×"), shortTitle = plain(t(R.string.c_laps)),
            long = plain(FitWords.facts(listOf(tq(R.plurals.flights, p.flights), t(R.string.miles_short, grouped(p.miles)), t(R.string.hours_h, p.hours)), FitWords.LINE)),
            longTitle = plain(FitWords.facts(listOf(t(R.string.passport) + " ${p.year}", t(R.string.laps_x, lapsText(p.laps))), FitWords.TITLE)),
            description = t(R.string.passport_a11y, tq(R.plurals.flights, p.flights), grouped(p.miles), lapsText(p.laps), p.year.toString()), icon = R.drawable.ic_globe,
            ring = Ring(p.laps.toFloat(), 0f, goal), ringText = plain(lapsText(p.laps)), goal = p.laps.toFloat() to goal,
        )
    }
}

/** 13. Window seat: which side of the plane to sit on for the next flight, and what goes past */
class WindowSeatComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "flights"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val w = snap?.windowSeat?.takeIf { it.arrMs > now }
            ?: return Spec(plain("-"), null, plain(if (snap == null) NOT_SYNCED else t(R.string.add_a_flight)), plain(FitWords.within(t(R.string.label_window_seat), FitWords.TITLE) ?: t(R.string.label_window_seat)), t(R.string.label_window_seat), R.drawable.ic_mountain)
        val name = FitWords.within(w.sight, FitWords.LINE) ?: w.sight
        return Spec(
            short = plain(FitWords.within(w.short, 7) ?: w.short), shortTitle = null,
            long = plain(if (w.time.isNotBlank() && name.length + w.time.length + 3 <= FitWords.LINE) "$name · ${w.time}" else name),
            longTitle = plain(FitWords.within(w.title, FitWords.TITLE) ?: w.title),
            description = "${w.flight}. ${w.title}: ${w.sight} ${w.time}", icon = when (w.kind) {
                "sight" -> R.drawable.ic_mountain
                "shade" -> R.drawable.ic_shades
                "night" -> R.drawable.ic_moon
                else -> R.drawable.ic_sunrise
            },
        )
    }
}

/** 11. Price watch: what your watched or booked stay costs now, and what you've saved */
class PriceWatchComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "shortlist"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now).copy(pic = Pic(null, null, "thailand"))
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val w = snap?.priceWatch
            ?: return Spec(plain("-"), plain(t(R.string.c_price)), plain(if (snap == null) NOT_SYNCED else t(R.string.tap_watch_price)), plain(t(R.string.price_watch)), t(R.string.no_price_watched), R.drawable.ic_tag)
        val change = when { w.saved > 0 -> t(R.string.x_less, money(w.symbol, w.saved)); w.up > 0 -> t(R.string.x_more, money(w.symbol, w.up)); else -> null }
        val key = "h_" + w.hotelId.replace(Regex("[^A-Za-z0-9_-]"), "_").take(70)
        val pic = snap.pics().firstOrNull { it.imageKey == key }
        val head = t(if (w.suggest) R.string.next_stay else if (w.booked) R.string.booked_price else R.string.price_watch)
        return Spec(
            short = plain(money(w.symbol, if (w.saved > 0) w.saved else w.total, short = true)), shortTitle = plain(t(if (w.saved > 0) R.string.c_less else if (w.up > 0) R.string.c_more else R.string.c_now)),
            long = plain(FitWords.facts(listOf(change ?: t(if (w.suggest) R.string.tap_to_watch else R.string.no_change), stayDates(w.checkIn, w.checkOut)), FitWords.LINE)),
            longTitle = plain(FitWords.named(shortName(w.hotelName), money(w.symbol, w.total), FitWords.TITLE)),
            description = "$head: ${w.hotelName}, ${money(w.symbol, w.total)}${change?.let { ", $it" } ?: ""}",
            icon = if (w.saved > 0) R.drawable.ic_arrow_down else if (w.up > 0) R.drawable.ic_arrow_up else R.drawable.ic_tag, pic = pic,
        )
    }
}

/** 12. Packing: how much is packed for your next trip and how many days are left */
class PackingComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "trips"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val p = snap?.packing
            ?: return Spec(plain("-"), plain(t(R.string.c_pack)), plain(if (snap == null) NOT_SYNCED else t(R.string.start_packing)), plain(t(R.string.nothing_to_pack)), t(R.string.nothing_to_pack), R.drawable.ic_suitcase)
        val pic = snap.allTrips.firstOrNull { it.id == p.tripId }?.cover ?: snap.upcomingTrip?.cover
        return Spec(
            short = plain(if (p.allPacked) "✓" else "${p.done}/${p.total}"), shortTitle = plain(t(R.string.c_packed)),
            long = plain(FitWords.facts(listOf(if (p.allPacked) t(R.string.all_packed) else t(R.string.n_of_m_packed, p.done, p.total), whenWords(p.inDays)), FitWords.LINE)), longTitle = plain(FitWords.within(p.tripName, FitWords.TITLE) ?: t(R.string.packing)),
            description = "${p.tripName}: " + (if (p.allPacked) t(R.string.all_packed) else t(R.string.n_of_m_packed, p.done, p.total)) + ", " + whenWords(p.inDays),
            icon = if (p.allPacked) R.drawable.ic_check else R.drawable.ic_suitcase, pic = pic,
            ring = Ring(p.done.toFloat(), 0f, maxOf(1, p.total).toFloat()), ringText = plain(if (p.allPacked) "✓" else "${p.done}/${p.total}"),
            goal = p.done.toFloat() to maxOf(1, p.total).toFloat(),
        )
    }
}

/** in the air: both landing times and the time left, "BKK 15:00 · 09:00 UK · 5h left"; the home one goes first if there is no room */
private fun airLine(to: String?, lands: String, home: String?): String {
    val here = listOfNotNull(to?.takeIf { it.isNotBlank() }, lands).joinToString(" ")
    return FitWords.facts(listOf(here, home), FitWords.LINE + 5, t(R.string.c_t_left))
}

/** "Mandarin 95% v Iberostar 93%", or the scores alone when the names are too long (the winner is then in the title) */
private fun vsLine(first: Hotel, second: Hotel): String {
    val a = FitWords.within(shortName(first.name), 10); val b = FitWords.within(shortName(second.name), 10)
    val s = if (a != null && b != null) t(R.string.c_vs, "$a ${pct(first.stayOdds)}", "$b ${pct(second.stayOdds)}") else ""
    return s.takeIf { it.isNotEmpty() && it.length <= FitWords.LINE + 2 } ?: t(R.string.c_vs, pct(first.stayOdds), pct(second.stayOdds))
}

/** "17:50 UK": the landing on the home clock (the app's home time zone), when it differs from the local landing time */
fun homeLanding(leg: Leg?, local: String): String? {
    val h = leg?.arriveHome?.substringBefore(" ")?.takeIf { it.isNotBlank() } ?: return null
    val name = leg.homeName?.takeIf { it.isNotBlank() } ?: return null
    return if (h == local) null else "$h $name"
}

/** "BA 9 · UK now 02:06": the flight's title line with home's clock ticking live, while away (Oliver 20 Dec: "the whole
 *  point was for me to know what time it is at home when crossing time zones") */
fun homeNowTitle(title: String, leg: Leg?): ComplicationText {
    val tz = leg?.homeZoneIfAway ?: return plain(title)
    if (inPreview.get() == true) return plain(title)
    val name = leg.homeName?.takeIf { it.isNotBlank() } ?: return plain(title)
    return TimeFormatComplicationText.Builder("HH:mm").setTimeZone(android.icu.util.TimeZone.getTimeZone(tz.id))
        .setText("$title · " + t(R.string.home_now_x, name) + " ^1").build()
}
