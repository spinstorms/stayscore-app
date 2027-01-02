@file:SuppressLint("MissingPermission")

package com.stayodds.widgetbridge

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import com.google.android.gms.location.Geofence
import com.google.android.gms.location.GeofencingEvent
import com.google.android.gms.location.GeofencingRequest
import com.google.android.gms.location.LocationServices
import org.json.JSONArray
import org.json.JSONObject

/**
 * N97 (Oliver 11 Dec): travel-day geofences that work with the app closed. Leaving the arrival airport moves the live
 * flight notification on and offers directions to the hotel; reaching the hotel ends it with a welcome. Its own
 * PendingIntent, so the nearby-hotel fences (which rebuild themselves) never remove these. Nothing leaves the phone.
 */
object TripFences {
  private const val PREFS = "stayodds_trip_fences"
  private const val CHANNEL_ID = "stayodds_trip"

  fun save(context: Context, json: String) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("fences", json).apply()
  }

  fun load(context: Context): JSONArray = try {
    JSONArray(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("fences", "[]") ?: "[]")
  } catch (_: Throwable) {
    JSONArray()
  }

  private fun pendingIntent(context: Context): PendingIntent {
    val intent = Intent(context, StayOddsTripFenceReceiver::class.java)
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    return PendingIntent.getBroadcast(context, 7421, intent, flags)
  }

  /** Watches the saved fences (needs "Allow all the time"). */
  fun apply(context: Context) {
    val client = LocationServices.getGeofencingClient(context)
    try { client.removeGeofences(pendingIntent(context)) } catch (_: Throwable) {}
    if (!NearbyGeofences.hasBackground(context)) return
    val arr = load(context)
    if (arr.length() == 0) return
    val fences = ArrayList<Geofence>()
    for (i in 0 until minOf(arr.length(), 4)) {
      val f = arr.optJSONObject(i) ?: continue
      val kind = f.optString("kind")
      fences.add(
        Geofence.Builder()
          .setRequestId("trip_" + f.optString("id"))
          .setCircularRegion(f.optDouble("lat"), f.optDouble("lng"), f.optDouble("radius", 3000.0).toFloat())
          .setExpirationDuration(36L * 3600 * 1000)
          .setTransitionTypes(if (kind == "leaveAirport") Geofence.GEOFENCE_TRANSITION_EXIT else Geofence.GEOFENCE_TRANSITION_ENTER)
          .build()
      )
    }
    if (fences.isEmpty()) return
    val request = GeofencingRequest.Builder().setInitialTrigger(0).addGeofences(fences).build()
    try { client.addGeofences(request, pendingIntent(context)) } catch (_: SecurityException) {}
  }

  fun handle(context: Context, id: String) {
    val arr = load(context)
    var f: JSONObject? = null
    for (i in 0 until arr.length()) if (arr.optJSONObject(i)?.optString("id") == id) f = arr.optJSONObject(i)
    val fence = f ?: return
    // N353: once for each arrival. Back from dinner said "Welcome" again; a fence lives under two days, so a later stay there is still welcomed
    val said = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val now = System.currentTimeMillis()
    if (now - said.getLong("said_$id", 0L) < 5L * 86_400_000L) return
    said.edit().putLong("said_$id", now).apply()
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Travel day", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "When you leave the airport and reach your hotel."
        }
      )
    }
    val url = fence.optString("url").ifBlank { "stayodds://trips" }
    val open = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
      if (url.startsWith("stayodds://")) setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pending = PendingIntent.getActivity(context, id.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val body = fence.optString("body")
    val n = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.stayodds_stat_key)
      .setContentTitle(fence.optString("title", "StayOdds"))
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setColor(Color.parseColor("#E8501A"))
      .setAutoCancel(true)
      .setContentIntent(pending)
      .build()
    try { manager.notify(("trip_" + id).hashCode(), n) } catch (_: SecurityException) {}
    // at the hotel the live flight notification is done; away from the airport it says where you are heading
    try {
      if (fence.optString("kind") == "arriveHotel") LiveFlightTicker.end(context)
      else LiveFlightTicker.current(context)?.let { LiveFlightTicker.save(context, it.put("leftAirport", true).also { o -> LiveFlightTicker.down(o, System.currentTimeMillis()) }); LiveFlightTicker.tick(context) }
      // the hotel's card takes over
      LiveSchedule.tick(context) {}
    } catch (_: Throwable) {}
  }
}

class StayOddsTripFenceReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val event = GeofencingEvent.fromIntent(intent) ?: return
    if (event.hasError()) return
    event.triggeringGeofences?.map { it.requestId }?.filter { it.startsWith("trip_") }?.forEach {
      TripFences.handle(context, it.removePrefix("trip_"))
    }
  }
}
