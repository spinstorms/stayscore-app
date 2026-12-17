package com.stayodds.widgetbridge

import android.content.Context
import com.google.android.gms.wearable.Asset
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable

/** Phone to watch: puts the widget snapshot at /stayodds/snapshot for the StayOdds Wear OS app (targets/wear). */
object WearSync {
    private var lastSent: Int = 0

    fun send(context: Context, json: String) {
        val hash = json.hashCode()
        if (hash == lastSent) return
        try {
            val req = PutDataMapRequest.create("/stayodds/snapshot").apply {
                dataMap.putAsset("json", Asset.createFromBytes(json.toByteArray(Charsets.UTF_8)))
                dataMap.putLong("at", System.currentTimeMillis())
            }.asPutDataRequest().setUrgent()
            Wearable.getDataClient(context.applicationContext).putDataItem(req)
                .addOnSuccessListener { lastSent = hash }
        } catch (_: Throwable) {
            // no Google Play services (or no Wearable API): the phone app carries on as before
        }
    }
}
