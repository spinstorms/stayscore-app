package com.stayodds.widgetbridge

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray

/**
 * Check-in reminders (3 days and 48 hours before each planned stay). The app sends the full list each time the
 * trip plan changes; we keep it, cancel the old alarms and set new inexact ones (no exact-alarm permission needed).
 */
object CheckinReminders {
  private const val PREFS = "stayodds_checkin_reminders"
  private const val KEY = "list"
  private const val CHANNEL_ID = "stayodds_checkin"

  fun schedule(context: Context, json: String): Int {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val old = try { JSONArray(prefs.getString(KEY, "[]") ?: "[]") } catch (_: Exception) { JSONArray() }
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return 0
    for (i in 0 until old.length()) {
      val id = old.optJSONObject(i)?.optString("id") ?: continue
      alarms.cancel(pending(context, id, null))
    }
    prefs.edit().putString(KEY, json).apply()
    val count = arm(context)
    // N352: the app may not know yet what a push said while it was closed, and its list would bring a cancelled flight's reminders back
    LiveFlightTicker.followed(context)?.takeIf { System.currentTimeMillis() - it.optLong("pushedAt") < 3 * 3_600_000L }?.let { try { follow(context, it) } catch (_: Throwable) {} }
    return count
  }

  /** Sets an alarm for every reminder still in the future (also used after the phone restarts). */
  fun arm(context: Context): Int {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val list = try { JSONArray(prefs.getString(KEY, "[]") ?: "[]") } catch (_: Exception) { return 0 }
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return 0
    val now = System.currentTimeMillis()
    var count = 0
    for (i in 0 until list.length()) {
      val o = list.optJSONObject(i) ?: continue
      val at = o.optDouble("fireAtMs", 0.0).toLong()
      val id = o.optString("id")
      if (at <= now || id.isEmpty()) continue
      // N260: a sleeping phone held plain alarms back until it was next picked up
      alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(context, id, o.toString()))
      count++
    }
    return count
  }

  /**
   * N352: a delay, a new landing time or a cancellation moves the flight's own reminders with the app closed. "Time to head to the
   * airport" used to come four hours before the timetable, also for a flight that was cancelled or half a day late (1 Jan 2027).
   */
  fun follow(context: Context, card: org.json.JSONObject) {
    val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val list = try { JSONArray(prefs.getString(KEY, "[]") ?: "[]") } catch (_: Exception) { return }
    val dep = card.optLong("departAtMs"); val arr = card.optLong("arriveAtMs"); val now = System.currentTimeMillis()
    if (dep == 0L) return
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val keep = JSONArray(); var changed = false
    for (i in 0 until list.length()) {
      val o = list.optJSONObject(i) ?: continue
      val f = o.optJSONObject("flight"); val was = o.optDouble("fireAtMs", 0.0).toLong()
      // another flight, a hotel's reminder, or one that has already been shown
      if (f == null || was <= now || f.optString("from") != card.optString("fromCode") || f.optString("to") != card.optString("toCode") || Math.abs(f.optLong("dep") - dep) > 20 * 3_600_000L) { keep.put(o); continue }
      if (card.optBoolean("cancelled")) { alarms.cancel(pending(context, o.optString("id"), null)); changed = true; continue }
      val land = f.optInt("land") == 1
      val from = if (land) arr else dep
      keep.put(o)
      if (from == 0L) continue
      // "dep" stays the timetable's, which finds it again; this is when it really goes
      if (!land && f.optLong("goes", f.optLong("dep")) != dep) { f.put("goes", dep); changed = true }
      val at = maxOf(from + f.optLong("off"), now + 5_000L)
      // the times it says, as well as when it comes
      fun say(key: String, new: String) {
        val old = f.optString(key); val v = new.take(5)
        if (old.isBlank() || old == v || !Regex("\\d{2}:\\d{2}").matches(v)) return
        for (k in listOf("title", "body")) o.put(k, o.optString(k).replace(old, v))
        f.put(key, v); changed = true
      }
      say("clock", card.optString(if (land) "arriveTime" else "departTime"))
      if (land) say("home", card.optString("homeArrive"))
      if (Math.abs(at - was) >= 60_000L) { o.put("fireAtMs", at); changed = true }
    }
    if (!changed) return
    prefs.edit().putString(KEY, keep.toString()).apply()
    arm(context)
  }

  private fun pending(context: Context, id: String, payload: String?): PendingIntent {
    val intent = Intent(context, StayOddsCheckinReceiver::class.java).apply {
      action = "com.stayodds.CHECKIN_REMINDER"
      data = Uri.parse("stayodds-reminder://$id")
      if (payload != null) putExtra("payload", payload)
    }
    return PendingIntent.getBroadcast(
      context,
      id.hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  fun show(context: Context, payload: String) {
    val o = try { org.json.JSONObject(payload) } catch (_: Exception) { return }
    if (Build.VERSION.SDK_INT >= 33 &&
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Check-in reminders", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "3 days and 48 hours before each hotel in your trip plan."
        }
      )
    }
    val id = o.optString("id")
    val open = Intent(Intent.ACTION_VIEW, Uri.parse(o.optString("url", "stayodds://trips"))).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val tap = PendingIntent.getActivity(context, id.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val body = o.optString("body")
    val n = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.stayodds_stat_key)
      .setContentTitle(o.optString("title"))
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setColor(Color.parseColor("#E8501A"))
      .setAutoCancel(true)
      .setContentIntent(tap)
      // "Time to head to the airport" is no use once the flight has gone
      .apply { o.optJSONObject("flight")?.let { f -> setTimeoutAfter(if (f.optInt("land") == 1) 3 * 3_600_000L else maxOf(f.optLong("goes", f.optLong("dep")) - System.currentTimeMillis(), 15 * 60_000L)) } }
      .build()
    try {
      manager.notify(id.hashCode(), n)
    } catch (_: SecurityException) {}
  }
}

class StayOddsCheckinReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val payload = intent.getStringExtra("payload") ?: return
    CheckinReminders.show(context, payload)
  }
}
