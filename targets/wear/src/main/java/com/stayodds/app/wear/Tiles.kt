package com.stayodds.app.wear

import android.content.Context
import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.DimensionBuilders.sp
import androidx.wear.protolayout.DimensionBuilders.wrap
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.LayoutElementBuilders.LayoutElement
import androidx.wear.protolayout.ModifiersBuilders
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.TileBuilders
import androidx.wear.tiles.TileService
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

/**
 * Tiles: Wear's version of the Apple Watch Smart Stack widgets, in the watch app's own look (Oliver, 31 Dec 2026): the hotel's or
 * destination's photo over the whole round screen with the words at its foot, or one full-screen colour (Sign.kt). With no photo,
 * black. A tap opens the matching page.
 *
 * Google's checklist says a tile's background is black (WO-V13); Oliver chose the full photo, as other apps' tiles have it. To go
 * back, let [ground] answer BLACK: every sign stands on black as it is.
 *
 * The photo goes to the tile as JPEG bytes (about 60 KB), well inside the tile renderer's limits; logos are the bundled 48 px
 * drawables, referenced by resource id.
 */
class TileFace(
    val page: String,
    val description: String,
    /** what to say, the fullest first: the first that stands whole inside the circle is drawn */
    val recipes: List<List<Part>>,
    val ground: Ground = Ground.BLACK,
    val pic: Pic? = null,
    val icon: Int? = null,
    val logoKey: String? = null,
    val days: List<Int> = emptyList(),
    val freshMs: Long = 30 * 60_000L,
    /** the comparison map: its finished picture fills the tile, the words sit at its foot */
    val map: Compare? = null,
    val apart: String? = null,
)

/** Wear OS's largest text setting */
private const val MAX_FONT = 1.24f

/** the width inside the round screen this far above or below its middle */
fun chord(radius: Float, away: Float): Float = if (away >= radius) 0f else 2 * kotlin.math.sqrt(radius * radius - away * away)
/** how tall a line really stands, as a share of its text size: Arabic, Farsi and Thai letters stand taller than ours */
fun rise(s: String, pen: android.graphics.Paint): Float = maxOf(1.22f, android.text.StaticLayout.Builder.obtain(s, 0, s.length, android.text.TextPaint(pen), 100_000)
    .setIncludePad(false).setUseLineSpacingFromFallbacks(true).build().height / pen.textSize)
/** the widest word: no word is ever broken in two, so it must fit a row by itself */
fun longest(words: List<String>, width: (String) -> Float): Float = words.maxOfOrNull { width(it.trim()) } ?: 0f

/** leaves out what there is nothing of */
fun recipe(vararg p: Part?): List<Part> = p.filterNotNull()
fun say(s: String?, size: Float, rows: Int = 2, color: Long = INK, min: Float = 12f): Part? =
    s?.takeIf { it.isNotBlank() }?.let { Say((1..rows).map { n -> s to n }, size, min, color) }
fun name(s: String, shorter: Boolean = false, size: Float = 18f): Part = Say(nameWords(s, shorter), size, 13f)

/** nothing to show yet: as the app's own empty pages */
fun emptyFace(page: String, title: String, sub: String?, icon: Int, description: String = title): TileFace {
    val mark = Beside(listOf(listOf(Mark("icon", 30f, 30f, APRICOT))))
    return TileFace(page, description, listOf(recipe(mark, say(title, 20f, 3), say(sub, 14f, 4, 0xFFF5F2ECL)), recipe(say(title, 20f, 3), say(sub, 14f, 4, 0xFFF5F2ECL)), recipe(say(title, 20f, 3))), icon = icon)
}

abstract class StayTile : TileService() {
    abstract fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace

    private fun current(): TileFace = face(this, SnapshotStore.load(this), System.currentTimeMillis())

