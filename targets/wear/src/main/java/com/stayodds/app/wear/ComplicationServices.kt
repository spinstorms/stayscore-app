package com.stayodds.app.wear

import androidx.wear.watchface.complications.data.TimeDifferenceStyle
import java.time.LocalDate
import java.time.ZoneId

// The twelve StayOdds complications, one for each Apple Watch complication (targets/watch-widgets), same order.
// Before the phone has synced each says so, never sample data; the face editor's preview uses Samples.

private const val NOT_SYNCED = "Open StayOdds on your phone"
private fun firstWord(s: String, max: Int = 7) = s.split(" ").firstOrNull { it.isNotBlank() }?.take(max) ?: s.take(max)
private fun nextMidnight(now: Long): Long = LocalDate.ofInstant(java.time.Instant.ofEpochMilli(now), ZoneId.systemDefault()).plusDays(1)
    .atTime(0, 1).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()

/** 1. Trip countdown: days to your next trip and its StayOdds trip score (kept the 1.4.9 class name so faces keep it) */
class CountdownComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = snap?.upcomingTrip?.let { "trips" } ?: "trips"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val trip = snap?.upcomingTrip
        if (trip == null) return Spec(plain("Trip"), plain("PLAN"), plain(if (snap == null) NOT_SYNCED else "Plan a trip"), plain("StayOdds trip"),
            "No trip planned", R.drawable.ic_suitcase)
        val start = trip.startMs()
        val stops = plural(trip.stopCount, "stop")
        val pic = trip.cover
        return if (start != null && start > now) Spec(
            short = countdown(start, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain("TRIP"),
            long = countdown(start, "In ^1 · $stops"), longTitle = plain(trip.name + (trip.tripScore?.let { " · $it%" } ?: "")),
            description = "${trip.name} starts in ${trip.daysUntil ?: ""} days", icon = R.drawable.ic_suitcase, pic = pic,
            ring = approachRing(start, now, 30 * 86_400_000L), ringText = countdown(start, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
        ) else {
            val days = trip.daysUntil
            Spec(
                short = plain(days?.let { "${it}d" } ?: pct(trip.tripScore)), shortTitle = plain(if (days != null) "TRIP" else "SCORE"),
                long = plain(days?.let { "In $it days · $stops" } ?: stops), longTitle = plain(trip.name + (trip.tripScore?.let { " · $it%" } ?: "")),
                description = trip.tripScore?.let { "Trip score $it percent" } ?: trip.name, icon = R.drawable.ic_suitcase, pic = pic,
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
            ?: return Spec(plain("-"), plain("ODDS"), plain(if (snap == null) NOT_SYNCED else "Its score shows here"), plain(if (snap == null) "StayOdds" else "Save a hotel"),
                "No hotel yet", R.drawable.ic_star, ring = Ring(0f, 0f, 100f))
        return Spec(
            short = plain(pct(h.stayOdds)), shortTitle = plain("ODDS"),
            long = plain(h.detail), longTitle = plain(h.name + (h.stayOdds?.let { " · $it%" } ?: "")),
            description = "${h.name}, StayOdds ${h.stayOdds ?: "no score"} percent", icon = R.drawable.ic_star, pic = h.pic,
            ring = Ring((h.stayOdds ?: 0).toFloat(), 0f, 100f), ringText = plain(h.stayOdds?.toString() ?: "-"),
        )
    }
}

/** 3. Next leg: count down to the next flight, seaplane, boat, train or drive; in the air a ring that fills by itself; then the hotel */
class NextLegComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "flights"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun moments(snap: Snapshot?, now: Long) = snap?.nextLeg(now)?.let { listOfNotNull(it.departMs, it.arriveMs) }.orEmpty()
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val leg = snap?.nextLeg(now)
        val dep = leg?.departMs; val arr = leg?.arriveMs
        val icon = modeIcon(leg?.mode)
        val pic = snap?.upcomingTrip?.cover
        if (leg != null && dep != null && arr != null && arr > dep && now >= dep && now < arr) {
            val lands = leg.arriveLocal?.substringBefore(" ") ?: ""
            return Spec(
                short = countdown(arr, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain("LANDS"),
                long = countdown(arr, "${leg.fromCode ?: ""} → ${leg.toCode ?: ""} lands $lands · ^1 left"), longTitle = plain(leg.flightCode.ifBlank { "In the air" }),
                description = "${leg.flightCode} in the air, lands at $lands", icon = R.drawable.ic_plane, pic = pic,
                ring = Ring((now - dep) / 60_000f, 0f, (arr - dep) / 60_000f, intArrayOf(GREEN.toInt()), dep, arr), ringText = countdown(arr, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
            )
        }
        val stop = snap?.upcomingTrip?.stops?.firstOrNull()
        if (leg != null && arr != null && now >= arr && stop != null) {
            val place = leg.arrivePlace ?: leg.toCode
            return Spec(
                short = plain(pct(stop.stayOdds)), shortTitle = plain("HOTEL"),
                long = plain(stop.name + (stop.stayOdds?.let { " · $it%" } ?: "")), longTitle = plain(place?.let { "Welcome to $it" } ?: "Your hotel"),
                description = "Landed. Your hotel: ${stop.name}", icon = R.drawable.ic_bed, pic = stop.pic,
                ring = Ring((stop.stayOdds ?: 0).toFloat(), 0f, 100f), ringText = plain(pct(stop.stayOdds)),
            )
        }
        if (leg == null) return Spec(plain("-"), plain("NEXT"), plain(if (snap == null) NOT_SYNCED else "Add travel in StayOdds"), plain("Next leg"), "No travel planned", R.drawable.ic_plane)
        val detail = listOfNotNull(leg.dateLabel, leg.departTime, leg.seat?.let { "Seat $it" }).joinToString(" · ")
        val code = leg.flightCode.ifBlank { leg.modeLabel }
        return if (dep != null && dep > now) Spec(
            short = countdown(dep, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain(code.take(7)),
            long = countdown(dep, "${leg.route} · in ^1"), longTitle = plain(listOf(code, detail).filter { it.isNotBlank() }.joinToString(" · ")),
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
            ?: return Spec(plain("-"), plain("NEAR"), plain(if (snap == null) NOT_SYNCED else "Turn on location in StayOdds"), plain("Best near you"), "No hotels near you yet", R.drawable.ic_near, ring = Ring(0f, 0f, 100f))
        return Spec(
            short = plain(pct(h.stayOdds)), shortTitle = plain("NEAR"),
            long = plain(h.name + (h.location.takeIf { it.isNotBlank() }?.let { " · $it" } ?: "")), longTitle = plain("Best near you · ${pct(h.stayOdds)}"),
            description = "Best near you: ${h.name}, ${h.stayOdds ?: "no"} percent", icon = R.drawable.ic_near, pic = h.pic,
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
            short = plain("TAXI"), shortTitle = null,
            long = plain(local ?: stop?.name ?: "Your hotel"), longTitle = plain("Taxi card"),
            description = stop?.let { "Taxi card for ${it.name}" } ?: "Taxi card", icon = R.drawable.ic_car, pic = stop?.pic,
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
        if (wx == null || stop == null || day == null) return Spec(plain("-"), plain("WX"), plain(if (snap == null) NOT_SYNCED else "Add dates to your trip"), plain("Trip weather"), "No trip weather yet", R.drawable.ic_wx_partly)
        val next = wx.daysAhead(stop, now).drop(1).take(2).joinToString("  ") { "${dayLetter(it.date)} ${wx.temp(it.hi)}" }
        return Spec(
            short = plain(wx.temp(day.hi)), shortTitle = plain(firstWord(stop.place)),
            long = plain(Wx.words(day.code) + if (next.isNotEmpty()) " · $next" else " · L ${wx.temp(day.lo)}"), longTitle = plain("${stop.place} ${wx.temp(day.hi)}"),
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
            ?: return Spec(plain("-"), plain("TOP"), plain(if (snap == null) NOT_SYNCED else "Your best saved hotel shows here"), plain("Top pick"), "No saved hotels yet", R.drawable.ic_crown, ring = Ring(0f, 0f, 100f))
        return Spec(
            short = plain(pct(h.stayOdds)), shortTitle = plain("TOP"),
            long = plain(listOfNotNull(h.location.takeIf { it.isNotBlank() }, h.awardLabel).joinToString(" · ").ifBlank { h.country }), longTitle = plain(h.name + (h.stayOdds?.let { " · $it%" } ?: "")),
            description = "Top pick: ${h.name}, ${h.stayOdds ?: "no"} percent", icon = R.drawable.ic_crown, pic = h.pic,
            ring = Ring((h.stayOdds ?: 0).toFloat(), 0f, 100f), ringText = plain(h.stayOdds?.toString() ?: "-"),
        )
    }
}

/** 8. Flight board: gate, delays and status of the next or current flight, from boarding to the baggage belt */
class FlightBoardComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "flights"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun moments(snap: Snapshot?, now: Long) = snap?.board?.let { listOf(it.boardingMs, it.departMs, it.arriveMs, it.expiresMs) }.orEmpty()
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val b = snap?.boardNow(now)
            ?: return Spec(plain("-"), plain("FLIGHT"), plain(if (snap == null) NOT_SYNCED else "Add a flight in StayOdds"), plain("No flights today"), "No flights today", R.drawable.ic_plane)
        val st = boardStatus(b, now)
        val stage = b.stage(now)
        val route = "${b.fromCode} ${b.departTime ?: ""} → ${b.toCode} ${b.arriveTime ?: ""}".replace("  ", " ")
        val pic = b.pic
        return when (stage) {
            Stage.AIR -> Spec(
                short = countdown(b.arriveMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT), shortTitle = plain(if (b.isFlight) "LANDS" else "ARRIVES"),
                long = countdown(b.arriveMs, "$route · ^1 left"), longTitle = plain("${b.flightCode} · ${st.words}"),
                description = "${b.flightCode} ${st.words}, lands ${b.arriveTime ?: ""}", icon = st.icon, pic = pic,
                ring = Ring((now - b.departMs) / 60_000f, 0f, (b.arriveMs - b.departMs) / 60_000f, intArrayOf(GREEN.toInt()), b.departMs, b.arriveMs),
                ringText = countdown(b.arriveMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
            )
            Stage.LANDED -> Spec(
                short = plain(b.baggage ?: "Landed"), shortTitle = plain(if (b.baggage != null) "BELT" else b.flightCode.take(7)),
                long = plain(listOfNotNull(b.arriveTerminal?.let { "Terminal $it" }, b.hotelName).joinToString(" · ").ifBlank { route }), longTitle = plain("${b.flightCode} · ${st.words}"),
                description = "${b.flightCode} ${st.words}", icon = st.icon, pic = pic,
                ring = Ring(1f, 0f, 1f, intArrayOf(GREEN.toInt())), ringText = plain(b.baggage ?: "✓"),
            )
            else -> {
                val gate = b.gate?.let { "Gate $it" }
                val detail = listOfNotNull(gate, b.terminal?.let { "T$it" }, b.seat?.let { "Seat $it" }).joinToString(" · ")
                Spec(
                    short = b.gate?.let { plain(it) } ?: countdown(b.departMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
                    shortTitle = plain(if (b.gate != null) "GATE" else b.flightCode.take(7)),
                    long = countdown(b.departMs, listOf(route, detail).filter { it.isNotBlank() }.joinToString(" · ") + " · in ^1"),
                    longTitle = plain("${b.flightCode} · ${st.words}"),
                    description = "${b.flightCode} ${st.words}${gate?.let { ", $it" } ?: ""}", icon = st.icon, pic = pic,
                    ring = approachRing(b.departMs, now, 24 * 3_600_000L).copy(colors = intArrayOf(st.color.toInt())),
                    ringText = countdown(b.departMs, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT),
                )
            }
        }
    }
}

/** 9. Head to head: the two hotels you last compared, their scores and which one wins */
class CompareComplicationService : StayComplication() {
    override fun page(snap: Snapshot?, now: Long) = "shortlist"
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val c = snap?.compare
            ?: return Spec(plain("-"), plain("H2H"), plain(if (snap == null) NOT_SYNCED else "Tap Compare on any hotel"), plain("Compare two hotels"), "No comparison yet", R.drawable.ic_compare)
        val sa = c.a.stayOdds ?: 0; val sb = c.b.stayOdds ?: 0
        val first = if (sb > sa) c.b else c.a
        val second = if (sb > sa) c.a else c.b
        val tie = sa == sb
        return Spec(
            short = plain("${first.stayOdds ?: "-"} v ${second.stayOdds ?: "-"}"), shortTitle = plain(if (tie) "TIE" else firstWord(shortName(first.name))),
            long = plain("${shortName(first.name)} ${pct(first.stayOdds)} v ${shortName(second.name)} ${pct(second.stayOdds)}"),
            longTitle = plain(if (tie) "Head to head · dead heat" else "Head to head · +${kotlin.math.abs(sa - sb)}"),
            description = if (tie) "Dead heat" else "${shortName(first.name)} wins by ${kotlin.math.abs(sa - sb)}", icon = R.drawable.ic_compare, pic = first.pic,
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
            ?: return Spec(plain("-"), plain("LAPS"), plain(if (snap == null) NOT_SYNCED else "Add a flight in StayOdds"), plain("Your year in flights"), "No flights this year yet", R.drawable.ic_globe)
        val goal = maxOf(1.0, Math.ceil(p.laps)).toFloat()
        return Spec(
            short = plain("${lapsText(p.laps)}×"), shortTitle = plain("LAPS"),
            long = plain("${plural(p.flights, "flight")} · ${grouped(p.miles)} mi · ${p.hours} h"), longTitle = plain("Passport ${p.year} · ${lapsText(p.laps)} laps"),
            description = "${p.flights} flights, ${grouped(p.miles)} miles, ${lapsText(p.laps)} laps of the world in ${p.year}", icon = R.drawable.ic_globe,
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
            ?: return Spec(plain("-"), plain("PRICE"), plain(if (snap == null) NOT_SYNCED else "Tap Watch price on a hotel"), plain("Price watch"), "No price watched yet", R.drawable.ic_tag)
        val change = when { w.saved > 0 -> "${money(w.symbol, w.saved)} less"; w.up > 0 -> "${money(w.symbol, w.up)} more"; else -> null }
        val key = "h_" + w.hotelId.replace(Regex("[^A-Za-z0-9_-]"), "_").take(70)
        val pic = snap.pics().firstOrNull { it.imageKey == key }
        val head = if (w.suggest) "Next stay" else if (w.booked) "Booked price" else "Price watch"
        return Spec(
            short = plain(money(w.symbol, if (w.saved > 0) w.saved else w.total, short = true)), shortTitle = plain(if (w.saved > 0) "LESS" else if (w.up > 0) "MORE" else "NOW"),
            long = plain(listOfNotNull(change ?: if (w.suggest) "Tap to watch" else "No change yet", stayDates(w.checkIn, w.checkOut)).joinToString(" · ")),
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
            ?: return Spec(plain("-"), plain("PACK"), plain(if (snap == null) NOT_SYNCED else "Start a packing list for your trip"), plain("Nothing to pack yet"), "Nothing to pack yet", R.drawable.ic_suitcase)
        val pic = snap.allTrips.firstOrNull { it.id == p.tripId }?.cover ?: snap.upcomingTrip?.cover
        return Spec(
            short = plain(if (p.allPacked) "✓" else "${p.done}/${p.total}"), shortTitle = plain("PACKED"),
            long = plain(if (p.allPacked) "All packed · ${whenWords(p.inDays)}" else "${p.done} of ${p.total} packed · ${whenWords(p.inDays)}"), longTitle = plain("Packing · ${p.tripName}"),
            description = if (p.allPacked) "${p.tripName} all packed" else "${p.done} of ${p.total} packed for ${p.tripName}, ${whenWords(p.inDays)}",
            icon = if (p.allPacked) R.drawable.ic_check else R.drawable.ic_suitcase, pic = pic,
            ring = Ring(p.done.toFloat(), 0f, maxOf(1, p.total).toFloat()), ringText = plain(if (p.allPacked) "✓" else "${p.done}/${p.total}"),
            goal = p.done.toFloat() to maxOf(1, p.total).toFloat(),
        )
    }
}
