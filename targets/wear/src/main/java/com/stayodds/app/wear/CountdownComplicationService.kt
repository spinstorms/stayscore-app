package com.stayodds.app.wear

import android.app.PendingIntent
import android.content.Intent
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.CountDownTimeReference
import androidx.wear.watchface.complications.data.LongTextComplicationData
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.data.TimeDifferenceComplicationText
import androidx.wear.watchface.complications.data.TimeDifferenceStyle
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import androidx.wear.watchface.complications.datasource.SuspendingComplicationDataSourceService
import java.time.Instant

/** On the watch face: a live countdown to the next flight (or the trip's first check-in). The watch ticks it itself. */
class CountdownComplicationService : SuspendingComplicationDataSourceService() {
    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationData? {
        val target = SnapshotStore.load(this)?.countdown(System.currentTimeMillis())
        return build(request.complicationType, target?.first ?: "StayOdds", target?.second, tap())
    }

    override fun getPreviewData(type: ComplicationType): ComplicationData? =
        build(type, "BA 800", System.currentTimeMillis() + 3 * 3_600_000L, null)

    private fun tap(): PendingIntent = PendingIntent.getActivity(
        this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE,
    )

    private fun build(type: ComplicationType, title: String, atMs: Long?, tap: PendingIntent?): ComplicationData? {
        val text = if (atMs != null) {
            TimeDifferenceComplicationText.Builder(TimeDifferenceStyle.SHORT_DUAL_UNIT, CountDownTimeReference(Instant.ofEpochMilli(atMs))).build()
        } else {
            PlainComplicationText.Builder("·").build()
        }
        val desc = PlainComplicationText.Builder(if (atMs != null) "Time to $title" else "No trip planned").build()
        return when (type) {
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(text, desc)
                .setTitle(PlainComplicationText.Builder(title.take(7)).build())
                .setTapAction(tap)
                .build()
            ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(text, desc)
                .setTitle(PlainComplicationText.Builder(title).build())
                .setTapAction(tap)
                .build()
            else -> null
        }
    }
}
