package com.stayodds.app.wear

import android.content.Context
import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.degrees
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.DimensionBuilders.sp
import androidx.wear.protolayout.DimensionBuilders.wrap
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.LayoutElementBuilders.LayoutElement
import androidx.wear.protolayout.ModifiersBuilders
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.wear.protolayout.TypeBuilders
import androidx.wear.protolayout.expression.DynamicBuilders.DynamicInstant
import androidx.wear.protolayout.expression.DynamicBuilders.DynamicInt32
import androidx.wear.protolayout.expression.DynamicBuilders.DynamicString
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.TileBuilders
import androidx.wear.tiles.TileService
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

/**
 * Tiles: Wear's version of the Apple Watch Smart Stack widgets. Each sits on the hotel's (or destination's) own photo,
 * cropped square to 256 x 256 and darkened top and bottom so the text reads (ComplicationBackdrop), with a ring round the
 * edge where the Apple Watch shows a gauge. With no photo, the dark StayOdds card. A tap opens the matching page.
 *
 * The photo goes to the tile as JPEG bytes (about 15 KB), well inside the tile renderer's resource limits; logos are
 * the bundled 48 px drawables, referenced by resource id.
 */
data class TileFace(
    val kicker: String,
    val kickerColor: Long = APRICOT,
    val title: String,
    val titleSize: Float = 19f,
    val big: String? = null,
    val bigColor: Long = 0xFFFFFFFFL,
    val sub: String? = null,
    val foot: String? = null,
    val chips: List<Pair<String, String>> = emptyList(),
    val days: List<Triple<String, Int, String>> = emptyList(),
    val pic: Pic? = null,
    val ring: Float? = null,
    val ringColor: Long = CORAL,
    val icon: Int? = null,
    val logoKey: String? = null,
    val page: String,
    val description: String,
    val freshMs: Long = 30 * 60_000L,
    /** the taxi card: black on white, with the photo as a band at the top */
    val light: Boolean = false,
    /** `big` counts up from this moment */
    val ticking: Long? = null,
    /** the comparison map: its finished picture fills the tile, the words sit at its foot */
    val map: Compare? = null,
    /** a widget the person made: its own column of words (MyWidget.kt) */
    val made: MyFace? = null,
)

/** Wear OS's largest text setting */
private const val MAX_FONT = 1.24f

abstract class StayTile : TileService() {
    abstract fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace
    /** how sharp the photo is sent to the tile */
    protected open val photoSide get() = PhotoStore.TILE_SIDE
    /** a tile that lays out its own words; null for the usual column */
    protected open fun column(f: TileFace, screenDp: Float, fontScale: Float): LayoutElement? = null

    private fun current(): TileFace {
        val snap = SnapshotStore.load(this)
        return face(this, snap, System.currentTimeMillis())
    }

    private fun version(f: TileFace): String =
        listOf(PhotoStore.version(this, f.pic), f.logoKey ?: "", f.icon?.toString() ?: "", f.days.joinToString { it.second.toString() }, f.light.toString(), f.map?.let { CompareMap.version(this, it) } ?: "").joinToString("|").hashCode().toString()

