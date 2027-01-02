@file:android.annotation.SuppressLint("MissingPermission")

package com.stayodds.widgetbridge

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import org.json.JSONArray
import org.json.JSONObject

/**
 * N257 (Oliver 28 Dec 2026, "we need parity on Android"): the cards that start by themselves with the app closed, as the
 * iPhone's do. The app saves the flights and stays still to come on this phone, and the phone's own alarms do the rest, so
 * nothing about a trip is sent anywhere to make a card appear.
 *  - a flight's card 12 hours before take-off; a connection's once the flight before it has landed
 *  - the hotel's card on the morning of check-in, then "Night 2 of 3" until check-out
 */
internal object LiveSchedule {
  private const val PREFS = "stayodds_live_schedule"
  private const val STAY_ID = 4213
  private const val REQUEST = 4214
  private const val MIN = 60_000L
  private const val HOUR = 60 * MIN
  const val ACTION_SWIPED = "com.stayodds.LIVE_STAY_SWIPED"

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  private fun load(context: Context): JSONObject = try { JSONObject(prefs(context).getString("list", "{}") ?: "{}") } catch (_: Throwable) { JSONObject() }
  private fun JSONArray?.items(): List<JSONObject> = this?.let { a -> (0 until a.length()).mapNotNull { a.optJSONObject(it) } } ?: emptyList()
  /** cards that have had their turn, oldest first */
  private fun done(context: Context): List<String> = prefs(context).getString("had", null)?.split("\n")?.filter { it.isNotEmpty() } ?: emptyList()
  private fun markDone(context: Context, id: String) = prefs(context).edit().putString("had", (done(context) - id + id).takeLast(80).joinToString("\n")).apply()
  private fun idOf(p: JSONObject) = listOf("flightNumber", "flightDate", "fromCode").joinToString(":") { p.optString(it) }

  fun save(context: Context, json: String) {
    prefs(context).edit().putString("list", json).apply()
    freshen(context)
    tick(context) {}
  }

  /** the saved flight a message is about, when it isn't the one being followed */
  fun saved(context: Context, number: String, date: String, due: Long = 0L): JSONObject? = load(context).optJSONArray("flights").items().mapNotNull { it.optJSONObject("payload") }
    .firstOrNull { FlightFacts.bare(it.optString("flightNumber")) == number && (date.isEmpty() || it.optString("flightDate") == date) && (due == 0L || Math.abs(it.optLong("departAtMs") - due) < 12 * HOUR) }

  /** a card the app started counts too: it isn't started a second time after it has been swiped away */
  fun started(context: Context, payload: Map<String, Any?>) = markDone(context, idOf(JSONObject(payload.filterValues { it != null })))

  /** the flight on show was changed or taken out of the trip in the app */
  private fun freshen(context: Context) {
    val o = LiveFlightTicker.current(context) ?: return
    val now = System.currentTimeMillis()
    val list = load(context)
    val entry = list.optJSONArray("flights").items().firstOrNull { it.optString("id") == idOf(o) }
    val mine = entry?.optJSONObject("payload")
    // one put up by hand: it goes too when its flight is taken out of the trip, not when the automatic cards are switched off
    if (!o.optBoolean("scheduled")) {
      if (mine != null) { if (!o.optBoolean("inPlan")) LiveFlightTicker.save(context, o.put("inPlan", true)) }
      else if (o.optBoolean("inPlan") && list.optBoolean("on", false)) taken(context, o, now)
      return
    }
    if (mine == null) {
      taken(context, o, now)
      return
    }
    if (mine.optLong("schedDepartAtMs") != o.optLong("schedDepartAtMs") && now < o.optLong("departAtMs")) {
      entry.optJSONObject("register")?.let { mine.put("register", it.toString()) }
      LiveFlightTicker.start(context, LiveFlightTicker.map(mine.put("scheduled", true)))
      return
    }
    // its times were typed again in the trip after it left
    if (mine.optLong("schedDepartAtMs") != o.optLong("schedDepartAtMs") || mine.optLong("schedArriveAtMs") != o.optLong("schedArriveAtMs")) {
      for (k in listOf("schedDepartAtMs", "schedArriveAtMs")) if (mine.has(k)) o.put(k, mine.opt(k)) else o.remove(k)
      for (k in listOf("departTime", "arriveTime", "homeArrive")) if (mine.has(k)) o.put("${k}0", mine.opt(k))
    }
    for (k in listOf("seat", "terminal", "hotelName", "toCity", "tripName", "words")) if (mine.optString(k).isNotBlank()) o.put(k, mine.optString(k))
    if (o.optString("gate").isBlank() && mine.optString("gate").isNotBlank()) o.put("gate", mine.optString("gate"))
    LiveFlightTicker.save(context, o)
    LiveFlightTicker.tick(context)
  }

