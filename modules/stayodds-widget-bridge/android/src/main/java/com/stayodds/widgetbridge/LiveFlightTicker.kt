package com.stayodds.widgetbridge

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import org.json.JSONObject

/**
 * Keeps the Android 16 live flight notification moving (N92, Oliver 10 Dec): a posted notification never changes by
 * itself, so the plane stayed where it was and "Departs" never became "Lands". This re-posts it every few minutes
 * (inexact alarms, no exact-alarm permission, so the phone may batch them) until two hours after landing.
 */
internal object LiveFlightTicker {
  private const val PREFS = "stayodds_live_flight"
  private const val KEY = "payload"
  private const val NOTIFICATION_ID = 4201
  private const val REQUEST = 4202

  fun save(context: Context, payload: Map<String, Any?>) {
    val o = JSONObject()
    for ((k, v) in payload) if (v != null) o.put(k, v)
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, o.toString()).apply()
  }

  fun stop(context: Context) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY).apply()
    (context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager)?.cancel(alarm(context))
  }

  /** Next refresh: every 5 minutes in the air, every 15 before take-off, nothing once the flight is long over. */
  fun schedule(context: Context, departMs: Long, arriveMs: Long) {
    val now = System.currentTimeMillis()
    if (now > arriveMs + 2 * 3600 * 1000L) return stop(context)
    val step = if (now in departMs..arriveMs) 5 * 60 * 1000L else 15 * 60 * 1000L
    var at = now + step
    // never miss the moment it takes off or lands
    if (now < departMs && departMs < at) at = departMs + 5_000
    else if (now < arriveMs && arriveMs < at) at = arriveMs + 5_000
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    alarms.setAndAllowWhileIdle(AlarmManager.RTC, at, alarm(context))
  }

  fun tick(context: Context) {
    if (Build.VERSION.SDK_INT < 36) return
    val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null) ?: return
    val o = try { JSONObject(raw) } catch (_: Throwable) { return }
    val payload = HashMap<String, Any?>()
    for (k in o.keys()) payload[k] = o.opt(k)
    val departMs = (payload["departAtMs"] as? Number)?.toLong() ?: return
    val arriveMs = (payload["arriveAtMs"] as? Number)?.toLong() ?: return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    // the person swiped it away or ended it in the app: stop refreshing
    if (manager.activeNotifications.none { it.id == NOTIFICATION_ID }) return stop(context)
    val open = Intent(Intent.ACTION_VIEW, Uri.parse((payload["deepLink"] as? String) ?: "stayodds://my-trips")).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pending = PendingIntent.getActivity(context, NOTIFICATION_ID, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    try {
      manager.notify(NOTIFICATION_ID, buildFlightProgressNotification(context, payload, departMs, arriveMs, pending))
    } catch (_: Throwable) {
      return
    }
    schedule(context, departMs, arriveMs)
  }

  private fun alarm(context: Context): PendingIntent =
    PendingIntent.getBroadcast(
      context,
      REQUEST,
      Intent(context, StayOddsLiveFlightReceiver::class.java),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
}

class StayOddsLiveFlightReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    LiveFlightTicker.tick(context)
  }
}
