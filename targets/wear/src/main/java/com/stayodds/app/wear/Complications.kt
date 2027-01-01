package com.stayodds.app.wear

import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.drawable.Icon
import android.os.Build
import androidx.wear.protolayout.expression.DynamicBuilders.DynamicInstant
import androidx.wear.watchface.complications.data.ColorRamp
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationText
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.CountDownTimeReference
import androidx.wear.watchface.complications.data.GoalProgressComplicationData
import androidx.wear.watchface.complications.data.LongTextComplicationData
import androidx.wear.watchface.complications.data.MonochromaticImage
import androidx.wear.watchface.complications.data.MonochromaticImageComplicationData
import androidx.wear.watchface.complications.data.NoDataComplicationData
import androidx.wear.watchface.complications.data.PhotoImageComplicationData
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.RangedValueComplicationData
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.data.SmallImage
import androidx.wear.watchface.complications.data.SmallImageComplicationData
import androidx.wear.watchface.complications.data.SmallImageType
import androidx.wear.watchface.complications.data.TimeDifferenceComplicationText
import androidx.wear.watchface.complications.data.TimeDifferenceStyle
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceUpdateRequester
import androidx.wear.watchface.complications.datasource.ComplicationDataTimeline
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import androidx.wear.watchface.complications.datasource.SuspendingTimelineComplicationDataSourceService
import androidx.wear.watchface.complications.datasource.TimeInterval
import androidx.wear.watchface.complications.datasource.TimelineEntry
import java.time.Instant
import java.util.concurrent.TimeUnit
import java.time.temporal.ChronoUnit
import java.time.ZoneId

/**
 * One description of a complication, turned into whichever shape the watch face asks for. Same idea as the Apple
 * Watch's circular, corner, inline and rectangular complications:
 * - SHORT_TEXT: `short` with `shortTitle` (circular and corner slots)
 * - LONG_TEXT: `long` with `longTitle` (the rectangular slot)
 * - RANGED_VALUE: a ring (`ring`) around `ringText` (Apple's gauges); flights move it by themselves in the air
 * - GOAL_PROGRESS: packing and passport, a ring towards a goal
 * - MONOCHROMATIC_IMAGE: the icon alone
 * - SMALL_IMAGE: the hotel's own photo (SmallImageType.PHOTO) at 36,000 px, else the icon
 * - PHOTO_IMAGE: the hotel's photo 454 x 454 as JPEG bytes, sharp as a full-screen face background
 * Long text slots also carry the photo (400 x 400 JPEG) as their small image, so faces can put the hotel behind or
 * beside the text, as the Apple Watch's photo complications do.
 */
data class Spec(
    val short: ComplicationText,
    val shortTitle: ComplicationText?,
    val long: ComplicationText,
    val longTitle: ComplicationText?,
    val description: String,
    val icon: Int,
    val pic: Pic? = null,
    val ring: Ring? = null,
    val ringText: ComplicationText? = null,
    val goal: Pair<Float, Float>? = null,
)

/** a ring's value; with `fromMs`/`toMs` it fills by itself between those moments (a flight in the air) */
data class Ring(val value: Float, val min: Float, val max: Float, val colors: IntArray = intArrayOf(APRICOT.toInt(), CORAL.toInt()), val fromMs: Long? = null, val toMs: Long? = null)

fun plain(s: String): ComplicationText = PlainComplicationText.Builder(s).build()

