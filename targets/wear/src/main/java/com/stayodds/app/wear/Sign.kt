package com.stayodds.app.wear

import android.content.Context
import android.graphics.Paint
import android.graphics.Typeface
import android.icu.text.BreakIterator
import android.icu.util.ULocale
import android.text.TextPaint
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.DimensionBuilders.sp
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.LayoutElementBuilders.LayoutElement
import androidx.wear.protolayout.ModifiersBuilders
import androidx.wear.protolayout.TypeBuilders
import androidx.wear.protolayout.expression.DynamicBuilders.DynamicInstant
import androidx.wear.protolayout.expression.DynamicBuilders.DynamicInt32
import androidx.wear.protolayout.expression.DynamicBuilders.DynamicString
import kotlin.math.abs

// A tile in the watch app's own look (Oliver, 31 Dec 2026: "adjust to make your own widget as well, so it follows the same path"):
// a photo over the whole round screen with the words at its foot, as HotelPage in BigPages.kt, or one full-screen colour with one
// big thing on it, as FlightStage. RoundPage's rule holds here too: every line is measured against the round edge before it is
// drawn, at the smallest and at the largest text (a tile already drawn is not asked for again when the text size changes).

/** what the words stand on: the same colours, for the same reasons, as in the app */
enum class Ground(val back: Long, val ink: Long, val soft: Long) {
    PHOTO(0xFF000000, 0xFFFFFFFF, 0xFFFFFFFF),
    BLACK(0xFF000000, 0xFFFFFFFF, 0xFFC4B9AD),
    TEAL(0xFF0B6E73, 0xFFFFFFFF, 0xFFFFFFFF),
    CARE(0xFFFFE3B8, 0xFF5A2E05, 0xFF5A2E05),
    SUN(0xFFF9C74F, 0xFF0F2B33, 0xFF0F2B33),
    OURS(0xFFE8501A, 0xFFFFFFFF, 0xFFFFFFFF),
    PAPER(0xFFFFFFFF, 0xFF111111, 0xFF55504A),
}

/** a colour of the ground itself, or one of its own (anything else) */
const val INK = 0L
const val SOFT = 1L

/** something standing in a row beside others */
sealed interface Bit
/** words that never break; on the white plate when they are a score, which is always our orange */
class Word(val s: String, val max: Float, val min: Float = 12f, val color: Long = INK, val plate: Boolean = false) : Bit
/** a picture from the tile's resources; `tint` null keeps its own colours; `pill` puts it on a white plate */
class Mark(val res: String, val w: Float, val h: Float, val tint: Long? = null, val pill: Boolean = false) : Bit

sealed interface Part
/** words on as many rows as each wording may take, the fullest wording first */
class Say(val words: List<Pair<String, Int>>, val max: Float, val min: Float = 12f, val color: Long = INK) : Part
/** things side by side; when they are too wide together, the next set is tried */
class Beside(val sets: List<List<Bit>>, val gap: Float = 7f) : Part
/** the plane on its line, the flown part in the flight's colour */
class Flown(val share: Float, val tint: Long) : Part
/** the next days' weather: letter, icon, warmest */
class Days(val days: List<Pair<String, String>>) : Part
/** hours, minutes and seconds counting up */
class Ticking(val from: Long, val max: Float) : Part