    /** what the words stand on: with no photo to show, black */
    private fun ground(f: TileFace) = if (f.ground == Ground.PHOTO && PhotoStore.bitmap(this, f.pic, PhotoStore.FULL_AREA) == null) Ground.BLACK else f.ground
    /** the words are always sized for the largest text setting too, because a tile already drawn is not asked for again when the text
     *  size changes */
    private fun drawn(f: TileFace, screenDp: Float): Drawn = SignFit(screenDp, maxOf(resources.configuration.fontScale, MAX_FONT), ground(f)).find(f.recipes, this)
    private fun screen(dc: androidx.wear.protolayout.DeviceParametersBuilders.DeviceParameters): Float = (dc.screenHeightDp.takeIf { it > 0 } ?: resources.configuration.screenHeightDp).toFloat()

    private fun version(f: TileFace, top: Float): String =
        listOf("s2", PhotoStore.version(this, f.pic), ground(f).name, (top * 50).toInt(), f.logoKey ?: "", f.icon?.toString() ?: "", f.days.joinToString(), f.recipes.flatten().firstNotNullOfOrNull { (it as? Flown)?.tint }?.toString() ?: "", f.map?.let { CompareMap.version(this, it) } ?: "").joinToString("|").hashCode().toString()

    override fun onTileRequest(requestParams: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> {
        val f = current()
        val wide = screen(requestParams.deviceConfiguration)
        val sign = drawn(f, wide)
        return Futures.immediateFuture(
            TileBuilders.Tile.Builder()
                .setResourcesVersion(version(f, sign.top))
                .setFreshnessIntervalMillis(f.freshMs)
                .setTileTimeline(TimelineBuilders.Timeline.fromLayoutElement(layout(f, sign, wide)))
                .build()
        )
    }

    override fun onTileResourcesRequest(requestParams: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> {
        val f = current()
        val b = ResourceBuilders.Resources.Builder().setVersion(requestParams.version)
        fun bytes(id: String, data: ByteArray, side: Int) = b.addIdToImageMapping(id, ResourceBuilders.ImageResource.Builder().setInlineResource(
            ResourceBuilders.InlineImageResource.Builder().setData(data).setWidthPx(side).setHeightPx(side).setFormat(ResourceBuilders.IMAGE_FORMAT_UNDEFINED).build()).build())
        f.map?.let { CompareMap.draw(this, it, false, box = true) }?.let { PhotoStore.jpeg(it, 82) }?.let { bytes("map", it, CompareMap.SIDE) }
        if (f.ground == Ground.PHOTO) PhotoStore.tileBackground(this, f.pic, drawn(f, screen(requestParams.deviceConfiguration)).top)?.let { bytes("bg", it, PhotoStore.PHOTO_IMAGE_SIDE) }
        Logos.res(this, f.logoKey)?.let { id -> b.addIdToImageMapping("logo", resImage(id)) }
        f.icon?.let { b.addIdToImageMapping("icon", resImage(it)) }
        f.days.forEachIndexed { i, d -> b.addIdToImageMapping("wx$i", resImage(d)) }
        f.recipes.firstNotNullOfOrNull { r -> r.firstNotNullOfOrNull { it as? Flown } }?.let { bytes("plane", sideways(f.icon ?: R.drawable.ic_plane, it.tint), 64) }
        return Futures.immediateFuture(b.build())
    }

    private fun resImage(id: Int) = ResourceBuilders.ImageResource.Builder()
        .setAndroidResourceByResId(ResourceBuilders.AndroidImageResourceByResId.Builder().setResourceId(id).build()).build()

    /** the plane flying along its line, the way the words run; a boat or a train as it is */
    private fun sideways(icon: Int, tint: Long): ByteArray {
        val out = android.graphics.Bitmap.createBitmap(64, 64, android.graphics.Bitmap.Config.ARGB_8888)
        val c = android.graphics.Canvas(out)
        val rtl = android.text.TextUtils.getLayoutDirectionFromLocale(appLocale()) == android.view.View.LAYOUT_DIRECTION_RTL
        if (rtl) c.scale(-1f, 1f, 32f, 32f)
        if (icon == R.drawable.ic_plane) c.rotate(90f, 32f, 32f)
        getDrawable(icon)?.apply { setBounds(0, 0, 64, 64); setTint(tint.toInt()); draw(c) }
        return java.io.ByteArrayOutputStream().use { o -> out.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, o); o.toByteArray() }
    }

    private fun full(id: String): LayoutElement = LayoutElementBuilders.Image.Builder().setResourceId(id).setWidth(expand()).setHeight(expand())
        .setContentScaleMode(LayoutElementBuilders.CONTENT_SCALE_MODE_CROP).build()

    private fun layout(f: TileFace, sign: Drawn, screenDp: Float): LayoutElement {
        val ground = ground(f)
        val root = LayoutElementBuilders.Box.Builder().setWidth(expand()).setHeight(expand())
            .setModifiers(
                ModifiersBuilders.Modifiers.Builder()
                    .setBackground(ModifiersBuilders.Background.Builder().setColor(argb(ground.back.toInt())).build())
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
            root.addContent(full("map"))
            // the circle narrows towards the foot: CompareMap.foot sizes every line to the width it has there
            val foot = LayoutElementBuilders.Column.Builder().setWidth(expand()).setHeight(expand()).setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
                .addContent(LayoutElementBuilders.Spacer.Builder().setHeight(dp(screenDp * CompareMap.WORDS_TOP)).build())
            CompareMap.foot(f.map, f.apart, screenDp, maxOf(resources.configuration.fontScale, MAX_FONT)).forEach { l ->
                foot.addContent(LayoutElementBuilders.Text.Builder().setText(l.text).setMaxLines(3).setOverflow(LayoutElementBuilders.TEXT_OVERFLOW_TRUNCATE).setMultilineAlignment(LayoutElementBuilders.TEXT_ALIGN_CENTER)
                    .setFontStyle(LayoutElementBuilders.FontStyle.Builder().setSize(sp(l.sp)).setWeight(LayoutElementBuilders.FONT_WEIGHT_BOLD).setColor(argb((if (l.gold) APRICOT else 0xFFFFFFFFL).toInt())).build()).build())
            }
            return root.addContent(foot.build()).build()
        }
        if (ground == Ground.PHOTO) root.addContent(full("bg"))
        return root.addContent(sign.element).build()
    }
}

/** a hotel on its own photo, as the app's hotel pages: a word above, its score and logo, its name, a line */
fun hotelRecipes(ctx: Context, above: String?, score: Int?, logoKey: String?, title: String, line: String?, last: String? = null): List<List<Part>> {
    val plate = plateRow(score, logoMark(ctx, logoKey)); val top = say(above, 13f, 1); val low = say(line, 13f, 2); val end = say(last, 13f, 2)
    return listOf(recipe(top, plate, name(title), low, end), recipe(top, plate, name(title), low), recipe(plate, name(title), low), recipe(plate, name(title)), recipe(plate, name(title, true)))
}

/** Trip countdown: your next trip on its photo */
class TripTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        // travelling: the flight's Ongoing Activity is what's on, so the trip tile shows it (and opens on it)
        if (snap?.ongoing(now) != null) return flightFace(ctx, snap, now)
        timerFace(ctx)?.let { return it }
        val trip = snap?.upcomingTrip
            ?: return emptyFace("trips", t(if (snap == null) R.string.open_the_app else R.string.no_trip_yet), t(if (snap == null) R.string.no_phone else R.string.plan_on_phone), R.drawable.ic_suitcase, t(R.string.no_trip_planned))
        return tripFace(trip, now)
    }
}

