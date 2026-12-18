package com.stayodds.app.wear

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.ZoneId
import java.time.ZonedDateTime

/**
 * The bedside clock's forecast: the phone's (watchExtras.weather), plus days the watch fetched itself from Open-Meteo
 * (free, no key) when nothing covers the morning wanted, at most once an hour per hotel. Same rules as the Apple Watch.
 */
object OwnWeather {
    private const val PREFS = "stayodds_wear"
    private const val KEY = "own_weather_v1"

    fun load(ctx: Context): BedWeather? = try {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)?.let { Snapshot.bedWeather(JSONObject(it)) }
    } catch (_: Throwable) { null }

    /** the forecast for a stay: the phone's, plus any days the watch fetched itself */
    fun forecast(ctx: Context, snap: Snapshot?, stop: Stop?): BedWeather? {
        stop ?: return null
        val phone = snap?.extras?.weather?.takeIf { it.hotelId == stop.id }
        val own = load(ctx)?.takeIf { it.hotelId == stop.id }
        val days = (phone?.days.orEmpty() + own?.days.orEmpty().filter { d -> phone?.days?.none { it.date == d.date } != false })
        val zone = phone?.timeZone ?: own?.timeZone
        return if (days.isEmpty() && zone == null) null else BedWeather(stop.id, zone, days)
    }

    /** the hotel's time zone: from the phone, else from the forecast, else the watch's own */
    fun zone(ctx: Context, snap: Snapshot?, stop: Stop?): ZoneId {
        val id = snap?.extras?.stay(stop?.id)?.timeZone ?: forecast(ctx, snap, stop)?.timeZone
        return try { id?.let { ZoneId.of(it) } } catch (_: Throwable) { null } ?: ZoneId.systemDefault()
    }

    /** before 4 am the morning that matters is today's; after that, tomorrow's */
    fun morning(now: ZonedDateTime): Pair<String, String> =
        if (now.hour < 4) now.toLocalDate().toString() to t(R.string.this_morning) else now.toLocalDate().plusDays(1).toString() to t(R.string.tomorrow)

    suspend fun refreshIfNeeded(ctx: Context, snap: Snapshot?, stop: Stop?, morning: String): Boolean {
        stop ?: return false
        val lat = stop.lat ?: return false
        val lng = stop.lng ?: return false
        val f = forecast(ctx, snap, stop)
        if (f != null && f.timeZone != null && f.days.any { it.date == morning }) return false
        val own = load(ctx)
        if (own != null && own.hotelId == stop.id && own.fetchedAt != null && System.currentTimeMillis() / 1000 - own.fetchedAt < 3600) return false
        return withContext(Dispatchers.IO) {
            try {
                val url = URL("https://api.open-meteo.com/v1/forecast?latitude=$lat&longitude=$lng&daily=sunrise,temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=3")
                val c = url.openConnection() as HttpURLConnection
                c.connectTimeout = 15_000; c.readTimeout = 15_000
                if (c.responseCode != 200) return@withContext false
                val o = JSONObject(c.inputStream.use { it.readBytes().toString(Charsets.UTF_8) })
                c.disconnect()
                val d = o.optJSONObject("daily") ?: return@withContext false
                val times = d.optJSONArray("time") ?: return@withContext false
                fun at(a: String, i: Int): Any? = d.optJSONArray(a)?.let { if (i < it.length() && !it.isNull(i)) it.get(i) else null }
                val days = JSONArray()
                for (i in 0 until times.length()) {
                    days.put(JSONObject().apply {
                        put("date", times.optString(i))
                        (at("sunrise", i) as? String)?.let { put("sunrise", it.takeLast(5)) }
                        (at("temperature_2m_max", i) as? Number)?.let { put("maxC", it.toDouble()) }
                        (at("temperature_2m_min", i) as? Number)?.let { put("minC", it.toDouble()) }
                        (at("precipitation_probability_max", i) as? Number)?.let { put("rainPct", it.toDouble()) }
                        (at("weather_code", i) as? Number)?.let { put("code", it.toInt()) }
                    })
                }
                val w = JSONObject().put("hotelId", stop.id).put("timeZone", o.optString("timezone")).put("days", days)
                    .put("fetchedAt", System.currentTimeMillis() / 1000.0)
                ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, w.toString()).apply()
                true
            } catch (_: Throwable) { false }
        }
    }
}

/** The flight timer (Travel page), kept across app restarts. */
object FlightTimer {
    private const val PREFS = "stayodds_wear"
    fun startedAt(ctx: Context): Long = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("timer_start", 0L)
    fun pausedElapsed(ctx: Context): Long = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("timer_paused", 0L)
    fun set(ctx: Context, start: Long, paused: Long) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong("timer_start", start).putLong("timer_paused", paused).apply()
    }
}