    override fun onTileRequest(requestParams: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> {
        val f = current()
        val dc = requestParams.deviceConfiguration
        val cfg = resources.configuration
        val layout = layout(f, (dc.screenHeightDp.takeIf { it > 0 } ?: cfg.screenHeightDp).toFloat(), maxOf(dc.fontScale, cfg.fontScale, MAX_FONT))
        return Futures.immediateFuture(
            TileBuilders.Tile.Builder()
                .setResourcesVersion(version(f))
                .setFreshnessIntervalMillis(f.freshMs)
                .setTileTimeline(TimelineBuilders.Timeline.fromLayoutElement(layout))
                .build()
        )
    }

    override fun onTileResourcesRequest(requestParams: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> {
        val f = current()
        val b = ResourceBuilders.Resources.Builder().setVersion(requestParams.version)
        val map = f.map?.let { CompareMap.draw(this, it, false, box = true) }?.let { PhotoStore.jpeg(it, 82) }
        if (map != null) {
            b.addIdToImageMapping("map", ResourceBuilders.ImageResource.Builder().setInlineResource(
                ResourceBuilders.InlineImageResource.Builder().setData(map).setWidthPx(CompareMap.SIDE).setHeightPx(CompareMap.SIDE)
                    .setFormat(ResourceBuilders.IMAGE_FORMAT_UNDEFINED).build()
            ).build())
        }
        // WO-V13: a tile's background is black. The photo is a picture on it (a rounded band above the words), never behind them
        val bg = PhotoStore.tileBackground(this, f.pic, darkness = 0.25f, side = photoSide)
        if (bg != null) {
            b.addIdToImageMapping("bg", ResourceBuilders.ImageResource.Builder().setInlineResource(
                ResourceBuilders.InlineImageResource.Builder().setData(bg).setWidthPx(photoSide).setHeightPx(photoSide)
                    .setFormat(ResourceBuilders.IMAGE_FORMAT_UNDEFINED).build()
            ).build())
        }
        Logos.res(this, f.logoKey)?.let { id -> b.addIdToImageMapping("logo", resImage(id)) }
        f.icon?.let { b.addIdToImageMapping("icon", resImage(it)) }
        f.days.forEachIndexed { i, d -> b.addIdToImageMapping("wx$i", resImage(d.second)) }
        return Futures.immediateFuture(b.build())
    }

    private fun resImage(id: Int) = ResourceBuilders.ImageResource.Builder()
        .setAndroidResourceByResId(ResourceBuilders.AndroidImageResourceByResId.Builder().setResourceId(id).build()).build()

    /** never "…" and never a cut word (Wear quality WO-V1, rejected 23 Dec): the caller sizes each line to the room it
     *  has ([fit]); should a line still be longer than measured, it wraps onto another line instead of being cut */
    protected fun text(s: String, size: Float, color: Long, bold: Int = LayoutElementBuilders.FONT_WEIGHT_BOLD, lines: Int = 1): LayoutElement =
        LayoutElementBuilders.Text.Builder().setText(s).setMaxLines(lines + 2)
            .setOverflow(LayoutElementBuilders.TEXT_OVERFLOW_TRUNCATE)
            .setMultilineAlignment(LayoutElementBuilders.TEXT_ALIGN_CENTER)
            .setFontStyle(LayoutElementBuilders.FontStyle.Builder().setSize(sp(size)).setWeight(bold).setColor(argb(color.toInt())).build())
            .build()

    private fun ticker(start: Long, color: Long): LayoutElement {
        val run = DynamicInstant.withSecondsPrecision(java.time.Instant.ofEpochMilli(start)).durationUntil(DynamicInstant.platformTimeWithSecondsPrecision())
        val two = DynamicInt32.IntFormatter.Builder().setMinIntegerDigits(2).build()
        val clock = run.toIntHours().format().concat(DynamicString.constant(":")).concat(run.minutesPart.format(two)).concat(DynamicString.constant(":")).concat(run.secondsPart.format(two))
        return LayoutElementBuilders.Text.Builder()
            .setText(TypeBuilders.StringProp.Builder("0:00:00").setDynamicValue(clock).build())
            .setLayoutConstraintsForDynamicText(TypeBuilders.StringLayoutConstraint.Builder("00:00:00").build())
            .setFontStyle(LayoutElementBuilders.FontStyle.Builder().setSize(sp(30f)).setWeight(LayoutElementBuilders.FONT_WEIGHT_BOLD).setColor(argb(color.toInt())).build())
            .build()
    }

    protected fun spacer(h: Float): LayoutElement = LayoutElementBuilders.Spacer.Builder().setHeight(dp(h)).build()

    private fun ring(fraction: Float, color: Long, track: Long): LayoutElement {
        fun arc(len: Float, c: Long) = LayoutElementBuilders.Arc.Builder()
            .setAnchorAngle(degrees(0f)).setAnchorType(LayoutElementBuilders.ARC_ANCHOR_START)
            .addContent(LayoutElementBuilders.ArcLine.Builder().setLength(degrees(len)).setThickness(dp(6f)).setColor(argb(c.toInt()))
                .setStrokeCap(LayoutElementBuilders.STROKE_CAP_ROUND).build())
            .build()
        val box = LayoutElementBuilders.Box.Builder().setWidth(expand()).setHeight(expand())
            .setModifiers(ModifiersBuilders.Modifiers.Builder().setPadding(ModifiersBuilders.Padding.Builder().setAll(dp(3f)).build()).build())
            .addContent(arc(359.9f, track))
        if (fraction > 0.005f) box.addContent(arc(360f * fraction.coerceIn(0f, 1f), color))
        return box.build()
    }

    /** the watch's own size (the app's configuration can be out of date). The words are always sized for the largest text
     *  setting, because a tile already drawn is not asked for again when the text size changes */
    private fun layout(f: TileFace, screenDp: Float, fontScale: Float): LayoutElement {
        val ink = if (f.light) 0xFF000000L else 0xFFFFFFFFL
        val subInk = if (f.light) 0xFF555555L else 0xFFD9D2CAL
        val root = LayoutElementBuilders.Box.Builder().setWidth(expand()).setHeight(expand())
            .setModifiers(
                ModifiersBuilders.Modifiers.Builder()
                    .setBackground(ModifiersBuilders.Background.Builder().setColor(argb(if (f.light) 0xFFFFFFFF.toInt() else 0xFF000000.toInt())).build())
                    .setClickable(
                        ModifiersBuilders.Clickable.Builder().setId("open").setOnClick(
                            ActionBuilders.LaunchAction.Builder().setAndroidActivity(
                                ActionBuilders.AndroidActivity.Builder().setPackageName(packageName).setClassName(MainActivity::class.java.name)
                                    .addKeyToExtraMapping(MainActivity.EXTRA_PAGE, ActionBuilders.AndroidStringExtra.Builder().setValue(f.page).build())
                                    .build()
                            ).build()
                        ).build()
                    )
                    .setSemantics(ModifiersBuilders.Semantics.Builder().setContentDescription(f.description).build())
                    .build()
            )
        if (f.map != null && CompareMap.draw(this, f.map, false, box = true) != null) {
            root.addContent(LayoutElementBuilders.Image.Builder().setResourceId("map").setWidth(expand()).setHeight(expand())
                .setContentScaleMode(LayoutElementBuilders.CONTENT_SCALE_MODE_CROP).build())
            // the circle narrows towards the foot: CompareMap.foot sizes every line to the width it has there
            val foot = LayoutElementBuilders.Column.Builder().setWidth(expand()).setHeight(expand()).setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
                .addContent(spacer(screenDp * CompareMap.WORDS_TOP))
            CompareMap.foot(f.map, f.big?.takeIf { !it.endsWith("%") }, screenDp, fontScale).forEach { foot.addContent(text(it.text, it.sp, if (it.gold) APRICOT else 0xFFFFFFFFL)) }
            return root.addContent(foot.build()).build()
        }
        column(f, screenDp, fontScale)?.let { own ->
            f.ring?.let { root.addContent(ring(it, f.ringColor, 0x40FFFFFFL)) }
            return root.addContent(own).build()
        }
        val hasBg = PhotoStore.bitmap(this, f.pic, 1000) != null
        val logo = Logos.get(this, f.logoKey)
        // WO-V16: the height the words need at the largest text size. The last line, then the taxi card's photo, are
        // left out when they can't be shown whole (they are on the page a tap opens)
        val wide = screenDp - 52f
        val pen = android.graphics.Paint().apply { typeface = android.graphics.Typeface.DEFAULT_BOLD; textSize = 100f }
        // the pen's own width, with nothing taken off: at 0.9 "CHECK-IN TOMORROW" took a second line nobody had counted on
        // a small watch at the largest text, and the column ran over the ring (28 Dec 2026)
        fun width(s: String, size: Float) = pen.measureText(s) / 100f * size * fontScale * 1.02f
        /** lines the words take at this size, wrapped word by word as the watch does (a word wider than the line breaks) */
        fun linesOf(s: String, size: Float): Int {
            var n = 1; var x = 0f; val gap = width(" ", size)
            for (w in s.split(' ').filter { it.isNotEmpty() }) {
                val ww = width(w, size)
                if (x > 0f && x + gap + ww > wide) { n++; x = 0f }
                if (ww > wide) { n += (ww / wide).toInt(); x = ww % wide } else x += (if (x > 0f) gap else 0f) + ww
            }
            return n
        }
        /** the largest size, from [from] down to [min], at which the words take no more than [max] lines */
        fun longest(s: String, size: Float) = s.split(' ').maxOf { width(it, size) }
        fun fit(s: String, from: Float, max: Int, min: Float = 12f): Float { var z = from; while (z > min && (linesOf(s, z) > max || longest(s, z) > wide)) z -= 1f; return z }
        /** how tall a line of these words really is, as a share of its size: Arabic, Farsi and Thai letters come from taller fonts
         *  than ours, and at 1.22 for all the Arabic Trips tile ran onto its ring at the largest text (29 Dec 2026) */
        fun rise(s: String): Float = if (s.isEmpty()) 1.22f else maxOf(1.22f, 0.01f * android.text.StaticLayout.Builder
            .obtain(s, 0, s.length, android.text.TextPaint(pen), 100_000).setIncludePad(false).setUseLineSpacingFromFallbacks(true).build().height)
        fun tall(s: String, size: Float) = size * fontScale * rise(s) * linesOf(s, size)
        val chipWords = f.chips.maxOfOrNull { (k, v) -> 12f * rise(k) + 14f * rise(v) } ?: 0f
        // capitals, unless one long word ("PREDOMINANTEMENTE") would break in the middle or touch the round edge at the largest text
        val kicker = f.kicker.uppercase(appLocale()).let { if (longest(it, 12f) > wide * 0.92f) f.kicker else it }
        val kickerSize = fit(kicker, 12f, 1, 12f)
        val bigSize = f.big?.let { fit(it, 30f, 1, 16f) } ?: 30f
        fun wordsFor(titleSize: Float, sub: Boolean, chips: Boolean) = 18f + tall(kicker, kickerSize) + 1f + tall(f.title, titleSize) + (f.big?.let { tall(it, bigSize) } ?: 0f) +
            (if (sub && f.sub != null) 1f + tall(f.sub, 13f) else 0f) + (if (!chips) 0f else 11f + chipWords * fontScale) + (if (f.days.isEmpty()) 0f else 21f + 25f * fontScale * 1.22f)
        // the column must stand inside the circle with every line whole: the name takes two lines at its own size, then
        // gets smaller (never under 12sp, WO-V14), then takes a third line, and last the small line under it is left out
        val room = screenDp - (if (f.ring != null) 30f else 20f)
        var titleSize = f.titleSize; var showSub = f.sub != null
        run {
            // first with the name near its own size (one line, then more), and only then smaller
            for (sub in listOf(true, false)) for (floor in listOf(maxOf(12f, f.titleSize * 0.8f), 12f)) for (max in listOf(1, 2, 3, 4)) {
                val z = fit(f.title, f.titleSize, max, floor)
                if (linesOf(f.title, z) <= max && wordsFor(z, sub, f.chips.isNotEmpty()) <= room) { titleSize = z; showSub = sub && f.sub != null; return@run }
            }
            titleSize = 12f; showSub = false
        }
        // the chips (terminal, gate, seat) stand low in the circle, where it is narrower: each is as wide as the circle
        // allows there, and the last one is left out when its words would not fit whole (it is on the page a tap opens)
        var chips = f.chips; var chipW = 0f
        while (chips.isNotEmpty()) {
            val r = screenDp / 2 - (if (f.ring != null) 10f else 4f); val d = wordsFor(titleSize, showSub, true) / 2
            val across = if (d >= r) 0f else 2 * kotlin.math.sqrt(r * r - d * d)
            chipW = minOf(if (chips.size > 2) 48f else 60f, (minOf(wide, across - 6f) - 4f * (chips.size - 1)) / chips.size)
            if (chipW >= chips.maxOf { (k, v) -> maxOf(width(k, 12f), width(v, 14f)) } * 1.06f + 8f) break
            chips = chips.dropLast(1)
        }
        val words = wordsFor(titleSize, showSub, chips.isNotEmpty())
        val footTall = 3f + 12f * fontScale * rise(f.foot ?: "")
        // the column stands in the middle, so its lowest line meets the circle at half its height
        fun chord(total: Float): Float { val r = screenDp / 2 - (if (f.ring != null) 8f else 3f); val d = total / 2; return if (d >= r) 0f else 2 * kotlin.math.sqrt(r * r - d * d) }
        // Every tile with a photo shows it, as a picture in its own box on the black tile (WO-V13: never behind the words).
        // To make room the last line (trip name, date) goes first, then the small line under the name; a flight keeps its
        // "lands in" line. The photo is left out only when the words alone fill the circle
        val footOk = f.foot?.takeIf { chord(words + footTall) >= width(it, 12f) }
        var foot = footOk; var band = 0f
        if (hasBg) run {
            val tries = buildList { add(true to showSub); if (footOk != null && f.chips.isEmpty()) add(false to showSub); if (showSub && f.chips.isEmpty()) add(false to false) }
            for ((keepFoot, sub) in tries) for (h in listOf(52f, 44f, 36f, 30f)) {
                val ft = footOk?.takeIf { keepFoot }
                val total = wordsFor(titleSize, sub, chips.isNotEmpty()) + (if (ft != null) footTall else 0f) + h + 6f
                // the lowest line of the column, which meets the circle where it is narrowest
                val low = when {
                    ft != null -> width(ft, 12f)
                    f.days.isNotEmpty() -> 44f * f.days.size
                    chips.isNotEmpty() -> chipW * chips.size + 4f * (chips.size - 1)
                    sub && f.sub != null -> minOf(width(f.sub, 13f), wide)
                    f.big != null -> width(f.big, bigSize)
                    else -> minOf(width(f.title, titleSize), wide)
                }
                // the photo's corners stay well clear of the ring and the round edge
                val clear = if (f.ring != null) 14f else 6f
                if (total + clear <= room && chord(total + clear) >= maxOf(low + 6f, 96f + clear)) { band = h; foot = ft; showSub = sub; return@run }
            }
        }
        val showBand = band > 0f
        val said = wordsFor(titleSize, showSub, chips.isNotEmpty()) + (if (foot != null) footTall else 0f)
        val tallest = said + (if (showBand) band + 6f else 0f)
        f.ring?.let { root.addContent(ring(it, f.ringColor, if (f.light) 0x22000000L else 0x40FFFFFFL)) }

        val col = LayoutElementBuilders.Column.Builder().setWidth(expand()).setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .setModifiers(ModifiersBuilders.Modifiers.Builder().setPadding(ModifiersBuilders.Padding.Builder().setStart(dp(26f)).setEnd(dp(26f)).build()).build())
        if (showBand) {
            col.addContent(LayoutElementBuilders.Image.Builder().setResourceId("bg").setWidth(dp(minOf(150f, chord(tallest + (if (f.ring != null) 14f else 6f)) - 8f))).setHeight(dp(band))
                .setContentScaleMode(LayoutElementBuilders.CONTENT_SCALE_MODE_CROP)
                .setModifiers(ModifiersBuilders.Modifiers.Builder().setBackground(ModifiersBuilders.Background.Builder()
                    .setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(14f)).build()).build()).build())
                .build())
            col.addContent(spacer(6f))
        }
        // the hotel's or airline's logo, else the feature's icon
        if (logo != null) {
            val aspect = logo.first.width.toFloat() / maxOf(1, logo.first.height)
            val h = 15f * minOf(1.35f, Logos.taller(aspect))
            val img = LayoutElementBuilders.Image.Builder().setResourceId("logo").setWidth(dp(minOf(h * aspect, h * 5f))).setHeight(dp(minOf(h * aspect, h * 5f) / aspect))
            if (!logo.second) img.setColorFilter(LayoutElementBuilders.ColorFilter.Builder().setTint(argb(ink.toInt())).build())
            col.addContent(img.build())
            col.addContent(spacer(3f))
        } else if (f.icon != null) {
            col.addContent(LayoutElementBuilders.Image.Builder().setResourceId("icon").setWidth(dp(18f)).setHeight(dp(18f))
                .setColorFilter(LayoutElementBuilders.ColorFilter.Builder().setTint(argb(f.kickerColor.toInt())).build()).build())
            col.addContent(spacer(2f))
        }
        col.addContent(text(kicker, kickerSize, if (f.light) 0xFFE5532EL else f.kickerColor, LayoutElementBuilders.FONT_WEIGHT_BOLD, 1))
        col.addContent(spacer(1f))
        col.addContent(text(f.title, titleSize, ink, LayoutElementBuilders.FONT_WEIGHT_BOLD, linesOf(f.title, titleSize)))
        f.big?.takeIf { f.ticking != null }?.let { col.addContent(ticker(f.ticking!!, f.bigColor)) }
        f.big?.takeIf { f.ticking == null }?.let { col.addContent(text(it, bigSize, f.bigColor, LayoutElementBuilders.FONT_WEIGHT_BOLD, 1)) }
        f.sub?.takeIf { showSub }?.let { col.addContent(spacer(1f)); col.addContent(text(it, 13f, subInk, LayoutElementBuilders.FONT_WEIGHT_MEDIUM, linesOf(it, 13f))) }
        if (chips.isNotEmpty()) {
            col.addContent(spacer(5f))
            val row = LayoutElementBuilders.Row.Builder().setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
            chips.forEachIndexed { i, (k, v) ->
                if (i > 0) row.addContent(LayoutElementBuilders.Spacer.Builder().setWidth(dp(4f)).build())
                row.addContent(
                    LayoutElementBuilders.Column.Builder().setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
                        .setWidth(dp(chipW))
                        .setModifiers(ModifiersBuilders.Modifiers.Builder()
                            .setBackground(ModifiersBuilders.Background.Builder().setColor(argb(0x33FFFFFF)).setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(9f)).build()).build())
                            .setPadding(ModifiersBuilders.Padding.Builder().setTop(dp(3f)).setBottom(dp(3f)).build()).build())
                        .addContent(text(k, 12f, 0xFFD9D2CAL, LayoutElementBuilders.FONT_WEIGHT_BOLD))
                        .addContent(text(v, 14f, 0xFFFFFFFFL, LayoutElementBuilders.FONT_WEIGHT_BOLD))
                        .build()
                )
            }
            col.addContent(row.build())
        }
        if (f.days.isNotEmpty()) {
            col.addContent(spacer(5f))
            val row = LayoutElementBuilders.Row.Builder().setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
            f.days.forEachIndexed { i, (day, _, temp) ->
                if (i > 0) row.addContent(LayoutElementBuilders.Spacer.Builder().setWidth(dp(10f)).build())
                row.addContent(
                    LayoutElementBuilders.Column.Builder().setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
                        .addContent(text(day, 12f, 0xFFD9D2CAL, LayoutElementBuilders.FONT_WEIGHT_BOLD))
                        .addContent(LayoutElementBuilders.Image.Builder().setResourceId("wx$i").setWidth(dp(16f)).setHeight(dp(16f))
                            .setColorFilter(LayoutElementBuilders.ColorFilter.Builder().setTint(argb(0xFFFFFFFF.toInt())).build()).build())
                        .addContent(text(temp, 13f, 0xFFFFFFFFL, LayoutElementBuilders.FONT_WEIGHT_BOLD))
                        .build()
                )
            }
            col.addContent(row.build())
        }
        foot?.let { col.addContent(spacer(3f)); col.addContent(text(it, 12f, if (f.light) 0xFF777777L else 0xFFFF8C5AL, LayoutElementBuilders.FONT_WEIGHT_MEDIUM, 1)) }
        root.addContent(col.build())
        return root.build()
    }
}


