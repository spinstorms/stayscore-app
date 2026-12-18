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
    val prefs = context.getSharedPreferences("stayodds_live_flight", Context.MODE_PRIVATE)
    val raw = prefs.getString("payload", null) ?: return
    val o = try { JSONObject(raw) } catch (_: Throwable) { return }
    data["departAtMs"]?.toLongOrNull()?.let { o.put("departAtMs", it) }
    data["arriveAtMs"]?.toLongOrNull()?.let { o.put("arriveAtMs", it) }
    data["gate"]?.takeIf { it.isNotBlank() }?.let { o.put("gate", it) }
    data["departNew"]?.takeIf { it.isNotBlank() }?.let { o.put("departTime", it) }
    data["arriveNew"]?.takeIf { it.isNotBlank() }?.let { o.put("arriveTime", it) }
    data["baggage"]?.takeIf { it.isNotBlank() }?.let { o.put("baggage", it) }
    data["delayMinutes"]?.toIntOrNull()?.let { o.put("delayMinutes", it) }
    if (data["cancelled"] == "1") o.put("cancelled", true)
    prefs.edit().putString("payload", o.toString()).apply()
    LiveFlightTicker.tick(context)
    val title = data["alertTitle"]
    if (!title.isNullOrBlank()) alert(context, title, data["alertBody"] ?: "")
  }

  private fun alert(context: Context, title: String, body: String) {
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(NotificationChannel(ALERT_CHANNEL, "Flight changes", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "Delays, gates, new landing times and baggage belts for your flight."
      })
    }
    val open = Intent(Intent.ACTION_VIEW, Uri.parse("stayodds://flights")).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pending = PendingIntent.getActivity(context, 4211, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val n = NotificationCompat.Builder(context, ALERT_CHANNEL)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(title)
      .setContentText(body)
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
