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
 * exact-alarm permission, so the phone may batch them) until an hour after landing (FlightFacts.ends). N258: on every Android version; before,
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

  /** the card was swiped away: it stays away, and the flight is still followed. Android taking it away at its time says the same */
  fun hide(context: Context) {
    val o = followed(context) ?: return
    if (FlightWords(map(o), System.currentTimeMillis() + 5_000L).over) return clear(context, o)
    stop(context)
    save(context, o.put("hidden", true))
  }
  fun map(o: JSONObject): Map<String, Any?> = o.keys().asSequence().associateWith { k -> o.opt(k).takeIf { it != JSONObject.NULL } }

  fun stop(context: Context) {
    prefs(context).edit().remove(KEY).remove(CLEARED).apply()
    (context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager)?.let { it.cancel(alarm(context)); it.cancel(turnAlarm(context)) }
  }

  /** the card goes away and nothing brings it back */
  fun end(context: Context) {
    try { manager(context)?.cancel(LIVE_NOTIFICATION_ID) } catch (_: Throwable) {}
    stop(context)
  }

  private const val CLEARED = "cleared"
  /** its time is up: the card goes by the clock, with or without internet. It is remembered, as news may still come that it is flying */
  private fun clear(context: Context, o: JSONObject) {
    end(context)
    prefs(context).edit().putString(CLEARED, o.toString()).apply()
  }
  /** the last flight whose card went by the clock */
  fun cleared(context: Context): JSONObject? = try { prefs(context).getString(CLEARED, null)?.let { JSONObject(it) } } catch (_: Throwable) { null }

  /** a new gate, and the one it replaces, which the card says once more */
  fun gate(o: JSONObject, new: String) {
    val old = o.optString("gate").takeIf { it.isNotBlank() && it != "null" }
    if (old != null && old != new) o.put("gateWas", old)
    o.put("gate", new)
  }

  /** it is down: since when, and never later than now */
  fun down(o: JSONObject, now: Long, at: Long? = null) {
    if (now < o.optLong("departAtMs")) return
    val due = o.optLong("arriveAtMs").takeIf { it > o.optLong("departAtMs") }
    val had = o.optLong("landedAt").takeIf { it > 0 } ?: now
    o.put("landedAt", minOf(at ?: due ?: now, had, now))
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
      // what was heard while StayOdds was closed stays too: taken off, landed, the belt, where the plane is
      for (k in HEARD) if (payload[k] == null && had.has(k) && !had.isNull(k)) payload[k] = had.get(k)
      // and its new times, when the app has only the timetable
      val plain = (sent["departAtMs"] as? Number)?.toLong() == had.optLong("schedDepartAtMs") && sent["liveKnown"] != true
      if (plain && (had.has("pushedAt") || had.optLong("setAt") > 0)) for (k in TIMES) if (had.has(k) && !had.isNull(k)) payload[k] = had.get(k)
    }
    val f = FlightWords(payload, System.currentTimeMillis())
    if (f.departMs == 0L || f.over) return false
    return try {
      manager(context)?.notify(LIVE_NOTIFICATION_ID, buildFlightNotification(context, payload, f.now)) ?: return false
      save(context, payload)
      LiveSchedule.started(context, payload)
      schedule(context, f)
      true
    } catch (_: Throwable) { false }
  }

  private val HEARD = listOf("pushedAt", "sentAt", "setAt", "toldDepart", "toldArrive", "said", "inPlan", "byWatch", "liveKnown", "phase", "leftAt", "landedAt", "downAt", "plane", "baggage", "arriveTerminal", "cancelled", "diverted", "divertedTo", "divertedCity", "leftAirport")
  private val TIMES = listOf("departAtMs", "arriveAtMs", "departTime", "arriveTime", "homeArrive", "departTime0", "arriveTime0", "homeArrive0", "delayMinutes")

  /** Next refresh: whenever the time left needs writing again (TimeLeft) and at every change of stage; nothing once it is over. The
   *  phone holds the small ones while it sleeps; boarding, "Landed" and the end wake it, also in battery saver. The card's own timeout
   *  takes it away in any case. */
  /** The phone redraws on time only for an app with a widget on the Home Screen, and not in battery saver. Otherwise it allows about ten
   *  redraws an hour (seven in battery saver): the card then counts nothing, and keeps them for "Landed" and for going away. */
  fun steady(context: Context): Boolean = try {
    (context.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager)?.isPowerSaveMode != true &&
      android.appwidget.AppWidgetManager.getInstance(context).let { m -> m.getInstalledProvidersForPackage(context.packageName, null).any { m.getAppWidgetIds(it.provider).isNotEmpty() } }
  } catch (_: Throwable) { false }

  private fun schedule(context: Context, f: FlightWords) {
    val now = f.now
    if (f.over) return stop(context)
    var at = now + (f.left?.let { if (it < 24 * 3_600_000L && steady(context)) TimeLeft.again(it) else 30 * 60_000L } ?: (30 * 60_000L))
    val turn = f.facts.turns(now).firstOrNull()
    if (turn != null) at = minOf(at, TimeLeft.step(now, turn, 30 * 60_000L))
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    alarms.setAndAllowWhileIdle(AlarmManager.RTC, at, alarm(context))
    // its own alarm, so a phone that has been asleep for hours still says "Landed", and clears the card, at the right time
    if (turn != null) alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, turn + 1_000, turnAlarm(context)) else alarms.cancel(turnAlarm(context))
  }

  /** A card that isn't there is put back: a swipe is told by its own message (ACTION_SWIPED), so a missing one means the phone was
   *  restarted. A push that came before the phone had told us so used to end the card for good (1 Jan 2027). */
  fun tick(context: Context) {
    val o = current(context) ?: return
    val m = manager(context) ?: return
    val f = FlightWords(map(o), System.currentTimeMillis())
    if (f.over) { clear(context, o); WidgetRefresh.flights(context); return }
    // N259: "Boarding soon", once, as the iPhone's card says it
    if (f.stage == FlightStage.BOARDING && !f.cancelled && !f.demo && !o.optBoolean("toldBoarding")) {
      o.put("toldBoarding", true)
      save(context, o)
      FlightPush.alert(context, listOf(f.code.substringBefore(" · "), f.w("boarding", "Boarding soon")).joinToString(": "), f.boarding, until = f.departMs)
    }
    // the widgets change their words at the same moment as the card
    if (o.optString("said") != f.stage.name) { save(context, o.put("said", f.stage.name)); WidgetRefresh.flights(context) }
    try { m.notify(LIVE_NOTIFICATION_ID, buildFlightNotification(context, map(o), f.now)) } catch (_: Throwable) {}
    schedule(context, f)
  }

  private fun alarm(context: Context): PendingIntent =
    PendingIntent.getBroadcast(context, REQUEST, Intent(context, StayOddsLiveFlightReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

  private fun turnAlarm(context: Context): PendingIntent =
    PendingIntent.getBroadcast(context, REQUEST + 2, Intent(context, StayOddsLiveFlightReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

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

/** for the widgets: a flight has its notification, which keeps the time for them too */
fun flightCardOn(context: Context): Boolean = LiveFlightTicker.current(context) != null
