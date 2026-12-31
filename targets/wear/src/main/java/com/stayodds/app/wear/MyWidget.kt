package com.stayodds.app.wear

import android.content.Context
import android.graphics.Paint
import android.graphics.Typeface
import android.icu.text.BreakIterator
import android.icu.util.ULocale
import android.text.StaticLayout
import android.text.TextPaint
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.LayoutElementBuilders.LayoutElement
import androidx.wear.protolayout.ModifiersBuilders
import androidx.wear.watchface.complications.data.TimeDifferenceStyle
import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.sqrt

// My Widget (Oliver, 31 Dec 2026): the widgets a person makes in StayOdds on the phone ("Make a widget"), on the watch too. The
// phone sends the finished cards (snapshot.customWidgets, lib/widgetMaker.ts); the first block is the big one and the next two are
// the lines under it, the same words as MyFace in targets/watch-widgets/StayOddsWatchWidgets.swift.

data class MadeTile(val label: String, val value: String, val symbol: String?, val detail: String?, val countdownMs: Long?, val airlineLogoKey: String?)
data class MadeRow(val title: String, val value: String, val pic: Pic)

/** one widget a person made (WidgetCustom in lib/widgetMaker.ts) */
data class Made(
    val id: String, val title: String, val look: String, val pic: Pic, val logoKey: String?, val hero: MadeTile?, val tiles: List<MadeTile>,
    val rows: List<MadeRow>, val rowsFirst: Boolean, val deepLink: String?,
) {
    companion object {
        private fun pic(o: JSONObject) = Pic(o.str("imageKey"), o.str("photoUrl"), o.str("regionKey"))
        private fun tile(o: JSONObject) = MadeTile(o.optString("label"), o.optString("value"), o.str("symbol"), o.str("detail"), o.dbl("countdownMs")?.toLong(), o.str("airlineLogoKey"))
        fun of(o: JSONObject) = Made(
            id = o.optString("id"), title = o.str("title") ?: o.optString("name"), look = o.str("look") ?: "photo", pic = pic(o), logoKey = o.str("logoKey"),
            hero = o.optJSONObject("hero")?.let(::tile), tiles = o.optJSONArray("tiles")?.objects()?.map(::tile).orEmpty(),
            rows = o.optJSONArray("rows")?.objects()?.map { MadeRow(it.optString("title"), it.optString("value"), pic(it)) }.orEmpty(),
            rowsFirst = o.optBoolean("rowsFirst", false), deepLink = o.str("deepLink"),
        )
    }
}

private const val SUN = 0xFFF9C74FL
/** the teal of "getting there" (lib/palette.ts), light enough to read on black */
private const val TEAL = 0xFF45C4C9L
private const val WARM = 0xFFFFD9A8L

/** What a made widget says at one moment. Each line comes with its shorter wordings, the longest first */
class MyFace(w: Made?, snap: Snapshot?, now: Long) {
    var kicker = ""; private set
    var big = ""; private set
    var lines: List<List<String>> = emptyList(); private set
    var icon = R.drawable.ic_star; private set
    var logoKey: String? = null; private set
    var pic: Pic? = null; private set
    var color = 0xFFFFFFFFL; private set
    var ring: Float? = null; private set
    var page = "trips"; private set
    var photoOnly = false; private set
    // for a small slot on a watch face
    var short = "-"; private set
    var unit: String? = null; private set
    /** counts down by itself on a watch face, while it is less than a day and a half away */
    var timer: Long? = null; private set
    /** the moments the words change by themselves */
    var turns: List<Long> = emptyList(); private set
    /** names, which keep a second row before they lose a word */
    val whole = HashSet<String>()
    /** wordings that say little by themselves ("31°", "£612"), only for when nothing longer fits */
    val bareWords = HashSet<String>()
    private fun few(vararg s: String?): List<String> = s.filterNotNull().distinct().also { if (it.size > 1) bareWords += it.last() }

