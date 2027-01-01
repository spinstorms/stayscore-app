package com.stayodds.app.wear

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * The phone's widget snapshot: the same JSON the iPhone sends its Apple Watch (lib/widgetSync.ts; Swift model in
 * targets/widgets/StayOddsSnapshot.swift). The phone puts it in the Wearable Data Layer at /stayodds/snapshot and
 * SnapshotListenerService saves it here. Field names match the Swift model one for one, so a change on the phone
 * reaches both watches.
 */
object SnapshotStore {
    private const val PREFS = "stayodds_wear"
    private const val KEY = "snapshot_v1"
    @Volatile private var cache: Pair<String, Snapshot?>? = null

    fun save(context: Context, json: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
        cache = null
    }

    fun raw(context: Context): String? = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)

    fun load(context: Context): Snapshot? {
        val raw = raw(context) ?: return null
        cache?.let { if (it.first == raw) return it.second }
        val s = try { Snapshot.parse(JSONObject(raw)) } catch (_: Throwable) { null }
        cache = raw to s
        return s
    }
}

/** A photo the watch can show: the hotel's own (downloaded by PhotoStore) else its destination's bundled one. */
data class Pic(val imageKey: String?, val photoUrl: String?, val regionKey: String?) {
    companion object { val NONE = Pic(null, null, null) }
}

data class Hotel(
    val id: String,
    val name: String,
    val location: String,
    val country: String,
    val stayOdds: Int?,
    val guestScore: Int?,
    val criticScore: Int?,
    val gapLabel: String?,
    val awardLabel: String?,
    val deepLink: String?,
    val ourStay: String?,
    val logoKey: String?,
    val pic: Pic,
    val lat: Double? = null,
    val lng: Double? = null,
) {
    val place: String get() = listOf(location, country).filter { it.isNotBlank() }.distinct().joinToString(", ")
}

data class Stop(
    val id: String,
    val name: String,
    val location: String,
    val country: String,
    val stayOdds: Int?,
    val nights: Int,
    val checkInLabel: String?,
    val checkInISO: String?,
    val lat: Double?,
    val lng: Double?,
    val deepLink: String?,
    val logoKey: String?,
    val pic: Pic,
) {
    val place: String get() = listOf(location, country).filter { it.isNotBlank() }.distinct().joinToString(", ")
    fun checkIn(): LocalDate? = checkInISO?.let { try { LocalDate.parse(it.take(10)) } catch (_: Throwable) { null } }
    fun checkOut(): LocalDate? = checkIn()?.plusDays(maxOf(1, nights).toLong())
}

data class Trip(
    val id: String,
    val name: String,
    val daysUntil: Int?,
    val stopCount: Int,
    val stops: List<Stop>,
    val deepLink: String,
    val tripScore: Int?,
    val pic: Pic,
    val topRated: Hotel?,
    val startLabel: String?,
) {
    /** the first check-in, at midday local time (the phone gives dates, not times) */
    fun startMs(): Long? = stops.firstNotNullOfOrNull { it.checkIn() }?.atTime(12, 0)?.atZone(ZoneId.systemDefault())?.toInstant()?.toEpochMilli()

    /** the day you leave home */
    private fun leaves(): LocalDate? = startLabel?.let {
        try { LocalDate.parse(it, java.time.format.DateTimeFormatter.ofPattern("d MMM yyyy", java.util.Locale.ENGLISH)) } catch (_: Throwable) { null }
    } ?: stops.firstNotNullOfOrNull { it.checkIn() }

    /** N353: on the watch's own clock: 0 while away, null once it is over or has no date. The phone's number said "0 days" for the whole trip. */
    fun daysLeft(now: Long): Int? {
        val from = leaves() ?: return daysUntil?.takeIf { it > 0 }
        val today = localDay(now)
        val n = java.time.temporal.ChronoUnit.DAYS.between(today, from).toInt()
        if (n > 0) return n
        val end = stops.mapNotNull { it.checkOut() }.maxOrNull() ?: return daysUntil?.let { 0 }
        return if (today.isAfter(end)) null else 0
    }

    fun dayWords(now: Long): String? = daysLeft(now)?.let { if (it > 0) inFar(it) else t(if (leaves() == localDay(now)) R.string.today else R.string.on_your_trip) }

    /** the trip's cover: its first stop with a photo of its own, else the destination */
    val cover: Pic get() = stops.firstOrNull { it.pic.imageKey != null }?.pic ?: pic
    val isDemo: Boolean get() = id == SHOWCASE_TRIP
}

