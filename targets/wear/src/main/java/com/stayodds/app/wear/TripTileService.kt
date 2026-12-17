package com.stayodds.app.wear

import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.DimensionBuilders.sp
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.LayoutElementBuilders.FontStyle
import androidx.wear.protolayout.ModifiersBuilders
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.TileBuilders
import androidx.wear.tiles.TileService
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

/** Swipe from the watch face: the next flight or trip with its countdown, tap to open the app. */
class TripTileService : TileService() {
    override fun onTileRequest(requestParams: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> {
        val now = System.currentTimeMillis()
        val snap = SnapshotStore.load(this)
        val board = snap?.board?.takeIf { it.isCurrent(now) }
        val (kicker, big, sub) = when {
            board != null -> Triple(
                "${board.flightCode} · ${board.phase(now)}",
                "${board.fromCode} → ${board.toCode}",
                when {
                    now < board.departMs -> "Departs in ${countdownText(board.departMs - now)}"
                    now < board.arriveMs -> "Lands in ${countdownText(board.arriveMs - now)}"
                    else -> "Landed"
                },
            )
            snap?.trip != null -> {
                val t = snap.trip
                val start = t.startMs()
                Triple(
                    "NEXT TRIP",
                    t.name,
                    if (start != null && start > now) "Starts in ${countdownText(start - now)}" else "${t.stops.size} stays",
                )
            }
            snap != null -> Triple("STAYODDS", "No trip yet", "Plan one on your phone")
            else -> Triple("STAYODDS", "Open the app", "on your phone once")
        }
        val layout = LayoutElementBuilders.Box.Builder()
            .setWidth(expand()).setHeight(expand())
            .setModifiers(
                ModifiersBuilders.Modifiers.Builder().setClickable(
                    ModifiersBuilders.Clickable.Builder().setId("open").setOnClick(
                        ActionBuilders.LaunchAction.Builder().setAndroidActivity(
                            ActionBuilders.AndroidActivity.Builder().setPackageName(packageName).setClassName(MainActivity::class.java.name).build()
                        ).build()
                    ).build()
                ).build()
            )
            .addContent(
                LayoutElementBuilders.Column.Builder()
                    .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
                    .addContent(text(kicker, 12f, 0xFFFF8A57.toInt(), true))
                    .addContent(LayoutElementBuilders.Spacer.Builder().setHeight(dp(4f)).build())
                    .addContent(text(big, 20f, 0xFFFFFFFF.toInt(), true, maxLines = 2))
                    .addContent(LayoutElementBuilders.Spacer.Builder().setHeight(dp(4f)).build())
                    .addContent(text(sub, 13f, 0xFFBDB3A7.toInt(), false))
                    .build()
            )
            .build()
        val tile = TileBuilders.Tile.Builder()
            .setResourcesVersion(RES_VERSION)
            // the countdown text moves on each minute
            .setFreshnessIntervalMillis(60_000)
            .setTileTimeline(TimelineBuilders.Timeline.fromLayoutElement(layout))
            .build()
        return Futures.immediateFuture(tile)
    }

    @Deprecated("kept for older tile hosts")
    override fun onTileResourcesRequest(requestParams: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        Futures.immediateFuture(ResourceBuilders.Resources.Builder().setVersion(RES_VERSION).build())

    private fun text(s: String, size: Float, color: Int, bold: Boolean, maxLines: Int = 1) =
        LayoutElementBuilders.Text.Builder()
            .setText(s)
            .setMaxLines(maxLines)
            .setFontStyle(
                FontStyle.Builder().setSize(sp(size)).setColor(argb(color))
                    .setWeight(if (bold) LayoutElementBuilders.FONT_WEIGHT_BOLD else LayoutElementBuilders.FONT_WEIGHT_NORMAL)
                    .build()
            )
            .build()

    companion object { const val RES_VERSION = "1" }
}
