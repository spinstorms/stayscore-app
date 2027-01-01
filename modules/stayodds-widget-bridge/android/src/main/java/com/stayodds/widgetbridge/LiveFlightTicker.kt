package com.stayodds.widgetbridge

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONObject

/**
 * Keeps the live flight notification moving (N92, Oliver 10 Dec): a posted notification never changes by itself, so the
 * plane stayed where it was and "Departs" never became "Lands". This re-posts it every few minutes (inexact alarms, no
 * exact-alarm permission, so the phone may batch them) until two hours after landing. N258: on every Android version; before,
 * phones older than Android 16 kept no flight, so their delay and gate alerts were dropped.
 */
internal object LiveFlightTicker {
  private const val PREFS = "stayodds_live_flight"
  private const val KEY = "payload"
  private const val REQUEST = 4202
  const val ACTION_SWIPED = "com.stayodds.LIVE_FLIGHT_SWIPED"

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  private fun manager(context: Context) = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager

  fun save(context: Context, payload: Map<String, Any?>) {
    val o = JSONObject()
    for ((k, v) in payload) if (v != null) o.put(k, v)
    save(context, o)
  }
  fun save(context: Context, o: JSONObject) = prefs(context).edit().putString(KEY, o.toString()).apply()

  /** the flight whose card is showing, or null */
  fun current(context: Context): JSONObject? = followed(context)?.takeIf { !it.optBoolean("hidden") }
  /** the flight being followed, its card on show or not: the widgets and the watch keep its delay, gate and place in the air */
  fun followed(context: Context): JSONObject? = try { prefs(context).getString(KEY, null)?.let { JSONObject(it) } } catch (_: Throwable) { null }

  /** the card was swiped away: it stays away, and the flight is still followed */
  fun hide(context: Context) {
    val o = followed(context) ?: return
    stop(context)
    save(context, o.put("hidden", true))
  }
  fun map(o: JSONObject): Map<String, Any?> = o.keys().asSequence().associateWith { k -> o.opt(k).takeIf { it != JSONObject.NULL } }

  fun stop(context: Context) {
    prefs(context).edit().remove(KEY).apply()
    (context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager)?.cancel(alarm(context))
  }

  /** the card goes away and nothing brings it back */
  fun end(context: Context) {
    try { manager(context)?.cancel(LIVE_NOTIFICATION_ID) } catch (_: Throwable) {}
    stop(context)
  }

  /** a new gate, and the one it replaces, which the card says once more */
  fun gate(o: JSONObject, new: String) {
    val old = o.optString("gate").takeIf { it.isNotBlank() && it != "null" }
    if (old != null && old != new) o.put("gateWas", old)
    o.put("gate", new)
  }

  /** a flight's card, from the app or from LiveSchedule */
  fun start(context: Context, sent: Map<String, Any?>): Boolean {
    // the app doesn't know a gate changed while it was closed: the same flight keeps what the card had
    val had = followed(context)?.takeIf { it.optString("fromCode") == sent["fromCode"] && it.optString("toCode") == sent["toCode"] && Math.abs(it.optLong("departAtMs") - ((sent["departAtMs"] as? Number)?.toLong() ?: 0L)) < 12 * 3_600_000L }
    val payload = sent.toMutableMap()
    if (had != null) {
      val now = (sent["gate"] as? String)?.takeIf { it.isNotBlank() }
      val o = JSONObject().put("gate", had.optString("gate")).put("gateWas", had.optString("gateWas"))
      if (now != null) gate(o, now)
      // N352: said once, also when the app sends the card again (it forgot, and "Boarding soon" came twice)
      if (had.optBoolean("toldBoarding")) payload["toldBoarding"] = true
      o.optString("gateWas").takeIf { it.isNotBlank() && it != "null" }?.let { payload["gateWas"] = it }
    }
    val f = FlightWords(payload, System.currentTimeMillis())
    if (f.departMs == 0L || f.now > f.endMs) return false
    return try {
      manager(context)?.notify(LIVE_NOTIFICATION_ID, buildFlightNotification(context, payload, f.now)) ?: return false
      save(context, payload)
      LiveSchedule.started(context, payload)
      schedule(context, f)
      true
    } catch (_: Throwable) { false }
  }

  /** Next refresh: every 5 minutes in the air, every 15 before take-off, nothing once the flight is long over. */
  private fun schedule(context: Context, f: FlightWords) {
    val now = f.now
    if (now > f.endMs) return stop(context)
    var at = now + (if (f.phase == "air") 5 else 15) * 60_000L
    // never miss the moment it boards, takes off or lands
    for (t in listOfNotNull(f.departMs - 45 * 60_000L, f.departMs, f.arriveMs)) if (now < t && t < at) { at = t + 2_000; break }
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP.takeIf { f.phase == "before" && at >= f.departMs - 45 * 60_000L } ?: AlarmManager.RTC, at, alarm(context))
  }

  /** restore: after a restart the phone has dropped every notification, so its absence doesn't mean it was swiped away */
  fun tick(context: Context, restore: Boolean = false) {
    val o = current(context) ?: return
    val m = manager(context) ?: return
    if (!restore && m.activeNotifications.none { it.id == LIVE_NOTIFICATION_ID }) return hide(context)
    val f = FlightWords(map(o), System.currentTimeMillis())
    if (f.now > f.endMs) return end(context)
    // N259: "Boarding soon", once, as the iPhone's card says it
    if (f.phase == "boarding" && !f.cancelled && !f.demo && !o.optBoolean("toldBoarding")) {
      o.put("toldBoarding", true)
      save(context, o)
      FlightPush.alert(context, listOf(f.code.substringBefore(" · "), f.w("boarding", "Boarding soon")).joinToString(": "), f.text)
    }
    try { m.notify(LIVE_NOTIFICATION_ID, buildFlightNotification(context, map(o), f.now)) } catch (_: Throwable) { return }
    schedule(context, f)
  }

  private fun alarm(context: Context): PendingIntent =
    PendingIntent.getBroadcast(context, REQUEST, Intent(context, StayOddsLiveFlightReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

  fun swiped(context: Context): PendingIntent =
    PendingIntent.getBroadcast(context, REQUEST + 1, Intent(context, StayOddsLiveFlightReceiver::class.java).setAction(ACTION_SWIPED), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
}

class StayOddsLiveFlightReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == LiveFlightTicker.ACTION_SWIPED) return LiveFlightTicker.hide(context)
    if (intent.action == LiveSchedule.ACTION_SWIPED) return LiveSchedule.swipedStay(context, intent.getStringExtra("stage") ?: return)
    // the phone may stop the app as soon as this returns; the sign-up for live updates needs a few seconds more
    val hold = goAsync()
    try { LiveFlightTicker.tick(context) } catch (_: Throwable) {}
    LiveSchedule.tick(context) { try { hold.finish() } catch (_: Throwable) {} }
  }
}
