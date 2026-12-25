@file:SuppressLint("MissingPermission", "NewApi")

package com.stayodds.widgetbridge

import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import android.Manifest
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Handler
import android.os.Looper
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import com.google.android.play.core.review.ReviewManagerFactory
import expo.modules.kotlin.Promise
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONArray
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val LIVE_CHANNEL_ID = "stayodds_live_trip"
private const val LIVE_NOTIFICATION_ID = 4201

class StayOddsWidgetBridgeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StayOddsWidgetBridge")

    // N66: the Android widgets carry each hotel's own logo (drawable logo_h_<id>)
    Function("hotelLogosV1") { true }
    // the last "We're delayed" from the Wear OS watch (JSON), cleared once read; lib/flightStatus takeWatchDelay
    Function("takeWatchDelay") { -> appContext.reactContext?.let { WearDelayListener.take(it) } }
    AsyncFunction("syncSnapshot") { json: String, _appGroup: String ->
      val context = appContext.reactContext ?: return@AsyncFunction
      val prefs = context.getSharedPreferences("stayodds_widget_prefs", Context.MODE_PRIVATE)
      prefs.edit().putString("stayodds_widget_snapshot_v1", json).apply()
      // StayOdds for Wear OS: the same snapshot goes to the watch app (targets/wear) through the Data Layer. An asset, as
      // a snapshot can pass a data item's 100 KB limit. Nothing happens when no watch is paired.
      WearSync.send(context, json)

      val appWidgetManager = AppWidgetManager.getInstance(context)
      val providers = listOf(
        "com.stayodds.app.widgets.TripCountdownWidgetProvider",
        "com.stayodds.app.widgets.PinnedHotelWidgetProvider",
        "com.stayodds.app.widgets.ShortlistWatchlistWidgetProvider",
        "com.stayodds.app.widgets.LatestFilmedWidgetProvider",
        "com.stayodds.app.widgets.NearMeWidgetProvider",
        "com.stayodds.app.widgets.DriveHotelWidgetProvider",
        // 1.3.5 Flight board widget
        "com.stayodds.app.widgets.FlightBoardWidgetProvider",
        "com.stayodds.app.widgets.TripWeatherWidgetProvider",
        // 1.4.2 every feature has a widget on Android too
        "com.stayodds.app.widgets.TopPickWidgetProvider",
        "com.stayodds.app.widgets.NextLegWidgetProvider",
        "com.stayodds.app.widgets.HeadToHeadWidgetProvider",
        "com.stayodds.app.widgets.CompareMapWidgetProvider",
        "com.stayodds.app.widgets.PassportWidgetProvider",
        "com.stayodds.app.widgets.WindowSeatWidgetProvider",
        "com.stayodds.app.widgets.PriceWatchWidgetProvider",
        "com.stayodds.app.widgets.PackingWidgetProvider",
        // N152 My Widget
        "com.stayodds.app.widgets.MyWidgetProvider"
      )
      for (className in providers) {
        try {
          val component = ComponentName(context.packageName, className)
          val ids = appWidgetManager.getAppWidgetIds(component)
          if (ids.isNotEmpty()) {
            val intent = Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).apply {
              this.component = component
              putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
            }
            context.sendBroadcast(intent)
          }
        } catch (_: Throwable) {
          // Ignore if provider is not registered in this build
        }
      }
    }


    // ---- best odds near you ----

    // N173: read the text in a photo of the plane's flight timer, on the phone (ML Kit, bundled; nothing uploaded)
    AsyncFunction("recognizeText") { uri: String, promise: Promise ->
      val ctx = appContext.reactContext
      if (ctx == null) { promise.resolve(""); return@AsyncFunction }
      try {
        val image = InputImage.fromFilePath(ctx, android.net.Uri.parse(uri))
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(image)
          .addOnSuccessListener { promise.resolve(it.text) }
          .addOnFailureListener { promise.resolve("") }
      } catch (_: Throwable) {
        promise.resolve("")
      }
    }

    // N169: Google push for flight updates on plane messaging Wi-Fi
    Function("setFirebaseConfig") { appId: String, apiKey: String, projectId: String, senderId: String ->
      appContext.reactContext?.let { FlightPush.saveConfig(it, appId, apiKey, projectId, senderId) }
      Unit
    }
    AsyncFunction("fcmToken") { promise: Promise ->
      val ctx = appContext.reactContext
      if (ctx == null) promise.resolve(null) else FlightPush.token(ctx) { promise.resolve(it) }
    }

    // N139: Pixel Fold tent mode, the flight board on the outer screen while the phone is open
    AsyncFunction("rearDisplayStatus") { promise: Promise -> RearDisplay.status { promise.resolve(it) } }
    AsyncFunction("startRearDisplay") { promise: Promise -> RearDisplay.start(appContext.currentActivity) { promise.resolve(it) } }
    Function("stopRearDisplay") { RearDisplay.stop() }

    AsyncFunction("nearbyStatus") { ->
      val context = appContext.reactContext ?: return@AsyncFunction null
      mapOf(
        "status" to locationStatus(context),
        "alerts" to NearbyGeofences.isEnabled(context),
        "minScore" to NearbyGeofences.minScore(context),
        "background" to NearbyGeofences.hasBackground(context),
        "alertsSupported" to true
      )
    }

    AsyncFunction("requestLocationPermission") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) { promise.resolve("denied"); return@AsyncFunction }
      if (locationStatus(context) == "whenInUse") { promise.resolve("whenInUse"); return@AsyncFunction }
      val activity = appContext.currentActivity
      if (activity == null) { promise.resolve(locationStatus(context)); return@AsyncFunction }
      ActivityCompat.requestPermissions(
        activity,
        arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION),
        7311
      )
      // wait for the system dialog to be answered (up to 30 seconds)
      val handler = Handler(Looper.getMainLooper())
      var waited = 0
      val check = object : Runnable {
        override fun run() {
          val status = locationStatus(context)
          if (status == "whenInUse" || waited >= 30000) {
            promise.resolve(if (status == "whenInUse") status else "denied")
          } else {
            waited += 500
            handler.postDelayed(this, 500)
          }
        }
      }
      handler.postDelayed(check, 800)
    }

    AsyncFunction("getCurrentLocation") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null || locationStatus(context) != "whenInUse") { promise.resolve(null); return@AsyncFunction }
      val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
      if (lm == null) { promise.resolve(null); return@AsyncFunction }
      var best: Location? = null
      try {
        for (provider in lm.getProviders(true)) {
          val loc = lm.getLastKnownLocation(provider) ?: continue
          if (best == null || loc.time > best!!.time) best = loc
        }
      } catch (_: SecurityException) {}
      val fresh = best != null && System.currentTimeMillis() - best!!.time < 15 * 60 * 1000L
      if (fresh || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
        promise.resolve(best?.let { saveLocation(context, it); mapOf("lat" to it.latitude, "lng" to it.longitude) })
        return@AsyncFunction
      }
      val provider = when {
        lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
        lm.isProviderEnabled(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
        else -> null
      }
      if (provider == null) {
        promise.resolve(best?.let { mapOf("lat" to it.latitude, "lng" to it.longitude) })
        return@AsyncFunction
      }
      var done = false
      val handler = Handler(Looper.getMainLooper())
      handler.postDelayed({
        if (!done) {
          done = true
          promise.resolve(best?.let { mapOf("lat" to it.latitude, "lng" to it.longitude) })
        }
      }, 12000)
      try {
        lm.getCurrentLocation(provider, null, ContextCompat.getMainExecutor(context)) { loc ->
          if (!done) {
            done = true
            val use = loc ?: best
            promise.resolve(use?.let { saveLocation(context, it); mapOf("lat" to it.latitude, "lng" to it.longitude) })
          }
        }
      } catch (_: SecurityException) {
        if (!done) { done = true; promise.resolve(null) }
      }
    }

    // N97: travel-day fences, saved as JSON and watched with the app closed ("Allow all the time")
    AsyncFunction("setTripFences") { fences: List<Map<String, Any?>> ->
      val context = appContext.reactContext ?: return@AsyncFunction
      val arr = org.json.JSONArray()
      for (f in fences) arr.put(org.json.JSONObject(f.filterValues { it != null }))
      TripFences.save(context, arr.toString())
      TripFences.apply(context)
    }

    AsyncFunction("requestAlwaysLocation") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) { promise.resolve("denied"); return@AsyncFunction }
      if (NearbyGeofences.hasBackground(context)) { TripFences.apply(context); promise.resolve("always"); return@AsyncFunction }
      val activity = appContext.currentActivity
      if (activity == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || locationStatus(context) != "whenInUse") {
        promise.resolve(locationStatus(context)); return@AsyncFunction
      }
      ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), 7314)
      val handler = Handler(Looper.getMainLooper())
      var waited = 0
      val check = object : Runnable {
        override fun run() {
          if (NearbyGeofences.hasBackground(context)) { TripFences.apply(context); promise.resolve("always") }
          else if (waited >= 30000) promise.resolve(locationStatus(context))
          else { waited += 500; handler.postDelayed(this, 500) }
        }
      }
      handler.postDelayed(check, 800)
    }

    AsyncFunction("setNearbyAlerts") { enabled: Boolean, minScore: Int, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) { promise.resolve("denied"); return@AsyncFunction }
      if (!enabled) {
        NearbyGeofences.disable(context)
        promise.resolve(locationStatus(context))
        return@AsyncFunction
      }
      val editor = NearbyGeofences.prefs(context).edit().putBoolean("enabled", true)
      if (minScore > 0) editor.putInt("min", minScore)
      editor.apply()
      val activity = appContext.currentActivity
      if (activity != null && Build.VERSION.SDK_INT >= 33 &&
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
      ) {
        ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 7312)
      }
      if (NearbyGeofences.hasBackground(context)) {
        NearbyGeofences.refresh(context, null)
        promise.resolve("always")
        return@AsyncFunction
      }
      if (locationStatus(context) != "whenInUse" || activity == null) {
        promise.resolve(locationStatus(context))
        return@AsyncFunction
      }
      // Android asks for "Allow all the time" separately, after the notification prompt has been answered
      val handler = Handler(Looper.getMainLooper())
      handler.postDelayed({
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          ActivityCompat.requestPermissions(activity, arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), 7313)
        }
        var waited = 0
        val check = object : Runnable {
          override fun run() {
            if (NearbyGeofences.hasBackground(context)) {
              NearbyGeofences.refresh(context, null)
              promise.resolve("always")
            } else if (waited >= 60000) {
              promise.resolve("whenInUse")
            } else {
              waited += 1000
              handler.postDelayed(this, 1000)
            }
          }
        }
        handler.postDelayed(check, 1000)
      }, if (Build.VERSION.SDK_INT >= 33) 2500L else 300L)
    }

    AsyncFunction("scheduleReminders") { json: String ->
      val context = appContext.reactContext ?: return@AsyncFunction 0
      CheckinReminders.schedule(context, json)
    }

    // N98: price alerts checked in the background about every 12 hours while the app is closed
    Function("setPriceWatches") { json: String ->
      val context = appContext.reactContext ?: return@Function false
      PriceCheck.setWatches(context, json)
      true
    }
    Function("priceWatchLows") { ->
      val context = appContext.reactContext ?: return@Function "{}"
      PriceCheck.lowsJson(context)
    }

    AsyncFunction("notifyNow") { title: String, body: String, url: String ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      PriceAlerts.notifyNow(context, title, body, url)
    }

    AsyncFunction("refreshNearbyAlerts") { ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      NearbyGeofences.refresh(context, null)
      true
    }

    // on-device Gemini Nano (N69): free, private, only on phones with AICore (Pixel 9/10, Galaxy S26 and others)
    AsyncFunction("aiStatus") { promise: Promise ->
      StayOddsOnDeviceAI.status { promise.resolve(it) }
    }

    AsyncFunction("aiGenerate") { instructions: String, prompt: String, maxTokens: Int, temperature: Double, promise: Promise ->
      StayOddsOnDeviceAI.generate(instructions, prompt, maxTokens, temperature) { text, err ->
        if (text != null) promise.resolve(text) else promise.reject("ERR_AI", err ?: "failed", null)
      }
    }

    AsyncFunction("requestReview") { ->
      val activity = appContext.currentActivity ?: return@AsyncFunction false
      val manager = ReviewManagerFactory.create(activity)
      manager.requestReviewFlow().addOnCompleteListener { task ->
        if (task.isSuccessful) {
          manager.launchReviewFlow(activity, task.result)
        }
      }
      true
    }

    // ---- sync space (kept in app storage, which Android backs up to the user's Google account) ----

    AsyncFunction("getSyncKey") { ->
      val context = appContext.reactContext ?: return@AsyncFunction null
      context.getSharedPreferences("stayodds_sync", Context.MODE_PRIVATE).getString("space", null)
    }

    AsyncFunction("setSyncKey") { value: String ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      context.getSharedPreferences("stayodds_sync", Context.MODE_PRIVATE).edit().putString("space", value).apply()
      true
    }

    // ---- widget artwork and hotel list (used by the Near Me widget) ----

    AsyncFunction("saveHotelCatalog") { json: String, _appGroup: String ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      try {
        File(context.filesDir, "hotel-catalog.json").writeText(json)
        true
      } catch (_: Throwable) {
        false
      }
    }

    // 1.3.0+: cacheWidgetImages also takes file:// photos from the app's own bundle
    Function("cachesLocalImages") { true }

    AsyncFunction("cacheWidgetImages") { jobsJson: String, _appGroup: String ->
      val context = appContext.reactContext ?: return@AsyncFunction 0
      val dir = File(context.filesDir, "widget-images").apply { mkdirs() }
      var saved = 0
      try {
        val jobs = JSONArray(jobsJson)
        for (i in 0 until minOf(jobs.length(), 40)) {
          val job = jobs.getJSONObject(i)
          val key = job.optString("key").filter { it.isLetterOrDigit() || it == '_' || it == '-' }
          val url = job.optString("url")
          if (key.isEmpty() || !(url.startsWith("https://") || url.startsWith("file://"))) continue
          val file = File(dir, "$key.jpg")
          if (file.exists() && System.currentTimeMillis() - file.lastModified() < 14L * 24 * 3600 * 1000) continue
          if (url.startsWith("file://")) {
            // a photo bundled in the app (1.3.0+): copied straight across, no download
            try {
              val src = File(android.net.Uri.parse(url).path ?: "")
              val bytes = src.readBytes()
              if (bytes.size in 1..3_000_000) {
                file.writeBytes(bytes)
                saved++
              }
            } catch (_: Throwable) {}
            continue
          }
          try {
            val conn = URL(url).openConnection() as HttpURLConnection
            conn.connectTimeout = 8000
            conn.readTimeout = 12000
            conn.inputStream.use { input ->
              val bytes = input.readBytes()
              if (bytes.size in 1..3_000_000) {
                file.writeBytes(bytes)
                saved++
              }
            }
            conn.disconnect()
          } catch (_: Throwable) {}
        }
      } catch (_: Throwable) {}
      saved
    }

    /**
     * Reads Android 12+ Material You (Monet) dynamic wallpaper colors so StayOdds can softly
     * harmonize card surfaces & borders with the user's Pixel / Galaxy theme.
     */
    AsyncFunction("getMaterialYouPalette") { ->
      val context = appContext.reactContext ?: return@AsyncFunction null
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return@AsyncFunction null
      fun hex(resId: Int): String = String.format("#%06X", 0xFFFFFF and context.getColor(resId))
      mapOf(
        "accent" to hex(android.R.color.system_accent1_600),
        "accentSoft" to hex(android.R.color.system_accent1_100),
        "surfaceLight" to hex(android.R.color.system_neutral1_50),
        "surfaceDark" to hex(android.R.color.system_neutral1_900),
        "accentDark" to hex(android.R.color.system_accent1_200)
      )
    }

    /**
     * Ongoing trip notification (Android's answer to a Live Activity): a live countdown to the next
     * check-in the user planned, with a tap back to Trips. Shows only what the user entered.
     */
    AsyncFunction("startLiveFlightNotification") { payload: Map<String, Any?> ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        ?: return@AsyncFunction false

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val channel = NotificationChannel(
          LIVE_CHANNEL_ID,
          "Trip countdown",
          NotificationManager.IMPORTANCE_LOW
        ).apply {
          description = "A countdown to your next StayOdds check-in."
        }
        manager.createNotificationChannel(channel)
      }

      val title = (payload["title"] as? String) ?: "StayOdds trip"
      val subtitle = (payload["subtitle"] as? String) ?: ""
      val hasStarlink = (payload["hasStarlink"] as? Boolean) ?: false
      val targetMs = (payload["targetTimestampMs"] as? Number)?.toLong()
      val deepLink = (payload["deepLink"] as? String) ?: "stayodds://my-trips"

      val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse(deepLink)).apply {
        setPackage(context.packageName)
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      }
      val pending = PendingIntent.getActivity(
        context,
        LIVE_NOTIFICATION_ID,
        openIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )

      val builder = NotificationCompat.Builder(context, LIVE_CHANNEL_ID)
        .setSmallIcon(context.applicationInfo.icon)
        .setContentTitle(title)
        .setContentText(subtitle)
        .setSubText(if (hasStarlink) "Starlink Wi-Fi airline" else "StayOdds trip")
        .setColor(Color.parseColor("#E8501A"))
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setContentIntent(pending)
        .setCategory(NotificationCompat.CATEGORY_REMINDER)
        // with StayOdds on the watch, the watch shows its own Ongoing Activity for the flight instead of this copy
        // (Wear quality, 1.4.9 rejected 21 Dec; targets/wear FlightOngoing.kt excludes this tag)
        .extend(NotificationCompat.WearableExtender().setBridgeTag("stayodds_flight"))
      val leftMs = (targetMs ?: 0L) - System.currentTimeMillis()
      if (targetMs != null && leftMs >= 24 * 3600 * 1000L) {
        // a day or more out: "in 2 days" (a ticking clock read "49:12:03"), matching the iPhone (Oliver 14 Dec)
        val d = (leftMs / (24 * 3600 * 1000L)).toInt()
        builder.setShowWhen(false).setSubText((if (hasStarlink) "Starlink Wi-Fi airline" else "StayOdds trip") + " · " + (if (d == 1) "in 1 day" else "in $d days"))
          .setTimeoutAfter(leftMs + 6 * 3600 * 1000L)
      } else if (targetMs != null && targetMs > System.currentTimeMillis()) {
        builder.setWhen(targetMs).setShowWhen(true).setUsesChronometer(true)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) builder.setChronometerCountDown(true)
        builder.setTimeoutAfter(targetMs - System.currentTimeMillis() + 6 * 3600 * 1000L)
      }

      // N12: Android 16+ shows a flight as a progress bar with the plane travelling along it (LHR ⟶ BKK), the
      // destination hotel photo and a promoted "live update" chip. Older Android keeps the countdown above.
      val departMs = (payload["departAtMs"] as? Number)?.toLong()
      val arriveMs = (payload["arriveAtMs"] as? Number)?.toLong()
      if (Build.VERSION.SDK_INT >= 36 && departMs != null && arriveMs != null && arriveMs > departMs) {
        try {
          manager.notify(LIVE_NOTIFICATION_ID, buildFlightProgressNotification(context, payload, departMs, arriveMs, pending))
          // N92: post it again every few minutes so the plane moves and Departs → Lands → Welcome follow the flight
          LiveFlightTicker.save(context, payload + mapOf("deepLink" to deepLink))
          LiveFlightTicker.schedule(context, departMs, arriveMs)
          return@AsyncFunction true
        } catch (_: Throwable) {
          // fall back to the plain countdown
        }
      }
      LiveFlightTicker.stop(context)
      manager.notify(LIVE_NOTIFICATION_ID, builder.build())
      true
    }

    AsyncFunction("endLiveFlightNotification") { ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        ?: return@AsyncFunction false
      manager.cancel(LIVE_NOTIFICATION_ID)
      LiveFlightTicker.stop(context)
      true
    }
  }
}