  private fun taken(context: Context, o: JSONObject, now: Long) {
    // taken out of the trip: gone at once. The list leaves out a flight that left over six hours ago, or is long down: those end by the clock
    val out = o.optLong("schedDepartAtMs").takeIf { it > 0 } ?: o.optLong("departAtMs"); val land = o.optLong("schedArriveAtMs").takeIf { it > 0 } ?: o.optLong("arriveAtMs")
    if (now < o.optLong("departAtMs") || (out > now - 350 * MIN && (land > now || land == 0L))) LiveFlightTicker.end(context)
  }

  /** shows whatever is due now and sets the alarm for the next change; ready runs once any sign-up has finished */
  fun tick(context: Context, ready: () -> Unit) {
    try {
      startFlight(context)
      stay(context)
      arm(context)
    } catch (_: Throwable) {}
    signUp(context, ready)
  }

  // ---- flights ----

  private fun startFlight(context: Context) {
    val now = System.currentTimeMillis()
    val had = done(context)
    for (f in load(context).optJSONArray("flights").items().sortedBy { it.optLong("departAtMs") }) {
      val p = f.optJSONObject("payload") ?: continue
      val id = f.optString("id")
      val dep = p.optLong("departAtMs")
      if (id.isEmpty() || id in had || f.optBoolean("done") || now < f.optLong("startAtMs")) continue
      if (now > (p.optLong("arriveAtMs").takeIf { it > dep } ?: (dep + 3 * HOUR))) continue
      LiveFlightTicker.current(context)?.let { cur ->
        val w = FlightWords(LiveFlightTicker.map(cur), now)
        // the flight before is still going, or has only just landed: its welcome and belt stay an hour, unless the next one
        // leaves within four hours. One nobody heard land makes way at its landing time
        if (!w.facts.done(now) && !w.cancelled) return
        if (!w.cancelled && !w.over && dep - now > 4 * HOUR) return
      }
      p.put("scheduled", true)
      f.optJSONObject("register")?.let { p.put("register", it.toString()) }
      if (NotificationManagerCompat.from(context).areNotificationsEnabled()) {
        // notifications were off until now: the delay and gate heard meanwhile come with it
        val heard = LiveFlightTicker.followed(context)?.takeIf { idOf(it) == id }?.apply { remove("hidden") }
        // (and the time set by hand, or the delay the app heard, before this card was due)
        if (LiveFlightTicker.start(context, LiveFlightTicker.map(heard ?: p))) FlightPush.keepHeard(context)
      }
      // notifications off: no card, and its turn isn't used up, but the widgets and the watch still follow the flight
      else if (LiveFlightTicker.followed(context)?.let { idOf(it) } != id) LiveFlightTicker.save(context, p.put("hidden", true))
      return
    }
  }