private fun tripFace(trip: Trip, now: Long): TileFace {
        val start = trip.startMs()
        val big = when {
            start != null && start > now -> countdownText(start - now).let { if (start - now > 36 * 3_600_000L) it else t(R.string.in_x, it) }
            else -> trip.daysLeft(now)?.takeIf { it > 0 }?.let { farWords(it) }
        }
        val top = say(t(if (trip.isDemo) R.string.example_trip else if (start != null && start <= now) R.string.on_your_trip else R.string.next_trip), 13f, 1)
        val plate = plateRow(trip.tripScore, null); val count = say(big, 34f, 1, min = 20f)
        val line = say(listOfNotNull(trip.startLabel, tq(R.plurals.stops, trip.stopCount)).joinToString(" · "), 13f, 2)
        return TileFace("trips", listOfNotNull(trip.name, big).joinToString(", "), listOf(
            recipe(top, plate, count, name(trip.name), line), recipe(plate, count, name(trip.name), line), recipe(plate, count, name(trip.name)), recipe(plate, count, name(trip.name, true)), recipe(count, name(trip.name, true)), recipe(name(trip.name, true)),
        ), Ground.PHOTO, trip.cover, R.drawable.ic_suitcase, freshMs = 60 * 60_000L)
}

/** the hotel you are at, once the flight there is over */
private fun stayFace(ctx: Context, s: Stop): TileFace =
    TileFace("trips", "${s.name}, " + (s.stayOdds?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score)),
        hotelRecipes(ctx, t(R.string.your_hotel), s.stayOdds, s.logoKey, s.name, listOfNotNull(s.checkInLabel, tq(R.plurals.nights, s.nights)).joinToString(", ")),
        Ground.PHOTO, s.pic, R.drawable.ic_bed, s.logoKey, freshMs = 60 * 60_000L)