/** the hotel's or airline's own logo at the app's height for it (Logo in Ui.kt) */
fun logoMark(ctx: Context, key: String?, height: Float = 19f, widest: Float = 4f, tint: Long = INK): Mark? {
    val (bmp, solid) = Logos.get(ctx, key) ?: return null
    val aspect = bmp.width.toFloat() / maxOf(1, bmp.height)
    val w = minOf(height * Logos.taller(aspect) * aspect, height * widest)
    return Mark("logo", w, w / aspect, if (solid) null else tint)
}
/** an airline's logo on its white pill beside the flight's code, as at the top of the app's flight facts */
fun codeRow(ctx: Context, key: String?, code: String, icon: Int?): Part? {
    if (code.isBlank()) return null
    val logo = Logos.get(ctx, key)?.first
    val mark = logo?.let { val a = it.width.toFloat() / maxOf(1, it.height); val w = minOf(52f, 15f * a); Mark("logo", w, w / a, null, pill = true) }
        ?: icon?.let { Mark("icon", 14f, 14f, INK) }
    return Beside(listOf(listOfNotNull(mark, Word(code, 17f, 13f)), listOf(Word(code, 17f, 13f))))
}
/** the score on its white plate, with the hotel's logo beside it while there is room */
fun plateRow(score: Int?, logo: Mark?): Part? {
    val plate = score?.let { Word("$it%", 20f, 16f, 0xFFE8501A, plate = true) }
    if (plate == null && logo == null) return null
    return Beside(listOfNotNull(listOfNotNull(plate, logo), plate?.let { listOf(it) }))
}
/** a name keeps up to three rows before it loses a word */
fun nameWords(s: String, shorter: Boolean): List<Pair<String, Int>> =
    listOf(s to 1, s to 2, s to 3) + (if (!shorter) emptyList() else listOfNotNull(FitWords.briefer(s), FitWords.within(s, FitWords.TITLE), FitWords.within(s, 14)).distinct().filter { it != s }.flatMap { listOf(it to 1, it to 2) })

class Drawn(val element: LayoutElement, /** where the words begin, as a share of the screen */ val top: Float)

class SignFit(private val screen: Float, private val scale: Float, private val ground: Ground) {
    private val bold = pen(700)
    private val widths = HashMap<String, Float>()
    private val rises = HashMap<String, Float>()
    private fun pen(w: Int) = Paint().apply { typeface = Typeface.create(Typeface.DEFAULT, w, false); textSize = 100f }
    /** 5% over the pen's own width: a watch maker's letters can be a little wider than ours */
    private fun width(s: String, sp: Float) = widths.getOrPut(s) { bold.measureText(s) / 100f } * sp * 1.05f
    /** Arabic, Farsi and Thai letters stand taller than ours */
    private fun rise(s: String) = rises.getOrPut(s) { rise(s, bold) }
    /** the text sizes the same drawing must be right for */
    private val scales = listOf(1f, 1.12f, scale).filter { it <= scale }.distinct()
    private val radius = screen / 2 - 5f
    private fun room(y: Float, h: Float): Float = chord(radius, maxOf(abs(y - screen / 2), abs(y + h - screen / 2)))

    /** where a line may be broken: between words, and between phrases in Japanese */
    private val pieces = HashMap<String, List<String>>()
    private fun pieces(s: String) = pieces.getOrPut(s) {
        val b = BreakIterator.getLineInstance(ULocale(appLocale().language + "@lw=phrase")).apply { setText(s) }
        val out = ArrayList<String>(); var from = b.first(); var to = b.next()
        while (to != BreakIterator.DONE) { out += s.substring(from, to); from = to; to = b.next() }
        out
    }
    /** the words in exactly as many rows as there are widths, or null when they do not fit whole */
    private fun wrap(s: String, sp: Float, rooms: List<Float>): List<String>? {
        if (longest(pieces(s)) { width(it, sp) } > rooms.max()) return null
        if (rooms.size == 1) return if (width(s, sp) <= rooms[0]) listOf(s) else null
        val out = ArrayList<String>(); var row = ""
        for (p in pieces(s)) {
            if (row.isNotEmpty() && width((row + p).trim(), sp) > rooms.getOrElse(out.size) { 0f }) { out += row.trim(); row = "" }
            row += p
            if (out.size >= rooms.size || width(row.trim(), sp) > rooms[out.size]) return null
        }
        out += row.trim()
        // never a single Japanese or Chinese character left alone on the last row
        return out.takeIf { it.size == rooms.size && (it.last().length > 1 || it.last()[0].code < 0x2E80) }
    }