/** a live countdown the face redraws itself: "5h 12m", "3d"; `around` wraps it ("In ^1") */
fun countdown(atMs: Long, around: String? = null, style: TimeDifferenceStyle = TimeDifferenceStyle.SHORT_DUAL_UNIT): ComplicationText {
    // the face editor draws previews at its own fixed time, so a live countdown there would read "Now": write it out
    // and the system's own countdown knows no months: months away it is written out too (refreshed every hour)
    val now = System.currentTimeMillis()
    if (inPreview.get() == true || isFar(atMs, now)) {
        val left = if (style == TimeDifferenceStyle.SHORT_SINGLE_UNIT) shortLeft(atMs, now) ?: t(R.string.short_now) else countdownText(atMs - now)
        return plain(around?.replace("^1", left) ?: left)
    }
    if (style == TimeDifferenceStyle.SHORT_SINGLE_UNIT) return oneUnit(atMs)
    return TimeDifferenceComplicationText.Builder(style, CountDownTimeReference(Instant.ofEpochMilli(atMs)))
        .apply { around?.let { setText(it) } }
        .build()
}

private const val HOUR = 3_600_000L

/** the moment a box is being drawn for (its later steps are drawn ahead of time), and what it counts down to */
class DrawnFor(val at: Long, val to: MutableSet<Long> = HashSet())
val drawingFor: ThreadLocal<DrawnFor?> = ThreadLocal()

/** one short unit, for a ring or a small box: "2d", "5h", "40m". Wear OS rounds one unit up ("3d" for 2d 4h, "2h" for 1h 10m,
 *  1 Jan 2027) and two units run over the ring, so: days by the calendar as the phone counts them, then whole hours, then minutes */
private fun oneUnit(atMs: Long): ComplicationText {
    val d = drawingFor.get(); d?.to?.add(atMs)
    val now = d?.at ?: System.currentTimeMillis(); val left = atMs - now
    if (left >= 24 * HOUR) return plain(shortDays(maxOf(1, ChronoUnit.DAYS.between(localDay(now), localDay(atMs)).toInt())))
    val hours = left >= HOUR
    return TimeDifferenceComplicationText.Builder(TimeDifferenceStyle.SHORT_SINGLE_UNIT, CountDownTimeReference(Instant.ofEpochMilli(if (hours) atMs - 59 * 60_000L else atMs)))
        .setMinimumTimeUnit(if (hours) TimeUnit.HOURS else TimeUnit.MINUTES).build()
}

/** when `oneUnit` changes unit, and the midnight that takes a day off */
private fun unitChanges(to: Set<Long>, now: Long): List<Long> =
    to.flatMap { listOf(it - 24 * HOUR, it - HOUR) } + localDay(now).plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()

/** true while a gallery preview is being built */
val inPreview: ThreadLocal<Boolean> = ThreadLocal()

/** a ring that fills as the moment comes closer: empty `spanMs` out, full when it's time */
fun approachRing(atMs: Long, now: Long, spanMs: Long = 7 * 86_400_000L): Ring {
    val left = (atMs - now).coerceIn(0L, spanMs)
    return Ring((spanMs - left).toFloat() / 60_000f, 0f, spanMs / 60_000f)
}

fun tapFor(ctx: Context, page: String): PendingIntent = PendingIntent.getActivity(
    ctx, page.hashCode(), MainActivity.intent(ctx, page), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
)

private const val CARD_SIDE = 400

/** builds the complication data for one shape; photos are decoded once per request and shared */
class Shapes(private val ctx: Context, private val preview: Boolean) {
    private val photos = HashMap<String, Bitmap?>()

    private fun photo(pic: Pic?, area: Int): Bitmap? {
        pic ?: return null
        val k = "${pic.imageKey}|${pic.regionKey}|$area"
        return photos.getOrPut(k) { PhotoStore.bitmap(ctx, pic, area) }
    }

    private fun small(spec: Spec): SmallImage {
        val b = photo(spec.pic, PhotoStore.COMPLICATION_AREA)
        return if (b != null) SmallImage.Builder(Icon.createWithBitmap(PhotoStore.cover(b, 189, 189)), SmallImageType.PHOTO).build()
        else SmallImage.Builder(Icon.createWithResource(ctx, faceIcon(spec.icon)), SmallImageType.ICON).build()
    }

