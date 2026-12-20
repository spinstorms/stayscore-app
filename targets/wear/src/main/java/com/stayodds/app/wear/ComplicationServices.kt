package com.stayodds.app.wear

import androidx.wear.watchface.complications.data.TimeDifferenceStyle
import androidx.wear.watchface.complications.data.TimeFormatComplicationText
import androidx.wear.watchface.complications.data.ComplicationText
import java.time.LocalDate
import java.time.ZoneId

// The twelve StayOdds complications, one for each Apple Watch complication (targets/watch-widgets), same order.
// Before the phone has synced each says so, never sample data; the face editor's preview uses Samples.

private val NOT_SYNCED get() = t(R.string.c_not_synced)
private fun firstWord(s: String, max: Int = 7) = s.split(" ").firstOrNull { it.isNotBlank() }?.take(max) ?: s.take(max)
private fun nextMidnight(now: Long): Long = LocalDate.ofInstant(java.time.Instant.ofEpochMilli(now), ZoneId.systemDefault()).plusDays(1)
    .atTime(0, 1).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()

/** 1. Trip countdown: days to your next trip and its StayOdds trip score (kept the 1.4.9 class name so faces keep it) */
class CountdownComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = snap?.upcomingTrip?.let { "trips" } ?: "trips"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val trip = snap?.upcomingTrip
        if (trip == null) return Spec(plain(t(R.string.c_trip_word)), plain(t(R.string.c_plan)), plain(if (snap == null) NOT_SYNCED else t(R.string.c_plan_a_trip)), plain(t(R.string.c_stayodds_trip)),
            t(R.string.no_trip_planned), R.drawable.ic_suitcase)
        val start = trip.startMs()
        val stops = tq(R.plurals.stops, trip.stopCount)
        val pic = trip.cover
        return if (start != null && start > now) Spec(
            short = countdown(start, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain(t(R.string.c_trip)),
            long = countdown(start, t(R.string.c_in_t) + " · $stops"), longTitle = plain(trip.name + (trip.tripScore?.let { " · $it%" } ?: "")),
            description = "${trip.name}, " + (trip.daysUntil?.let { tq(R.plurals.in_days, it) } ?: ""), icon = R.drawable.ic_suitcase, pic = pic,
            ring = approachRing(start, now, 30 * 86_400_000L), ringText = countdown(start, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
        ) else {
            val days = trip.daysUntil
            Spec(
                short = plain(days?.let { t(R.string.short_d, it) } ?: pct(trip.tripScore)), shortTitle = plain(t(if (days != null) R.string.c_trip else R.string.c_score)),
                long = plain(days?.let { tq(R.plurals.in_days, it) + " · $stops" } ?: stops), longTitle = plain(trip.name + (trip.tripScore?.let { " · $it%" } ?: "")),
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
            long = plain(h.detail), longTitle = plain(h.name + (h.stayOdds?.let { " · $it%" } ?: "")),
            description = "${h.name}, " + (h.stayOdds?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score)), icon = R.drawable.ic_star, pic = h.pic,
            ring = Ring((h.stayOdds ?: 0).toFloat(), 0f, 100f), ringText = plain(h.stayOdds?.toString() ?: "-"),
        )
    }
}