/** One journey of the trip (flight, seaplane, boat, train or transfer): WidgetFlightSnapshot */
data class Leg(
    val id: String,
    val flightCode: String,
    val route: String,
    val duration: String?,
    val departMs: Long?,
    val arriveMs: Long?,
    val starlinkBadge: String?,
    val mode: String,
    val departTime: String?,
    val dateLabel: String?,
    val seat: String?,
    val terminal: String?,
    val arriveLocal: String?,
    val arriveHome: String?,
    val homeName: String?,
    val arrivePlace: String?,
    val fromCode: String?,
    val toCode: String?,
    val airlineLogoKey: String?,
    val aircraftLogoKey: String?,
    val aircraft: String?,
    /** 1.5.3: home's time zone and whether the trip or the watch is on another clock (Oliver 20 Dec: home time always visible) */
    val homeTz: String? = null,
    val homeAway: Boolean? = null,
    val driveMinutes: Int? = null,
    val heard: Heard? = null,
    /** the photo of the place this flight lands in, not of the trip as a whole */
    val regionKey: String? = null,
    val cancelled: Boolean = false,
    /** the photo of the country it leaves from (N354) */
    val fromRegionKey: String? = null,
) {
    val isFlight get() = mode == "flight"

    /** home's zone while away, for a live "UK now 01:05" line */
    val homeZoneIfAway: java.util.TimeZone?
        get() {
            val id = homeTz?.takeIf { it.isNotBlank() } ?: return null
            val tz = java.util.TimeZone.getTimeZone(id)
            val now = System.currentTimeMillis()
            return if (homeAway == true || tz.getOffset(now) != java.util.TimeZone.getDefault().getOffset(now)) tz else null
        }

    /** "Departs 21:35 LHR · T5" */
    val departingLine: String?
        get() {
            val time = departTime?.takeIf { it.isNotBlank() } ?: return null
            var s = t(R.string.departs_x, time)
            if (!fromCode.isNullOrBlank()) s += " $fromCode"
            if (!terminal.isNullOrBlank()) s += " · T" + terminal.replace("Terminal ", "").replace("T", "")
            // on the way to the airport: how long the drive is (1.5.4, Oliver 20 Dec)
            val d = driveMinutes
            if (d != null && d > 0 && (departMs ?: 0L) > System.currentTimeMillis()) s += " · " + t(R.string.drive_min_x, d)
            return s
        }

    /** "Lands 16:00 +1d Bangkok · 09:00 +1d UK" */
    val landingLine: String?
        get() {
            val local = arriveLocal ?: return null
            // a boat, a train or a transfer arrives; a flight and a seaplane land (29 Dec 2026)
            var s = t(if (mode == "boat" || mode == "train" || mode == "transfer") R.string.arrives_x else R.string.lands_x, local)
            if (arrivePlace != null) s += " $arrivePlace"
            if (arriveHome != null && homeName != null && arriveHome != local) s += " · $arriveHome $homeName"
            return s
        }

    val modeLabel: String
        get() = when (mode) {
            "seaplane" -> t(R.string.mode_seaplane); "boat" -> t(R.string.mode_boat); "train" -> t(R.string.mode_train)
            "transfer" -> t(R.string.mode_transfer); else -> t(R.string.mode_flight)
        }
}

/**
 * N250 (Oliver 27 Dec 2026): where the plane was last heard, its height and speed. The phone sends it with each flight push, so it
 * follows the flight on a plane's free messaging Wi-Fi. Short figures only, so it needs no translating; null when it is over
 * three hours old or says nothing.
 */
data class Heard(val at: Long, val iso: String?, val over: String?, val altM: Double?, val kmh: Double?, val climbM: Double?, val left: Double?) {
    fun old(now: Long) = now - at > 12 * 60_000L
    private val miles get() = java.util.Locale.getDefault().country in setOf("GB", "US", "LR", "MM")
    private fun n(x: Double, step: Int) = String.format(java.util.Locale.UK, "%,d", Math.round(x / step) * step)
    val inMiles get() = miles
    /** the country or sea alone */
    fun name(): String? = (iso?.let { java.util.Locale("", it).getDisplayCountry(appLocale()).takeIf { d -> d.isNotBlank() && d != it } } ?: over)?.replaceFirst(Regex("^the "), "")
    /** the country in the watch's own language, else the sea as the phone names it; with the time once it is a while ago */
    fun place(now: Long): String? {
        val name = iso?.let { java.util.Locale("", it).displayCountry.takeIf { d -> d.isNotBlank() && d != it } } ?: over ?: return null
        val said = name.replaceFirst(Regex("^the "), "")
        return if (old(now)) "$said, " + java.text.SimpleDateFormat("HH:mm", java.util.Locale.UK).format(java.util.Date(at)) else said
    }
    fun height(now: Long) = altM?.takeIf { it > 30 }?.let {
        (if (!old(now) && Math.abs(climbM ?: 0.0) >= 90) (if (climbM!! > 0) "↗ " else "↘ ") else "") + if (miles) "${n(it * 3.28084, 100)} ft" else "${n(it, 100)} m"
    }
    val speed get() = kmh?.takeIf { it > 30 }?.let { if (miles) "${n(it / 1.609344, 1)} mph" else "${n(it, 1)} km/h" }

