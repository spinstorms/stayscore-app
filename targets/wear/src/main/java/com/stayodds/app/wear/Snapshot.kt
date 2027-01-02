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
    /** N367: what was heard of it and when (FlightFacts). Older phone apps send none of it */
    val said: Said = Said(),
    // as live data last had them, so a flight that takes the board's place keeps its gate and belt; older phone apps leave them out
    val liveKnown: Boolean = false,
    val delayMinutes: Int? = null,
    val gate: String? = null,
    val gateWas: String? = null,
    val baggage: String? = null,
    val arriveTerminal: String? = null,
) {
    val isFlight get() = mode == "flight"
    /** null while nobody knows when it leaves */
    val facts: FlightFacts? get() = departMs?.let { said.facts(it, arriveMs, isFlight, cancelled, heard) }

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
    /** N377: "11.900 m" in German: with the English comma it read as 11.9 m. Arabic and Persian keep the figures used everywhere else */
    private val figures get() = appLocale().let { if (it.language in setOf("ar", "fa")) java.util.Locale.UK else it }
    private fun n(x: Double, step: Int) = String.format(figures, "%,d", Math.round(x / step) * step)
    val inMiles get() = miles
    /** the country or sea alone */
    fun name(): String? = (iso?.let { java.util.Locale("", it).getDisplayCountry(appLocale()).takeIf { d -> d.isNotBlank() && d != it } } ?: over)?.replaceFirst(Regex("^the "), "")
    /** the same in few letters: "UK", "UAE", "USA" */
    private fun shortName(): String? = iso?.let { c ->
        try { android.icu.text.LocaleDisplayNames.getInstance(android.icu.util.ULocale.forLocale(appLocale()), android.icu.text.DisplayContext.LENGTH_SHORT).regionDisplayName(c) } catch (_: Throwable) { null }
            ?.takeIf { it.isNotBlank() && it != c }?.let { if (it == "United Arab Emirates") "UAE" else it }
    } ?: name()
    val height get() = altM?.takeIf { it > 30 }?.let { if (miles) "${n(it * 3.28084, 100)} ft" else "${n(it, 100)} m" }
    /** when what is known of the plane changes by itself: its place gets its time, then it goes */
    val turns: List<Long> get() = listOf(at + 12 * 60_000L + 1, at + 3 * 3_600_000L)
    /**
     * Where the plane is, how high and how fast, for one line, the longest first ("India · 39,000 ft · 562 mph"), as on the Apple
     * Watch's face (faceLines). A place from a while ago always has its time and then nothing else; after three hours, nothing.
     */
    fun lines(now: Long): List<String> {
        if (now - at >= 3 * 3_600_000L) return emptyList()
        val names = listOfNotNull(name(), shortName()).distinct()
        if (old(now)) { val clock = java.text.SimpleDateFormat("HH:mm", java.util.Locale.UK).format(java.util.Date(at)); return names.map { "$it · ${t(R.string.heard_at_x, clock)}" } + names.map { "$it · $clock" } }
        fun of(vararg x: String?) = x.filterNotNull().joinToString(" · ")
        return (names.map { of(it, height, speed) } + names.map { of(it, height) } + of(height, speed) + names + of(height)).filter { it.isNotBlank() }.distinct()
    }
    /** the same over two lines: where, then how high and how fast */
    fun two(now: Long): Pair<List<String>, String>? = if (old(now)) null else listOfNotNull(height, speed).joinToString(" · ").takeIf { it.isNotBlank() }?.let { f -> listOfNotNull(name(), shortName()).distinct().takeIf { it.isNotEmpty() }?.let { it to f } }
    val speed get() = kmh?.takeIf { it > 30 }?.let { if (miles) "${n(it / 1.609344, 1)} mph" else "${n(it, 1)} km/h" }

    companion object {
        fun of(o: JSONObject?): Heard? = o?.dbl("at")?.let { Heard(it.toLong(), o.str("iso"), o.str("over"), o.dbl("altM"), o.dbl("kmh"), o.dbl("climbM"), o.dbl("left")) }
    }
}

