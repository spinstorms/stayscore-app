package com.stayodds.app.wear

import android.content.Context
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import org.json.JSONArray
import org.json.JSONObject

const val DELAY_PATH = "/stayodds/delay"

/**
 * "We're delayed" on the Wear OS watch (Oliver 18 Dec; the Apple Watch twin is N170 in targets/watch/StayOddsWatchApp.swift).
 * +15 / +30 / +60 or Clear moves this flight's times on the watch, its tiles and complications at once. The delay is kept
 * across syncs (only the part the phone hasn't already applied is added) and goes to the phone over the Data Layer, where
 * the bridge keeps it for lib/flightStatus takeWatchDelay, so the phone's own "We're delayed" and the Live card move too.
 */
object ManualDelay {
    private const val PREFS = "stayodds_wear"
    private const val PHONE_KEY = "phone_snapshot_v1"
    private const val DELAYS_KEY = "manual_delay_v1"

    private fun key(code: String) = code.uppercase().replace(" ", "")

    private fun all(context: Context): JSONObject = try {
        JSONObject(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(DELAYS_KEY, null) ?: "{}")
    } catch (_: Throwable) { JSONObject() }

    fun minutes(context: Context, flightCode: String): Int = all(context).optJSONObject(key(flightCode))?.optInt("minutes", 0) ?: 0