  /** the card on show asks our server for its delay, gate and belt: the same sign-up the app makes when it starts one */
  private fun signUp(context: Context, ready: () -> Unit) {
    val o = LiveFlightTicker.followed(context)
    val r = o?.optString("register")?.takeIf { it.isNotBlank() }?.let { try { JSONObject(it) } catch (_: Throwable) { null } }
    if (o == null || r == null) return ready()
    val main = Handler(Looper.getMainLooper())
    var over = false
    fun finish() { if (!over) { over = true; ready() } }
    main.postDelayed({ finish() }, 8_500)
    FlightPush.token(context) { token ->
      if (token == null) { main.post { finish() }; return@token }
      Thread {
        val ok = try {
          val c = URL(r.optString("url")).openConnection() as HttpURLConnection
          c.requestMethod = "POST"; c.connectTimeout = 6_000; c.readTimeout = 6_000; c.doOutput = true
          c.setRequestProperty("Content-Type", "application/json")
          c.setRequestProperty("apikey", r.optString("key"))
          c.setRequestProperty("Authorization", "Bearer " + r.optString("key"))
          val body = JSONObject(r.optString("body")).put("token", token).toString()
          c.outputStream.use { it.write(body.toByteArray()) }
          c.responseCode.also { c.disconnect() } in 200..299
        } catch (_: Throwable) { false }
        main.post {
          // no internet just now: the next refresh tries again
          if (ok) LiveFlightTicker.followed(context)?.let { if (idOf(it) == idOf(o)) { it.remove("register"); LiveFlightTicker.save(context, it) } }
          finish()
        }
      }.start()
    }
  }

  // ---- the hotel ----

  /** a date at an hour, in the phone's own time zone: at the hotel that is the hotel's time */
  private fun at(date: String, hour: Int): Long? = try {
    val c = Calendar.getInstance()
    c.time = SimpleDateFormat("yyyy-MM-dd", Locale.UK).apply { isLenient = false }.parse(date)!!
    c.set(Calendar.HOUR_OF_DAY, hour)
    c.timeInMillis
  } catch (_: Throwable) { null }

  private class Stay(val o: JSONObject, val morning: Long, val checkIn: Long, val checkOut: Long, val lastDay: Long)
  private fun stays(context: Context) = load(context).optJSONArray("stays").items().mapNotNull { o ->
    val a = o.optString("checkIn"); val b = o.optString("checkOut")
    Stay(o, at(a, 8) ?: return@mapNotNull null, at(a, 15) ?: return@mapNotNull null, at(b, 11) ?: return@mapNotNull null, at(b, 0) ?: return@mapNotNull null)
  }.sortedBy { it.morning }