/** N367: what was heard of a flight and when, as the phone sends it beside its times (the same names as on the Apple Watch) */
data class Said(val downAt: Long? = null, val leftAt: Long? = null, val landedAt: Long? = null, val diverted: Boolean = false, val divertedTo: String? = null, val divertedCity: String? = null) {
    /** where it goes now: the city when it is known, else the airport's code */
    val goes: String? get() = divertedCity ?: divertedTo
    fun facts(depart: Long, arrive: Long?, isFlight: Boolean, cancelled: Boolean, heard: Heard?) =
        FlightFacts(depart, arrive, isFlight, cancelled, diverted, downAt, leftAt, landedAt, heard?.at)
    /** the same flight is in the phone's message twice, as the board and as a journey: what either of them heard counts */
    fun with(o: Said) = Said(listOfNotNull(downAt, o.downAt).maxOrNull(), leftAt ?: o.leftAt, landedAt ?: o.landedAt, diverted || o.diverted, divertedTo ?: o.divertedTo, divertedCity ?: o.divertedCity)

    companion object {
        fun of(o: JSONObject) = Said(o.ms("downAt"), o.ms("leftAt"), o.ms("landedAt"), o.optString("diverted").let { it == "true" || it == "1" }, o.str("divertedTo"), o.str("divertedCity"))
    }
}

/** N354, as the Apple Watch (Oliver, 1 Jan 2027): where you leave from, then the sky, then where you land. The first and last twentieth of
 *  the flight, at least 15 minutes, never over a quarter of it */
enum class FlightPart(val icon: Int) {
    UP(R.drawable.ic_takeoff), SKY(R.drawable.ic_plane), DOWN(R.drawable.ic_landing);

    fun pic(from: String?, to: String?) = Pic(null, null, (if (this == UP) from else if (this == DOWN) to else null)?.takeIf { it.isNotBlank() } ?: "sky")