/** Tonight's stay: the Hotel score pick (tonight's or next hotel, swapping with the best near you) with its score */
class StayTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val h = snap?.hotelPick(now, ((now / 1_800_000L) % 2).toInt())
            ?: return emptyFace("trips", t(if (snap == null) R.string.open_the_app else R.string.save_a_hotel), t(if (snap == null) R.string.no_phone else R.string.its_score_here), R.drawable.ic_bed, t(R.string.no_hotel_yet))
        val parts = h.detail.split(" · ")
        return TileFace(h.id?.let { if (snap.known(it) != null) "hotel:$it" else "trips" } ?: "trips",
            "${h.name}, " + (h.stayOdds?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score)),
            hotelRecipes(ctx, parts.first(), h.stayOdds, h.logoKey, h.name, parts.drop(1).joinToString(" · ").ifBlank { null }),
            Ground.PHOTO, h.pic, R.drawable.ic_bed, h.logoKey)
    }
}

/** Flight board: the app's flight page, one big thing at a time, with the flight's code, terminal and seat */
class FlightTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace =
        if (snap?.ongoing(now) == null) timerFace(ctx) ?: flightFace(ctx, snap, now) else flightFace(ctx, snap, now)
}

/** the flight timer while it runs, ticking on the tile, so the tile points at that Ongoing Activity too */
fun timerFace(ctx: Context): TileFace? {
    val start = FlightTimer.startedAt(ctx).takeIf { it > 0 } ?: return null
    return TileFace("flights", t(R.string.flight_timer), listOf(recipe(say(t(R.string.flight_timer), 16f), Ticking(start, 36f))), icon = R.drawable.ic_plane, freshMs = 60 * 60_000L)
}

/** the flight tile's face; the Trips tile shows it too while you're travelling, so the tile in the carousel points at
 *  the flight's Ongoing Activity (Wear quality, 1.4.9 rejected 21 Dec). The colours are FlightStage's in BigPages.kt */