    /**
     * The photo behind a long text card (Apple's photo complication with text over it): 400 x 400 so a face can fill a
     * full-width card without blowing it up, sent as JPEG bytes so it stays small over the binder.
     */
    private fun card(spec: Spec): SmallImage {
        val b = photo(spec.pic, PhotoStore.PHOTO_IMAGE_AREA) ?: return small(spec)
        val jpg = PhotoStore.jpeg(PhotoStore.cover(b, CARD_SIDE, CARD_SIDE))
        return SmallImage.Builder(Icon.createWithData(jpg, 0, jpg.size), SmallImageType.PHOTO).build()
    }

    fun build(spec: Spec, type: ComplicationType, tap: PendingIntent?): ComplicationData {
        val desc = plain(spec.description)
        val mono = MonochromaticImage.Builder(Icon.createWithResource(ctx, faceIcon(spec.icon))).build()
        val hasPhoto = spec.pic != null && photo(spec.pic, PhotoStore.COMPLICATION_AREA) != null
        return when (type) {
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(spec.short, desc)
                .apply { spec.shortTitle?.let { setTitle(it) } }
                .setMonochromaticImage(mono)
                .setTapAction(tap).build()
            ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(spec.long, desc)
                .apply { spec.longTitle?.let { setTitle(it) } }
                .setMonochromaticImage(mono)
                .apply { if (hasPhoto) setSmallImage(card(spec)) }
                .setTapAction(tap).build()
            ComplicationType.RANGED_VALUE -> {
                val r = spec.ring ?: Ring(0f, 0f, 100f) // nothing to show yet: an empty ring around the short text, never a blank slot
                val b = if (r.fromMs != null && r.toMs != null && Build.VERSION.SDK_INT >= 33 && !preview) {
                    // fills by itself: minutes since take-off, read from the watch's own clock
                    val dyn = DynamicInstant.withSecondsPrecision(Instant.ofEpochMilli(r.fromMs))
                        .durationUntil(DynamicInstant.platformTimeWithSecondsPrecision()).toIntSeconds().asFloat().div(60f)
                    RangedValueComplicationData.Builder(dyn, r.value.coerceIn(r.min, r.max), r.min, r.max, desc)
                } else RangedValueComplicationData.Builder(r.value.coerceIn(r.min, r.max), r.min, r.max, desc)
                b.setText(spec.ringText ?: spec.short)
                    .apply { spec.shortTitle?.let { setTitle(it) } }
                    .setMonochromaticImage(mono)
                    .setColorRamp(ColorRamp(r.colors, r.colors.size > 1))
                    .setTapAction(tap).build()
            }
            ComplicationType.GOAL_PROGRESS -> {
                val (v, goal) = spec.goal ?: (0f to 1f)
                GoalProgressComplicationData.Builder(v, maxOf(goal, 0.01f), desc)
                    .setText(spec.ringText ?: spec.short)
                    .apply { spec.shortTitle?.let { setTitle(it) } }
                    .setMonochromaticImage(mono)
                    .setColorRamp(ColorRamp(intArrayOf(APRICOT.toInt(), CORAL.toInt()), true))
                    .setTapAction(tap).build()
            }
            ComplicationType.MONOCHROMATIC_IMAGE -> MonochromaticImageComplicationData.Builder(mono, desc).setTapAction(tap).build()
            ComplicationType.SMALL_IMAGE -> SmallImageComplicationData.Builder(small(spec), desc).setTapAction(tap).build()
            ComplicationType.PHOTO_IMAGE -> {
                // full screen sharp on a 454 px watch: sent as JPEG bytes, so a big photo stays small over the binder
                val b = photo(spec.pic, PhotoStore.PHOTO_IMAGE_AREA) ?: photo(Pic(null, null, "thailand"), PhotoStore.PHOTO_IMAGE_AREA) ?: return NoDataComplicationData()
                val jpg = PhotoStore.jpeg(PhotoStore.cover(b, PhotoStore.PHOTO_IMAGE_SIDE, PhotoStore.PHOTO_IMAGE_SIDE))
                PhotoImageComplicationData.Builder(Icon.createWithData(jpg, 0, jpg.size), desc).setTapAction(tap).build()
            }
            else -> NoDataComplicationData()
        }
    }
}