    private fun size(max: Float, min: Float, k: Float) = Math.round(maxOf(min, max * k) * 2) / 2f
    private fun choices(p: Part) = when (p) { is Say -> p.words.size; is Beside -> p.sets.size; else -> 1 }
    private fun tall(b: Bit, k: Float, z: Float): Float = when (b) {
        is Word -> size(b.max, b.min, k) * z * rise(b.s) + (if (b.plate) 2f else 0f)
        is Mark -> b.h * maxOf(k, 0.8f) + (if (b.pill) 6f else 0f)
    }
    private fun wide(b: Bit, k: Float, z: Float): Float = when (b) {
        is Word -> width(b.s, size(b.max, b.min, k)) * z + (if (b.plate) 16f else 0f)
        is Mark -> b.w * maxOf(k, 0.8f) + (if (b.pill) 10f else 0f)
    }
    private fun rows(p: Part, pick: Int) = if (p is Say) p.words[pick].second else 1
    private fun rowTall(p: Part, pick: Int, k: Float, z: Float): Float = when (p) {
        is Say -> size(p.max, p.min, k) * z * rise(p.words[pick].first)
        is Beside -> p.sets[pick].maxOf { tall(it, k, z) }
        is Flown -> 18f
        is Days -> 18f + 25f * z * 1.22f
        is Ticking -> size(p.max, 20f, k) * z * 1.22f
    }
    private fun gapBefore(p: Part, before: Part?) = when {
        before == null -> 0f
        p is Beside || before is Beside -> 3f
        p is Days -> 4f
        else -> 0f
    }

    private class Put(val k: Float, val pick: IntArray, val said: List<List<String>?>, val shift: Float, val top: Float)

    private fun place(parts: List<Part>, k: Float, low: Boolean, highest: Float): Put? {
        val pick = IntArray(parts.size)
        val gaps = FloatArray(parts.size) { gapBefore(parts[it], parts.getOrNull(it - 1)) }
        fun next(): Boolean { var i = parts.size - 1; while (i >= 0) { if (++pick[i] < choices(parts[i])) return true; pick[i] = 0; i-- }; return false }
        do {
            val tall = scales.map { z -> FloatArray(parts.size) { rowTall(parts[it], pick[it], k, z) } }
            fun total(z: Int) = parts.indices.sumOf { (gaps[it] + tall[z][it] * rows(parts[it], pick[it])).toDouble() }.toFloat()
            val most = total(scales.size - 1)
            // over a photo the words stand as low as they fit whole; a sign stands in the middle
            val shifts = if (low) generateSequence(9f) { it + 3f }.takeWhile { screen - it - most >= screen * highest }.toList()
                else if (most <= 2 * radius) listOf(0f, 5f, -5f, 10f, -10f) else emptyList()
            for (s in shifts) {
                fun start(z: Int) = if (low) screen - s - total(z) else (screen - total(z)) / 2 + s
                var said: List<List<String>?>? = null
                // the rows are broken at the largest text and must then stand whole at every other size too
                val ok = scales.indices.reversed().all { z ->
                    var y = start(z); val now = ArrayList<List<String>?>()
                    parts.indices.all { i ->
                        val p = parts[i]; y += gaps[i]; val h = tall[z][i]; val n = rows(p, pick[i])
                        val fits = when (p) {
                            is Say -> {
                                val sp = size(p.max, p.min, k) * scales[z]
                                val r = said?.get(i)?.takeIf { l -> l.indices.all { width(l[it], sp) <= room(y + it * h, h) } }
                                    ?: if (said == null) wrap(p.words[pick[i]].first, sp, (0 until n).map { room(y + it * h, h) }) else null
                                now += r; r != null
                            }
                            is Beside -> { now += null; p.sets[pick[i]].let { b -> b.sumOf { wide(it, k, scales[z]).toDouble() }.toFloat() + p.gap * (b.size - 1) } <= room(y, h) }
                            is Flown -> { now += null; screen * 0.7f <= room(y, h) }
                            is Days -> { now += null; dayWide(p, scales[z]) * p.days.size + 6f * (p.days.size - 1) <= room(y, h) }
                            is Ticking -> { now += null; width("0:00:00", size(p.max, 20f, k)) * scales[z] <= room(y, h) }
                        }
                        y += h * n; fits
                    }.also { if (it && said == null) said = now }
                }
                if (ok) return Put(k, pick.copyOf(), said!!, s, start(scales.size - 1) / screen)
            }
        } while (next())
        return null
    }
    private fun dayWide(p: Days, z: Float) = p.days.maxOf { (a, b) -> maxOf(width(a, 12f), width(b, 13f), 16f) } * z

