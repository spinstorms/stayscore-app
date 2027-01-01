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
 * across syncs for as long as the phone still has the times it was set against (1 Jan 2027: adding whatever `delayMinutes` lacked
 * moved a landing twice once the phone had taken it in) and goes to the phone over the Data Layer, where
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

    /** the times this flight has in the phone's own message, as a journey and as the board: [leaving, landing] each */
    private fun times(root: JSONObject, code: String, departMs: Long): List<Pair<Long, Long>> {
        val out = ArrayList<Pair<Long, Long>>()
        fun add(o: JSONObject?, dep: String, arr: String) {
            if (o == null || key(o.optString("flightCode")) != key(code)) return
            val d = o.optDouble(dep, 0.0).takeIf { !it.isNaN() }?.toLong() ?: 0L
            if (d > 0 && (departMs <= 0 || Math.abs(d - departMs) < 12 * FlightFacts.HOUR)) out.add(d to (o.optDouble(arr, 0.0).takeIf { !it.isNaN() }?.toLong() ?: 0L))
        }
        for (k in listOf("legs", "flights")) root.optJSONArray(k)?.let { for (i in 0 until it.length()) add(it.optJSONObject(i), "departureEpochMs", "arrivalEpochMs") }
        add(root.optJSONObject("flightBoard"), "departEpochMs", "arriveEpochMs")
        return out.distinct()
    }
    private fun JSONObject.longs(k: String): List<Long> = optJSONArray(k)?.let { a -> (0 until a.length()).map { a.optLong(it) } }.orEmpty()

    /**
     * What is kept for a delay of `minutes` in all: the phone's times as they are now and how far each moves from them. `more` is what this
     * press adds to the times shown. Before it leaves the whole flight moves, in the air only the landing (S10). Null: nothing to keep.
     */
    fun entry(phone: JSONObject, before: JSONObject?, code: String, departMs: Long, minutes: Int, more: Int, onGround: Boolean): JSONObject? {
        val now = times(phone, code, departMs)
        val deps = now.map { it.first }; val arrs = now.map { it.second }.filter { it > 0 }
        fun moved(was: String, by: String, t: List<Long>, leaving: Boolean) = if (before == null || t.isEmpty()) 0L
            else if (leaving) LateRule.leaving(t[0], before.longs(was), before.optLong(by)) else LateRule.shift(t[0], before.longs(was), before.optLong(by))
        val add = more * FlightFacts.MIN
        var out = moved("deps", "depBy", deps, true); var land = moved("arrs", "arrBy", arrs, false)
        if (minutes > 0) { land += add; if (onGround) out += add }
        else {
            // taken off again: the phone may have moved its own times already, and will only move them back once it hears of this
            fun back(was: String, by: String, t: List<Long>): Long { val w = before?.longs(was).orEmpty(); val m = before?.optLong(by) ?: 0L; return if (m != 0L && t.isNotEmpty() && w.none { Math.abs(it - t[0]) <= FlightFacts.MIN } && w.any { Math.abs(it + m - t[0]) <= FlightFacts.MIN }) -m else 0L }
            out = back("deps", "depBy", deps); land = back("arrs", "arrBy", arrs)
            if (out == 0L && land == 0L) return null
        }
        return JSONObject().put("minutes", minutes).put("dep", departMs).put("deps", JSONArray(deps)).put("arrs", JSONArray(arrs)).put("depBy", out).put("arrBy", land)
    }

    /** `minutes` in all, `more` than what is shown now */
    fun set(context: Context, flightCode: String, departMs: Long?, minutes: Int, more: Int, onGround: Boolean) {
        @Suppress("NAME_SHADOWING") val minutes = minutes.coerceIn(0, 180) // at most 3 hours in all (Oliver 19 Dec)
        val now = System.currentTimeMillis()
        val m = all(context)
        // forget delays for flights more than a day old
        m.keys().asSequence().toList().forEach { k -> if ((m.optJSONObject(k)?.optLong("dep", 0L) ?: 0L) in 1 until now - 86_400_000L) m.remove(k) }
        val phone = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(PHONE_KEY, null) ?: SnapshotStore.raw(context)
        val kept = phone?.let { try { entry(JSONObject(it), m.optJSONObject(key(flightCode)), flightCode, departMs ?: 0L, minutes, more, onGround) } catch (_: Throwable) { null } }
        if (kept != null) m.put(key(flightCode), kept) else m.remove(key(flightCode))
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        prefs.edit().putString(DELAYS_KEY, m.toString()).apply { if (phone != null) putString(PHONE_KEY, phone) }.apply()
        if (phone != null) SnapshotStore.save(context, withDelays(context, phone))
        refreshSurfaces(context)
        // to the phone (kept by the Data Layer until the phone is in reach)
        try {
            val msg = JSONObject().put("stayodds_action", "delay").put("minutes", minutes).put("flightCode", flightCode)
                .put("departureEpochMs", departMs ?: 0L).put("at", now / 1000.0)
                .put("onGround", onGround).put("landAtMs", kept?.let { k -> k.longs("arrs").firstOrNull()?.plus(k.optLong("arrBy")) } ?: JSONObject.NULL)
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
        return try { JSONObject(raw).also { apply(it, m, System.currentTimeMillis()) }.toString() } catch (_: Throwable) { raw }
    }

    /** moves the flights the person has set a delay for, unless the phone knows better by now (LateRule) */
    fun apply(root: JSONObject, delays: JSONObject, now: Long) {
        fun move(o: JSONObject, dep: String, arr: String, clocksOut: List<String>, clocksIn: List<String>, board: Boolean) {
            val e = delays.optJSONObject(key(o.optString("flightCode"))) ?: return
            val d = o.ms(dep) ?: return
            if (!e.has("deps") || Math.abs(d - e.optLong("dep")) > 12 * FlightFacts.HOUR || o.ms("landedAt") != null) return
            // heard to have left: when it left is known, only the landing can still be yours
            val up = o.ms("leftAt")?.let { it <= now } == true || (o.optJSONObject("plane")?.ms("at") ?: 0L) >= d - 15 * FlightFacts.MIN
            val out = if (up) 0L else LateRule.leaving(d, e.longs("deps"), e.optLong("depBy"))
            val lands = o.ms(arr); val land = lands?.let { LateRule.shift(it, e.longs("arrs"), e.optLong("arrBy")) } ?: 0L
            if (out == 0L && land == 0L) return
            fun clocks(l: List<String>, by: Long) { for (k in l) if (o.has(k) && !o.isNull(k)) o.put(k, if (k == "arriveLocal" || k == "arriveHome") shiftDay(o.opt(k), (by / FlightFacts.MIN).toInt()) else shiftClock(o.opt(k), (by / FlightFacts.MIN).toInt())) }
            if (board) {
                if (land != 0L && o.str("arriveWas") == null) o.put("arriveWas", o.opt("arriveTime"))
                if (out != 0L && o.str("departWas") == null) o.put("departWas", o.opt("departTime"))
            }
            if (out != 0L) { o.put(dep, d + out); clocks(clocksOut, out) }
            if (lands != null && land != 0L) { o.put(arr, lands + land); clocks(clocksIn, land) }
            o.put("delayMinutes", e.optInt("minutes"))
        }
        for (k in listOf("legs", "flights")) root.optJSONArray(k)?.let { a -> for (i in 0 until a.length()) a.optJSONObject(i)?.let { move(it, "departureEpochMs", "arrivalEpochMs", listOf("departTime"), listOf("arriveLocal", "arriveHome", "arriveHomeHHMM"), false) } }
        root.optJSONObject("flightBoard")?.let { move(it, "departEpochMs", "arriveEpochMs", listOf("departTime"), listOf("arriveTime"), true) }
    }
}
