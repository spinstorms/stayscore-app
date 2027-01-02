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
import android.view.WindowInsetsController
import android.view.inspector.WindowInspector
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.view.WindowInsetsControllerCompat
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

/** a new name on purpose: Android never lets an app raise the importance of a channel it has already made */
internal const val LIVE_CHANNEL_ID = "stayodds_live_countdown"
private const val OLD_LIVE_CHANNEL_ID = "stayodds_live_trip"

/** N256: the countdown was a "Silent" notification (IMPORTANCE_LOW), and Android keeps those off the lock screen (Oliver, Pixel
 *  Fold, 28 Dec 2026: "there's no lock screen notification"). Default importance puts it there; it still makes no sound. */
internal fun liveChannel(context: Context) {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
  val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
  manager.createNotificationChannel(NotificationChannel(LIVE_CHANNEL_ID, "Trip countdown", NotificationManager.IMPORTANCE_DEFAULT).apply {
    description = "Your flight, and a countdown to your next check-in, on the lock screen."
    setSound(null, null)
    enableVibration(false)
    setShowBadge(false)
  })
  manager.deleteNotificationChannel(OLD_LIVE_CHANNEL_ID)
}
internal const val LIVE_NOTIFICATION_ID = 4201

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
      FlightPush.keepHeard(context)
      WearSync.send(context, prefs.getString("stayodds_widget_snapshot_v1", null) ?: json)

      WidgetRefresh.all(context)
    }

    // N250: what the flight card was last told (with the plane's place, height and speed), so the app shows it on a plane's
    // messaging Wi-Fi, where it has no internet of its own. JSON, or null. The iPhone's liveActivityState
    Function("liveFlightState") { ->
      appContext.reactContext?.getSharedPreferences("stayodds_live_flight", Context.MODE_PRIVATE)?.getString("payload", null)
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

    // N333: Android's own back, home and recent buttons, white over a map or dark picture and dark again after (lib/navButtons.ts)
    Function("navButtonsWhite") { white: Boolean ->
      val activity = appContext.currentActivity
      activity?.runOnUiThread {
        try {
          val window = activity.window
          WindowInsetsControllerCompat(window, window.decorView).isAppearanceLightNavigationBars = !white
        } catch (_: Throwable) {}
      }
      Unit
    }
    // a pop-up is a window of its own, over the app's: the newest one that fills the screen. Android colours its buttons by
    // the PHONE's dark mode, so with StayOdds on Day they were white on a cream sheet (N348, Oliver's Pixel, 31 Dec 2026)
    fun buttonsOnTop(white: Boolean) {
      val activity = appContext.currentActivity
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) activity?.runOnUiThread {
        try {
          val own = activity.window.decorView
          val light = WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
          WindowInspector.getGlobalWindowViews()
            .lastOrNull { it !== own && it.isShown && it.width >= own.width && it.height >= own.height * 0.8 }
            ?.windowInsetsController
            ?.setSystemBarsAppearance(if (white) 0 else light, light)
        } catch (_: Throwable) {}
      }
    }
    Function("navButtonsWhiteOnTop") { buttonsOnTop(true) }
    Function("navButtonsOnTop") { white: Boolean -> buttonsOnTop(white) }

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

      liveChannel(context)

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
        .setSmallIcon(R.drawable.stayodds_stat_key)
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

      // N92, N258: any flight gets the live card on every Android version; only a plain countdown is posted below
      if ((payload["departAtMs"] as? Number) != null) {
        return@AsyncFunction LiveFlightTicker.start(context, payload + mapOf("deepLink" to deepLink))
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

    // N257: the flights and stays still to come, so their cards start by themselves with the app closed (LiveSchedule.kt).
    // Kept on the phone only
    AsyncFunction("setLiveSchedule") { json: String ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      LiveSchedule.save(context, json)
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