    init {
        if (w == null) {
            kicker = "StayOdds"
            big = t(if (snap == null) R.string.open_the_app else R.string.my_make)
            lines = listOf(listOf(t(if (snap == null) R.string.no_phone else R.string.my_make_sub)))
            icon = R.drawable.ic_phone
        } else fill(w, snap, now)
    }

    private fun bare(s: String) = s.replace(" ", "").uppercase()
    private fun weather(x: MadeTile) = x.value.contains("°")
    private fun days(x: MadeTile, now: Long): Int? = x.countdownMs?.takeIf { it - now > 36 * 3_600_000L }
        ?.let { maxOf(1, java.time.temporal.ChronoUnit.DAYS.between(localDay(now), localDay(it)).toInt()) }
    private fun place(x: MadeTile, snap: Snapshot?) = snap?.tripWeather?.stops?.map { it.place }?.filter { it.isNotBlank() && x.label.contains(it) }?.maxByOrNull { it.length }
    /** a name, then the same name in fewer words */
    private fun names(s: String) = whole.add(s).let { listOfNotNull(s, FitWords.briefer(s), FitWords.within(s, FitWords.TITLE), FitWords.within(s, 14)).distinct() }
    private fun parts(s: String?) = s?.let { listOf(it) + it.split(" · ").take(1) }?.distinct()

    /** a block as one line under the big one */
    private fun line(x: MadeTile, snap: Snapshot?, now: Long): List<String> {
        days(x, now)?.takeIf { x.symbol != "key.fill" }?.let { return listOf(inFar(it), farWords(it)) }
        if (weather(x)) return place(x, snap).let { p -> few(p?.let { "$it ${x.value}" }, x.value, p?.let { "$it ${x.value.substringBefore(" ")}" }, x.value.substringBefore(" ")) }
        if (x.airlineLogoKey != null || x.value.contains(" · ")) return few(x.value, x.value.substringBefore(" · "))
        return few("${x.label} ${x.value}", x.value)
    }

    /** the flight the big block is about, if it is one: the block's value is then the flight's code and nothing else */
    private fun leg(h: MadeTile, snap: Snapshot?): Leg? {
        val same = snap?.legs.orEmpty().filter { it.flightCode.isNotBlank() && bare(it.flightCode) == bare(h.value) }
        val ms = h.countdownMs ?: return same.firstOrNull()
        return same.minByOrNull { minOf(abs((it.departMs ?: 0L) - ms), abs((it.arriveMs ?: 0L) - ms)) }
    }