fun flightFace(ctx: Context, snap: Snapshot?, now: Long): TileFace {
    val b = snap?.boardNow(now)
    // the last flight is over: the hotel you are at, else the trip, never "add a flight" (N367)
    if (b == null && snap?.flown(now) == true) (snap.hotelNow(now)?.let { stayFace(ctx, it) } ?: snap.upcomingTrip?.let { tripFace(it, now) })?.let { return it }
    if (b == null) return emptyFace("flights", t(R.string.no_flights_today), t(if (snap == null) R.string.no_phone else R.string.add_a_flight), R.drawable.ic_plane)
    val f = Flying(b, snap.legFor(b))
    val stage = b.stage(now); val st = boardStatus(b, now)
    val leaves = t(R.string.departs_in_x, gap(b.departMs - now, now)); val landed = b.landedTime(now); val belt = b.belt(now)
    val code = codeRow(ctx, b.airlineLogoKey, b.flightCode, modeIcon(b.mode))
    val gate = b.gate?.takeIf { it.isNotBlank() }
    fun seat() = b.seat?.takeIf { it.isNotBlank() }?.let { t(R.string.f_seat) + " " + it }
    // the word for how it is going, only once it says more than the big number does
    val going = if (b.liveKnown || (b.delayMinutes ?: 0) >= 5 || stage == Stage.BOARDING) st else null
    val before = listOfNotNull(b.terminal?.takeIf { it.isNotBlank() }?.let(::terminalShort), seat()).joinToString(" · ").ifBlank { null }
    val time = clock24(b.arriveTime)?.substringBefore(" ")?.takeIf { it.isNotBlank() && !b.arriveUnknown }
    // drawn again the moment the flight says something else; every minute in the last quarter of an hour, when a minute matters
    val turn = snap.flightTurns(now).firstOrNull()?.let { it - now + 1_000L } ?: Long.MAX_VALUE
    val close = listOf(b.departMs - now, if (b.arriveUnknown) -1 else b.arriveMs - now).any { it in 0..15 * 60_000L } || (stage == Stage.LANDED && f.homeNow(now) != null)
    val fresh = minOf(if (close) 60_000L else 5 * 60_000L, turn).coerceAtLeast(20_000L)
    val said = "${b.flightCode} ${st.words}, " + t(R.string.a_to_b, b.fromCode, b.toCode)
    fun face(ground: Ground, line: String, recipes: List<List<Part>>, pic: Pic? = null, sign: Int = modeIcon(b.mode)) = TileFace("flights", "$said. $line", recipes + listOf(recipe(say(b.flightCode, 15f, 1), say(st.words, 18f, 3)), recipe(say(st.words, 16f, 3))), ground, pic, icon = sign, logoKey = b.airlineLogoKey, freshMs = fresh)
    fun sign(ground: Ground, top: String, big: String, size: Float, foot: String?, extra: String?, extraColor: Long = INK, last: String? = null, color: Long = INK): TileFace {
        val a = say(top, 18f, 2); val g = say(big, size, if (size < 40f) 3 else 1, color, if (size < 40f) 16f else 22f); val c = say(foot, 16f, 2); val d = say(extra, 14f, 2, extraColor); val e = say(last, 14f, 1, SOFT)
        return face(ground, foot ?: "", listOf(recipe(code, a, g, c, d, e), recipe(code, a, g, c, d), recipe(a, g, c, d, e), recipe(code, a, g, c), recipe(a, g, c, d), recipe(a, g, c), recipe(a, g), recipe(g)))
    }
    /** the time left as one big number, "2h 30m" in letters every language fits when its own words are too long */
    fun long(ms: Long, size: Float, ink: Long): Part { val m = maxOf(1L, (ms + 59_999) / 60_000); return Say(listOfNotNull(gap(ms, now), if (m >= 60) "${m / 60}h" + (if (m % 60 > 0) " ${m % 60}m" else "") else null).distinct().map { it to 1 }, size, 18f, ink) }
    val boards = t(R.string.st_boarding).takeIf { stage == Stage.BOARDING }; val lateWords = b.delayMinutes?.takeIf { it >= 5 }?.let { t(R.string.st_delayed, gap(it * 60_000L, now)) }
    return when {
        stage == Stage.CANCELLED -> sign(Ground.BLACK, f.way ?: "", t(R.string.st_cancelled), 34f, t(R.string.check_airline).tied(), null, color = RED)
        stage == Stage.DIVERTED -> sign(Ground.BLACK, "", t(R.string.st_diverted), 34f, b.said.goes?.let { t(R.string.now_to_x, it) } ?: f.way, t(R.string.check_airline).tied())
        belt != null -> sign(Ground.TEAL, t(R.string.fl_belt), belt, 78f, b.landedTime(now)?.let { t(R.string.fl_landed_x, it) }, b.hotelName?.let { t(R.string.next_x, it) })
        stage == Stage.LANDED || stage == Stage.OVER -> sign(Ground.BLACK, if (landed == null) "" else t(if (b.isFlight) R.string.st_landed else R.string.st_arrived), landed ?: t(if (b.isFlight) R.string.st_landed else R.string.st_arrived), if (landed != null) 52f else 38f, f.place, f.homeAt(now) ?: b.hotelName?.let { t(R.string.next_x, it) }, SOFT, last = b.hotelName?.takeIf { f.homeAt(now) != null }?.let { t(R.string.next_x, it) })
        stage != Stage.BEFORE && stage != Stage.BOARDING -> {
            val tint = if (stage == Stage.DUE) airTint(b, now).let { if (it == PLAIN) INK else it } else if (f.timetableOnly || stage == Stage.WAITING) INK else flightTint(b.delayMinutes)
            val left = b.arriveMs - now
            val counts = stage == Stage.AIR && !b.arriveUnknown
            val due = stage == Stage.DUE && time != null
            val leavesAt = clock24(b.departTime)?.substringBefore(" ")?.ifBlank { null }
            val top = say(if (counts) t(if (f.flies) R.string.lands_in else R.string.arrives_in) else if (due) dueWords(b) else null, 16f, if (due) 2 else 1, tint)
            val big = when {
                counts -> long(left, 40f, tint)
                due -> long(left, 40f, tint)
                // no landing time: when it was due to leave is all that is known
                stage == Stage.DUE -> say(dueWords(b), 26f, 3, tint, 16f)
                stage == Stage.WAITING -> say(st.words.tied(), 24f, 3, tint, 15f)
                else -> say(st.words, 30f, 3, tint, 18f)
            }
            val fly = Flown(b.progress(now), if (tint == INK) 0xFFFFFFFFL else tint)
                        fun stamp(c: Pair<String, String?>?, w: String) = c?.let { listOfNotNull(it.first, it.second).joinToString(" ") + " " + w }
            val here = if (due) null else say(stamp(f.here, f.place), 15f, 2); val home = say(stamp(f.home, t(R.string.at_home)), 14f, 1, SOFT)
            // large words on a small watch: both clocks in short, never the home one left out
            val hereShort = if (due) null else f.here?.let { say("${it.first} ${b.toCode}", 15f, 1) }; val homeShort = f.home?.let { say(it.first + " " + t(R.string.at_home), 14f, 1, SOFT) }
            // where the plane is, how high and how fast (Oliver, 1 Jan 2027), on one line or two; an old place only with its time
            val plane = b.plane(now)?.takeIf { stage != Stage.LANDING }
            fun one(l: List<String>?, size: Float) = l?.takeIf { it.isNotEmpty() }?.let { Say(it.map { s -> s to 1 }, size, 12f, INK) }
            val lines = plane?.lines(now); val two = plane?.two(now)
            val full = one(lines?.take(1), 14f); val some = one(lines, 14f)
            val where = one(two?.first, 15f); val how = one(two?.second?.let { listOf(it) }, 14f)
            val recipes = ArrayList<List<Part>>()
            // "2 hours, 30 minutes" wherever it fits beside all the rest, else "2h 30m" below (Oliver, 1 Jan 2027)
            val words = if (counts || due) gapWords(left)?.let { say(it, 26f, 1, tint, 15f) } else null
            if (words != null) { recipes += recipe(code, top, words, fly, full, here, home); recipes += recipe(top, words, fly, full, here, home); recipes += recipe(top, words, fly, full, hereShort, homeShort) }
            if (full != null) {
                recipes += recipe(code, top, big, fly, full, here, home)
                recipes += recipe(top, big, fly, full, here, home)
                recipes += recipe(top, big, fly, full, hereShort, homeShort)
                // a small watch with large words: the three facts go above the number, where the screen is widest
                recipes += recipe(full, big, hereShort, homeShort)
                if (where != null) recipes += recipe(where, how, if (counts) long(left, 30f, tint) else big, hereShort, homeShort)
                if (where != null) { recipes += recipe(top, big, fly, where, how, hereShort, homeShort); recipes += recipe(top, big, where, how, hereShort, homeShort); recipes += recipe(big, where, how, hereShort, homeShort) }
                recipes += recipe(top, big, fly, some, hereShort, homeShort)
                recipes += recipe(top, big, some, hereShort, homeShort)
                recipes += recipe(big, fly, some, hereShort, homeShort)
                recipes += recipe(big, some, hereShort, homeShort)
            }
            recipes += listOf(recipe(code, top, big, fly, here, home), recipe(top, big, fly, here, home), recipe(top, big, fly, hereShort, homeShort), recipe(big, fly, hereShort, homeShort), recipe(top, big, fly, here, if (due) homeShort else null), recipe(top, big, here, if (due) homeShort else null), recipe(top, big), recipe(big))
            val spoken = listOfNotNull(if (counts) t(if (b.isFlight) R.string.lands_in_x else R.string.arrives_in_x, countdownText(left)) else if (stage == Stage.WAITING) leavesAt?.let { t(R.string.departs_x, it) } else null, lines?.firstOrNull()).joinToString(". ").ifBlank { st.words }
            face(if (b.isFlight) Ground.PHOTO else Ground.BLACK, spoken, recipes, if (b.isFlight) snap.airPic(b, now) else null, b.part(now)?.icon ?: modeIcon(b.mode))
        }
        gate != null && f.gateWas != null -> sign(Ground.CARE, t(R.string.fl_gate_new), gate, 78f, listOfNotNull(t(R.string.fl_was, f.gateWas ?: ""), boards).joinToString(" · "), leaves, last = before)
        gate != null -> sign(Ground.TEAL, t(R.string.fl_gate), gate, 78f, leaves, if (boards != null) listOfNotNull(boards, lateWords).joinToString(" · ") else going?.words ?: before, last = before.takeIf { going != null })
        else -> {
            val wait = say(boards ?: if (f.gateComes(now)) t(R.string.fl_gate_wait) else f.way ?: f.place, 14f, 2, SOFT)
            val top = say(t(R.string.departs_in), 16f, 1); val big = if (b.departMs - now < DAY_BEFORE) long(b.departMs - now, 42f, INK) else say(gap(b.departMs - now, now), 42f, 1, min = 22f)
            val how = if (boards != null) say(lateWords, 14f, 2, flightTint(b.delayMinutes)) else going?.let { say(it.words, 14f, 2, if (it.color == PLAIN) INK else it.color) }; val facts = say(before, 14f, 1, SOFT)
            val words = if (b.departMs - now < DAY_BEFORE) gapWords(b.departMs - now)?.let { say(it, 32f, 1, min = 17f) } else null
            val inWords = if (words == null) emptyList() else listOf(recipe(code, top, words, how, wait, facts), recipe(code, top, words, how, wait), recipe(top, words, how, wait))
            face(Ground.BLACK, leaves, inWords + listOf(recipe(code, top, big, how, wait, facts), recipe(code, top, big, how, wait), recipe(top, big, how, wait), recipe(top, big, how), recipe(top, big)))
        }
    }
}