/** Trip countdown: your next trip on its photo, the ring filling over the last month */
class TripTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        // travelling: the flight's Ongoing Activity is what's on, so the trip tile shows it (and opens on it)
        if (snap?.ongoing(now) != null) return flightFace(snap, now)
        timerFace(ctx)?.let { return it }
        val trip = snap?.upcomingTrip
            ?: return TileFace("StayOdds", title = t(if (snap == null) R.string.open_the_app else R.string.no_trip_yet), sub = t(if (snap == null) R.string.no_phone else R.string.plan_on_phone),
                icon = R.drawable.ic_suitcase, page = "trips", description = t(R.string.no_trip_planned))
        val start = trip.startMs()
        val big = when {
            start != null && start > now -> countdownText(start - now).let { if (start - now > 36 * 3_600_000L) it else t(R.string.in_x, it) }
            trip.daysUntil != null -> farWords(trip.daysUntil)
            else -> null
        }
        return TileFace(
            kicker = t(if (trip.isDemo) R.string.example_trip else if (start != null && start <= now) R.string.on_your_trip else R.string.next_trip), title = trip.name, big = big,
            sub = listOfNotNull(tq(R.plurals.stops, trip.stopCount), trip.tripScore?.let { "$it% StayOdds" }).joinToString(" · "),
            foot = trip.startLabel, pic = trip.cover,
            ring = start?.let { if (it > now) 1f - ((it - now).toFloat() / (30 * 86_400_000f)).coerceIn(0f, 1f) else 1f },
            icon = R.drawable.ic_suitcase, page = "trips", description = "${trip.name}, ${big ?: ""}", freshMs = 60 * 60_000L,
        )
    }
}