    /** the phone's snapshot as it came, then shown with the watch's own delays on top */
    fun fromPhone(context: Context, json: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PHONE_KEY, json).apply()
        SnapshotStore.save(context, withDelays(context, json))
    }

    fun set(context: Context, flightCode: String, departMs: Long?, minutes: Int) {
        @Suppress("NAME_SHADOWING") val minutes = minutes.coerceIn(0, 180) // at most 3 hours in all (Oliver 19 Dec)
        val now = System.currentTimeMillis()
        val m = all(context)
        // forget delays for flights more than a day old
        m.keys().asSequence().toList().forEach { k -> if ((m.optJSONObject(k)?.optLong("dep", 0L) ?: 0L) in 1 until now - 86_400_000L) m.remove(k) }
        if (minutes > 0) m.put(key(flightCode), JSONObject().put("minutes", minutes).put("dep", departMs ?: 0L)) else m.remove(key(flightCode))
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.edit().putString(DELAYS_KEY, m.toString()).apply()
        val base = prefs.getString(PHONE_KEY, null) ?: SnapshotStore.raw(context)
        if (base != null) SnapshotStore.save(context, withDelays(context, base))
        refreshSurfaces(context)
        // to the phone (kept by the Data Layer until the phone is in reach)
        try {
            val msg = JSONObject().put("stayodds_action", "delay").put("minutes", minutes).put("flightCode", flightCode)
                .put("departureEpochMs", departMs ?: 0L).put("at", now / 1000.0)
            val req = PutDataMapRequest.create(DELAY_PATH).apply {
                dataMap.putString("json", msg.toString())
                dataMap.putLong("at", now)
            }.asPutDataRequest().setUrgent()
            Wearable.getDataClient(context.applicationContext).putDataItem(req)
        } catch (_: Throwable) {}
    }

    private fun shiftClock(v: Any?, mins: Int): Any? {
        val s = v as? String ?: return v
        val m = Regex("(\\d{1,2}):(\\d{2})").find(s) ?: return v
        val t = ((m.groupValues[1].toInt() * 60 + m.groupValues[2].toInt() + mins) % 1440 + 1440) % 1440
        return s.replaceRange(m.range, String.format(java.util.Locale.UK, "%02d:%02d", t / 60, t % 60))
    }

    /** "23:50" half an hour late is "00:20 +1d": the clock and its day (N353) */
    private fun shiftDay(v: Any?, mins: Int): Any? {
        val c = Regex("^(≈?)(\\d{1,2}):(\\d{2})(?: ([+-]\\d+)d)?$").find(v as? String ?: return v) ?: return shiftClock(v, mins)
        val n = c.groupValues[2].toInt() * 60 + c.groupValues[3].toInt() + mins
        val day = (c.groupValues[4].toIntOrNull() ?: 0) + Math.floorDiv(n, 1440); val m = Math.floorMod(n, 1440)
        return c.groupValues[1] + String.format(java.util.Locale.UK, "%02d:%02d", m / 60, m % 60) + (if (day == 0) "" else if (day > 0) " +${day}d" else " ${day}d")
    }

    fun withDelays(context: Context, raw: String): String {
        val m = all(context)
        if (m.length() == 0) return raw
        return try {
            val root = JSONObject(raw)
            for (arrKey in listOf("legs", "flights")) {
                val arr = root.optJSONArray(arrKey) ?: continue
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val want = m.optJSONObject(key(o.optString("flightCode")))?.optInt("minutes", 0) ?: 0
                    // a delay you set only holds until 45 min after the delayed departure, then the flight data takes
                    // over, so it never holds a flight that's gone (Oliver 19 Dec: Next leg stuck on LO 492)
                    val extra = want - o.optInt("delayMinutes", 0)
                    if (extra <= 0) continue
                    val nowMs = System.currentTimeMillis()
                    // already in the air: only the landing moves, so the plane stays put on the line (20 Dec); holds until the new landing
                    if (o.has("departureEpochMs") && !o.isNull("departureEpochMs") && nowMs >= o.optDouble("departureEpochMs")) {
                        if (o.has("arrivalEpochMs") && !o.isNull("arrivalEpochMs")) {
                            if (nowMs > o.optDouble("arrivalEpochMs") + extra * 60_000.0) continue
                            o.put("arrivalEpochMs", o.optDouble("arrivalEpochMs") + extra * 60_000.0)
                        }
                        for (k in listOf("arriveLocal", "arriveHome", "arriveHomeHHMM")) if (o.has(k)) o.put(k, if (k == "arriveHomeHHMM") shiftClock(o.opt(k), extra) else shiftDay(o.opt(k), extra))
                        o.put("delayMinutes", want)
                        continue
                    }
                    for (k in listOf("departureEpochMs", "arrivalEpochMs")) if (o.has(k) && !o.isNull(k)) o.put(k, o.optDouble(k) + extra * 60_000.0)
                    for (k in listOf("departTime", "arriveLocal", "arriveHome", "arriveHomeHHMM")) if (o.has(k)) o.put(k, if (k == "arriveLocal" || k == "arriveHome") shiftDay(o.opt(k), extra) else shiftClock(o.opt(k), extra))
                    o.put("delayMinutes", want)
                }
            }
            root.optJSONObject("flightBoard")?.let { b ->
                val want = m.optJSONObject(key(b.optString("flightCode")))?.optInt("minutes", 0) ?: 0
                val extra = want - b.optInt("delayMinutes", 0)
                val nowMs = System.currentTimeMillis()
                val dep = if (b.has("departEpochMs") && !b.isNull("departEpochMs")) b.optDouble("departEpochMs") else 0.0
                val arr = if (b.has("arriveEpochMs") && !b.isNull("arriveEpochMs")) b.optDouble("arriveEpochMs") else 0.0
                val airborne = dep > 0 && nowMs >= dep
                val gone = if (airborne) nowMs > arr + maxOf(extra, 0) * 60_000.0 else dep > 0 && nowMs > dep + (want + 45) * 60_000.0
                if (extra > 0 && !gone) {
                    if (b.isNull("arriveWas") || !b.has("arriveWas")) b.put("arriveWas", b.opt("arriveTime"))
                    if (!airborne) {
                        if (b.isNull("departWas") || !b.has("departWas")) b.put("departWas", b.opt("departTime"))
                        if (dep > 0) b.put("departEpochMs", dep + extra * 60_000.0)
                        if (b.has("departTime")) b.put("departTime", shiftClock(b.opt("departTime"), extra))
                    }
                    if (arr > 0) b.put("arriveEpochMs", arr + extra * 60_000.0)
                    if (b.has("arriveTime")) b.put("arriveTime", shiftClock(b.opt("arriveTime"), extra))
                    b.put("delayMinutes", want)
                }
            }
            root.toString()
        } catch (_: Throwable) { raw }
    }
}
