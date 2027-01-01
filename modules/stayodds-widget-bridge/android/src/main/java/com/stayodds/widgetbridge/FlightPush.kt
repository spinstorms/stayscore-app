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

  /** a data message from Supabase: merge it into the saved flight and re-post the notification */
  fun apply(context: Context, data: Map<String, String>) {
    // N258: the alert first. It used to need a flight card on show, which only Android 16 kept, so on every older phone (and
    // after a card was swiped away) delays, gates and cancellations never came through
    val title = data["alertTitle"]
    if (!title.isNullOrBlank()) alert(context, title, data["alertBody"] ?: "")
    // its card may have been swiped away: the widgets and the watch still follow it
    val o = LiveFlightTicker.followed(context) ?: return
    // the timetable's own times, to go back to when a delay is called off
    for (k in listOf("departTime", "arriveTime", "homeArrive")) if (!o.has("${k}0")) o.put("${k}0", o.optString(k))
    data["departAtMs"]?.toLongOrNull()?.let { o.put("departAtMs", it) }
    data["arriveAtMs"]?.toLongOrNull()?.let { o.put("arriveAtMs", it) }
    data["gate"]?.takeIf { it.isNotBlank() }?.let { LiveFlightTicker.gate(o, it) }
    o.put("departTime", data["departNew"]?.takeIf { it.isNotBlank() } ?: o.optString("departTime0"))
    o.put("arriveTime", data["arriveNew"]?.takeIf { it.isNotBlank() } ?: o.optString("arriveTime0"))
    o.put("homeArrive", data["homeArrive"]?.takeIf { it.isNotBlank() } ?: o.optString("homeArrive0"))
    if (data["liveKnown"] == "1") o.put("liveKnown", true)
    data["phase"]?.let { o.put("phase", it) }
    data["baggage"]?.takeIf { it.isNotBlank() }?.let { o.put("baggage", it) }
    data["delayMinutes"]?.toIntOrNull()?.let { o.put("delayMinutes", it) }
    o.put("cancelled", data["cancelled"] == "1")
    data["arriveTerminal"]?.takeIf { it.isNotBlank() }?.let { o.put("arriveTerminal", it) }
    // N250: where the plane is, its height, speed and more. A plane nobody hears for a while keeps what it last said, with
    // its time, as on the iPhone
    data["plane"]?.takeIf { it.isNotBlank() }?.let { o.put("plane", it) }
    o.put("pushedAt", System.currentTimeMillis())
    LiveFlightTicker.save(context, o)
    try { CheckinReminders.follow(context, o) } catch (_: Throwable) {}
    LiveFlightTicker.tick(context) // does nothing for a card that was swiped away
    try { intoWidgets(context, o) } catch (_: Throwable) {}
  }

  /**
   * N250 (Oliver 27 Dec 2026: "obviously we want these to update in the widgets and on the watch too"): the same facts into the
   * saved widget snapshot, so the Home Screen widgets and the Wear OS watch follow the flight with the app closed. Only this
   * flight's own entries, and only what the push says.
   */
  private fun intoWidgets(context: Context, card: JSONObject) {
    val prefs = context.getSharedPreferences("stayodds_widget_prefs", Context.MODE_PRIVATE)
    val snap = JSONObject(prefs.getString("stayodds_widget_snapshot_v1", null) ?: return)
    val from = card.optString("fromCode"); val to = card.optString("toCode"); val dep = card.optLong("departAtMs"); val arr = card.optLong("arriveAtMs")
    if (from.isEmpty() || to.isEmpty() || dep == 0L) return
    val plane = card.optString("plane").takeIf { it.isNotBlank() }?.let { JSONObject(it) }
    // the drawings of the way so far are for the app's own map, not the watch
    plane?.remove("trail"); plane?.remove("profile")
    var hit = false
    fun mine(x: JSONObject?, at: String) = x != null && x.optString("fromCode") == from && x.optString("toCode") == to && Math.abs(x.optLong(at) - dep) < 12 * 3_600_000L
    fun text(x: JSONObject, k: String, v: String?) { if (!v.isNullOrBlank() && v != "null") x.put(k, v) }
    fun leg(x: JSONObject?) {
      if (x == null || !mine(x, "departureEpochMs")) return
      hit = true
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
      if (plane != null) x.put("plane", plane)
      if (card.optBoolean("liveKnown")) x.put("liveKnown", true)
    }
    fun board(b: JSONObject?) {
      if (b == null || !mine(b, "departEpochMs")) return
      hit = true
      for ((k, v) in listOf("departTime" to card.optString("departTime").take(5), "arriveTime" to card.optString("arriveTime").take(5))) {
        val had = b.optString(k)
        if (!Regex("\\d{2}:\\d{2}").matches(v) || v == had) continue
        val was = if (k == "departTime") "departWas" else "arriveWas"
        if (had.isNotBlank() && b.optString(was).let { it.isBlank() || it == "null" }) b.put(was, had)
        b.put(k, v)
      }
      b.put("departEpochMs", dep); if (arr > dep) b.put("arriveEpochMs", arr)
      if (card.has("delayMinutes")) b.put("delayMinutes", card.optInt("delayMinutes"))
      for (k in listOf("gate", "baggage", "arriveTerminal")) text(b, k, card.optString(k))
      if (card.has("cancelled")) b.put("cancelled", card.optBoolean("cancelled"))
      if (card.optBoolean("liveKnown")) b.put("liveKnown", true)
      if (plane != null) b.put("plane", plane)
    }
    for (k in listOf("legs", "flights")) snap.optJSONArray(k)?.let { l -> for (i in 0 until l.length()) leg(l.optJSONObject(i)) }
    board(snap.optJSONObject("flightBoard"))
    snap.optJSONObject("flightBoardByTrip")?.let { m -> for (k in m.keys()) board(m.optJSONObject(k)) }
    if (!hit) return
    val json = snap.toString()
    prefs.edit().putString("stayodds_widget_snapshot_v1", json).apply()
    WidgetRefresh.flights(context)
    WearSync.send(context, json)
  }

  fun alert(context: Context, title: String, body: String) {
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
    FlightPush.apply(this, message.data)
  }

  override fun onNewToken(token: String) {
    getSharedPreferences("stayodds_flight_push", Context.MODE_PRIVATE).edit().putString("token", token).apply()
  }
}