/** Best near you: the highest-scoring hotel close by, on its photo */
class NearYouTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val near = snap?.nearby.orEmpty()
        val h = near.firstOrNull()
            ?: return emptyFace("nearby", t(R.string.nothing_near), t(if (snap == null) R.string.no_phone else R.string.turn_on_location), R.drawable.ic_near, t(R.string.no_near_yet))
        return TileFace("nearby", t(R.string.best_near_you) + ": ${h.name}, " + (h.stayOdds?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score)),
            hotelRecipes(ctx, t(R.string.best_near_you), h.stayOdds, h.logoKey, h.name, h.location.ifBlank { h.country }, near.getOrNull(1)?.let { t(R.string.then_x, "${shortName(it.name)} ${pct(it.stayOdds)}") }),
            Ground.PHOTO, h.pic, R.drawable.ic_near, h.logoKey)
    }
}

/** Trip weather: today at the hotel you're at (or the next), and the next three days */
class WeatherTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val wx = snap?.tripWeather
        val s = wx?.current(now)
        val days = if (wx != null && s != null) wx.daysAhead(s, now) else emptyList()
        val d = days.firstOrNull()
        if (wx == null || s == null || d == null) return emptyFace("weather", t(R.string.no_forecast), t(if (snap == null) R.string.no_phone else R.string.add_dates), R.drawable.ic_wx_partly, t(R.string.no_trip_weather))
        val sky = Beside(listOf(listOf(Mark("icon", 28f, 28f, INK), Word(wx.temp(d.hi), 36f, 22f))), 6f)
        val low = say(t(R.string.low_x, wx.temp(d.lo)) + (if (d.rain >= 30) " · " + t(R.string.rain_pct, d.rain) else "") + (s.sea?.let { " · " + t(R.string.sea_x, wx.temp(it)) } ?: ""), 13f, 1)
        val next = days.drop(1).take(3); val ahead = next.takeIf { it.isNotEmpty() }?.let { l -> Days(l.map { dayLetter(it.date) to wx.temp(it.hi) }) }
        return TileFace("weather", "${s.place}: ${Wx.words(d.code)}, ${wx.temp(d.hi)}", listOf(
            recipe(sky, name(s.place), low, ahead), recipe(sky, name(s.place), ahead), recipe(sky, name(s.place, true), ahead), recipe(sky, name(s.place), low), recipe(sky, name(s.place, true)),
        ), Ground.PHOTO, s.pic, Wx.icon(d.code), days = next.map { Wx.icon(it.code) }, freshMs = 60 * 60_000L)
    }
}