    private fun fill(w: Made, snap: Snapshot?, now: Long) {
        // the map and the light look have no place on a black watch screen (WO-V13): the photo and the dark one stand in for them
        pic = if (w.look == "photo" || w.look == "map") w.pic.takeIf { it.imageKey != null || it.regionKey != null } else null
        val colour = w.look == "colour"
        var must = emptyList<List<String>>(); var extra = emptyList<List<String>>()
        val h = w.hero; val row = w.rows.firstOrNull()
        val compare = w.deepLink?.contains("compare") == true
        val hotel = w.deepLink?.substringAfter("/hotel/", "")?.ifBlank { null }?.substringBefore("?")?.let { android.net.Uri.decode(it) }
            ?: w.deepLink?.substringAfter("://hotel/", "")?.ifBlank { null }?.substringBefore("?")?.let { android.net.Uri.decode(it) }
        page = if (compare) (if (snap?.compare != null) "compare" else "shortlist") else if (hotel != null && snap?.known(hotel) != null) "hotel:$hotel" else "trips"
        logoKey = w.logoKey
        var tint = TEAL
        fun score(v: String) { v.dropLast(1).toIntOrNull()?.let { ring = it / 100f }; color = APRICOT; tint = APRICOT; unit = t(R.string.c_odds) }

        if (h != null && !(w.rowsFirst && row != null)) {
            icon = symbol(h.symbol)
            kicker = h.label; big = h.value
            // a hotel's name never fits a tiny slot: its number does ("6.9 mi", "94%")
            short = listOfNotNull(h.value, h.detail?.substringBefore(","), h.detail?.substringBefore(" ")).firstOrNull { v -> v.length <= FitWords.TINY && v.any { it.isDigit() } } ?: "-"
            val l = leg(h, snap); val dep = l?.departMs
            val far = days(h, now)
            val at = h.countdownMs
            if (l != null && dep != null) {
                page = "flights"; logoKey = h.airlineLogoKey ?: l.airlineLogoKey; icon = modeIcon(l.mode)
                val to = l.arrivePlace ?: l.toCode ?: ""
                val name = listOfNotNull(to.ifBlank { null }?.let { t(R.string.a_to_b, l.flightCode, it) }, l.toCode?.let { t(R.string.a_to_b, l.flightCode, it) }, l.flightCode).distinct()
                val board = snap?.board?.takeIf { bare(it.flightCode) == bare(l.flightCode) && abs(it.departMs - dep) < 12 * 3_600_000L }
                turns = listOfNotNull(dep, dep - 86_400_000L, l.arriveMs)
                unit = FitWords.tiny(l.toCode ?: "", t(R.string.c_flight))
                if (board?.cancelled == true) { big = t(R.string.st_cancelled); kicker = l.flightCode; short = "✕"; tint = RED; color = RED; must = listOf(listOf(to)) }
                else if (l.arriveMs != null && l.arriveMs <= now) { big = t(R.string.st_landed); kicker = l.flightCode; short = "✓"; icon = R.drawable.ic_landing; must = listOf(listOf(to)) }
                else if (dep <= now) {
                    val lands = l.arriveLocal?.substringBefore(" ")?.ifBlank { null }
                    kicker = t(if (lands == null) R.string.st_in_air else R.string.f_lands); big = lands ?: l.flightCode; short = lands ?: "-"; unit = t(R.string.c_lands)
                    must = listOf(listOf(to)); extra = listOf(listOf(l.flightCode))
                } else if (!board?.gate.isNullOrBlank()) {
                    big = t(R.string.gate_x, board!!.gate!!); kicker = l.flightCode; short = board.gate!!.take(FitWords.TINY); unit = t(R.string.c_gate)
                    must = listOf(listOfNotNull(l.departTime?.let { t(R.string.departs_x, it) }, l.departTime)); extra = listOf(listOf(to))
                } else {
                    big = l.departTime ?: l.flightCode
                    // a time alone reads as tonight: more than a day away it says the day
                    val day = l.dateLabel?.takeIf { dep - now > 86_400_000L }
                    must = listOf(if (day != null) few("${l.flightCode} · $day", day) else name)
                    extra = listOf(listOf(to))
                    short = if (day != null) shortLeft(dep, now) ?: big else big
                }
            } else if (far != null) {
                big = farWords(far); short = shortDays(far); turns = listOf(at!! - 36 * 3_600_000L)
                unit = t(if (h.symbol == "key.fill") R.string.c_hotel else R.string.c_trip)
                if (h.symbol == "key.fill") { must = listOf(listOf(h.value)); extra = listOfNotNull(parts(h.detail)) }
                extra = extra + listOf(names(w.title))
            } else if (at != null && at > now) {
                timer = at; big = countdownText(at - now); short = shortLeft(at, now) ?: "-"; turns = listOf(at)
                unit = t(if (h.symbol == "key.fill") R.string.c_hotel else R.string.c_trip)
                extra = listOfNotNull(parts(h.detail), names(w.title))
            } else if (weather(h)) {
                big = h.value.substringBefore(" "); short = big; page = "weather"; tint = SUN
                val where = place(h, snap)
                unit = FitWords.tiny(where ?: "", t(R.string.c_wx))
                val words = h.value.substringAfter(" ", "")
                if (words.isNotBlank()) { if (w.tiles.size < 2) must = listOf(listOf(words)) else extra = listOf(listOf(words)) }
                extra = extra + listOfNotNull(parts(h.detail))
            } else if (h.symbol == "star.fill" && h.value.endsWith("%")) {
                score(h.value)
                must = listOf(names(if (compare) h.detail ?: w.title else w.title))
            } else if (h.symbol == "tag.fill") {
                unit = t(R.string.c_price)
                if (h.value.length > FitWords.TINY) short = h.value.dropWhile { !it.isDigit() }.take(FitWords.TINY)
                must = listOf(names(w.title)); extra = listOfNotNull(parts(h.detail))
            } else {
                if (h.symbol == "bag.fill") { unit = t(R.string.c_packed); short = Regex("\\d+").findAll(h.value).map { it.value }.take(2).joinToString("/") }
                extra = listOfNotNull(parts(h.detail), names(w.title))
                if (h.symbol == "suitcase" || h.symbol == "sparkles") {
                    // nothing to show yet: what is missing big, what to do under it
                    kicker = "StayOdds"; logoKey = null; must = listOfNotNull(h.label.takeIf { it != "StayOdds" }?.let { listOf(it) }, h.detail?.let { listOf(it) }); extra = emptyList(); short = "-"; unit = t(R.string.c_plan)
                }
            }
        } else if (row != null) {
            icon = R.drawable.ic_star; kicker = w.title
            big = row.value.ifBlank { row.title }; short = FitWords.within(big, FitWords.TINY) ?: "-"
            if (big.endsWith("%")) score(big)
            if (pic != null && row.pic.imageKey != null) pic = row.pic
            must = listOfNotNull(names(row.title).takeIf { row.value.isNotBlank() }, h?.let { line(it, snap, now) })
            extra = w.rows.drop(1).take(1).map { r -> names(r.title).map { "$it ${r.value}".trim() } }
        } else {
            photoOnly = true; big = w.title; unit = t(R.string.c_trip)
            // a tiny slot has no room for the picture: the days until the next trip
            val next = snap?.legs?.mapNotNull { it.departMs }?.filter { it > now }?.minOrNull()
            short = next?.let { shortLeft(it, now) } ?: "-"
            icon = R.drawable.ic_suitcase
        }
        if (colour) { color = tint; ring = ring ?: 1f }
        val said = hashSetOf(big.lowercase(), kicker.lowercase())
        lines = (must + w.tiles.map { line(it, snap, now) } + extra).filter { l -> l.firstOrNull()?.isNotBlank() == true && said.add(l[0].lowercase()) }.take(2)
    }

