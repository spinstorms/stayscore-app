package com.stayodds.widgetbridge

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit
import kotlin.math.roundToLong

/**
 * N98 (Oliver 11 Dec): price-drop alerts while StayOdds is closed. The app mirrors its price alerts here
 * (setPriceWatches); WorkManager runs [PriceCheckWorker] about every 12 hours on any network. Each stay's live
 * price comes from the same small live-hotel-rates answer the app uses (one call per stay), and a notification is
 * posted when it is 5% and at least 10 below the lowest price already shown. Nothing is stored on a server.
 */
object PriceCheck {
  private const val PREFS = "stayodds_price_check"
  private const val WATCHES = "watches"
  private const val LOWS = "lows"
  private const val WORK = "stayodds_price_check"
  const val RATES_URL = "https://yfupehkygkkccybefuam.supabase.co/functions/v1/live-hotel-rates"

  fun setWatches(context: Context, json: String) {
    prefs(context).edit().putString(WATCHES, json).apply()
    val wm = WorkManager.getInstance(context)
    if (watches(context).length() == 0) {
      wm.cancelUniqueWork(WORK)
      return
    }
    val req = PeriodicWorkRequestBuilder<PriceCheckWorker>(12, TimeUnit.HOURS)
      .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
      .setInitialDelay(12, TimeUnit.HOURS)
      .build()
    wm.enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.KEEP, req)
  }

  fun lowsJson(context: Context): String = prefs(context).getString(LOWS, "{}") ?: "{}"

  internal fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  internal fun watches(context: Context): JSONArray {
    val raw = prefs(context).getString(WATCHES, "[]") ?: "[]"
    val all = try { JSONArray(raw) } catch (_: Exception) { JSONArray() }
    val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    val out = JSONArray()
    for (i in 0 until all.length()) {
      val w = all.optJSONObject(i) ?: continue
      if (w.optString("checkIn") >= today) out.put(w)
    }
    return out
  }

  internal fun saveLows(context: Context, lows: JSONObject) {
    prefs(context).edit().putString(LOWS, lows.toString()).apply()
  }
}

class PriceCheckWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork(): Result {
    val ctx = applicationContext
    val list = PriceCheck.watches(ctx)
    if (list.length() == 0) return Result.success()
    val lows = try { JSONObject(PriceCheck.lowsJson(ctx)) } catch (_: Exception) { JSONObject() }
    for (i in 0 until minOf(list.length(), 8)) {
      if (isStopped) break
      val w = list.optJSONObject(i) ?: continue
      val key = w.optString("key")
      val nid = w.optString("nuiteeId")
      if (key.isEmpty() || nid.isEmpty()) continue
      val total = fetchTotal(w, nid) ?: continue
      val low = minOf(w.optDouble("lowTotal", Double.MAX_VALUE), lows.optDouble(key, Double.MAX_VALUE))
      if (low == Double.MAX_VALUE) continue
      if (total <= low * 0.95 && low - total >= 10) {
        val now = total.roundToLong().toDouble()
        lows.put(key, now)
        val cur = w.optString("currency", "GBP")
        val sym = when (cur) { "GBP" -> "£"; "EUR" -> "€"; "USD" -> "$"; else -> "$cur " }
        val nf = NumberFormat.getIntegerInstance(Locale.UK)
        PriceAlerts.notifyNow(
          ctx,
          "Price drop: ${w.optString("hotelName")}",
          "$sym${nf.format(low.roundToLong())} → $sym${nf.format(now.roundToLong())} for your dates.",
          "stayodds://hotel/${w.optString("hotelId")}"
        )
      }
    }
    PriceCheck.saveLows(ctx, lows)
    return Result.success()
  }

  private fun fetchTotal(w: JSONObject, nid: String): Double? {
    val q = listOf(
      "hotel_ids" to nid,
      "checkin" to w.optString("checkIn"),
      "checkout" to w.optString("checkOut"),
      "adults" to w.optInt("adults", 2).toString(),
      "currency" to w.optString("currency", "GBP"),
    ).joinToString("&") { (k, v) -> "$k=" + URLEncoder.encode(v, "UTF-8") }
    return try {
      val conn = URL("${PriceCheck.RATES_URL}?$q").openConnection() as HttpURLConnection
      conn.connectTimeout = 12000
      conn.readTimeout = 12000
      conn.setRequestProperty("Accept", "application/json")
      try {
        if (conn.responseCode != 200) return null
        val body = conn.inputStream.bufferedReader().use { it.readText() }
        val r = JSONObject(body).optJSONObject("rates")?.optJSONObject(nid) ?: return null
        val t = r.optDouble("total", 0.0)
        if (t > 0) t else null
      } finally {
        conn.disconnect()
      }
    } catch (_: Exception) {
      null
    }
  }
}