    companion object {
        fun of(o: JSONObject?): Heard? = o?.dbl("at")?.let { Heard(it.toLong(), o.str("iso"), o.str("over"), o.dbl("altM"), o.dbl("kmh"), o.dbl("climbM"), o.dbl("left")) }
    }
}

enum class Stage { BEFORE, BOARDING, AIR, LANDED }

/** N354, as the Apple Watch (Oliver, 1 Jan 2027): where you leave from, then the sky, then where you land. The first and last twentieth of
 *  the flight, at least 15 minutes, never over a quarter of it */
enum class FlightPart(val icon: Int) {
    UP(R.drawable.ic_takeoff), SKY(R.drawable.ic_plane), DOWN(R.drawable.ic_landing);

    fun pic(from: String?, to: String?) = Pic(null, null, (if (this == UP) from else if (this == DOWN) to else null)?.takeIf { it.isNotBlank() } ?: "sky")

    companion object {
        fun climb(dep: Long, arr: Long) = minOf((arr - dep) / 4, maxOf((arr - dep) / 20, 15 * 60_000L))
        fun at(now: Long, dep: Long, arr: Long) = if (now < dep + climb(dep, arr)) UP else if (now >= arr - climb(dep, arr)) DOWN else SKY
    }
}

/** The Flight board: the next or current journey as the tent board shows it (WidgetFlightBoard) */
data class Board(
    val id: String,
    val mode: String?,
    val flightCode: String,
    val airlineLogoKey: String?,
    val fromCode: String,
    val toCode: String,
    val fromCity: String?,
    val toCity: String?,
    val departTime: String?,
    val departWas: String?,
    val arriveTime: String?,
    val arriveWas: String?,
    val departMs: Long,
    val arriveMs: Long,
    val terminal: String?,
    val gate: String?,
    val seat: String?,
    val arriveTerminal: String?,
    val baggage: String?,
    val delayMinutes: Int?,
    /** N254: live data has said how this flight is doing; until then "Scheduled", never "On time" */
    val liveKnown: Boolean,
    val cancelled: Boolean,
    val hotelName: String?,
    val hotelLogoKey: String?,
    val stayOdds: Int?,
    val pic: Pic,
    val demo: Boolean,
    val heard: Heard? = null,
    /** the gate it had before it changed */
    val gateWas: String? = null,
    /** nobody gave an arrival time (a boat, a car): "On the way", never a countdown to a guess (N353, as on the phone) */
    val arriveUnknown: Boolean = false,
) {
    val isFlight get() = mode == null || mode == "flight"
    val boardingMs get() = departMs - 45 * 60_000L
    /** the board keeps the flight for 3 hours after landing (the belt, then the hotel) */
    val expiresMs get() = if (arriveUnknown) arriveMs else arriveMs + 3 * 3_600_000L

    /** in the air: its photo and its sign; null for a boat, a train or a car */
    fun part(now: Long): FlightPart? = if (isFlight) FlightPart.at(now, departMs, arriveMs) else null

    fun stage(now: Long): Stage = when {
        now >= arriveMs && !arriveUnknown -> Stage.LANDED
        now >= departMs -> Stage.AIR
        now >= boardingMs -> Stage.BOARDING
        else -> Stage.BEFORE
    }

    fun progress(now: Long): Float {
        if (arriveUnknown) return if (now >= departMs) 0.5f else 0f
        val span = maxOf(60_000L, arriveMs - departMs)
        return ((now - departMs).toFloat() / span).coerceIn(0f, 1f)
    }

    fun isCurrent(now: Long) = now < expiresMs
}

data class WxDay(val date: String, val hi: Double, val lo: Double, val code: Int, val rain: Int)

data class WxStop(
    val id: String,
    val place: String,
    val hotel: String?,
    val logoKey: String?,
    val pic: Pic,
    val dates: String,
    val checkIn: String,
    val checkOut: String,
    val days: List<WxDay>,
    val sea: Double?,
)

data class TripWeather(val tripName: String, val fahrenheit: Boolean, val stops: List<WxStop>) {
    /** the stop you're at today, else the next one still to come */
    fun current(now: Long): WxStop? {
        val today = isoDay(now)
        return stops.firstOrNull { it.checkIn <= today && it.checkOut > today } ?: stops.firstOrNull { it.checkIn > today } ?: stops.lastOrNull()
    }

    /** the days from today on (all of them before the stay starts) */
    fun daysAhead(s: WxStop, now: Long): List<WxDay> {
        val today = isoDay(now)
        val left = s.days.filter { it.date >= today }
        return left.ifEmpty { s.days }
    }