private fun locationStatus(context: Context): String {
  val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION)
  val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION)
  return if (coarse == PackageManager.PERMISSION_GRANTED || fine == PackageManager.PERMISSION_GRANTED) "whenInUse" else "notDetermined"
}

/** Keeps the last position for the Near Me widget. */
private fun saveLocation(context: Context, loc: Location) {
  context.getSharedPreferences("stayodds_widget_prefs", Context.MODE_PRIVATE).edit()
    .putFloat("last_lat", loc.latitude.toFloat())
    .putFloat("last_lng", loc.longitude.toFloat())
    .putLong("last_loc_at", System.currentTimeMillis())
    .apply()
}

/** Android 16 (API 36) ProgressStyle flight notification, laid out like the iPhone Lock Screen card (N92, Oliver 10 Dec):
 *  before take-off "Departs 07:25" with terminal, gate and seat; in the air the route with the plane moving along the bar
 *  and "Lands 10:40"; after landing "Welcome to Reykjavik". The airport codes sit at each end of the bar, the airline
 *  logo is the large icon, and LiveFlightTicker posts it again every few minutes so the plane and the words move on. */
@androidx.annotation.RequiresApi(36)
internal fun buildFlightProgressNotification(
  context: Context,
  payload: Map<String, Any?>,
  departMs: Long,
  arriveMs: Long,
  pending: PendingIntent
): android.app.Notification {
  val now = System.currentTimeMillis()
  val total = 1000
  val progress = (((now - departMs).toDouble() / (arriveMs - departMs).toDouble()) * total).toInt().coerceIn(0, total)
  // the flight colour (Oliver 20 Dec): green on time, amber 15+ min late, red 45+, from the new times against the
  // timetable ones (the server's flight pushes move departAt/arriveAt, the timetable stays in schedDepartAtMs/schedArriveAtMs)
  val schedMs = ((if (now < departMs) payload["schedDepartAtMs"] else payload["schedArriveAtMs"]) as? Number)?.toLong()
  val lateMin = schedMs?.let { (((if (now < departMs) departMs else arriveMs) - it) / 60000).toInt() } ?: 0
  val coral = when {
    lateMin >= 45 -> Color.parseColor("#FF5147")
    lateMin >= 15 -> Color.parseColor("#FFA31A")
    else -> Color.parseColor("#34C76F")
  }
  val apricot = Color.parseColor("#FF8C5A")
  val from = (payload["fromCode"] as? String).orEmpty()
  val to = (payload["toCode"] as? String).orEmpty()
  val style = android.app.Notification.ProgressStyle()
    .setStyledByProgress(true)
    .setProgressSegments(listOf(android.app.Notification.ProgressStyle.Segment(total).setColor(coral)))
    .setProgressPoints(
      listOf(
        android.app.Notification.ProgressStyle.Point(0).setColor(apricot),
        android.app.Notification.ProgressStyle.Point(total).setColor(apricot)
      )
    )
    .setProgress(progress)
  val planeRes = context.resources.getIdentifier("stayodds_plane", "drawable", context.packageName)
  // the plane on a circle with a white rim, so it stands apart from the bar in the same colour (Oliver 19 Dec, Pixel
  // Fold: "the plane looks like it is part of the line")
  if (planeRes != 0) {
    try { style.setProgressTrackerIcon(android.graphics.drawable.Icon.createWithBitmap(planeBadge(context, planeRes, coral))) }
    catch (_: Throwable) { style.setProgressTrackerIcon(android.graphics.drawable.Icon.createWithResource(context, planeRes)) }
  }
  // the big airport codes at each end of the bar, as on the iPhone card
  try {
    if (from.isNotEmpty()) style.setProgressStartIcon(android.graphics.drawable.Icon.createWithBitmap(codeBadge(from, coral)))
    if (to.isNotEmpty()) style.setProgressEndIcon(android.graphics.drawable.Icon.createWithBitmap(codeBadge(to, coral)))
  } catch (_: Throwable) {}

  val code = (payload["flightCode"] as? String).orEmpty().ifEmpty { "Your flight" }
  val demo = (payload["statusLabel"] as? String)?.uppercase() == "DEMO"
  val toCity = (payload["toCity"] as? String)?.takeIf { it.isNotBlank() }
  val departTime = (payload["departTime"] as? String)?.takeIf { it.isNotBlank() }
  val arriveTime = (payload["arriveTime"] as? String)?.takeIf { it.isNotBlank() }
  val home = (payload["homeArrive"] as? String)?.takeIf { it.isNotBlank() }
  val terminal = (payload["terminal"] as? String)?.takeIf { it.isNotBlank() }
  val gate = (payload["gate"] as? String)?.takeIf { it.isNotBlank() }
  val seat = (payload["seat"] as? String)?.takeIf { it.isNotBlank() }
  val hotel = (payload["hotelName"] as? String)?.takeIf { it.isNotBlank() }
  val route = if (from.isNotEmpty() && to.isNotEmpty()) "$from → $to" else null
  val phase = when {
    now < departMs -> "before"
    now < arriveMs -> "air"
    else -> "landed"
  }
  val title: String
  val text: String
  val chip: String?
  when (phase) {
    "before" -> {
      title = listOfNotNull(code, departTime?.let { "Departs $it" } ?: route).joinToString(" · ")
      text = listOfNotNull(toCity?.let { "to $it" } ?: route, terminal?.let { "Terminal $it" }, gate?.let { "Gate $it" }, seat?.let { "Seat $it" })
        .joinToString(" · ")
      chip = departTime
    }
    "air" -> {
      title = listOfNotNull(code, route).joinToString(" · ")
      text = listOfNotNull(arriveTime?.let { "Lands $it" + (toCity?.let { c -> " $c" } ?: "") }, home).joinToString(" · ")
      chip = arriveTime?.let { "Lands $it" }
    }
    else -> {
      title = toCity?.let { "Welcome to $it" } ?: listOfNotNull(code, "Landed").joinToString(" · ")
      text = listOfNotNull(arriveTime?.let { "Landed $it" }, hotel?.let { "Next: $it" }).joinToString(" · ")
      chip = null
    }
  }

  val b = android.app.Notification.Builder(context, "stayodds_live_trip")
    .setSmallIcon(context.applicationInfo.icon)
    .setContentTitle(if (demo) "DEMO · $title" else title)
    .setContentText(text.ifEmpty { (payload["subtitle"] as? String).orEmpty() })
    .setSubText((payload["tripName"] as? String) ?: "StayOdds")
    .setColor(coral)
    .setOngoing(phase != "landed")
    .setOnlyAlertOnce(true)
    .setContentIntent(pending)
    .setCategory(android.app.Notification.CATEGORY_PROGRESS)
    .setStyle(style)
    @Suppress("DEPRECATION")
    b.extend(android.app.Notification.WearableExtender().setBridgeTag("stayodds_flight"))
  val goalMs = if (phase == "before") departMs else arriveMs
  val daysAway = ((goalMs - now) / (24 * 3600 * 1000L)).toInt()
  if (phase != "landed" && daysAway >= 1) {
    // a day or more out: "in 2 days", as the iPhone's island says it (Oliver 14 Dec: a ticking clock read "49:12:03")
    b.setShowWhen(false)
      .setSubText(listOfNotNull((payload["tripName"] as? String) ?: "StayOdds", if (daysAway == 1) "in 1 day" else "in $daysAway days").joinToString(" · "))
      .setTimeoutAfter((arriveMs - now).coerceAtLeast(0) + 6 * 3600 * 1000L)
  } else if (phase != "landed") {
    // counts down to take-off, then to landing
    b.setWhen(goalMs)
      .setUsesChronometer(true)
      .setChronometerCountDown(true)
      .setShowWhen(true)
      .setTimeoutAfter((arriveMs - now).coerceAtLeast(0) + 6 * 3600 * 1000L)
  } else {
    b.setShowWhen(false).setTimeoutAfter(2 * 3600 * 1000L)
  }
  // the status-bar chip (Android 16 Live Updates): the next time that matters
  if (chip != null) try { b.setShortCriticalText(chip) } catch (_: Throwable) {}
  // a "live update" chip in the status bar where the system allows it
  b.extras.putBoolean("android.requestPromotedOngoing", true)
  // the airline's own logo on a white tile (bundled res/drawable/airline_<iata>.png), else the destination photo
  val airlineKey = payload["airlineLogoKey"] as? String
  val airlineRes = if (airlineKey.isNullOrBlank()) 0 else context.resources.getIdentifier(airlineKey, "drawable", context.packageName)
  var hasLarge = false
  if (airlineRes != 0) {
    try {
      val logo = android.graphics.BitmapFactory.decodeResource(context.resources, airlineRes)
      if (logo != null) {
        val size = 192
        val tile = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888)
        val canvas = android.graphics.Canvas(tile)
        val paint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.FILTER_BITMAP_FLAG)
        paint.color = android.graphics.Color.WHITE
        canvas.drawRoundRect(0f, 0f, size.toFloat(), size.toFloat(), 36f, 36f, paint)
        val pad = 22f
        val scale = minOf((size - 2 * pad) / logo.width, (size - 2 * pad) / logo.height)
        val w = logo.width * scale
        val h = logo.height * scale
        canvas.drawBitmap(logo, null, android.graphics.RectF((size - w) / 2f, (size - h) / 2f, (size + w) / 2f, (size + h) / 2f), paint)
        b.setLargeIcon(tile)
        hasLarge = true
      }
    } catch (_: Throwable) {}
  }
  val key = payload["imageKey"] as? String
  if (!hasLarge && !key.isNullOrBlank()) {
    try {
      val dir = File(context.filesDir, "widget-images")
      val f = listOf(File(dir, "$key.jpg"), File(dir, "h_${key.replace(Regex("[^A-Za-z0-9_-]"), "_").take(70)}.jpg")).firstOrNull { it.exists() }
      if (f != null) {
        val bmp = android.graphics.BitmapFactory.decodeFile(f.path, android.graphics.BitmapFactory.Options().apply { inSampleSize = 4 })
        if (bmp != null) b.setLargeIcon(bmp)
      }
    } catch (_: Throwable) {}
  }
  return b.build()
}