/** Tonight's stay: the Hotel score pick (tonight's or next hotel, swapping with the best near you) with its score ring */
class StayTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val h = snap?.hotelPick(now, ((now / 1_800_000L) % 2).toInt())
            ?: return TileFace("StayOdds", title = t(if (snap == null) R.string.open_the_app else R.string.save_a_hotel), sub = t(if (snap == null) R.string.no_phone else R.string.its_score_here),
                icon = R.drawable.ic_bed, page = "trips", description = t(R.string.no_hotel_yet))
        val parts = h.detail.split(" · ")
        return TileFace(
            kicker = parts.first(), title = h.name, titleSize = 17f, big = pct(h.stayOdds), bigColor = APRICOT,
            sub = "StayOdds", foot = parts.drop(1).joinToString(" · ").ifBlank { null },
            pic = h.pic, ring = (h.stayOdds ?: 0) / 100f, logoKey = h.logoKey, icon = R.drawable.ic_bed,
            page = h.id?.let { if (snap.known(it) != null) "hotel:$it" else "trips" } ?: "trips",
            description = "${h.name}, " + (h.stayOdds?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score)), freshMs = 30 * 60_000L,
        )
    }
}

/** Flight board: status, route, times, gate, terminal and seat (belt after landing), progress round the edge */
class FlightTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace =
        if (snap?.ongoing(now) == null) timerFace(ctx) ?: flightFace(snap, now) else flightFace(snap, now)
}