    val said: String get() = (listOf(kicker, big) + lines.map { it.first() }).filter { it.isNotBlank() }.joinToString(", ")

    companion object {
        /** the phone's SF Symbol names, as this watch's own icons */
        fun symbol(s: String?): Int = when (s) {
            "airplane.departure", "airplane" -> R.drawable.ic_takeoff
            "car.fill" -> R.drawable.ic_car
            "tag.fill" -> R.drawable.ic_tag
            "bag.fill", "suitcase" -> R.drawable.ic_suitcase
            "key.fill" -> R.drawable.ic_bed
            "sun.horizon.fill" -> R.drawable.ic_sunrise
            "sun.max.fill" -> R.drawable.ic_wx_sun
            "cloud.sun.fill" -> R.drawable.ic_wx_partly
            "cloud.fill" -> R.drawable.ic_wx_cloud
            "cloud.fog.fill" -> R.drawable.ic_wx_fog
            "cloud.drizzle.fill", "cloud.rain.fill", "cloud.heavyrain.fill" -> R.drawable.ic_wx_rain
            "cloud.snow.fill" -> R.drawable.ic_wx_snow
            "cloud.bolt.rain.fill" -> R.drawable.ic_wx_storm
            "arrow.left.arrow.right" -> R.drawable.ic_compare
            else -> R.drawable.ic_star
        }
    }
}

/**
 * Finds the biggest picture and words that stand whole inside the round screen. Every row of words is measured against the width
 * the circle really has at its height, so nothing meets the round edge and nothing is ever cut (Wear quality WO-V1).
 */