/** 3. Next leg: count down to the next flight, seaplane, boat, train or drive; in the air a ring that fills by itself; then the hotel */
class NextLegComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "flights"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun moments(snap: Snapshot?, now: Long) = snap?.nextLeg(now)?.let { listOfNotNull(it.departMs, it.arriveMs, it.arriveMs?.plus(45 * 60_000L)) }.orEmpty()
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
                long = countdown(arr, "${leg.fromCode ?: ""} → ${leg.toCode ?: ""} " + t(R.string.lands_x, lands) + (home?.let { " · $it" } ?: "") + " · " + t(R.string.c_t_left)), longTitle = homeNowTitle(leg.flightCode.ifBlank { t(R.string.st_in_air) }, leg),
                description = "${leg.flightCode}, " + t(R.string.st_in_air) + ", " + t(R.string.lands_x, lands), icon = R.drawable.ic_plane, pic = pic,
                ring = Ring((now - dep) / 60_000f, 0f, (arr - dep) / 60_000f, intArrayOf(tint.toInt()), dep, arr), ringText = countdown(arr, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
            )
        }
        // the same as Flight board before take-off and for 45 min after landing (gate, drive, then the bags belt), then the
        // hotel (Oliver 20 Dec, as the Apple Watch's Next leg)
        val board = snap?.boardNow(now)?.takeIf { leg != null && it.flightCode.replace(" ", "") == leg.flightCode.replace(" ", "") }
        if (board != null && leg != null && (dep == null || now < dep || (arr != null && now >= arr && now < arr + 45 * 60_000L))) return boardSpec(snap, now)
        val stop = snap?.upcomingTrip?.stops?.firstOrNull()
        if (leg != null && arr != null && now >= arr && stop != null) {
            val place = leg.arrivePlace ?: leg.toCode
            return Spec(
                short = plain(pct(stop.stayOdds)), shortTitle = plain(t(R.string.c_hotel)),
                long = plain(stop.name + (stop.stayOdds?.let { " · $it%" } ?: "")), longTitle = plain(place?.let { t(R.string.welcome_to, it) } ?: t(R.string.your_hotel)),
                description = t(R.string.st_landed) + ". " + t(R.string.your_hotel) + ": ${stop.name}", icon = R.drawable.ic_bed, pic = stop.pic,
                ring = Ring((stop.stayOdds ?: 0).toFloat(), 0f, 100f), ringText = plain(pct(stop.stayOdds)),
            )
        }
        if (leg == null) return Spec(plain("-"), plain(t(R.string.c_next)), plain(if (snap == null) NOT_SYNCED else t(R.string.add_travel)), plain(t(R.string.next_leg)), t(R.string.no_travel), R.drawable.ic_plane)
        val detail = listOfNotNull(leg.dateLabel, leg.departTime, leg.seat?.let { t(R.string.seat_x, it) }).joinToString(" · ")
        val code = leg.flightCode.ifBlank { leg.modeLabel }
        return if (dep != null && dep > now) Spec(
            short = countdown(dep, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain(code.take(7)),
            long = countdown(dep, "${leg.route} · " + t(R.string.c_in_t_lower)), longTitle = plain(listOf(code, detail).filter { it.isNotBlank() }.joinToString(" · ")),
            description = "$code ${leg.route}", icon = icon, pic = pic,
            ring = approachRing(dep, now, 24 * 3_600_000L), ringText = countdown(dep, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
        ) else Spec(plain(code.take(7)), null, plain(leg.route), plain(detail.ifBlank { code }), "$code ${leg.route}", icon, pic)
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
            long = plain(h.name + (h.location.takeIf { it.isNotBlank() }?.let { " · $it" } ?: "")), longTitle = plain(t(R.string.best_near_you) + " · ${pct(h.stayOdds)}"),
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
            long = plain(local ?: stop?.name ?: t(R.string.your_hotel)), longTitle = plain(t(R.string.page_taxi)),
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
            short = plain(wx.temp(day.hi)), shortTitle = plain(firstWord(stop.place)),
            long = plain(Wx.words(day.code) + if (next.isNotEmpty()) " · $next" else " · " + t(R.string.low_x, wx.temp(day.lo))), longTitle = plain("${stop.place} ${wx.temp(day.hi)}"),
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
            long = plain(listOfNotNull(h.location.takeIf { it.isNotBlank() }, h.awardLabel).joinToString(" · ").ifBlank { h.country }), longTitle = plain(h.name + (h.stayOdds?.let { " · $it%" } ?: "")),
            description = t(R.string.top_pick) + ": ${h.name}, " + (h.stayOdds?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score)), icon = R.drawable.ic_crown, pic = h.pic,
            ring = Ring((h.stayOdds ?: 0).toFloat(), 0f, 100f), ringText = plain(h.stayOdds?.toString() ?: "-"),
        )
    }
}

