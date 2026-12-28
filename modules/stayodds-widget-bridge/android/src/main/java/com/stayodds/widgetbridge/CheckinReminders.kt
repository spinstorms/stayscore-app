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
    return arm(context)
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