    companion object {
        fun climb(dep: Long, arr: Long) = minOf((arr - dep) / 4, maxOf((arr - dep) / 20, 15 * 60_000L))
        fun at(now: Long, dep: Long, arr: Long) = if (now < dep + climb(dep, arr)) UP else if (now >= arr - climb(dep, arr)) DOWN else SKY
        /** N361, as the Apple Watch: the plane's own word first. Under 3,000 m it is climbing out or coming down; not heard lately, the clock */
        fun at(now: Long, dep: Long, arr: Long, plane: Heard?, waits: Boolean): FlightPart {
            if (waits) return UP
            val high = plane?.takeIf { it.at >= dep - 15 * 60_000L && !it.old(now) }?.altM ?: return at(now, dep, arr)
            return if (high >= 3000) SKY else if (now - dep < arr - now) UP else DOWN
        }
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
    /** N367: what was heard of it and when */
    val said: Said = Said(),
    /** made from the trip's own leg, which never says what the landing time was before */
    val fromLeg: Boolean = false,
) {
    val isFlight get() = mode == null || mode == "flight"

    /** the example flight is made up, so for it the clock is what was heard */
    val facts: FlightFacts get() = (if (demo && !cancelled) said.with(Said(leftAt = departMs, landedAt = arriveMs.takeIf { !arriveUnknown })) else said)
        .facts(departMs, arriveMs.takeIf { !arriveUnknown }, isFlight, cancelled, heard)
    /** where it is, for everything the watch draws (FlightFacts) */
    fun stage(now: Long): Stage = facts.stage(now)

    /** the plane as last heard, only while it is up: a place from before it left or after it landed says nothing */
    fun plane(now: Long): Heard? = heard?.takeIf { isFlight && it.at >= departMs - 15 * 60_000L && now - it.at < 3 * 3_600_000L && stage(now) in setOf(Stage.AIR, Stage.LANDING, Stage.DUE) }

    /** in the air: its photo and its sign; null for a boat, a train or a car */
    fun part(now: Long): FlightPart? = if (isFlight) FlightPart.at(now, departMs, arriveMs, heard, stage(now) == Stage.WAITING) else null

    /** "20:38": when it landed on the clock there, by the minutes it came early or late; the landing time known when nobody said */
    fun landedTime(now: Long): String? {
        if (facts.assumed(now)) return null
        val due = clock24(arriveTime)?.substringBefore(" ")?.ifBlank { null } ?: return null
        val m = Regex("^(\\d{1,2}):(\\d{2})$").find(due)?.takeIf { !arriveUnknown } ?: return due
        val v = Math.floorMod(m.groupValues[1].toInt() * 60 + m.groupValues[2].toInt() + landedEarly, 1440)
        return String.format(java.util.Locale.UK, "%02d:%02d", v / 60, v % 60)
    }

    /** minutes between the landing that was heard and the landing time on show, below 0 when early */
    val landedEarly: Int get() = said.landedAt?.let { Math.round((it - arriveMs) / 60_000.0).toInt() }?.takeIf { Math.abs(it) < 6 * 60 } ?: 0

    /** how late it is, for the colour only: up in the air how late it lands, before that how late it leaves */
    fun lateNow(now: Long): Int = if (isFlight && stage(now) in setOf(Stage.AIR, Stage.DUE, Stage.LANDING, Stage.LANDED, Stage.OVER)) LandsLate.by(arriveWas, arriveTime, liveKnown && !fromLeg, delayMinutes) else delayMinutes ?: 0

    /** the belt, once it was heard to have landed: a landing by the clock names none */
    fun belt(now: Long): String? = baggage?.takeIf { it.isNotBlank() && stage(now) == Stage.LANDED && !facts.assumed(now) }

    /** every later moment this flight looks different by itself */
    fun turns(now: Long): List<Long> = (facts.turns(now) + listOf(arriveMs) + heard?.turns.orEmpty() +
        (if (isFlight && arriveMs > departMs) FlightPart.climb(departMs, arriveMs).let { listOf(departMs + it, arriveMs - it) } else emptyList())).filter { it > now }.distinct().sorted()

    fun progress(now: Long): Float {
        if (stage(now) == Stage.WAITING) return 0f
        if (arriveUnknown) return if (now >= departMs) 0.5f else 0f
        val span = maxOf(60_000L, arriveMs - departMs)
        return ((now - departMs).toFloat() / span).coerceIn(0f, 1f)
    }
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

    /** the leg to show now: one under way or next, the one just landed until it makes way, else the first with no time (FlightFacts.shown) */
    fun nextLeg(now: Long, flightsOnly: Boolean = false): Leg? {
        val all = legs.filter { !flightsOnly || it.isFlight }; val timed = all.filter { it.departMs != null }
        timed.mapNotNull { l -> boardFor(l)?.let { l to it.facts } }.let { two -> FlightFacts.shown(two.map { it.second }, now)?.let { return two[it].first } }
        return all.firstOrNull { it.departMs == null }
    }

    /** the next flight with a departure time, for the plane-on-a-curve card */
    fun nextFlight(now: Long): Leg? = nextLeg(now, flightsOnly = true)?.takeIf { it.departMs != null }

    /** travelling: from 3 h before a flight leaves until it is over. The app then opens on the flight, above
     *  the hotel (Oliver 19 Dec: "if you're flying, the flight information should be the top") */
    fun travelling(now: Long): Boolean = boards.any { b -> now >= b.departMs - 3 * 3_600_000L && b.stage(now) !in setOf(Stage.OVER, Stage.CANCELLED) }

    /** the flight that is happening now (3 h before take-off to 1 h after landing), the phone's demo flight too: the
     *  watch face, recent apps and the tiles all show it. Google's reviewers only ever have the demo flight, and while
     *  it was left out they could never see the Ongoing Activity (rejected 21 and 24 Dec 2026) */
    fun ongoing(now: Long): Board? = boardNow(now)?.takeIf { b -> !b.cancelled && now >= b.departMs - 3 * 3_600_000L }

    /** the photo behind the board's flight in the air */
    fun airPic(b: Board, now: Long): Pic {
        val l = legFor(b)
        return b.part(now)?.pic(l?.fromRegionKey, l?.regionKey ?: b.pic.regionKey) ?: b.pic
    }

    private fun bare(s: String) = s.replace(" ", "").uppercase()
    private fun same(b: Board, l: Leg) = bare(b.flightCode) == bare(l.flightCode) && Math.abs(b.departMs - (l.departMs ?: 0L)) < 12 * 3_600_000L && (l.fromCode ?: b.fromCode).equals(b.fromCode, ignoreCase = true)
    /** the journey that is this board's flight */
    fun legFor(b: Board): Leg? = legs.firstOrNull { same(b, it) } ?: legs.firstOrNull { b.flightCode.isNotBlank() && bare(it.flightCode) == bare(b.flightCode) && it.fromCode == b.fromCode }

    /** the phone's own board, with what its journey heard */
    private val own: Board? by lazy {
        board?.let { b -> legs.firstOrNull { same(b, it) }?.let { l -> b.copy(heard = listOfNotNull(b.heard, l.heard).maxByOrNull { it.at }, said = b.said.with(l.said), cancelled = b.cancelled || l.cancelled) } ?: b }
    }

    /** the board of a journey: the phone's own when it is that flight, else one made from the journey (N353), with the hotel it goes to */
    fun boardFor(l: Leg): Board? {
        own?.let { if (same(it, l)) return it }
        val dep = l.departMs ?: return null
        val ends = l.route.split(" → ", " to ")
        val stop = l.arriveMs?.let { hotelAt(it) }
        return Board(
            id = l.id, mode = l.mode.takeIf { it != "flight" }, flightCode = l.flightCode, airlineLogoKey = l.airlineLogoKey,
            fromCode = l.fromCode ?: ends.first(), toCode = l.toCode ?: ends.last(), fromCity = null, toCity = l.arrivePlace,
            departTime = l.departTime, departWas = null, arriveTime = l.arriveLocal?.substringBefore(" "), arriveWas = null,
            departMs = dep, arriveMs = l.arriveMs ?: (dep + 3_600_000L), terminal = l.terminal, gate = l.gate, seat = l.seat,
            arriveTerminal = l.arriveTerminal, baggage = l.baggage, delayMinutes = l.delayMinutes, liveKnown = l.liveKnown, cancelled = l.cancelled,
            hotelName = stop?.name, hotelLogoKey = stop?.logoKey, stayOdds = stop?.stayOdds, pic = Pic(null, null, l.regionKey), demo = false, heard = l.heard,
            gateWas = l.gateWas, arriveUnknown = l.arriveMs == null, said = l.said, fromLeg = true,
        )
    }

    /** the hotel you check into the day you land, or the next morning; none on the way home (N353) */
    fun hotelAt(landMs: Long): Stop? = localDay(landMs).let { d -> allTrips.flatMap { it.stops }.firstOrNull { it.checkIn() == d || it.checkIn() == d.plusDays(1) } }

    private val boards: List<Board> by lazy { listOfNotNull(own) + legs.filter { l -> own?.let { same(it, l) } != true }.mapNotNull { boardFor(it) } }

    /** the flight to show at a moment: the one the phone chose, or one of your own when that one is over or another is due */
    fun boardNow(now: Long): Board? {
        own?.let { if (it.demo && it.stage(now) != Stage.OVER) return it }
        val all = boards.filter { !it.demo }
        // the phone sends no board while the flight is days away: then "No flights today", as before, until the day before
        return FlightFacts.shown(all.map { it.facts }, now)?.let { all[it] }?.takeIf { board != null || now >= it.departMs - DAY_BEFORE }
    }

    /** every later moment the flight shown changes or says something else: drawn ahead for the watch face, woken for by the rest */
    fun flightTurns(now: Long): List<Long> = (boards.flatMap { it.turns(now) } + FlightFacts.changes(boards.map { it.facts }, now) + (if (board == null) boards.map { it.departMs - DAY_BEFORE } else emptyList())).distinct().filter { it > now }.sorted()

    /** there were flights and the last is over: the watch moves on to the hotel you are at, else the trip, never "add a flight" */
    fun flown(now: Long): Boolean = boards.any { !it.demo } && boardNow(now) == null && nextLeg(now)?.departMs == null
    fun hotelNow(now: Long): Stop? = if (onTrip(now)) currentStop(now, demo = false) else null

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
            said = Said.of(o), liveKnown = o.optBoolean("liveKnown", false), delayMinutes = o.int("delayMinutes"), gate = o.str("gate"), gateWas = o.str("gateWas"),
            baggage = o.str("baggage"), arriveTerminal = bareTerminal(o.str("arriveTerminal")),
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
            said = Said.of(o),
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
internal fun JSONObject.ms(k: String): Long? = dbl(k)?.toLong()?.takeIf { it > 0 }

fun localDay(now: Long): LocalDate = Instant.ofEpochMilli(now).atZone(ZoneId.systemDefault()).toLocalDate()
fun isoDay(now: Long): String = localDay(now).toString()

/** "T2" and "Terminal 2" are kept as "2": the watch says TERMINAL or puts its own T in front ("TT2" after landing, 29 Dec 2026) */
private fun bareTerminal(x: String?): String? = x?.trim()?.replace(Regex("^(?:Terminal\\s*|T)(?=\\d)", RegexOption.IGNORE_CASE), "")

/** how long before it leaves a journey may take the board without the phone saying so */
internal const val DAY_BEFORE = 24 * 3_600_000L