/** Taxi card: tonight's hotel in the local script, black on white for the driver, one tap to the full card */
class TaxiTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val stop = snap?.currentStop(now, demo = true)
            ?: return emptyFace("taxi", t(R.string.page_taxi), t(if (snap == null) R.string.no_phone else R.string.add_trip_on_phone), R.drawable.ic_car)
        val ex = snap.extras?.stay(stop.id)
        val lang = ex?.lang ?: TaxiWords.lang(stop.country)
        val local = ex?.localName?.takeIf { it.isNotBlank() && it != stop.name }
        val accent = 0xFFC2410CL
        val head = ex?.head ?: TaxiWords.head(lang, stop.country) ?: "Please take me to"
        val ask = Beside(listOf(listOf(Mark("icon", 13f, 13f, accent), Word(head, 13f, 12f, accent)), listOf(Word(head, 13f, 12f, accent))), 4f)
        val big = Say(nameWords(local ?: stop.name, false), 28f, 14f); val mark = logoMark(ctx, stop.logoKey, 13f, 6f)?.let { Beside(listOf(listOf(it))) }
        val also = say(if (local != null) stop.name else stop.place, 13f, 2, SOFT); val tap = say(t(R.string.tap_show_driver), 12f, 2, SOFT)
        return TileFace("taxi", t(R.string.taxi_card_for, stop.name), listOf(recipe(ask, big, mark, also, tap), recipe(ask, big, mark, also), recipe(ask, big, also), recipe(ask, big), recipe(big)),
            Ground.PAPER, icon = R.drawable.ic_car, logoKey = stop.logoKey, freshMs = 3 * 3_600_000L)
    }
}

