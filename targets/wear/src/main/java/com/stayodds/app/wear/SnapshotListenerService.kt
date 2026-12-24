package com.stayodds.app.wear

import android.content.Context
import androidx.wear.tiles.TileService
import com.google.android.gms.wearable.Asset
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableListenerService
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

const val SNAPSHOT_PATH = "/stayodds/snapshot"

/** Receives the phone's snapshot (phone side: WearSync.kt) and refreshes the tiles and complications, then fetches photos. */
class SnapshotListenerService : WearableListenerService() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onDataChanged(events: DataEventBuffer) {
        val assets = events.filter { it.type == DataEvent.TYPE_CHANGED && it.dataItem.uri.path == SNAPSHOT_PATH }
            .mapNotNull { DataMapItem.fromDataItem(it.dataItem).dataMap.getAsset("json") }
        val asset = assets.lastOrNull() ?: return
        scope.launch { readAsset(applicationContext, asset) }
    }
}

suspend fun readAsset(context: Context, asset: Asset): Boolean = try {
    val fd = Wearable.getDataClient(context).getFdForAsset(asset).await()
    val json = fd.inputStream.use { it.readBytes().toString(Charsets.UTF_8) }
    ManualDelay.fromPhone(context, json)
    refreshSurfaces(context)
    // the hotel photos the new snapshot names; when any arrive, the tiles and complications redraw with them
    if (PhotoStore.fetchMissing(context, SnapshotStore.load(context))) refreshSurfaces(context)
    if (CompareMap.prepare(context, SnapshotStore.load(context))) refreshSurfaces(context)
    true
} catch (_: Throwable) {
    false
}

/** On first open (or if an update was missed): ask the Data Layer for the latest snapshot the phone left there. */
suspend fun pullLatest(context: Context): Boolean = try {
    val items = Wearable.getDataClient(context).dataItems.await()
    val asset = items.firstOrNull { it.uri.path == SNAPSHOT_PATH }?.let { DataMapItem.fromDataItem(it).dataMap.getAsset("json") }
    items.release()
    if (asset != null) readAsset(context, asset) else false
} catch (_: Throwable) {
    false
}

fun refreshSurfaces(context: Context) {
    for (t in TILE_SERVICES) {
        try { TileService.getUpdater(context).requestUpdate(t) } catch (_: Throwable) {}
    }
    refreshComplications(context)
    try { FlightOngoing.update(context) } catch (_: Throwable) {}
}