  private fun stay(context: Context) {
    val m = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    val now = System.currentTimeMillis()
    // the day you move hotels, the one you are checking in to leads as soon as you have checked out of the other
    val s = stays(context).firstOrNull { now >= it.morning && now < it.checkOut }
    // a flight's card first: the hotel takes over an hour after landing, or once you have left the airport
    val flying = LiveFlightTicker.current(context)?.let { cur ->
      val w = FlightWords(LiveFlightTicker.map(cur), now)
      !w.demo && !w.cancelled && !w.over && !cur.optBoolean("leftAirport")
    } ?: false
    if (s == null || flying) { m.cancel(STAY_ID); return }
    val words = try { JSONObject(s.o.optString("words", "{}")) } catch (_: Throwable) { JSONObject() }
    fun w(k: String, english: String, vararg v: Pair<String, Any>): String { var t = words.optString(k).ifBlank { english }; for ((a, b) in v) t = t.replace("{$a}", b.toString()); return t }
    val nights = s.o.optInt("nights", 1).coerceAtLeast(1)
    val name = s.o.optString("name")
    // the trip's name is already on the card: never the same word twice
    val place = s.o.optString("place").takeIf { !it.equals(s.o.optString("trip"), true) }.orEmpty()
    val before = now < s.checkIn
    // whole calendar days since check-in, so a change of clocks can't move it
    val night = (Math.round((at(SimpleDateFormat("yyyy-MM-dd", Locale.UK).format(now), 12)!! - at(s.o.optString("checkIn"), 12)!!) / (24.0 * HOUR)).toInt() + 1).coerceIn(1, nights)
    val leaving = now >= s.lastDay
    val stage = s.o.optString("id") + (if (before) ":in" else if (leaving) ":out" else ":$night")
    // swiped away: it stays away for the whole stay, and only check-out day shows once more
    val swiped = prefs(context).getString("swiped", null)
    if (swiped == stage || (!leaving && swiped?.startsWith(s.o.optString("id") + ":") == true)) { m.cancel(STAY_ID); return }
    liveChannel(context)
    val nightsWords = if (nights == 1) w("oneNight", "1 night") else w("nights", "{n} nights", "n" to nights)
    val title = when {
      before -> w("checkInAt", "Check in at {hotel}", "hotel" to name)
      leaving -> w("checkOut", "Check out by {time}", "time" to "11:00")
      else -> w("night", "Night {n} of {total}", "n" to night, "total" to nights)
    }
    val text = (if (before) listOf(w("from", "From {time}", "time" to "15:00"), nightsWords, place) else listOf(name, place)).filter { it.isNotBlank() }.joinToString(" · ")
    val open = Intent(Intent.ACTION_VIEW, Uri.parse(s.o.optString("link").ifBlank { "stayodds://my-trips" })).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val swipe = Intent(context, StayOddsLiveFlightReceiver::class.java).setAction(ACTION_SWIPED).putExtra("stage", stage)
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val goal = if (before) s.checkIn else if (leaving) s.checkOut else null
    val b = NotificationCompat.Builder(context, LIVE_CHANNEL_ID)
      .setSmallIcon(R.drawable.stayodds_stat_key)
      .setContentTitle(title)
      .setContentText(text)
      .setSubText(s.o.optString("trip").ifBlank { "StayOdds" })
      .setColor(Color.parseColor("#E8501A"))
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setContentIntent(PendingIntent.getActivity(context, STAY_ID, open, flags))
      .setDeleteIntent(PendingIntent.getBroadcast(context, STAY_ID, swipe, flags))
      .setTimeoutAfter(s.checkOut - now)
    if (goal != null) {
      b.setWhen(goal).setShowWhen(true).setUsesChronometer(true)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) b.setChronometerCountDown(true)
    } else b.setShowWhen(false)
    val res = s.o.optString("logoKey").takeIf { it.isNotBlank() }?.let { context.resources.getIdentifier(it, "drawable", context.packageName) } ?: 0
    val logo = if (res != 0) logoTile(context, res) else null
    val photo = savedPhoto(context, s.o.optString("imageKey"), 1)
    (logo ?: photo?.let { square(it) })?.let { b.setLargeIcon(sharpIcon(it)) }
    // the hotel's own photo when it is opened out
    if (photo != null) b.setStyle(NotificationCompat.BigPictureStyle().bigPicture(photo).setBigContentTitle(title).setSummaryText(text))
    try { m.notify(STAY_ID, b.build()) } catch (_: Throwable) {}
  }

  private fun square(p: Bitmap): Bitmap {
    val n = minOf(p.width, p.height)
    return Bitmap.createScaledBitmap(Bitmap.createBitmap(p, (p.width - n) / 2, (p.height - n) / 2, n, n), 192, 192, true)
  }

  fun swipedStay(context: Context, stage: String) = prefs(context).edit().putString("swiped", stage).apply()

  // ---- the next alarm ----

  private fun arm(context: Context) {
    val now = System.currentTimeMillis()
    val at = ArrayList<Long>()
    val had = done(context)
    for (f in load(context).optJSONArray("flights").items()) {
      if (f.optString("id") in had || f.optBoolean("done")) continue
      val start = f.optLong("startAtMs")
      // due, but waiting for the flight before it to land: look again soon
      at.add(if (start > now) start else if (f.optLong("departAtMs") > now) now + 15 * MIN else continue)
    }
    val midnight = Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, 1); set(Calendar.HOUR_OF_DAY, 0); set(Calendar.MINUTE, 1); set(Calendar.SECOND, 0) }.timeInMillis
    for (s in stays(context)) {
      if (now >= s.checkOut) continue
      at.add(listOf(s.morning, s.checkIn).firstOrNull { it > now } ?: minOf(midnight, s.checkOut + MIN))
      // a flight card is holding the hotel's back
      if (now >= s.morning) LiveFlightTicker.current(context)?.let { at.add(maxOf(now + MIN, minOf(now + 30 * MIN, FlightFacts.ofCard(it).ends))) }
    }
    val alarms = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val pending = PendingIntent.getBroadcast(context, REQUEST, Intent(context, StayOddsLiveFlightReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val next = at.minOrNull() ?: return alarms.cancel(pending)
    alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next + 1_000, pending)
  }
}