/** 8. Flight board: gate, delays and status of the next or current flight, from boarding to the baggage belt */
class FlightBoardComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "flights"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun moments(snap: Snapshot?, now: Long) = snap?.board?.let { listOf(it.boardingMs, it.departMs, it.arriveMs, it.expiresMs) }.orEmpty()
    override fun spec(snap: Snapshot?, now: Long): Spec = boardSpec(snap, now)
}

/** Flight board: shared with Next leg, so both say the same before take-off and at the belt (Oliver 20 Dec) */
fun boardSpec(snap: Snapshot?, now: Long): Spec {
    val b = snap?.boardNow(now)
        ?: return Spec(plain("-"), plain(t(R.string.c_flight)), plain(if (snap == null) NOT_SYNCED else t(R.string.add_a_flight)), plain(t(R.string.no_flights_today)), t(R.string.no_flights_today), R.drawable.ic_plane)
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
            long = countdown(b.arriveMs, "${b.fromCode} → ${b.toCode} " + t(R.string.lands_x, b.arriveTime ?: "") + (home?.let { " · $it" } ?: "") + " · " + t(R.string.c_t_left)), longTitle = homeNowTitle(b.flightCode.ifBlank { t(R.string.st_in_air) }, same ?: snap?.nextLeg(now)),
            description = "${b.flightCode}, " + t(R.string.st_in_air) + ", " + t(R.string.lands_x, b.arriveTime ?: ""), icon = R.drawable.ic_plane, pic = pic,
            ring = Ring((now - b.departMs) / 60_000f, 0f, (b.arriveMs - b.departMs) / 60_000f, intArrayOf(flightTint(b.delayMinutes, b.cancelled).toInt()), b.departMs, b.arriveMs),
            ringText = countdown(b.arriveMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
          )
        } else Spec(
            short = countdown(b.arriveMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain(t(R.string.c_arrives)),
            long = countdown(b.arriveMs, "$route · " + t(R.string.c_t_left)), longTitle = plain("${b.flightCode} · ${st.words}"),
            description = "${b.flightCode} ${st.words}, " + t(R.string.lands_x, b.arriveTime ?: ""), icon = st.icon, pic = pic,
            ring = Ring((now - b.departMs) / 60_000f, 0f, (b.arriveMs - b.departMs) / 60_000f, intArrayOf(GREEN.toInt()), b.departMs, b.arriveMs),
            ringText = countdown(b.arriveMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
        )
        Stage.LANDED -> Spec(
            short = plain(b.baggage ?: t(R.string.c_landed)), shortTitle = plain(if (b.baggage != null) t(R.string.c_belt) else b.flightCode.take(7)),
            long = plain(listOfNotNull(b.arriveTerminal?.let { t(R.string.terminal_x, it) }, b.hotelName).joinToString(" · ").ifBlank { route }), longTitle = plain("${b.flightCode} · ${st.words}"),
            description = "${b.flightCode} ${st.words}", icon = st.icon, pic = pic,
            ring = Ring(1f, 0f, 1f, intArrayOf(GREEN.toInt())), ringText = plain(b.baggage ?: "✓"),
        )
        else -> {
            val gate = b.gate?.let { t(R.string.gate_x, it) }
            // the drive to the airport while you're on your way (Oliver 20 Dec), from the matching leg
val drive = snap?.legs?.firstOrNull { it.flightCode.replace(" ", "") == b.flightCode.replace(" ", "") }?.driveMinutes?.takeIf { it > 0 && b.departMs > now }
val detail = listOfNotNull(gate, drive?.let { t(R.string.drive_min_x, it) }, b.terminal?.let { "T$it" }, if (drive == null) b.seat?.let { t(R.string.seat_x, it) } else null).joinToString(" · ")
            Spec(
                short = b.gate?.let { plain(it) } ?: countdown(b.departMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
                shortTitle = plain(if (b.gate != null) t(R.string.c_gate) else b.flightCode.take(7)),
                long = countdown(b.departMs, listOf(route, detail).filter { it.isNotBlank() }.joinToString(" · ") + " · " + t(R.string.c_in_t_lower)),
                longTitle = plain("${b.flightCode} · ${st.words}"),
                description = "${b.flightCode} ${st.words}${gate?.let { ", $it" } ?: ""}", icon = st.icon, pic = pic,
                ring = approachRing(b.departMs, now, 24 * 3_600_000L).copy(colors = intArrayOf(st.color.toInt())),
                ringText = countdown(b.departMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
            )
        }
    }
}

/** 9. Head to head: the two hotels you last compared, their scores and which one wins */
class CompareComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "shortlist"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val c = snap?.compare
            ?: return Spec(plain("-"), plain(t(R.string.c_h2h)), plain(if (snap == null) NOT_SYNCED else t(R.string.tap_compare)), plain(t(R.string.compare_two)), t(R.string.no_comparison), R.drawable.ic_compare)
        val sa = c.a.stayOdds ?: 0; val sb = c.b.stayOdds ?: 0
        val first = if (sb > sa) c.b else c.a
        val second = if (sb > sa) c.a else c.b
        val tie = sa == sb
        return Spec(
            short = plain(t(R.string.c_vs, first.stayOdds?.toString() ?: "-", second.stayOdds?.toString() ?: "-")), shortTitle = plain(if (tie) t(R.string.c_tie) else firstWord(shortName(first.name))),
            long = plain(t(R.string.c_vs, "${shortName(first.name)} ${pct(first.stayOdds)}", "${shortName(second.name)} ${pct(second.stayOdds)}")),
            longTitle = plain(t(R.string.head_to_head) + " · " + if (tie) t(R.string.dead_heat) else "+${kotlin.math.abs(sa - sb)}"),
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
            long = plain(tq(R.plurals.flights, p.flights) + " · " + t(R.string.miles_short, grouped(p.miles)) + " · " + t(R.string.hours_h, p.hours)),
            longTitle = plain(t(R.string.passport) + " ${p.year} · " + t(R.string.laps_x, lapsText(p.laps))),
            description = t(R.string.passport_a11y, tq(R.plurals.flights, p.flights), grouped(p.miles), lapsText(p.laps), p.year.toString()), icon = R.drawable.ic_globe,
            ring = Ring(p.laps.toFloat(), 0f, goal), ringText = plain(lapsText(p.laps)), goal = p.laps.toFloat() to goal,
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
            long = plain(listOfNotNull(change ?: t(if (w.suggest) R.string.tap_to_watch else R.string.no_change), stayDates(w.checkIn, w.checkOut)).joinToString(" · ")),
            longTitle = plain("${shortName(w.hotelName)} ${money(w.symbol, w.total)}"),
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
            long = plain((if (p.allPacked) t(R.string.all_packed) else t(R.string.n_of_m_packed, p.done, p.total)) + " · " + whenWords(p.inDays)), longTitle = plain(t(R.string.packing) + " · ${p.tripName}"),
            description = "${p.tripName}: " + (if (p.allPacked) t(R.string.all_packed) else t(R.string.n_of_m_packed, p.done, p.total)) + ", " + whenWords(p.inDays),
            icon = if (p.allPacked) R.drawable.ic_check else R.drawable.ic_suitcase, pic = pic,
            ring = Ring(p.done.toFloat(), 0f, maxOf(1, p.total).toFloat()), ringText = plain(if (p.allPacked) "✓" else "${p.done}/${p.total}"),
            goal = p.done.toFloat() to maxOf(1, p.total).toFloat(),
        )
    }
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