/**
 * The base of the twelve StayOdds complications. Each gives a Spec for a moment; the base adds a timeline entry for each
 * moment the complication changes by itself (take-off, landing, midnight), so the face moves on with the phone away.
 */
abstract class StayComplication : SuspendingTimelineComplicationDataSourceService() {
    /** the app page a tap opens */
    abstract fun page(snap: Snapshot?, now: Long): String
    /** what to show at `now`; `snap` is null before the phone has synced */
    abstract fun spec(snap: Snapshot?, now: Long): Spec
    /** the gallery preview, from sample data */
    abstract fun sample(now: Long): Spec
    /** future moments (ms) when the complication changes by itself, within the next 12 hours */
    open fun moments(snap: Snapshot?, now: Long): List<Long> = emptyList()

    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationDataTimeline? {
        val now = System.currentTimeMillis()
        val snap = SnapshotStore.load(this)
        val shapes = Shapes(this, preview = false)
        val type = request.complicationType
        val seen = HashSet<Long>()
        fun at(t: Long): Spec { val d = DrawnFor(t, seen); drawingFor.set(d); try { return spec(snap, t) } finally { drawingFor.remove() } }
        val first = shapes.build(at(now), type, tapFor(this, page(snap, now)))
        fun soon(l: List<Long>) = l.filter { it > now && it < now + 12 * HOUR }.distinct().sorted()
        val own = soon(moments(snap, now)).take(6)
        // only the small boxes show one unit, and they carry no photo, so the extra steps weigh nothing
        val small = type == ComplicationType.SHORT_TEXT || type == ComplicationType.RANGED_VALUE || type == ComplicationType.GOAL_PROGRESS
        val times = if (!small) own else { own.forEach { at(it + 1000) }; soon(own + unitChanges(seen, now)).take(12) }
        val entries = times.mapIndexed { i, t ->
            val end = times.getOrNull(i + 1) ?: (now + 24 * 3_600_000L)
            TimelineEntry(TimeInterval(Instant.ofEpochMilli(t), Instant.ofEpochMilli(end)), shapes.build(at(t + 1000), type, tapFor(this, page(snap, t + 1000))))
        }
        return ComplicationDataTimeline(first, entries)
    }

    override fun getPreviewData(type: ComplicationType): ComplicationData? {
        inPreview.set(true)
        try { return Shapes(this, preview = true).build(sample(System.currentTimeMillis()), type, null) } finally { inPreview.set(false) }
    }
}

/** every StayOdds complication, so a new snapshot or photo refreshes them all */
val COMPLICATION_SERVICES = listOf(
    CountdownComplicationService::class.java,
    HotelScoreComplicationService::class.java,
    NextLegComplicationService::class.java,
    NearYouComplicationService::class.java,
    TaxiComplicationService::class.java,
    WeatherComplicationService::class.java,
    TopPickComplicationService::class.java,
    FlightBoardComplicationService::class.java,
    CompareComplicationService::class.java,
    PassportComplicationService::class.java,
    WindowSeatComplicationService::class.java,
    PriceWatchComplicationService::class.java,
    PackingComplicationService::class.java,
    MyWidgetComplicationService::class.java,
)

fun refreshComplications(context: Context) {
    for (c in COMPLICATION_SERVICES) {
        try { ComplicationDataSourceUpdateRequester.create(context, ComponentName(context, c)).requestUpdateAll() } catch (_: Throwable) {}
    }
}

/** on a watch face the plain plane is the sign for aeroplane mode, so a flight shows the plane taking off (Oliver, 24 Dec) */
fun faceIcon(icon: Int): Int = if (icon == R.drawable.ic_plane) R.drawable.ic_takeoff else icon
