@file:SuppressLint("MissingPermission")

package com.stayodds.widgetbridge

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.location.Location
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.Geofence
import com.google.android.gms.location.GeofencingEvent
import com.google.android.gms.location.GeofencingRequest
import com.google.android.gms.location.LocationServices
import org.json.JSONArray
import java.io.File

/**
 * "Best odds near you" alerts on Android: geofences around the closest high-scoring hotels, plus one large fence
 * around the user so the set is rebuilt after they travel. Everything stays on the phone.
 */
object NearbyGeofences {
  private const val PREFS = "stayodds_nearby"
  private const val CHANNEL_ID = "stayodds_nearby"
  private const val REFRESH_ID = "so_refresh"
  private const val PREFIX = "so_"
  private const val MAX_HOTELS = 60
  private const val HOTEL_RADIUS_M = 2500f
  private const val REFRESH_RADIUS_M = 25_000f

  data class CatalogHotel(val id: String, val name: String, val place: String, val score: Int, val lat: Double, val lng: Double)

  fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun isEnabled(context: Context) = prefs(context).getBoolean("enabled", false)

  fun minScore(context: Context) = prefs(context).getInt("min", 85).let { if (it > 0) it else 85 }

  fun hasBackground(context: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      return ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
    }
    return ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED
  }

  fun loadCatalog(context: Context): List<CatalogHotel> {
    return try {
      val arr = JSONArray(File(context.filesDir, "hotel-catalog.json").readText())
      val out = ArrayList<CatalogHotel>(arr.length())
      for (i in 0 until arr.length()) {
        val o = arr.getJSONObject(i)
        if (!o.has("a") || !o.has("o") || o.isNull("s")) continue
        val place = listOf(o.optString("l"), o.optString("c")).filter { it.isNotBlank() }.joinToString(", ")
        out.add(CatalogHotel(o.getString("id"), o.optString("n"), place, o.getInt("s"), o.getDouble("a"), o.getDouble("o")))
      }
      out
    } catch (_: Throwable) {
      emptyList()
    }
  }

  private fun pendingIntent(context: Context): PendingIntent {
    val intent = Intent(context, StayOddsGeofenceReceiver::class.java)
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    return PendingIntent.getBroadcast(context, 7420, intent, flags)
  }

  fun disable(context: Context) {
    prefs(context).edit().putBoolean("enabled", false).apply()
    try {
      LocationServices.getGeofencingClient(context).removeGeofences(pendingIntent(context))
    } catch (_: Throwable) {}
  }

  /** Rebuilds the geofences around [center] (or the last saved position). */
  fun refresh(context: Context, center: Location?) {
    if (!isEnabled(context) || !hasBackground(context)) return
    val here = center ?: lastSaved(context) ?: return
    val threshold = minScore(context)
    val hotels = loadCatalog(context)
      .filter { it.score >= threshold }
      .map { h ->
        val d = FloatArray(1)
        Location.distanceBetween(here.latitude, here.longitude, h.lat, h.lng, d)
        h to d[0]
      }
      .filter { it.second <= 60_000f }
      .sortedBy { it.second }
      .take(MAX_HOTELS)

    val fences = ArrayList<Geofence>()
    for ((h, _) in hotels) {
      fences.add(
        Geofence.Builder()
          .setRequestId(PREFIX + h.id)
          .setCircularRegion(h.lat, h.lng, HOTEL_RADIUS_M)
          .setExpirationDuration(Geofence.NEVER_EXPIRE)
          .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER)
          .build()
      )
    }
    fences.add(
      Geofence.Builder()
        .setRequestId(REFRESH_ID)
        .setCircularRegion(here.latitude, here.longitude, REFRESH_RADIUS_M)
        .setExpirationDuration(Geofence.NEVER_EXPIRE)
        .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_EXIT)
        .build()
    )
    val request = GeofencingRequest.Builder()
      .setInitialTrigger(0)
      .addGeofences(fences)
      .build()
    val client = LocationServices.getGeofencingClient(context)
    try {
      client.removeGeofences(pendingIntent(context)).addOnCompleteListener {
        try {
          client.addGeofences(request, pendingIntent(context))
        } catch (_: SecurityException) {}
      }
    } catch (_: SecurityException) {}
  }

  private fun lastSaved(context: Context): Location? {
    val p = context.getSharedPreferences("stayodds_widget_prefs", Context.MODE_PRIVATE)
    if (!p.contains("last_lat")) return null
    return Location("stayodds").apply {
      latitude = p.getFloat("last_lat", 0f).toDouble()
      longitude = p.getFloat("last_lng", 0f).toDouble()
    }
  }

  fun notifyNearby(context: Context, hotelId: String) {
    val hotel = loadCatalog(context).firstOrNull { it.id == hotelId } ?: return
    val p = prefs(context)
    val key = "sent_$hotelId"
    val now = System.currentTimeMillis()
    if (now - p.getLong(key, 0L) < 7L * 24 * 3600 * 1000) return
    p.edit().putLong(key, now).apply()

    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Top hotels nearby", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "A heads-up when you pass close to a high-scoring hotel."
        }
      )
    }
    val open = Intent(Intent.ACTION_VIEW, Uri.parse("stayodds://hotel/${Uri.encode(hotel.id)}")).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val pending = PendingIntent.getActivity(
      context,
      hotel.id.hashCode(),
      open,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    val body = "StayOdds score ${hotel.score}%" + (if (hotel.place.isNotBlank()) " · ${hotel.place}" else "") + ". Tap to see why."
    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.stayodds_stat_key)
      .setContentTitle("${hotel.name} is nearby")
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setColor(Color.parseColor("#E8501A"))
      .setAutoCancel(true)
      .setContentIntent(pending)
      .build()
    try {
      manager.notify(hotel.id.hashCode(), notification)
    } catch (_: SecurityException) {}
  }
}

class StayOddsGeofenceReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val event = GeofencingEvent.fromIntent(intent) ?: return
    if (event.hasError()) return
    val ids = event.triggeringGeofences?.map { it.requestId } ?: return
    if (event.geofenceTransition == Geofence.GEOFENCE_TRANSITION_EXIT && ids.contains("so_refresh")) {
      NearbyGeofences.refresh(context, event.triggeringLocation)
      return
    }
    if (event.geofenceTransition == Geofence.GEOFENCE_TRANSITION_ENTER) {
      ids.filter { it.startsWith("so_") && it != "so_refresh" }
        .take(2)
        .forEach { NearbyGeofences.notifyNearby(context, it.removePrefix("so_")) }
    }
  }
}

class StayOddsBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (NearbyGeofences.isEnabled(context)) NearbyGeofences.refresh(context, null)
    // N97: travel-day fences come back after a restart too
    try { TripFences.apply(context) } catch (_: Throwable) {}
    CheckinReminders.arm(context)
    // N257: a restart drops every notification and alarm: the flight's and the hotel's cards come back
    try { LiveFlightTicker.tick(context, restore = true); LiveSchedule.tick(context) {} } catch (_: Throwable) {}
  }
}
