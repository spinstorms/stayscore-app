package com.stayodds.app.wear

import android.content.ComponentName
import android.content.Context
import androidx.wear.tiles.TileService
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceUpdateRequester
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

/** Receives the phone's snapshot (phone side: StayOddsWidgetBridgeModule.syncSnapshot) and refreshes the tile and complication. */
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
    SnapshotStore.save(context, json)
    refreshSurfaces(context)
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
    try { TileService.getUpdater(context).requestUpdate(TripTileService::class.java) } catch (_: Throwable) {}
    try {
        ComplicationDataSourceUpdateRequester.create(context, ComponentName(context, CountdownComplicationService::class.java)).requestUpdateAll()
    } catch (_: Throwable) {}
}