    fun temp(c: Double): String = "${Math.round(if (fahrenheit) c * 9 / 5 + 32 else c)}°"
}

data class Passport(val year: Int, val flights: Int, val flown: Int, val miles: Int, val hours: Int, val airports: Int, val laps: Double, val route: List<String>)

/** 1.7.0: the side to sit on for the next flight; the words come in the phone's language (lib/widgetExtras.ts) */
data class WindowSeat(val flight: String, val title: String, val short: String, val kind: String, val sight: String, val time: String, val arrMs: Long)

data class PriceWatch(
    val hotelId: String,
    val hotelName: String,
    val checkIn: String,
    val checkOut: String,
    val symbol: String,
    val total: Int,
    val startTotal: Int,
    val dropFrom: Int?,
    val booked: Boolean,
    val suggest: Boolean,
) {
    /** money saved against the start price (or the price paid), 0 when it went up */
    val saved get() = maxOf(0, (dropFrom ?: startTotal) - total)
    val up get() = total - (dropFrom ?: startTotal)
}

data class Packing(val tripId: String, val tripName: String, val done: Int, val total: Int, val inDays: Int) {
    val fraction get() = if (total > 0) done.toFloat() / total else 0f
    val allPacked get() = total > 0 && done >= total
}

/** `closest`: the hotel's id, "Closest to the airport", "6.9 mi" (1.6.6+) */
data class Compare(val a: Hotel, val b: Hotel, val closest: Triple<String, String, String>? = null)

/** The taxi card and bedside clock extras from the phone (lib/watchExtras.ts) */
data class StayExtra(
    val hotelId: String,
    val lang: String?,
    val localName: String?,
    val localAddress: String?,
    val head: String?,
    val translated: Boolean,
    val timeZone: String?,
)

data class BedDay(val date: String, val sunrise: String?, val maxC: Double?, val minC: Double?, val rainPct: Double?, val code: Int?)
data class BedWeather(val hotelId: String, val timeZone: String?, val days: List<BedDay>, val fetchedAt: Long? = null)

data class Extras(val currentId: String?, val stays: List<StayExtra>, val weather: BedWeather?) {
    fun stay(id: String?): StayExtra? = id?.let { i -> stays.firstOrNull { it.hotelId == i } }
}

const val SHOWCASE_TRIP = "trip_showcase_asia_maldives"