/** the flight timer while it runs, ticking on the tile, so the tile points at that Ongoing Activity too */
fun timerFace(ctx: Context): TileFace? {
    val start = FlightTimer.startedAt(ctx).takeIf { it > 0 } ?: return null
    return TileFace(kicker = "StayOdds", title = t(R.string.flight_timer), titleSize = 17f, big = "0:00:00", ticking = start, icon = R.drawable.ic_plane,
        page = "flights", description = t(R.string.flight_timer), freshMs = 60 * 60_000L)
}

/** the flight tile's face; the Trips tile shows it too while you're travelling, so the tile in the carousel points at
 *  the flight's Ongoing Activity (Wear quality, 1.4.9 rejected 21 Dec) */
fun flightFace(snap: Snapshot?, now: Long): TileFace {
    run {
        val b = snap?.boardNow(now)
            ?: return TileFace(t(R.string.flight_board), title = t(R.string.no_flights_today), sub = t(if (snap == null) R.string.no_phone else R.string.add_a_flight), icon = R.drawable.ic_plane,
                page = "flights", description = t(R.string.no_flights_today))
        val st = boardStatus(b, now)
        val stage = b.stage(now)
        val line = when (stage) {
            Stage.BEFORE, Stage.BOARDING -> t(R.string.departs_in_x, countdownText(b.departMs - now))
            Stage.AIR -> t(if (b.isFlight) R.string.lands_in_x else R.string.arrives_in_x, countdownText(b.arriveMs - now))
            Stage.LANDED -> b.hotelName?.let { t(R.string.next_x, it) } ?: t(R.string.st_arrived)
        }
        val chips = when (stage) {
            // a boat, a train or a car has no gate and no baggage belt to wait for
            Stage.LANDED -> listOfNotNull((b.baggage ?: t(R.string.tbc).takeIf { b.isFlight })?.let { t(R.string.belt_caps) to it }, b.arriveTerminal?.let { t(R.string.term_caps) to it })
            else -> listOfNotNull(b.terminal?.let { t(R.string.term_caps) to it }, (b.gate ?: t(R.string.tbc).takeIf { b.isFlight })?.let { t(R.string.gate_caps) to it }, b.seat?.let { t(R.string.seat_caps) to it })
        }
        return TileFace(
            kicker = "${b.flightCode} · ${st.words}", kickerColor = st.color, title = "${b.fromCode} → ${b.toCode}", titleSize = 24f,
            sub = "${b.departTime ?: ""} → ${b.arriveTime ?: ""}".trim(), chips = chips, foot = line,
            pic = b.pic, ring = when (stage) { Stage.AIR -> b.progress(now); Stage.LANDED -> 1f; else -> 1f - ((b.departMs - now).toFloat() / 86_400_000f).coerceIn(0f, 1f) },
            ringColor = st.color, logoKey = b.airlineLogoKey, icon = modeIcon(b.mode), page = "flights",
            description = "${b.flightCode} ${st.words}, " + t(R.string.a_to_b, b.fromCode, b.toCode) + ". $line", freshMs = 5 * 60_000L,
        )
    }
}