class MyFit(private val screen: Float, private val scale: Float, private val f: MyFace, private val hasPhoto: Boolean, private val logoAspect: Float?) {
    class Row(val text: String, val sp: Float, val color: Long, val height: Float)
    class Fitted(val photo: Pair<Float, Float>?, val top: Float, val rows: List<Row>)

    private val pen = Paint().apply { typeface = Typeface.DEFAULT_BOLD; textSize = 100f }
    private val widths = HashMap<String, Float>()
    private val rises = HashMap<String, Float>()
    /** 5% over the pen's own width: a watch maker's letters can be a little wider than ours */
    private fun width(s: String, sp: Float) = widths.getOrPut(s) { pen.measureText(s) / 100f } * sp * scale * 1.05f
    /** Arabic, Farsi and Thai letters stand taller than ours */
    private fun rise(s: String) = rises.getOrPut(s) {
        maxOf(1.22f, 0.01f * StaticLayout.Builder.obtain(s, 0, s.length, TextPaint(pen), 100_000).setIncludePad(false).setUseLineSpacingFromFallbacks(true).build().height)
    }
    private val radius = screen / 2 - (if (f.ring != null) 13f else 6f)
    /** the room between the round edges for something standing from y to y + h, counted from the top of the screen */
    private fun room(y: Float, h: Float): Float {
        val c = screen / 2; val d = maxOf(abs(y - c), abs(y + h - c))
        return if (d >= radius) 0f else 2 * sqrt(radius * radius - d * d)
    }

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

    /** one part of the column: its wordings, and how many rows it may take */
    private class Part(val words: List<Pair<String, Int>>, val sp: Float, val color: Long)

    private fun place(head: Float, wide: (Float) -> Float?, parts: List<Part>): Fitted? {
        val pick = IntArray(parts.size)
        while (true) {
            val chosen = parts.mapIndexed { i, p -> p.words[pick[i]] }
            val tall = parts.mapIndexed { i, p -> p.sp * scale * rise(chosen[i].first) }
            val all = head + chosen.indices.sumOf { (tall[it] * chosen[it].second).toDouble() }.toFloat()
            var y = (screen - all) / 2; val top = y
            val headWide = if (head > 0) wide(y) else 0f
            if (y >= screen / 2 - radius && headWide != null) {
                y += head
                val rows = ArrayList<Row>(); var bad = -1
                for (i in parts.indices) {
                    val n = chosen[i].second
                    val said = wrap(chosen[i].first, parts[i].sp, (0 until n).map { room(y + it * tall[i], tall[i]) })
                    if (said == null) { bad = i; break }
                    said.forEach { rows += Row(it, parts[i].sp, parts[i].color, tall[i]) }
                    y += n * tall[i]
                }
                if (bad < 0) return Fitted(if (head > 0) headWide to head else null, top, rows)
            }
            // the next set of wordings
            var i = parts.size - 1
            while (i >= 0) { if (++pick[i] < parts[i].words.size) break; pick[i] = 0; i-- }
            if (i < 0) return null
        }
    }

    private fun parts(bigSp: Float, bigRows: Int, sp: Float, lines: Int, shorter: Boolean): List<Part> {
        val out = ArrayList<Part>()
        if (f.kicker.isNotBlank()) {
            val caps = f.kicker.uppercase(appLocale())
            out += Part(listOf(caps to 1, f.kicker to 1, f.kicker to 2) + (if (shorter) listOfNotNull(FitWords.within(f.kicker, 14)?.let { it to 1 }) else emptyList()), 12f, APRICOT)
        }
        val short = FitWords.within(f.big, FitWords.TITLE)
        out += Part(listOf(f.big to bigRows) + (if (shorter && short != null && short != f.big) listOf(short to bigRows) else emptyList()), bigSp, f.color)
        f.lines.take(lines).forEachIndexed { i, l ->
            // a name is given a second and a third row before it is shortened; anything else says less instead
            val less = l.drop(1).filter { shorter || it !in f.bareWords }.map { it to 1 }
            out += Part(if (l[0] in f.whole) listOf(l[0] to 1, l[0] to 2, l[0] to 3) + (if (shorter) less else emptyList()) else listOf(l[0] to 1) + less + (l[0] to 2) + (l[0] to 3), sp, if (i == 0) 0xFFFFFFFFL else WARM)
        }
        return out
    }

