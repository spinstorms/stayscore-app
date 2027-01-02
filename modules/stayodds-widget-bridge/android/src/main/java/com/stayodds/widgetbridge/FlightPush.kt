package com.stayodds.widgetbridge

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject

/**
 * N169 (Oliver 18 Dec, "there must be a workaround for Android"): the iPhone's flight card is fed over plane messaging
 * Wi-Fi by Apple's push service. Android's equivalent is Google's push service (Firebase Cloud Messaging), the channel
 * Google Messages and most chat apps are woken through. Supabase sends a tiny data message every few minutes with the
 * flight's delay, gate, new times and belt; this updates the live flight notification on the phone, with no app
 * running and no internet of its own. Firebase is set up in code from the app's config (no google-services file),
 * so it stays off until the project's keys are filled in.
 */
internal object FlightPush {
  private const val PREFS = "stayodds_flight_push"
  private const val ALERT_CHANNEL = "flight_alerts"

  fun saveConfig(context: Context, appId: String, apiKey: String, projectId: String, senderId: String) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString("appId", appId).putString("apiKey", apiKey).putString("projectId", projectId).putString("senderId", senderId).apply()
    ensure(context)
  }

  /** Firebase from the saved keys; false when they aren't set */
  fun ensure(context: Context): Boolean {
    return try {
      if (FirebaseApp.getApps(context).isNotEmpty()) return true
      val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val appId = p.getString("appId", null) ?: return false
      val opts = FirebaseOptions.Builder()
        .setApplicationId(appId)
        .setApiKey(p.getString("apiKey", "") ?: "")
        .setProjectId(p.getString("projectId", "") ?: "")
        .setGcmSenderId(p.getString("senderId", "") ?: "")
        .build()
      FirebaseApp.initializeApp(context.applicationContext, opts)
      true
    } catch (_: Throwable) {
      false
    }
  }

  fun token(context: Context, done: (String?) -> Unit) {
    if (!ensure(context)) return done(null)
    try {
      FirebaseMessaging.getInstance().token.addOnCompleteListener { t -> done(if (t.isSuccessful) t.result else null) }
    } catch (_: Throwable) {
      done(null)
    }
  }

  /** a data message from Supabase: merge it into the saved flight and re-post the notification. `sent` is Google's own time for it */
  fun apply(context: Context, data: Map<String, String>, sent: Long = 0L) {
    val now = System.currentTimeMillis()
    val at = (data["sentAtMs"]?.toLongOrNull() ?: sent).takeIf { it > 0 }?.coerceAtMost(now)
    val (o, followed) = about(context, data) ?: (null to false)
    var mine = followed
    // N258: the alert first. It used to need a flight card on show, which only Android 16 kept, so on every older phone (and
    // after a card was swiped away) delays, gates and cancellations never came through. One that waited over an hour is old news
    val title = data["alertTitle"]
    if (!title.isNullOrBlank() && now - (at ?: now) < 3_600_000L) alert(context, title, data["alertBody"] ?: "", o?.let { until(it, data, now) })
    // its card may have been swiped away: the widgets and the watch still follow it
    if (o == null) return
    // messages can overtake one another: an older one never replaces a newer
    if (at != null && at < o.optLong("sentAt")) return
    merge(o, data, at ?: now)
    // its card had gone by the clock with no news, and it turns out to be flying still, or only just down: the card comes back
    if (!mine && o.optBoolean("back") && LiveFlightTicker.followed(context) == null && !FlightWords(LiveFlightTicker.map(o), now).over) { mine = true; o.remove("back") }
    if (mine) {
      LiveFlightTicker.save(context, o)
      try { CheckinReminders.follow(context, o) } catch (_: Throwable) {}
      if (data["ended"] == "1" && FlightFacts.ofCard(o).done(now)) { if (!o.optBoolean("hidden")) LiveFlightTicker.end(context) }
      else LiveFlightTicker.tick(context) // does nothing for a card that was swiped away
    }
    try { intoWidgets(context, o) } catch (_: Throwable) {}
  }

  /** the flight a message is about, and whether that is the one being followed. Messages from before 1 Jan 2027's server don't say which:
   *  then it is the one being followed */
  private fun about(context: Context, data: Map<String, String>): Pair<JSONObject, Boolean>? {
    val followed = LiveFlightTicker.followed(context)
    val number = FlightFacts.bare(data["flightNumber"]); val date = data["flightDate"].orEmpty()
    // (one that had landed before the followed flight was even due out is the flight before it: never written onto this one)
    if (number.isEmpty()) return followed?.takeIf { o ->
      val out = listOf(o.optLong("schedDepartAtMs"), o.optLong("departAtMs")).filter { it > 0 }.minOrNull() ?: 0L
      (data["arriveAtMs"]?.toLongOrNull()?.takeIf { it > 0 } ?: Long.MAX_VALUE) > out
    }?.let { it to true }
    if (followed != null) {
      val same = FlightFacts.bare(followed.optString("flightNumber").ifBlank { followed.optString("flightCode") }) == number
      val day = followed.optString("flightDate")
      if (same && (date.isEmpty() || day.isBlank() || day == date)) return followed to true
    }
    LiveFlightTicker.cleared(context)?.takeIf { FlightFacts.bare(it.optString("flightNumber").ifBlank { it.optString("flightCode") }) == number && (date.isEmpty() || it.optString("flightDate").let { d -> d.isBlank() || d == date }) }
      ?.let { return it.put("back", true) to false }
    return LiveSchedule.saved(context, number, date)?.let { it to false }
  }

  /** a gate or a delay is no news once it has left, and a belt an hour after landing */
  private fun until(o: JSONObject, data: Map<String, String>, now: Long): Long {
    val dep = data["departAtMs"]?.toLongOrNull() ?: o.optLong("departAtMs"); val arr = data["arriveAtMs"]?.toLongOrNull() ?: o.optLong("arriveAtMs")
    val end = if (data["cancelled"] == "1") dep else if (now < dep) dep else if (arr > dep) arr + 3_600_000L else now + 3 * 3_600_000L
    return maxOf(end, now + 15 * 60_000L)
  }

  private fun merge(o: JSONObject, data: Map<String, String>, at: Long) {
    // the timetable's own times, to go back to when a delay is called off
    for (k in listOf("departTime", "arriveTime", "homeArrive")) if (!o.has("${k}0")) o.put("${k}0", o.optString(k))
    data["gate"]?.takeIf { it.isNotBlank() }?.let { LiveFlightTicker.gate(o, it) }
    val dep = data["departAtMs"]?.toLongOrNull(); val arr = data["arriveAtMs"]?.toLongOrNull()
    // a time the person set (scan, paste, plus or minus) is newer than the server saying once more what it said before
    val theirs = o.optLong("setAt") > 0 && data["phase"] != "landed" && data["cancelled"] != "1" && data["diverted"] != "1" &&
      FlightFacts.sameAsTold(dep, arr, o.optLong("toldDepart").takeIf { it > 0 } ?: o.optLong("schedDepartAtMs"), o.optLong("toldArrive").takeIf { it > 0 } ?: o.optLong("schedArriveAtMs"))
    if (!theirs) {
      o.remove("setAt"); o.remove("byWatch")
      dep?.let { o.put("departAtMs", it).put("toldDepart", it) }
      arr?.let { o.put("arriveAtMs", it).put("toldArrive", it) }
      o.put("departTime", data["departNew"]?.takeIf { it.isNotBlank() } ?: o.optString("departTime0"))
      o.put("arriveTime", data["arriveNew"]?.takeIf { it.isNotBlank() } ?: o.optString("arriveTime0"))
      o.put("homeArrive", data["homeArrive"]?.takeIf { it.isNotBlank() } ?: o.optString("homeArrive0"))
      data["delayMinutes"]?.toIntOrNull()?.let { o.put("delayMinutes", it) }
    }
    if (data["liveKnown"] == "1") o.put("liveKnown", true)
    data["phase"]?.let { o.put("phase", it) }
    // N367: what was heard, each with its moment (FlightFacts)
    when (data["phase"]) {
      "landed" -> LiveFlightTicker.down(o, at, data["landedAtMs"]?.toLongOrNull() ?: data["arriveAtMs"]?.toLongOrNull())
      "air" -> { if (o.optLong("leftAt") == 0L) o.put("leftAt", at); o.remove("landedAt") }
    }
    data["groundAtMs"]?.toLongOrNull()?.let { if (it > o.optLong("downAt")) o.put("downAt", it) }
    if (data["diverted"] == "1") {
      o.put("diverted", true)
      for (k in listOf("divertedTo", "divertedCity")) data[k]?.takeIf { it.isNotBlank() }?.let { o.put(k, it) }
    }
    data["baggage"]?.takeIf { it.isNotBlank() }?.let { o.put("baggage", it) }
    o.put("cancelled", data["cancelled"] == "1")
    data["arriveTerminal"]?.takeIf { it.isNotBlank() }?.let { o.put("arriveTerminal", it) }
    // N250: where the plane is, its height, speed and more. A plane nobody hears for a while keeps what it last said, with
    // its time, as on the iPhone
    data["plane"]?.takeIf { it.isNotBlank() }?.let { o.put("plane", it) }
    o.put("sentAt", at)
    o.put("pushedAt", System.currentTimeMillis())
  }

  /** the app has just written a new plan for the widgets, from what it heard itself: that goes onto the card, and what only a push has
   *  said stays in the plan */
  fun keepHeard(context: Context) {
    val o = LiveFlightTicker.followed(context) ?: return
    if (FlightWords(LiveFlightTicker.map(o), System.currentTimeMillis()).over) return
    try {
      val snap = JSONObject(context.getSharedPreferences("stayodds_widget_prefs", Context.MODE_PRIVATE).getString("stayodds_widget_snapshot_v1", null) ?: return)
      if (learn(o, snap)) { LiveFlightTicker.save(context, o); CheckinReminders.follow(context, o); LiveFlightTicker.tick(context) }
      intoWidgets(context, o, fromApp = true)
    } catch (_: Throwable) {}
  }

  /** the app's own news of the card's flight; true when there was some */
  private fun learn(o: JSONObject, snap: JSONObject): Boolean {
    val legs = snap.optJSONArray("legs")
    val all = listOfNotNull(snap.optJSONObject("flightBoard")) + (if (legs == null) emptyList() else (0 until legs.length()).mapNotNull { legs.optJSONObject(it) })
    var new = false
    val about = all.filter { isAbout(it, o) }
    // the newest times, gate and belt the app has: heard by itself, or set by the person, which needs no internet (S9, S10)
    val best = about.maxByOrNull { it.optLong("heardAt") }
    val heard = best?.optLong("heardAt") ?: 0L; val sent = o.optLong("sentAt")
    // also a time taken back in the app ("Use the flight data"), which leaves no news at all; the watch's own stands until the app has it
    val takenBack = o.optLong("setAt") > heard && !o.optBoolean("byWatch")
    // and a flight nobody has sent news of follows its times as they are typed in the trip
    val plain = sent == 0L && !o.has("pushedAt")
    if (best != null && (heard > sent || takenBack || plain) && times(o, about, best)) new = true
    for (x in about) {
      for (k in FACTS) if (x.optLong(k) > o.optLong(k) && (k != "landedAt" || o.optLong(k) == 0L)) { o.put(k, x.optLong(k)); new = true }
      if (x.optBoolean("diverted") && !o.optBoolean("diverted")) { o.put("diverted", true); new = true }
      for (k in listOf("divertedTo", "baggage")) x.optString(k).takeIf { it.isNotBlank() && it != "null" && o.optString(k).isBlank() }?.let { o.put(k, it); new = true }
      x.optJSONObject("plane")?.let { p ->
        val had = try { JSONObject(o.optString("plane")).optLong("at") } catch (_: Throwable) { 0L }
        if (p.optLong("at") > had) { o.put("plane", p.toString()); new = true }
      }
    }
    return new
  }

  /** the plan's times onto the card; true when something moved */
  private fun times(o: JSONObject, about: List<JSONObject>, best: JSONObject): Boolean {
    val was = o.toString()
    fun first(vararg keys: String) = (listOf(best) + about).firstNotNullOfOrNull { x -> keys.firstNotNullOfOrNull { k -> x.optString(k).takeIf { it.isNotBlank() && it != "null" } } }
    val dep = best.optLong("departEpochMs").takeIf { it > 0 } ?: best.optLong("departureEpochMs")
    val arr = if (best.optBoolean("arriveUnknown")) 0L else best.optLong("arriveEpochMs").takeIf { it > 0 } ?: best.optLong("arrivalEpochMs")
    for (k in listOf("departTime", "arriveTime", "homeArrive")) if (!o.has("${k}0")) o.put("${k}0", o.optString(k))
    val clock = Regex("\\d{2}:\\d{2}")
    if (dep > 0) o.put("departAtMs", dep)
    if (arr > dep) o.put("arriveAtMs", arr)
    first("departTime")?.let { c -> clock.find(c)?.let { o.put("departTime", it.value) } }
    first("arriveTime", "arriveLocal")?.let { c -> clock.find(c)?.let { o.put("arriveTime", it.value) } }
    first("arriveHome")?.let { c -> clock.find(c)?.let { new -> o.optString("homeArrive").takeIf { clock.containsMatchIn(it) }?.let { o.put("homeArrive", clock.replaceFirst(it, new.value)) } } }
    first("gate")?.let { LiveFlightTicker.gate(o, it) }
    first("arriveTerminal")?.let { o.put("arriveTerminal", it) }
    o.put("delayMinutes", best.optInt("delayMinutes"))
    o.put("cancelled", best.optBoolean("cancelled"))
    if (best.optBoolean("liveKnown")) o.put("liveKnown", true)
    val heard = best.optLong("heardAt")
    o.remove("byWatch")
    if (heard > 0) o.put("sentAt", heard).put("setAt", heard) else for (k in listOf("sentAt", "setAt", "toldDepart", "toldArrive")) o.remove(k)
    return o.toString() != was
  }

  /** "Running late?" on the Wear OS watch: the phone's card, widgets and reminders move with StayOdds closed and no internet. Before it
   *  leaves the whole flight moves, in the air only the landing, as on the watch (targets/wear ManualDelay.kt) */
  fun fromWatch(context: Context, json: String) {
    val m = JSONObject(json); val min = m.optInt("minutes"); val now = System.currentTimeMillis()
    val number = FlightFacts.bare(m.optString("flightCode")); val due = m.optLong("departureEpochMs")
    val o = LiveFlightTicker.followed(context)?.takeIf { FlightFacts.bare(it.optString("flightNumber").ifBlank { it.optString("flightCode") }) == number }
      ?: LiveSchedule.saved(context, number, "", due) ?: return
    val sDep = o.optLong("schedDepartAtMs").takeIf { it > 0 } ?: o.optLong("departAtMs"); val sArr = o.optLong("schedArriveAtMs").takeIf { it > 0 } ?: o.optLong("arriveAtMs")
    if (due > 0 && Math.abs(due - sDep) > 12 * 3_600_000L) return
    val at = m.optDouble("at", 0.0).let { if (it > 0) (it * 1000).toLong().coerceAtMost(now) else now }
    if (at < o.optLong("sentAt")) return
    val hand = o.optLong("setAt") > 0
    // it never makes a flight less late than the airline says
    if (!hand && (min == 0 || min <= o.optInt("delayMinutes"))) return
    val late = min * 60_000L
    val dep = if (now < o.optLong("departAtMs")) sDep + late else o.optLong("departAtMs")
    val arr = if (sArr > sDep) sArr + late else 0L
    for (k in listOf("departTime", "arriveTime", "homeArrive")) if (!o.has("${k}0")) o.put("${k}0", o.optString(k))
    fun move(k: String, by: Long) {
      val c = o.optString(k); val x = Regex("(\\d{2}):(\\d{2})").find(c) ?: return
      val t = Math.floorMod(x.groupValues[1].toInt() * 60 + x.groupValues[2].toInt() + (by / 60_000L).toInt(), 1440)
      o.put(k, c.replaceRange(x.range, String.format(java.util.Locale.UK, "%02d:%02d", t / 60, t % 60)))
    }
    move("departTime", dep - o.optLong("departAtMs")); o.put("departAtMs", dep)
    if (arr > 0) { for (k in listOf("arriveTime", "homeArrive")) move(k, arr - o.optLong("arriveAtMs")); o.put("arriveAtMs", arr) }
    o.put("delayMinutes", min).put("sentAt", at)
    // taken off again: whatever the airline says next counts
    if (min > 0) o.put("setAt", at).put("byWatch", true) else { o.remove("setAt"); o.remove("toldDepart"); o.remove("toldArrive"); o.remove("byWatch") }
    CheckinReminders.follow(context, o)
    // a flight whose card is not due yet: the widgets have it, and the card takes it from them when it starts
    if (LiveFlightTicker.followed(context)?.optString("flightDate") == o.optString("flightDate") && LiveFlightTicker.followed(context)?.optString("fromCode") == o.optString("fromCode")) { LiveFlightTicker.save(context, o); LiveFlightTicker.tick(context) }
    intoWidgets(context, o)
  }

  /** one of the plan's legs or boards, about the card's flight */
  private fun isAbout(x: JSONObject, card: JSONObject): Boolean {
    val dep = x.optLong("departEpochMs").takeIf { it > 0 } ?: x.optLong("departureEpochMs")
    val a = FlightFacts.bare(x.optString("flightCode")); val b = FlightFacts.bare(card.optString("flightNumber").ifBlank { card.optString("flightCode") })
    return x.optString("fromCode") == card.optString("fromCode") && x.optString("toCode") == card.optString("toCode") && listOf("departAtMs", "schedDepartAtMs").any { Math.abs(dep - card.optLong(it)) < 12 * 3_600_000L } && (a.isEmpty() || b.isEmpty() || a == b)
  }

  private val FACTS = listOf("leftAt", "landedAt", "downAt")
  /** the facts of the flight, newest first, into one of the plan's own entries */
  private fun facts(x: JSONObject, card: JSONObject, plane: JSONObject?) {
    for (k in FACTS) if (card.optLong(k) > 0 && (k == "landedAt" || card.optLong(k) > x.optLong(k))) x.put(k, card.optLong(k))
    if (card.optBoolean("diverted")) { x.put("diverted", true); for (k in listOf("divertedTo", "divertedCity")) card.optString(k).takeIf { it.isNotBlank() && it != "null" }?.let { x.put(k, it) } }
    if (plane != null && plane.optLong("at") > (x.optJSONObject("plane")?.optLong("at") ?: 0L)) x.put("plane", plane)
  }

  /**
   * N250 (Oliver 27 Dec 2026: "obviously we want these to update in the widgets and on the watch too"): the same facts into the
   * saved widget snapshot, so the Home Screen widgets and the Wear OS watch follow the flight with the app closed. Only this
   * flight's own entries, and only what the push says.
   */
  private fun intoWidgets(context: Context, card: JSONObject, fromApp: Boolean = false) {
    val prefs = context.getSharedPreferences("stayodds_widget_prefs", Context.MODE_PRIVATE)
    val snap = JSONObject(prefs.getString("stayodds_widget_snapshot_v1", null) ?: return)
    val from = card.optString("fromCode"); val to = card.optString("toCode"); val dep = card.optLong("departAtMs"); val arr = card.optLong("arriveAtMs")
    if (from.isEmpty() || to.isEmpty() || dep == 0L) return
    val plane = card.optString("plane").takeIf { it.isNotBlank() }?.let { JSONObject(it) }
    // the drawings of the way so far are for the app's own map, not the watch
    plane?.remove("trail"); plane?.remove("profile")
    var hit = false
    fun mine(x: JSONObject?) = x != null && isAbout(x, card)
    fun text(x: JSONObject, k: String, v: String?) { if (!v.isNullOrBlank() && v != "null") x.put(k, v) }
    fun leg(x: JSONObject?) {
      if (x == null || !mine(x)) return
      hit = true
      facts(x, card, plane)
      // the app's own times stand when they are as new as the card's
      if (fromApp && x.optLong("heardAt") >= card.optLong("sentAt")) { if (x.optString("baggage").isBlank()) text(x, "baggage", card.optString("baggage")); return }
      // the widgets make a board of it once the board's own flight is over
      for (k in listOf("gate", "gateWas", "baggage", "arriveTerminal")) text(x, k, card.optString(k))
      if (card.has("cancelled")) x.put("cancelled", card.optBoolean("cancelled"))
      if (card.optLong("sentAt") > 0) x.put("heardAt", card.optLong("sentAt"))
      x.put("departureEpochMs", dep); if (arr > dep) x.put("arrivalEpochMs", arr)
      if (card.has("delayMinutes")) x.put("delayMinutes", card.optInt("delayMinutes"))
      text(x, "departTime", card.optString("departTime"))
      // "17:00 +1d": the new clock where it lands, and home's clock by the same minutes, each with its day
      val land = card.optString("arriveTime").take(5); val was = x.optString("arriveLocal")
      val clock = Regex("^(≈?)(\\d{2}):(\\d{2})(?: ([+-]\\d+)d)?$")
      val a = clock.find(was); val b = Regex("^(\\d{2}):(\\d{2})$").find(land)
      if (a != null && b != null) {
        fun mins(h: String, m: String) = h.toInt() * 60 + m.toInt()
        // the short way round: 23:50 to 00:10 is 20 minutes later, not 23 hours 40 earlier
        val moved = ((mins(b.groupValues[1], b.groupValues[2]) - mins(a.groupValues[2], a.groupValues[3]) + 2160) % 1440) - 720
        fun shifted(k: String) {
          val c = clock.find(x.optString(k)) ?: return
          val t = mins(c.groupValues[2], c.groupValues[3]) + moved
          val day = (c.groupValues[4].toIntOrNull() ?: 0) + Math.floorDiv(t, 1440); val v = Math.floorMod(t, 1440)
          x.put(k, c.groupValues[1] + String.format(java.util.Locale.UK, "%02d:%02d", v / 60, v % 60) + (if (day == 0) "" else if (day > 0) " +${day}d" else " ${day}d"))
        }
        if (moved != 0) { shifted("arriveLocal"); shifted("arriveHome") }
      }
      if (card.optBoolean("liveKnown")) x.put("liveKnown", true)
    }
    fun board(b: JSONObject?) {
      if (b == null || !mine(b)) return
      hit = true
      facts(b, card, plane)
      if (fromApp && b.optLong("heardAt") >= card.optLong("sentAt")) { if (b.optString("baggage").let { it.isBlank() || it == "null" }) text(b, "baggage", card.optString("baggage")); return }
      for ((k, v) in listOf("departTime" to card.optString("departTime").take(5), "arriveTime" to card.optString("arriveTime").take(5))) {
        val had = b.optString(k)
        if (!Regex("\\d{2}:\\d{2}").matches(v) || v == had) continue
        val was = if (k == "departTime") "departWas" else "arriveWas"
        if (had.isNotBlank() && b.optString(was).let { it.isBlank() || it == "null" }) b.put(was, had)
        b.put(k, v)
      }
      if (card.optLong("sentAt") > 0) b.put("heardAt", card.optLong("sentAt"))
      b.put("departEpochMs", dep); if (arr > dep) b.put("arriveEpochMs", arr)
      if (card.has("delayMinutes")) b.put("delayMinutes", card.optInt("delayMinutes"))
      for (k in listOf("gate", "gateWas", "baggage", "arriveTerminal")) text(b, k, card.optString(k))
      if (card.has("cancelled")) b.put("cancelled", card.optBoolean("cancelled"))
      if (card.optBoolean("liveKnown")) b.put("liveKnown", true)
    }
    for (k in listOf("legs", "flights")) snap.optJSONArray(k)?.let { l -> for (i in 0 until l.length()) leg(l.optJSONObject(i)) }
    snap.optJSONObject("legsByTrip")?.let { m -> for (k in m.keys()) m.optJSONArray(k)?.let { l -> for (i in 0 until l.length()) leg(l.optJSONObject(i)) } }
    board(snap.optJSONObject("flightBoard"))
    snap.optJSONObject("flightBoardByTrip")?.let { m -> for (k in m.keys()) board(m.optJSONObject(k)) }
    if (!hit) return
    val json = snap.toString()
    prefs.edit().putString("stayodds_widget_snapshot_v1", json).apply()
    // the app's own plan is on its way to both already
    if (!fromApp) { WidgetRefresh.flights(context); WearSync.send(context, json) }
  }

  /** until: when it is no longer news, and leaves the screen by itself */
  fun alert(context: Context, title: String, body: String, until: Long? = null) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(NotificationChannel(ALERT_CHANNEL, "Flight changes", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "Delays, gates, new landing times and baggage belts for your flight."
      })
    }
    // the flight the message is about ("AM 8: new gate"), not whichever one the Flights page would pick (30 Dec 2026)
    val code = Regex("^([A-Z0-9]{2}) ?(\\d{1,4})\\b").find(title)
    val link = if (code == null) "stayodds://flights" else "stayodds://flights?carrier=${code.groupValues[1]}${code.groupValues[2]}"
    val open = Intent(Intent.ACTION_VIEW, Uri.parse(link)).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pending = PendingIntent.getActivity(context, 4211, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val n = NotificationCompat.Builder(context, ALERT_CHANNEL)
      .setSmallIcon(R.drawable.stayodds_stat_plane)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setAutoCancel(true)
      .setContentIntent(pending)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setTimeoutAfter(((until ?: 0L) - System.currentTimeMillis()).takeIf { it > 0 } ?: (3 * 3_600_000L))
      .build()
    try { manager.notify(4212, n) } catch (_: Throwable) {}
  }
}

class StayOddsFcmService : FirebaseMessagingService() {
  override fun onCreate() {
    FlightPush.ensure(this)
    super.onCreate()
  }

  override fun onMessageReceived(message: RemoteMessage) {
    FlightPush.apply(this, message.data, message.sentTime)
  }

  override fun onNewToken(token: String) {
    getSharedPreferences("stayodds_flight_push", Context.MODE_PRIVATE).edit().putString("token", token).apply()
  }
}
