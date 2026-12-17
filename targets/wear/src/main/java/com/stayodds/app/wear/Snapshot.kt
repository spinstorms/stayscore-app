package com.stayodds.app.wear

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId

/**
 * The phone's widget snapshot (the same JSON the iPhone sends its Apple Watch: lib/widgetSync.ts), read on the watch.
 * The phone puts it in the Wearable Data Layer at /stayodds/snapshot; SnapshotListenerService saves it here.
 */
object SnapshotStore {
    private const val PREFS = "stayodds_wear"
    private const val KEY = "snapshot_v1"

    fun save(context: Context, json: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
    }

    fun load(context: Context): Snapshot? {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null) ?: return null
        return try { Snapshot.parse(JSONObject(raw)) } catch (_: Throwable) { null }
    }
}

data class Hotel(
    val id: String,
    val name: String,
    val location: String,
    val country: String,
    val stayOdds: Int?,
    val deepLink: String?,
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
    val deepLink: String?,
)

data class Trip(
    val id: String,
    val name: String,
    val daysUntil: Int?,
    val startLabel: String?,
    val tripScore: Int?,
    val stops: List<Stop>,
    val deepLink: String,
) {
    /** the first check-in, at midday local time (the phone gives dates, not times) */
    fun startMs(): Long? = stops.firstNotNullOfOrNull { it.checkInISO }?.let {
        try { LocalDate.parse(it.take(10)).atTime(12, 0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli() } catch (_: Throwable) { null }
    }
}

data class Board(
    val flightCode: String,
    val fromCode: String,
    val toCode: String,
    val fromCity: String?,
    val toCity: String?,
    val departTime: String?,
    val arriveTime: String?,
    val departMs: Long,
    val arriveMs: Long,
    val terminal: String?,
    val gate: String?,
    val seat: String?,
    val baggage: String?,
    val delayMinutes: Int?,
    val cancelled: Boolean,
    val hotelName: String?,
    val stayOdds: Int?,
    val isFlight: Boolean,
) {
    fun phase(now: Long): String = when {
        cancelled -> "Cancelled"
        now < departMs - 45 * 60_000L -> "Scheduled"
        now < departMs -> "Boarding"
        now < arriveMs -> "In the air"
        else -> "Landed"
    }

    fun progress(now: Long): Float =
        if (arriveMs <= departMs) 0f else ((now - departMs).toFloat() / (arriveMs - departMs)).coerceIn(0f, 1f)

    /** the board stays up until three hours after landing, like the phone's */
    fun isCurrent(now: Long) = now < arriveMs + 3 * 3_600_000L
}

data class TaxiStay(
    val hotelId: String,
    val name: String,
    val localName: String?,
    val localAddress: String?,
    val head: String?,
)

data class Snapshot(
    val updatedAt: Long,
    val trip: Trip?,
    val trips: List<Trip>,
    val shortlist: List<Hotel>,
    val nearby: List<Hotel>,
    val board: Board?,
    val taxi: TaxiStay?,
) {
    /** what to count down to: the flight if there is one coming, else the trip's first check-in */
    fun countdown(now: Long): Pair<String, Long>? {
        board?.takeIf { it.departMs > now && !it.cancelled }?.let { return it.flightCode to it.departMs }
        val t = trip ?: return null
        val ms = t.startMs() ?: return null
        return if (ms > now) t.name to ms else null
    }

    companion object {
        fun parse(o: JSONObject): Snapshot {
            val trip = o.optJSONObject("upcomingTrip")?.let(::trip)
            val trips = o.optJSONArray("trips")?.objects()?.map(::trip).orEmpty()
            val extras = o.optJSONObject("watchExtras")
            val currentId = extras?.str("currentId")
            val taxi = extras?.optJSONArray("stays")?.objects()?.map {
                TaxiStay(it.optString("hotelId"), it.optString("name"), it.str("localName"), it.str("localAddress"), it.str("head"))
            }?.let { list -> list.firstOrNull { it.hotelId == currentId } ?: list.firstOrNull() }
            return Snapshot(
                updatedAt = o.optDouble("updatedAt", 0.0).toLong(),
                trip = trip,
                trips = if (trips.isEmpty()) listOfNotNull(trip) else trips,
                shortlist = o.optJSONArray("shortlist")?.objects()?.map(::hotel).orEmpty(),
                nearby = o.optJSONArray("nearby")?.objects()?.map(::hotel).orEmpty(),
                board = o.optJSONObject("flightBoard")?.let(::board),
                taxi = taxi?.takeIf { !it.localName.isNullOrBlank() || !it.localAddress.isNullOrBlank() },
            )
        }

        private fun hotel(o: JSONObject) = Hotel(
            o.optString("id"), o.optString("name"), o.optString("location"), o.optString("country"),
            o.int("stayOdds"), o.str("deepLink"),
        )

        private fun trip(o: JSONObject) = Trip(
            id = o.optString("id"),
            name = o.optString("name"),
            daysUntil = o.int("daysUntil"),
            startLabel = o.str("startLabel"),
            tripScore = o.int("tripScore"),
            stops = o.optJSONArray("stops")?.objects()?.map {
                Stop(
                    it.optString("id"), it.optString("name"), it.optString("location"), it.optString("country"),
                    it.int("stayOdds"), it.optInt("nights", 1), it.str("checkInLabel"), it.str("checkInISO"), it.str("deepLink"),
                )
            }.orEmpty(),
            deepLink = o.optString("deepLink"),
        )

        private fun board(o: JSONObject) = Board(
            flightCode = o.optString("flightCode"),
            fromCode = o.optString("fromCode"),
            toCode = o.optString("toCode"),
            fromCity = o.str("fromCity"),
            toCity = o.str("toCity"),
            departTime = o.str("departTime"),
            arriveTime = o.str("arriveTime"),
            departMs = o.optDouble("departEpochMs", 0.0).toLong(),
            arriveMs = o.optDouble("arriveEpochMs", 0.0).toLong(),
            terminal = o.str("terminal"),
            gate = o.str("gate"),
            seat = o.str("seat"),
            baggage = o.str("baggage"),
            delayMinutes = o.int("delayMinutes"),
            cancelled = o.optBoolean("cancelled", false),
            hotelName = o.str("hotelName"),
            stayOdds = o.int("stayOdds"),
            isFlight = o.str("mode").let { it == null || it == "flight" },
        )
    }
}

private fun JSONArray.objects(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }
private fun JSONObject.str(k: String): String? = if (isNull(k) || !has(k)) null else optString(k).takeIf { it.isNotBlank() }
private fun JSONObject.int(k: String): Int? = if (isNull(k) || !has(k)) null else optDouble(k).takeIf { !it.isNaN() }?.toInt()

/** "3 days", "5 hr 20 min", "12 min" */
fun countdownText(leftMs: Long): String {
    if (leftMs <= 0) return "Now"
    if (leftMs > 36 * 3_600_000L) return "${Math.ceil(leftMs / 86_400_000.0).toInt()} days"
    val h = leftMs / 3_600_000L
    val m = (leftMs % 3_600_000L) / 60_000L
    return if (h > 0) "$h hr $m min" else "$m min"
}