/** Comparison map: the two hotels you last compared on a satellite picture, how far apart and which is closest to the airport */
class CompareTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val c = snap?.compare
            ?: return emptyFace("compare", t(R.string.compare_two), t(if (snap == null) R.string.no_phone else R.string.tap_compare), R.drawable.ic_compare, t(R.string.no_comparison))
        val sa = c.a.stayOdds ?: 0; val sb = c.b.stayOdds ?: 0
        val far = CompareMap.apart(c, snap.miles)?.let { t(R.string.x_apart, it) }
        // no picture yet (offline, or no positions): the leader on its own photo
        val lead = if (sb > sa) c.b else c.a; val other = if (sb > sa) c.a else c.b
        return TileFace("compare",
            "${c.a.name} ${pct(c.a.stayOdds)}, ${c.b.name} ${pct(c.b.stayOdds)}" + (far?.let { ", $it" } ?: "") + (CompareMap.words(c)?.let { (n, l) -> ". $n: $l" } ?: ""),
            hotelRecipes(ctx, t(R.string.head_to_head), lead.stayOdds, lead.logoKey, lead.name, "${shortName(other.name)} ${pct(other.stayOdds)}", far),
            Ground.PHOTO, lead.pic, R.drawable.ic_compare, lead.logoKey, freshMs = 6 * 3_600_000L, map = c, apart = far)
    }
}

val TILE_SERVICES = listOf(
    TripTileService::class.java, StayTileService::class.java, FlightTileService::class.java,
    NearYouTileService::class.java, WeatherTileService::class.java, TaxiTileService::class.java, CompareTileService::class.java,
    MyWidgetTileService::class.java,
)

@Suppress("unused") private val keepWrap = wrap()