    /** the fullest of the recipes that stands whole, at a good size first */
    fun find(recipes: List<List<Part>>, ctx: Context): Drawn {
        val low = ground == Ground.PHOTO
        for ((floor, highest) in listOf(0.7f to 0.3f, 0.45f to 0.12f)) for (r in recipes.filter { it.isNotEmpty() }) {
            var k = 1f
            while (k >= floor) { place(r, k, low, highest)?.let { return draw(r, it, low, ctx) }; k -= 0.075f }
        }
        val s = listOf(Say(listOf("StayOdds" to 1), 18f))
        return draw(s, Put(1f, intArrayOf(0), listOf(listOf("StayOdds")), if (low) 40f else 0f, 0.6f), low, ctx)
    }

    private fun ink(c: Long) = when (c) { INK -> ground.ink; SOFT -> ground.soft; else -> c }
    /** Bold: the app asks for Black, but its letters come out lighter than a tile's Black on the same watch, so Bold is the match */
    private fun font(size: Float, color: Long) = LayoutElementBuilders.FontStyle.Builder().setSize(sp(size)).setColor(argb(ink(color).toInt()))
        .setWeight(LayoutElementBuilders.FONT_WEIGHT_BOLD).build()
    /** never "…" and never a cut word (Wear quality WO-V1, rejected 23 Dec): each row was measured; should a watch's letters be
     *  wider still, the row wraps instead of being cut */
    private fun text(s: String, size: Float, color: Long): LayoutElement =
        LayoutElementBuilders.Text.Builder().setText(s).setMaxLines(3).setOverflow(LayoutElementBuilders.TEXT_OVERFLOW_TRUNCATE)
            .setMultilineAlignment(LayoutElementBuilders.TEXT_ALIGN_CENTER).setFontStyle(font(size, color)).build()
    private fun gapH(h: Float): LayoutElement = LayoutElementBuilders.Spacer.Builder().setHeight(dp(h)).build()
    private fun gapW(w: Float): LayoutElement = LayoutElementBuilders.Spacer.Builder().setWidth(dp(w)).build()
    private fun plate(corner: Float, h: Float, v: Float, color: Long = 0xFFFFFFFF) = ModifiersBuilders.Modifiers.Builder()
        .setBackground(ModifiersBuilders.Background.Builder().setColor(argb(color.toInt())).setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(corner)).build()).build())
        .setPadding(ModifiersBuilders.Padding.Builder().setStart(dp(h)).setEnd(dp(h)).setTop(dp(v)).setBottom(dp(v)).build()).build()
    private fun image(id: String, w: Float, h: Float, tint: Long?): LayoutElement = LayoutElementBuilders.Image.Builder().setResourceId(id).setWidth(dp(w)).setHeight(dp(h))
        .apply { tint?.let { setColorFilter(LayoutElementBuilders.ColorFilter.Builder().setTint(argb(ink(it).toInt())).build()) } }.build()
    private fun row() = LayoutElementBuilders.Row.Builder().setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)

    private fun ticker(p: Ticking, k: Float): LayoutElement {
        val run = DynamicInstant.withSecondsPrecision(java.time.Instant.ofEpochMilli(p.from)).durationUntil(DynamicInstant.platformTimeWithSecondsPrecision())
        val two = DynamicInt32.IntFormatter.Builder().setMinIntegerDigits(2).build()
        val clock = run.toIntHours().format().concat(DynamicString.constant(":")).concat(run.minutesPart.format(two)).concat(DynamicString.constant(":")).concat(run.secondsPart.format(two))
        return LayoutElementBuilders.Text.Builder().setText(TypeBuilders.StringProp.Builder("0:00:00").setDynamicValue(clock).build())
            .setLayoutConstraintsForDynamicText(TypeBuilders.StringLayoutConstraint.Builder("00:00:00").build()).setFontStyle(font(size(p.max, 20f, k), INK)).build()
    }

    private fun draw(parts: List<Part>, put: Put, low: Boolean, ctx: Context): Drawn {
        val k = put.k
        val col = LayoutElementBuilders.Column.Builder().setWidth(expand()).setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
        parts.forEachIndexed { i, p ->
            gapBefore(p, parts.getOrNull(i - 1)).takeIf { it > 0 }?.let { col.addContent(gapH(it)) }
            when (p) {
                is Say -> put.said[i]!!.forEach { col.addContent(text(it, size(p.max, p.min, k), p.color)) }
                is Beside -> col.addContent(row().apply {
                    p.sets[put.pick[i]].forEachIndexed { j, b ->
                        if (j > 0) addContent(gapW(p.gap))
                        addContent(when (b) {
                            is Word -> text(b.s, size(b.max, b.min, k), b.color).let { if (b.plate) LayoutElementBuilders.Box.Builder().setModifiers(plate(10f, 8f, 1f)).addContent(it).build() else it }
                            is Mark -> image(b.res, b.w * maxOf(k, 0.8f), b.h * maxOf(k, 0.8f), b.tint).let { if (b.pill) LayoutElementBuilders.Box.Builder().setModifiers(plate(14f, 5f, 3f)).addContent(it).build() else it }
                        })
                    }
                }.build())
                is Flown -> {
                    val all = screen * 0.7f - 18f
                    fun bar(w: Float, c: Long): LayoutElement = LayoutElementBuilders.Box.Builder().setWidth(dp(w)).setHeight(dp(5f)).setModifiers(plate(2.5f, 0f, 0f, c)).build()
                    val gone = all * p.share.coerceIn(0f, 1f)
                    col.addContent(row().setHeight(dp(18f)).apply {
                        if (gone >= 5f) addContent(bar(gone, p.tint))
                        addContent(gapW(1f)); addContent(image("plane", 16f, 16f, null)); addContent(gapW(1f))
                        if (all - gone >= 5f) addContent(bar(all - gone, if (ground == Ground.PHOTO) 0x80FFFFFF else 0xFF3A3A3E))
                    }.build())
                }
                is Days -> col.addContent(row().apply {
                    p.days.forEachIndexed { j, (a, b) ->
                        if (j > 0) addContent(gapW(if (p.days.size > 2) 11f else 16f).takeIf { fitsWide(p, put, parts, i, low) } ?: gapW(6f))
                        addContent(LayoutElementBuilders.Column.Builder().setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
                            .addContent(text(a, 12f, SOFT)).addContent(image("wx$j", 16f, 16f, INK)).addContent(text(b, 13f, INK)).build())
                    }
                }.build())
                is Ticking -> col.addContent(ticker(p, k))
            }
        }
        val pad = ModifiersBuilders.Padding.Builder()
        if (low) pad.setBottom(dp(put.shift)) else if (put.shift > 0) pad.setTop(dp(put.shift * 2)) else pad.setBottom(dp(-put.shift * 2))
        val box = LayoutElementBuilders.Box.Builder().setWidth(expand()).setHeight(expand())
            .setVerticalAlignment(if (low) LayoutElementBuilders.VERTICAL_ALIGN_BOTTOM else LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
            .setModifiers(ModifiersBuilders.Modifiers.Builder().setPadding(pad.build()).build()).addContent(col.build())
        return Drawn(box.build(), put.top)
    }

    /** the days stand further apart where the circle is wide enough for it */
    private fun fitsWide(p: Days, put: Put, parts: List<Part>, at: Int, low: Boolean): Boolean = scales.all { z ->
        val total = parts.indices.sumOf { (gapBefore(parts[it], parts.getOrNull(it - 1)) + rowTall(parts[it], put.pick[it], put.k, z) * rows(parts[it], put.pick[it])).toDouble() }.toFloat()
        var y = if (low) screen - put.shift - total else (screen - total) / 2 + put.shift
        for (i in 0 until at) y += gapBefore(parts[i], parts.getOrNull(i - 1)) + rowTall(parts[i], put.pick[i], put.k, z) * rows(parts[i], put.pick[i])
        dayWide(p, z) * p.days.size + (if (p.days.size > 2) 11f else 16f) * (p.days.size - 1) <= room(y + 4f, rowTall(p, 0, put.k, z))
    }
}