/** A round badge with an airport code ("LHR") for each end of the progress bar. Android draws these in a square, so
 * the badge is square and the code is sized to fit (a wide badge came out squashed, "WAV", Oliver 19 Dec). */
private fun codeBadge(code: String, color: Int): android.graphics.Bitmap {
  val size = 96
  val bmp = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888)
  val c = android.graphics.Canvas(bmp)
  val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
  p.color = color
  c.drawCircle(size / 2f, size / 2f, size / 2f, p)
  p.color = Color.WHITE
  p.textAlign = android.graphics.Paint.Align.CENTER
  p.typeface = android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD)
  val text = code.take(4).uppercase()
  p.textSize = 34f
  val maxW = size * 0.78f
  val tw = p.measureText(text)
  if (tw > maxW) p.textSize = p.textSize * maxW / tw
  val y = size / 2f - (p.descent() + p.ascent()) / 2f
  c.drawText(text, size / 2f, y, p)
  return bmp
}

/** The moving plane: white plane on a circle in the flight colour, with a white rim. */
private fun planeBadge(context: android.content.Context, planeRes: Int, color: Int): android.graphics.Bitmap {
  val size = 96
  val bmp = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888)
  val c = android.graphics.Canvas(bmp)
  val p = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG)
  p.color = Color.WHITE
  c.drawCircle(size / 2f, size / 2f, size / 2f, p)
  p.color = color
  c.drawCircle(size / 2f, size / 2f, size / 2f - 7f, p)
  val d = context.resources.getDrawable(planeRes, null).mutate()
  d.setTint(Color.WHITE)
  val inset = 24
  d.setBounds(inset, inset, size - inset, size - inset)
  d.draw(c)
  return bmp
}