    fun find(): Fitted {
        val photos = if (!hasPhoto) emptyList() else if (f.photoOnly) listOf(112f, 100f, 88f, 76f, 64f, 52f, 40f) else listOf(64f, 56f, 48f, 40f, 34f)
        val bigs = if (f.photoOnly) listOf(24f, 21f, 18f, 16f, 14f) else listOf(40f, 36f, 32f, 28f, 25f, 22f, 19f, 16f)
        val sizes = listOf(15f, 14f, 13f, 12f)
        // the photo's rounded corners may stand a little further out than words can
        val across: (Float) -> (Float) -> Float? = { h -> { y -> minOf(172f, room(y + 7f, h - 7f)).takeIf { it >= 84f } } }
        val mark = logoAspect?.let { a -> val h = 16f * minOf(1.35f, Logos.taller(a)); minOf(h * a, h * 5f) to minOf(h * a, h * 5f) / a } ?: (20f to 20f)
        // the big words on one row while they are still big, only then on two or three
        val shapes = bigs.filter { it >= (if (f.photoOnly) 18f else 22f) }.map { it to 1 } + bigs.filter { it <= 32f }.map { it to 2 } + bigs.filter { it <= 25f }.map { it to 3 } + bigs.filter { it < 22f }.map { it to 1 }
        fun tries(lines: Int, shorter: Boolean): Fitted? {
            for ((b, n) in shapes) {
                if (hasPhoto) for (p in photos) for (s in sizes) place(p + 6f, across(p), parts(b, n, s, lines, shorter))?.let { return Fitted(it.photo!!.first to p, it.top, it.rows) }
                else for (s in sizes) place(mark.second + 5f, { y -> mark.first.takeIf { room(y, mark.second) >= it } }, parts(b, n, s, lines, shorter))?.let { return Fitted(mark, it.top, it.rows) }
            }
            return null
        }
        // both lines first, in full, then in fewer words; then one line; and last the words without a picture
        val order = ArrayList<Pair<Int, Boolean>>()
        for (n in f.lines.size downTo 0) { order += n to false; order += n to true }
        // a hotel's whole name says more than half of it with a second line
        if (f.lines.size == 2 && (f.lines[0][0] in f.whole || (FitWords.within(f.big, FitWords.TITLE) ?: "") != f.big)) { order.remove(1 to false); order.add(1, 1 to false) }
        for ((n, shorter) in order) {
            tries(n, shorter)?.let { return it }
            // a picture with its name in fewer words is still a picture
            if (n <= minOf(1, f.lines.size) && !(n == 1 && f.lines.size == 2 && !shorter) && !(f.photoOnly && hasPhoto && !shorter)) for ((b, rows) in shapes) for (s in sizes) place(0f, { 0f }, parts(b, rows, s, n, shorter))?.let { return it }
        }
        for ((b, n) in shapes) place(0f, { 0f }, parts(b, n, 12f, 0, true).takeLast(1))?.let { return it }
        return Fitted(null, 0f, listOf(Row(FitWords.within(f.big, 14) ?: "StayOdds", 16f, f.color, 16f * scale * 1.22f)))
    }
}