/** Best near you: the highest-scoring hotel close by, on its photo, with its score ring */
class NearYouTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val near = snap?.nearby.orEmpty()
        val h = near.firstOrNull()
            ?: return TileFace(t(R.string.best_near_you), title = t(R.string.nothing_near), sub = t(if (snap == null) R.string.no_phone else R.string.turn_on_location),
                icon = R.drawable.ic_near, page = "nearby", description = t(R.string.no_near_yet))
        return TileFace(
            kicker = t(R.string.best_near_you), title = h.name, titleSize = 17f, big = pct(h.stayOdds), bigColor = APRICOT,
            sub = h.location.ifBlank { h.country }, foot = near.getOrNull(1)?.let { t(R.string.then_x, "${shortName(it.name)} ${pct(it.stayOdds)}") },
            pic = h.pic, ring = (h.stayOdds ?: 0) / 100f, logoKey = h.logoKey, icon = R.drawable.ic_near, page = "nearby",
            description = t(R.string.best_near_you) + ": ${h.name}, " + (h.stayOdds?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score)),
        )
    }
}

/** Trip weather: today at the hotel you're at (or the next), and the next three days */
class WeatherTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val wx = snap?.tripWeather
        val s = wx?.current(now)
        val days = if (wx != null && s != null) wx.daysAhead(s, now) else emptyList()
        val d = days.firstOrNull()
        if (wx == null || s == null || d == null) return TileFace(t(R.string.trip_weather), title = t(R.string.no_forecast), sub = t(if (snap == null) R.string.no_phone else R.string.add_dates),
            icon = R.drawable.ic_wx_partly, page = "weather", description = t(R.string.no_trip_weather))
        return TileFace(
            kicker = Wx.words(d.code), title = s.place, titleSize = 17f, big = wx.temp(d.hi),
            sub = t(R.string.low_x, wx.temp(d.lo)) + (if (d.rain >= 30) " · " + t(R.string.rain_pct, d.rain) else "") + (s.sea?.let { " · " + t(R.string.sea_x, wx.temp(it)) } ?: ""),
            days = days.drop(1).take(3).map { Triple(dayLetter(it.date), Wx.icon(it.code), wx.temp(it.hi)) },
            pic = s.pic, icon = Wx.icon(d.code), logoKey = null, page = "weather",
            description = "${s.place}: ${Wx.words(d.code)}, ${wx.temp(d.hi)}", freshMs = 60 * 60_000L,
        )
    }
}

