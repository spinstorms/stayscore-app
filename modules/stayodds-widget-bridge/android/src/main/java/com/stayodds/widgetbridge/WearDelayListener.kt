package com.stayodds.widgetbridge

import android.content.Context
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.WearableListenerService

/**
 * "We're delayed" from the Wear OS watch (targets/wear ManualDelay.kt, path /stayodds/delay): moves the card and widgets at once, and is kept until the app next
 * runs, when lib/flightStatus takeWatchDelay turns it into the phone's own delay, as with the Apple Watch (N170).
 */
class WearDelayListener : WearableListenerService() {
  override fun onDataChanged(events: DataEventBuffer) {
    val json = events.filter { it.type == DataEvent.TYPE_CHANGED && it.dataItem.uri.path == PATH }
      .mapNotNull { DataMapItem.fromDataItem(it.dataItem).dataMap.getString("json") }
      .lastOrNull() ?: return
    save(applicationContext, json)
    try { FlightPush.fromWatch(applicationContext, json) } catch (_: Throwable) {}
  }

  companion object {
    const val PATH = "/stayodds/delay"
    private const val PREFS = "stayodds_widget_prefs"
    private const val KEY = "stayodds_watch_delay"
    fun save(context: Context, json: String) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
    }
    /** the last delay from the watch, cleared once read */
    fun take(context: Context): String? {
      val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val v = p.getString(KEY, null)
      if (v != null) p.edit().remove(KEY).apply()
      return v
    }
  }
}