/** My Widget: the newest widget made in StayOdds on the phone, its first block big with the next two under it */
class MyWidgetTileService : StayTile() {
    override val photoSide get() = 400

    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val m = MyFace(snap?.made?.firstOrNull(), snap, now)
        return TileFace(kicker = m.kicker, title = m.big, pic = m.pic, ring = m.ring, ringColor = if (m.color == 0xFFFFFFFFL) CORAL else m.color, icon = m.icon, logoKey = m.logoKey,
            page = m.page, description = m.said, made = m, freshMs = if (m.timer != null) 60_000L else if (m.page == "flights") 5 * 60_000L else 30 * 60_000L)
    }

    override fun column(f: TileFace, screenDp: Float, fontScale: Float): LayoutElement? {
        val m = f.made ?: return null
        val photo = PhotoStore.bitmap(this, f.pic, 1000) != null
        val logo = Logos.get(this, f.logoKey)
        val fit = MyFit(screenDp, fontScale, m, photo, logo?.let { it.first.width.toFloat() / maxOf(1, it.first.height) }).find()
        val col = LayoutElementBuilders.Column.Builder().setWidth(expand()).setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
        fit.photo?.let { (w, h) ->
            val img = LayoutElementBuilders.Image.Builder().setWidth(dp(w)).setHeight(dp(h))
            if (photo) img.setResourceId("bg").setContentScaleMode(LayoutElementBuilders.CONTENT_SCALE_MODE_CROP)
                .setModifiers(ModifiersBuilders.Modifiers.Builder().setBackground(ModifiersBuilders.Background.Builder().setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(14f)).build()).build()).build())
            else {
                img.setResourceId(if (logo != null) "logo" else "icon")
                // a see-through logo is drawn white, a badge keeps its own colours
                if (logo?.second != true) img.setColorFilter(LayoutElementBuilders.ColorFilter.Builder().setTint(argb((if (logo != null) 0xFFFFFFFFL else if (m.color == 0xFFFFFFFFL) APRICOT else m.color).toInt())).build())
            }
            col.addContent(img.build()).addContent(spacer(if (photo) 6f else 5f))
        }
        fit.rows.forEach { col.addContent(text(it.text, it.sp, it.color)) }
        return col.build()
    }
}

/** 14. My Widget on the watch face: the big block with its lines, in whichever shape the face has room for */
class MyWidgetComplicationService : StayComplication() {
    private fun my(snap: Snapshot?, now: Long) = MyFace(snap?.made?.firstOrNull(), snap, now)
    override fun page(snap: Snapshot?, now: Long) = my(snap, now).page
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun moments(snap: Snapshot?, now: Long) = my(snap, now).turns + java.time.LocalDate.now().plusDays(1).atTime(0, 1).atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val m = my(snap, now)
        if (snap?.made.isNullOrEmpty()) return Spec(plain("-"), plain(t(R.string.c_plan)), plain(FitWords.within(t(if (snap == null) R.string.c_not_synced else R.string.my_make_sub), 30) ?: "StayOdds"),
            plain(FitWords.within(t(if (snap == null) R.string.open_the_app else R.string.my_make), FitWords.TITLE) ?: "StayOdds"), m.said, R.drawable.ic_star, ring = Ring(0f, 0f, 100f))
        val until = m.timer
        // the lines that fit whole, each in its longest wording that does
        val words = m.lines.mapNotNull { l -> l.firstOrNull { it.length <= FitWords.LINE } }
        val first = words.firstOrNull(); val both = words.joinToString(" · ").takeIf { words.size > 1 && it.length <= FitWords.LINE }
        val label = m.kicker.ifBlank { null }
        return Spec(
            short = if (until != null) countdown(until, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT) else plain(m.short), shortTitle = m.unit?.let { plain(it) },
            long = plain(both ?: first ?: FitWords.within(label ?: m.big, FitWords.LINE) ?: "StayOdds"),
            longTitle = if (until != null) countdown(until, FitWords.facts(listOf(label), FitWords.TITLE, "^1").let { s -> if (s.contains(" · ")) s.replace(" · ^1", " ^1") else s })
                else plain(FitWords.facts(listOf(FitWords.within(m.big, FitWords.TITLE) ?: m.short, label), FitWords.TITLE)),
            description = m.said, icon = m.icon, pic = m.pic,
            ring = m.ring?.let { Ring(it * 100f, 0f, 100f) }, ringText = null,
        )
    }
}