/** Taxi card: tonight's hotel in the local script, black on white with its photo on top, one tap to the full card */
class TaxiTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val stop = snap?.currentStop(now, demo = true)
            ?: return TileFace(t(R.string.page_taxi), title = t(R.string.hotel_shows_here), sub = t(if (snap == null) R.string.no_phone else R.string.add_trip_on_phone), icon = R.drawable.ic_car,
                page = "taxi", description = t(R.string.page_taxi))
        val ex = snap.extras?.stay(stop.id)
        val lang = ex?.lang ?: TaxiWords.lang(stop.country)
        val local = ex?.localName?.takeIf { it.isNotBlank() && it != stop.name }
        return TileFace(
            kicker = ex?.head ?: TaxiWords.head(lang, stop.country) ?: "Please take me to", title = local ?: stop.name, titleSize = if ((local ?: stop.name).length > 22) 17f else 21f,
            sub = if (local != null) stop.name else stop.place, foot = t(R.string.tap_show_driver),
            pic = stop.pic, icon = R.drawable.ic_car, logoKey = stop.logoKey, page = "taxi",   // dark like every tile (Wear quality WO-V13: black background for all apps and tiles)
            description = t(R.string.taxi_card_for, stop.name), freshMs = 3 * 3_600_000L,
        )
    }
}