data class Snapshot(
    val updatedAt: Long,
    val upcomingTrip: Trip?,
    val trips: List<Trip>,
    val shortlist: List<Hotel>,
    val nearby: List<Hotel>,
    val legs: List<Leg>,
    val board: Board?,
    val compare: Compare?,
    /** distances in miles, else kilometres (1.6.6+) */
    val miles: Boolean,
    val tripWeather: TripWeather?,
    val weatherByTrip: Map<String, TripWeather>,
    val passport: Passport?,
    val windowSeat: WindowSeat?,
    val priceWatch: PriceWatch?,
    val packing: Packing?,
    val pinnedIds: List<String>,
    val extras: Extras?,
    /** the widgets the person made on the phone, the newest first (lib/widgetMaker.ts) */
    val made: List<Made> = emptyList(),
) {
    /** all trips to flip through: the list when the app sent one, else just the upcoming trip */
    val allTrips: List<Trip> get() = trips.ifEmpty { listOfNotNull(upcomingTrip) }

    /** every photo the snapshot names, for PhotoStore to fetch */
    fun pics(): List<Pic> {
        val out = ArrayList<Pic>()
        // the made widget the watch shows, so its photo is one of the first to arrive
        made.firstOrNull()?.let { m -> out += m.pic; m.rows.firstOrNull()?.let { out += it.pic } }
        for (t in allTrips + listOfNotNull(upcomingTrip)) {
            out += t.pic; t.stops.forEach { out += it.pic }; t.topRated?.let { out += it.pic }
        }
        (shortlist + nearby).forEach { out += it.pic }
        compare?.let { out += it.a.pic; out += it.b.pic }
        board?.let { out += it.pic }
        (listOfNotNull(tripWeather) + weatherByTrip.values).forEach { w -> w.stops.forEach { out += it.pic } }
        return out.filter { it.imageKey != null && it.photoUrl != null }.distinctBy { it.imageKey }
    }

    /** a hotel the snapshot knows in full (its guest and critic scores), by id */
    fun known(id: String): Hotel? {
        val base = id.substringBefore("~r")
        return (shortlist + nearby + allTrips.mapNotNull { it.topRated } + listOfNotNull(compare?.a, compare?.b))
            .firstOrNull { it.id == base }
    }

    /** N95: the next leg still ahead: kept until 3 h after it lands (or 1 h after it leaves with no landing time) */
    fun nextLeg(now: Long): Leg? {
        val timed = legs.filter { l -> ((l.arriveMs?.plus(3 * 3_600_000L)) ?: ((l.departMs ?: Long.MIN_VALUE / 2) + 3_600_000L)) > now }
            .sortedBy { it.departMs ?: Long.MAX_VALUE }
        return timed.firstOrNull() ?: legs.firstOrNull { it.departMs == null }
    }

    /** the next flight with a departure time, for the plane-on-a-curve card */
    fun nextFlight(now: Long): Leg? = legs.filter { it.isFlight }
        .filter { (it.arriveMs ?: it.departMs?.plus(4 * 3_600_000L) ?: Long.MIN_VALUE) > now }
        .minByOrNull { it.departMs ?: Long.MAX_VALUE }

    /** travelling: from 3 h before a flight leaves until 1 h after it lands. The app then opens on the flight, above
     *  the hotel (Oliver 19 Dec: "if you're flying, the flight information should be the top") */
    fun travelling(now: Long): Boolean = legs.any { l ->
        val d = l.departMs ?: return@any false
        val a = l.arriveMs ?: (d + 4 * 3_600_000L)
        now >= d - 3 * 3_600_000L && now <= a + 3_600_000L
    }

    /** the flight that is happening now (3 h before take-off to 1 h after landing), the phone's demo flight too: the
     *  watch face, recent apps and the tiles all show it. Google's reviewers only ever have the demo flight, and while
     *  it was left out they could never see the Ongoing Activity (rejected 21 and 24 Dec 2026) */
    fun ongoing(now: Long): Board? = boardNow(now)?.takeIf { b ->
        !b.cancelled && now >= b.departMs - 3 * 3_600_000L && now <= b.arriveMs + 3_600_000L
    }

    /** the board's flight while it is still on the board (until 3 h after landing) */
    /** the photo behind the board's flight in the air */
    fun airPic(b: Board, now: Long): Pic {
        val l = legs.firstOrNull { it.flightCode.replace(" ", "") == b.flightCode.replace(" ", "") && it.fromCode == b.fromCode }
        return b.part(now)?.pic(l?.fromRegionKey, l?.regionKey ?: b.pic.regionKey) ?: b.pic
    }

    fun boardNow(now: Long): Board? {
        val b = board ?: return null
        if (b.isCurrent(now)) return b
        // N353: once it is over, the next timed journey takes its place (the flight home said "No flights today")
        val l = legs.filter { (it.arriveMs ?: 0L) + 3 * 3_600_000L > now && it.departMs != null && it.fromCode != null && it.toCode != null }.minByOrNull { it.departMs!! } ?: return null
        return Board(
            id = l.id, mode = l.mode.takeIf { it != "flight" }, flightCode = l.flightCode, airlineLogoKey = l.airlineLogoKey,
            fromCode = l.fromCode!!, toCode = l.toCode!!, fromCity = null, toCity = l.arrivePlace,
            departTime = l.departTime, departWas = null, arriveTime = l.arriveLocal?.substringBefore(" "), arriveWas = null,
            departMs = l.departMs!!, arriveMs = l.arriveMs!!, terminal = l.terminal, gate = null, seat = l.seat,
            arriveTerminal = null, baggage = null, delayMinutes = null, liveKnown = false, cancelled = l.cancelled,
            hotelName = null, hotelLogoKey = null, stayOdds = null, pic = Pic(null, null, l.regionKey), demo = false, heard = l.heard,
        )
    }

    /** which trip is "yours" tonight (WatchStay.trip): `demo` lets the example trip count too */
    fun stayTrip(demo: Boolean): Trip? = upcomingTrip?.takeIf { (demo || !it.isDemo) && it.stops.isNotEmpty() }

    /** tonight's stay: the stop whose dates cover today, else the next one, else the first (WatchStay.current) */
    fun currentStop(now: Long, demo: Boolean): Stop? {
        val stops = stayTrip(demo)?.stops ?: return null
        val today = localDay(now)
        stops.firstOrNull { s -> val i = s.checkIn(); val o = s.checkOut(); i != null && o != null && !today.isBefore(i) && today.isBefore(o) }?.let { return it }
        return stops.firstOrNull { (it.checkIn() ?: LocalDate.MIN) > today } ?: stops.first()
    }

    /** true on a day you're staying at (or arriving at) one of the trip's hotels */
    fun onTrip(now: Long): Boolean {
        val s = currentStop(now, demo = false) ?: return false
        val i = s.checkIn() ?: return false
        val o = s.checkOut() ?: return false
        val today = localDay(now)
        return !today.isBefore(i) && !today.isAfter(o)
    }

    /** Top pick: the best-scoring hotel on your shortlist */
    fun topPick(): Hotel? = shortlist.maxByOrNull { it.stayOdds ?: -1 }

    /** the trip weather for one trip (the next trip's, else the per-trip copy) */
    fun weatherFor(trip: Trip?): TripWeather? {
        if (trip == null) return tripWeather
        weatherByTrip[trip.id]?.let { return it }
        return tripWeather?.takeIf { trip.id == upcomingTrip?.id || it.tripName == trip.name }
    }

    /**
     * The Hotel score pick (HotelPick.resolve): your next trip's hotel (the one you're in now, else the next check-in),
     * swapping every half hour with the best hotel near you; then the best near you, your top saved hotel and the trip's
     * top-rated pick. Null only when there is nothing at all.
     */
    fun hotelPick(now: Long, slot: Int): HotelPick? {
        val trip = nextTripStop(now)
        val near = nearby.firstOrNull()?.let { HotelPick(it.id, it.name, it.stayOdds, t(R.string.near_you_x, it.location), it.pic, it.logoKey) }
        if (slot % 2 == 1 && near != null && near.id != trip?.id) return near
        trip?.let { return it }
        near?.let { return it }
        shortlist.firstOrNull()?.let { return HotelPick(it.id, it.name, it.stayOdds, scoresLine(it), it.pic, it.logoKey) }
        upcomingTrip?.topRated?.let { return HotelPick(it.id, it.name, it.stayOdds, scoresLine(it), it.pic, it.logoKey) }
        return null
    }

    private fun scoresLine(h: Hotel): String = when {
        h.guestScore != null && h.criticScore != null -> t(R.string.guests_x, h.guestScore) + " · " + t(R.string.critics_x, h.criticScore)
        h.guestScore != null -> t(R.string.guests_x, h.guestScore) + " · " + h.location
        h.criticScore != null -> t(R.string.critics_x, h.criticScore) + " · " + h.location
        else -> h.location
    }

    private fun nextTripStop(now: Long): HotelPick? {
        val today = localDay(now)
        data class C(val trip: Trip, val stop: Stop, val key: LocalDate)
        val cands = allTrips.mapNotNull { trip ->
            val ahead = trip.stops.firstOrNull { st -> val o = st.checkOut(); o == null || o.isAfter(today) } ?: return@mapNotNull null
            val key = ahead.checkIn()?.let { if (it.isBefore(today)) today else it }
                ?: trip.daysUntil?.let { today.plusDays(it.toLong()) } ?: LocalDate.MAX
            C(trip, ahead, key)
        }
        val pick = cands.minByOrNull { it.key } ?: return null
        val st = pick.stop
        val ci = st.checkIn()
        val whenText = when {
            ci != null -> {
                val days = java.time.temporal.ChronoUnit.DAYS.between(today, ci).toInt()
                when {
                    days <= 0 -> t(R.string.staying_now)
                    days == 1 -> t(R.string.checkin_tomorrow)
                    days < 15 -> tq(R.plurals.checkin_in_days, days)
                    else -> t(R.string.check_in_x, st.checkInLabel ?: "").trim()
                }
            }
            pick.trip.dayWords(now) != null -> pick.trip.dayWords(now)!!
            else -> st.location
        }
        val pic = if (st.pic.imageKey == null && st.pic.regionKey == null) pick.trip.pic else st.pic
        return HotelPick(st.id, st.name, st.stayOdds, "$whenText · ${pick.trip.name}", pic, st.logoKey)
    }

    companion object {
        fun parse(o: JSONObject): Snapshot {
            val upcoming = o.optJSONObject("upcomingTrip")?.let(::trip)
            return Snapshot(
                updatedAt = o.optDouble("updatedAt", 0.0).toLong(),
                upcomingTrip = upcoming,
                trips = o.optJSONArray("trips")?.objects()?.map(::trip).orEmpty(),
                shortlist = o.optJSONArray("shortlist")?.objects()?.map(::hotel).orEmpty(),
                nearby = o.optJSONArray("nearby")?.objects()?.map(::hotel).orEmpty(),
                legs = (o.optJSONArray("legs") ?: o.optJSONArray("flights"))?.objects()?.map(::leg).orEmpty(),
                board = o.optJSONObject("flightBoard")?.let(::board),
                compare = o.optJSONObject("compare")?.let { c ->
                    val a = c.optJSONObject("a")?.let(::hotel); val b = c.optJSONObject("b")?.let(::hotel)
                    if (a != null && b != null) Compare(a, b, c.optJSONObject("closest")?.let { n -> n.str("id")?.let { Triple(it, n.str("label") ?: "", n.str("detail") ?: "") } }) else null
                },
                miles = if (o.has("miles")) o.optBoolean("miles") else java.util.Locale.getDefault().country in setOf("GB", "US"),
                tripWeather = o.optJSONObject("tripWeather")?.let(::weather),
                weatherByTrip = o.optJSONObject("tripWeatherByTrip")?.let { m ->
                    m.keys().asSequence().mapNotNull { k -> m.optJSONObject(k)?.let { k to weather(it) } }.toMap()
                }.orEmpty(),
                passport = o.optJSONObject("passport")?.let {
                    Passport(
                        it.optInt("year"), it.optInt("flights"), it.optInt("flown"), it.optInt("miles"), it.optInt("hours"),
                        it.optInt("airports"), it.optDouble("laps", 0.0),
                        it.optJSONArray("route")?.let { r -> (0 until r.length()).map { i -> r.optString(i) } }.orEmpty(),
                    )
                },
                windowSeat = o.optJSONObject("windowSeat")?.let { w ->
                    w.optJSONArray("see")?.optJSONObject(0)?.let { x ->
                        WindowSeat(w.optString("flight"), w.optString("title"), w.optString("short"), x.optString("kind"), x.optString("name"), x.optString("time"), w.optDouble("arrMs", 0.0).toLong())
                    }
                },
                priceWatch = o.optJSONObject("priceWatch")?.let {
                    PriceWatch(
                        it.optString("hotelId"), it.optString("hotelName"), it.optString("checkIn"), it.optString("checkOut"),
                        it.optString("symbol", "£"), it.optInt("total"), it.optInt("startTotal"), it.int("dropFrom"),
                        it.optBoolean("booked", false), it.optBoolean("suggest", false),
                    )
                },
                packing = o.optJSONObject("packing")?.let {
                    Packing(it.optString("tripId"), it.optString("tripName"), it.optInt("done"), it.optInt("total"), it.optInt("inDays"))
                },
                pinnedIds = o.optJSONArray("pinnedIds")?.let { r -> (0 until r.length()).map { r.optString(it) } }.orEmpty(),
                extras = o.optJSONObject("watchExtras")?.let(::extras),
                made = o.optJSONArray("customWidgets")?.objects()?.map(Made::of).orEmpty(),
            )
        }

        private fun pic(o: JSONObject) = Pic(o.str("imageKey"), o.str("photoUrl"), o.str("regionKey"))

        private fun hotel(o: JSONObject) = Hotel(
            id = o.optString("id"), name = o.optString("name"), location = o.optString("location"), country = o.optString("country"),
            stayOdds = o.int("stayOdds"), guestScore = o.int("guestScore"), criticScore = o.int("criticScore"),
            gapLabel = o.str("gapLabel"), awardLabel = o.str("awardLabel"), deepLink = o.str("deepLink"), ourStay = o.str("ourStay"),
            logoKey = o.str("logoKey"), pic = pic(o), lat = o.dbl("lat"), lng = o.dbl("lng"),
        )

        private fun stop(o: JSONObject) = Stop(
            id = o.optString("id"), name = o.optString("name"), location = o.optString("location"), country = o.optString("country"),
            stayOdds = o.int("stayOdds"), nights = o.optInt("nights", 1), checkInLabel = o.str("checkInLabel"), checkInISO = o.str("checkInISO"),
            lat = o.dbl("lat"), lng = o.dbl("lng"), deepLink = o.str("deepLink"), logoKey = o.str("logoKey"), pic = pic(o),
        )

        private fun trip(o: JSONObject): Trip {
            val stops = o.optJSONArray("stops")?.objects()?.map(::stop).orEmpty()
            return Trip(
                id = o.optString("id"), name = o.optString("name"), daysUntil = o.int("daysUntil"),
                stopCount = o.optInt("stopCount", stops.size), stops = stops, deepLink = o.optString("deepLink", "stayodds://trips"),
                tripScore = o.int("tripScore"), pic = pic(o), topRated = o.optJSONObject("topRated")?.let(::hotel), startLabel = o.str("startLabel"),
            )
        }

        private fun leg(o: JSONObject) = Leg(
            id = o.optString("id"), flightCode = o.optString("flightCode"), route = o.optString("route"), duration = o.str("duration"),
            departMs = o.dbl("departureEpochMs")?.toLong(), arriveMs = o.dbl("arrivalEpochMs")?.toLong(),
            starlinkBadge = o.str("starlinkBadge"), mode = o.str("mode") ?: "flight", departTime = o.str("departTime"),
            dateLabel = o.str("dateLabel"), seat = o.str("seat"), terminal = bareTerminal(o.str("terminal")), arriveLocal = o.str("arriveLocal"),
            arriveHome = o.str("arriveHome"), homeName = o.str("homeName"), arrivePlace = o.str("arrivePlace"),
            fromCode = o.str("fromCode"), toCode = o.str("toCode"), airlineLogoKey = o.str("airlineLogoKey"),
            aircraftLogoKey = o.str("aircraftLogoKey"), aircraft = o.str("aircraft"),
            homeTz = o.str("homeTz"), homeAway = if (o.has("homeAway")) o.optBoolean("homeAway") else null,
            driveMinutes = if (o.has("driveMinutes") && !o.isNull("driveMinutes")) o.optInt("driveMinutes") else null,
            heard = Heard.of(o.optJSONObject("plane")), regionKey = o.str("regionKey"), cancelled = o.optBoolean("cancelled", false), fromRegionKey = o.str("fromRegionKey"),
        )

        private fun board(o: JSONObject) = Board(
            id = o.optString("id"), mode = o.str("mode"), flightCode = o.optString("flightCode"), airlineLogoKey = o.str("airlineLogoKey"),
            fromCode = o.optString("fromCode"), toCode = o.optString("toCode"), fromCity = o.str("fromCity"), toCity = o.str("toCity"),
            departTime = o.str("departTime"), departWas = o.str("departWas"), arriveTime = o.str("arriveTime"), arriveWas = o.str("arriveWas"),
            departMs = o.optDouble("departEpochMs", 0.0).toLong(), arriveMs = o.optDouble("arriveEpochMs", 0.0).toLong(),
            terminal = bareTerminal(o.str("terminal")), gate = o.str("gate"), seat = o.str("seat"), arriveTerminal = bareTerminal(o.str("arriveTerminal")),
            baggage = o.str("baggage"), delayMinutes = o.int("delayMinutes"), liveKnown = o.optBoolean("liveKnown", false), cancelled = o.optBoolean("cancelled", false),
            hotelName = o.str("hotelName"), hotelLogoKey = o.str("hotelLogoKey"), stayOdds = o.int("stayOdds"), pic = pic(o),
            demo = o.optBoolean("demo", false), heard = Heard.of(o.optJSONObject("plane")), gateWas = o.str("gateWas"), arriveUnknown = o.optBoolean("arriveUnknown", false),
        )

        private fun weather(o: JSONObject) = TripWeather(
            tripName = o.optString("tripName"),
            fahrenheit = o.optBoolean("fahrenheit", false),
            stops = o.optJSONArray("stops")?.objects()?.map { s ->
                WxStop(
                    id = s.optString("id"), place = s.optString("place"), hotel = s.str("hotel"), logoKey = s.str("logoKey"), pic = pic(s),
                    dates = s.optString("dates"), checkIn = s.optString("checkIn"), checkOut = s.optString("checkOut"),
                    days = s.optJSONArray("days")?.objects()?.map { d ->
                        WxDay(d.optString("date"), d.optDouble("hi", 0.0), d.optDouble("lo", 0.0), d.optInt("code", 0), d.optInt("rain", 0))
                    }.orEmpty(),
                    sea = s.dbl("sea"),
                )
            }.orEmpty(),
        )

        private fun extras(o: JSONObject) = Extras(
            currentId = o.str("currentId"),
            stays = o.optJSONArray("stays")?.objects()?.map {
                StayExtra(it.optString("hotelId"), it.str("lang"), it.str("localName"), it.str("localAddress"), it.str("head"),
                    it.optBoolean("translated", false), it.str("timeZone"))
            }.orEmpty(),
            weather = o.optJSONObject("weather")?.let(::bedWeather),
        )

        fun bedWeather(w: JSONObject) = BedWeather(
            hotelId = w.optString("hotelId"),
            timeZone = w.str("timeZone"),
            days = w.optJSONArray("days")?.objects()?.map { d ->
                BedDay(d.optString("date"), d.str("sunrise"), d.dbl("maxC"), d.dbl("minC"), d.dbl("rainPct"), d.int("code"))
            }.orEmpty(),
            fetchedAt = w.dbl("fetchedAt")?.toLong(),
        )
    }
}

/** A hotel for the Hotel score complication and tile */
data class HotelPick(val id: String?, val name: String, val stayOdds: Int?, val detail: String, val pic: Pic, val logoKey: String?)

internal fun JSONArray.objects(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }
internal fun JSONObject.str(k: String): String? = if (!has(k) || isNull(k)) null else optString(k).takeIf { it.isNotBlank() }
internal fun JSONObject.int(k: String): Int? = if (!has(k) || isNull(k)) null else optDouble(k).takeIf { !it.isNaN() }?.toInt()
internal fun JSONObject.dbl(k: String): Double? = if (!has(k) || isNull(k)) null else optDouble(k).takeIf { !it.isNaN() }

fun localDay(now: Long): LocalDate = Instant.ofEpochMilli(now).atZone(ZoneId.systemDefault()).toLocalDate()
fun isoDay(now: Long): String = localDay(now).toString()

/** "T2" and "Terminal 2" are kept as "2": the watch says TERMINAL or puts its own T in front ("TT2" after landing, 29 Dec 2026) */
private fun bareTerminal(x: String?): String? = x?.trim()?.replace(Regex("^(?:Terminal\\s*|T)(?=\\d)", RegexOption.IGNORE_CASE), "")