/** Comparison map: the two hotels you last compared on a satellite picture, how far apart and which is closest to the airport */
class CompareTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val c = snap?.compare
            ?: return TileFace("StayOdds", title = t(R.string.compare_two), sub = t(if (snap == null) R.string.no_phone else R.string.tap_compare),
                icon = R.drawable.ic_compare, page = "compare", description = t(R.string.no_comparison))
        val sa = c.a.stayOdds ?: 0; val sb = c.b.stayOdds ?: 0
        val far = CompareMap.apart(c, snap.miles)?.let { t(R.string.x_apart, it) }
        // no picture yet (offline, or no positions): the leader on its own photo
        val lead = if (sb > sa) c.b else c.a; val other = if (sb > sa) c.a else c.b
        return TileFace(
            kicker = t(R.string.head_to_head), title = lead.name, titleSize = 17f, big = far ?: pct(lead.stayOdds), bigColor = APRICOT,
            foot = "${shortName(other.name)} ${pct(other.stayOdds)}", pic = lead.pic, icon = R.drawable.ic_compare, logoKey = lead.logoKey, page = "compare", map = c,
            description = "${c.a.name} ${pct(c.a.stayOdds)}, ${c.b.name} ${pct(c.b.stayOdds)}" + (far?.let { ", $it" } ?: "") + (CompareMap.words(c)?.let { (n, l) -> ". $n: $l" } ?: ""),
            freshMs = 6 * 3_600_000L,
        )
    }
}

val TILE_SERVICES = listOf(
    TripTileService::class.java, StayTileService::class.java, FlightTileService::class.java,
    NearYouTileService::class.java, WeatherTileService::class.java, TaxiTileService::class.java, CompareTileService::class.java,
    MyWidgetTileService::class.java,
)

@Suppress("unused") private val keepWrap = wrap()
