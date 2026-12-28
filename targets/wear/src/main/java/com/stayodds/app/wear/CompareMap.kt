package com.stayodds.app.wear

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.text.TextPaint
import android.text.TextUtils
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * The two hotels you last compared on a satellite picture that fills the round screen: each hotel's logo and score
 * stands where it is, both inside the circle and above the words at the foot. Used by the Compare page and the
 * Comparison map tile (Oliver 24 Dec 2026). Same drawing as the phone's widget (StayOddsAndroidWidgets.kt WidgetMap).
 *
 * The picture is stitched once from EOxCloudless 2016 tiles (CC BY 4.0, the only year free for a commercial app) and
 * kept; it never zooms or moves. The full credit is on the Compare details screen.
 */
object CompareMap {
    const val CREDIT = "EOxCloudless by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016 & 2017)"
    private const val TILES = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g"
    const val SIDE = 480
    private val mutex = Mutex()

    private class Pin(val name: String, val logoKey: String?, val score: Int?, val lat: Double, val lng: Double)

    private fun pins(c: Compare): List<Pin> = listOf(c.a, c.b).mapNotNull { h ->
        if (h.lat == null || h.lng == null) null else Pin(h.name.substringBefore(",").trim(), h.logoKey, h.stayOdds, h.lat, h.lng)
    }

    /** "1.6 mi", or null when either hotel has no position */
    fun apart(c: Compare, miles: Boolean): String? {
        val p = pins(c)
        if (p.size < 2) return null
        val r = Math.PI / 180
        val h = sin((p[1].lat - p[0].lat) * r / 2).pow(2) + cos(p[0].lat * r) * cos(p[1].lat * r) * sin((p[1].lng - p[0].lng) * r / 2).pow(2)
        val km = 2 * 6371.0 * asin(sqrt(h).coerceAtMost(1.0))
        val v = if (miles) km / 1.609344 else km
        val n = if (v < 10) "%.1f".format(appLocale(), v) else grouped(Math.round(v).toInt())
        return "$n ${if (miles) "mi" else "km"}"
    }

    /** who is closest to the airport (from the phone), else who scores higher: the name and the line under it */
    fun words(c: Compare): Pair<String, String>? {
        c.closest?.let { (id, label, detail) -> return (if (id == c.a.id) c.a else c.b).name.substringBefore(",") to "$label, $detail" }
        val a = c.a.stayOdds ?: 0; val b = c.b.stayOdds ?: 0
        if (a == b) return null
        val w = (if (a > b) c.a else c.b).name.substringBefore(",")
        return w to "StayOdds +${abs(a - b)}"
    }

    class Line(val text: String, val sp: Float, val gold: Boolean)

    /** where the words start, as a share of the screen's height */
    const val WORDS_TOP = 0.585f

    /**
     * The words at the foot, each sized to the width the circle has at that height, so nothing meets the round edge at
     * any text size (WO-V1, WO-V16) and nothing is under 12 sp (WO-V14). When a line can't fit, it says less rather than
     * being cut: first the airport miles go, then the hotel's last words, then the airport line. Everything is in full
     * on the details screen. Each line keeps 7% of the screen clear on both sides (Oliver 24 Dec: the words ran too
     * wide). `dots`: the page dots stand at the right edge beside the first line.
     */
    fun foot(c: Compare, far: String?, screenDp: Float, fontScale: Float, dots: Boolean = false): List<Line> {
        val p = Paint().apply { typeface = Typeface.DEFAULT_BOLD; textSize = 100f }
        fun fit(rows: List<Triple<String, Float, Boolean>>): List<Line>? {
            val r = screenDp / 2
            var y = screenDp * WORDS_TOP
            return rows.map { (t, max, gold) ->
                var size = max
                while (true) {
                    val low = y + size * fontScale * LINE - r
                    val room = if (low >= r) 0f else 2 * sqrt(r * r - low * low) - screenDp * (if (dots && y < screenDp * 0.66f) 0.2f else 0.14f)
                    if (p.measureText(t) / 100f * size * fontScale * 1.02f <= room) break
                    size -= 0.5f
                    if (size < 12f) return null
                }
                y += size * fontScale * LINE
                Line(t, size, gold)
            }
        }
        val last = listOfNotNull(far?.let { Triple(it, 16f, false) })
        val w = words(c) ?: return fit(last) ?: emptyList()
        val parts = w.first.split(" ")
        val names = parts.indices.map { parts.take(parts.size - it).joinToString(" ") }.filterNot { it.lowercase().substringAfterLast(" ") in setOf("the", "and", "&", "at", "of", "by", "a", "-") }
        for (label in listOf(w.second, w.second.substringBefore(",")).distinct())
            for (n in names) fit(listOf(Triple(n, 15f, false), Triple(label, 13f, true)) + last)?.let { return it }
        return fit(last) ?: emptyList()
    }

    const val LINE = 1.2f

    private fun mx(lng: Double) = (lng + 180.0) / 360.0
    private fun my(lat: Double): Double { val s = sin(Math.toRadians(lat.coerceIn(-85.0, 85.0))); return 0.5 - ln((1 + s) / (1 - s)) / (4 * Math.PI) }

    /** a pale logo (The Ungasan) stands on a dark chip inside the white plate, as in the app */
    private fun isPale(b: Bitmap): Boolean {
        val t = Bitmap.createScaledBitmap(b, 48, 24, true)
        val px = IntArray(48 * 24); t.getPixels(px, 0, 48, 0, 0, 48, 24)
        var ink = 0; var light = 0.0
        for (p in px) if ((p ushr 24) >= 110) { ink++; light += (0.299 * ((p shr 16) and 255) + 0.587 * ((p shr 8) and 255) + 0.114 * (p and 255)) / 255.0 }
        return ink > 0 && ink < px.size * 9 / 10 && light / ink > 0.63
    }

    private fun plate(ctx: Context, p: Pin, best: Boolean, s: Float): Bitmap {
        val h = 25f * s; val pad = 6.5f * s
        val logo = Logos.get(ctx, p.logoKey)?.first
        val name = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF000000.toInt(); textSize = 11f * s; typeface = Typeface.create("sans-serif-black", Typeface.NORMAL) }
        val score = Paint(name).apply { color = if (best) 0xFFE8501A.toInt() else 0xFF6B5C4F.toInt(); textSize = 13.5f * s }
        // never "…" (WO-V1): the short name, in letters small enough to fit the plate whole
        val label = shortName(p.name)
        while (name.measureText(label) > 74f * s && name.textSize > 6.5f * s) name.textSize -= 0.5f * s
        var lw = name.measureText(label); var lh = 0f
        if (logo != null && logo.width > 0 && logo.height > 0) {
            val k = minOf(12.5f * s / logo.height, 58f * s / logo.width)
            lw = logo.width * k; lh = logo.height * k
        }
        val pale = logo != null && lh > 0f && isPale(logo)
        val chip = if (pale) 3.5f * s else 0f
        lw += 2 * chip
        val t = p.score?.let { "$it%" }
        val gap = if (t != null) 4f * s else 0f
        val out = Bitmap.createBitmap(ceil(lw + gap + (t?.let { score.measureText(it) } ?: 0f) + 2 * pad).toInt(), h.toInt(), Bitmap.Config.ARGB_8888)
        val c = Canvas(out)
        fun mid(q: Paint) = out.height / 2f - (q.ascent() + q.descent()) / 2f
        c.drawRoundRect(RectF(0f, 0f, out.width.toFloat(), out.height.toFloat()), 8f * s, 8f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFFFFF.toInt() })
        if (pale) c.drawRoundRect(RectF(pad - s, 3.5f * s, pad + lw, out.height - 3.5f * s), 4 * s, 4 * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF1D1916.toInt() })
        if (logo != null && lh > 0f) c.drawBitmap(logo, null, RectF(pad + chip, (out.height - lh) / 2f, pad + lw - chip, (out.height + lh) / 2f), Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
        else c.drawText(label, pad, mid(name), name)
        if (t != null) c.drawText(t, pad + lw + gap, mid(score), score)
        return out
    }

    /**
     * The finished SIDE x SIDE picture with its dark foot for the words. Null when the hotels have no positions, or when
     * the satellite tiles aren't saved yet and `fetch` is off or fails.
     */
    fun draw(ctx: Context, c: Compare?, fetch: Boolean, box: Boolean = false): Bitmap? = try { c?.let { make(ctx, pins(it), fetch, box) } } catch (_: Throwable) { null }

    /** saves the satellite picture for the snapshot's pair; true when it is new, so the tile can redraw */
    suspend fun prepare(ctx: Context, snap: Snapshot?): Boolean {
        val c = snap?.compare ?: return false
        return withContext(Dispatchers.IO) { mutex.withLock {
            // the page's picture and the tile's boxed one are saved separately
            val page = draw(ctx, c, false) == null && draw(ctx, c, true) != null
            val tile = draw(ctx, c, false, box = true) == null && draw(ctx, c, true, box = true) != null
            page || tile
        } }
    }

    /** changes when the pair, a score or the saved picture does */
    fun version(ctx: Context, c: Compare?): String = if (c == null) "none" else "v3|${c.a.id}|${c.b.id}|${c.a.stayOdds}|${c.b.stayOdds}|${c.a.lat}|${c.b.lat}|${draw(ctx, c, false, box = true) != null}"

    private fun make(ctx: Context, pins: List<Pin>, fetch: Boolean, box: Boolean = false): Bitmap? {
        if (pins.size < 2) return null
        val s = SIDE / 200f
        val top = pins.mapNotNull { it.score }.maxOrNull()
        val plates = pins.map { plate(ctx, it, it.score == null || it.score == top, s) }
        val tip = 5f * s; val high = plates[0].height + tip
        var xs = pins.map { mx(it.lng) }
        val ys = pins.map { my(it.lat) }
        // hotels either side of the date line: go the short way round
        if (abs(xs[0] - xs[1]) > 0.5) xs = xs.map { if (it < 0.5) it + 1 else it }
        // clear of the round edge: the plates sit in the wide middle of the screen, above the words
        // Google's "Watch shapes" rule (WO-V16, 1.4.9 rejected 21 Dec): nothing may meet the round edge. The margin grows
        // until every corner of both plates is inside the circle, and the right side stays clear of the page dots
        // on the tile the map is a box (see below): the plates stand whole inside that box
        val edge = 32f * s; val inset = edge + 5f * s
        var side = plates.maxOf { it.width } / 2f + (if (box) inset + 2f * s else 19f * s)
        val head = if (box) inset else 42f * s; // both pins stand whole on the map itself, above its lower edge (the tile's lower plate hung over the words, 28 Dec 2026)
        val low = SIDE * WORDS_TOP - 9f * s; val foot = SIDE - low
        val dx = abs(xs[0] - xs[1]); val dy = abs(ys[0] - ys[1])
        // the pictures are 10 m a dot: never closer than about 5 m a pixel, or it turns to mush
        val closest = 5.0 / (40_075_017.0 * cos(Math.toRadians(pins[0].lat)))
        fun fit(up: Double): DoubleArray {
            val h0 = head + high + up
            val iw = maxOf(20f, SIDE - 2 * side).toDouble(); val ih = maxOf(12.0, SIDE - foot - h0)
            val k = maxOf(dx / iw, dy / ih, closest).coerceAtMost(1.0 / SIDE)
            return doubleArrayOf(k, (xs[0] + xs[1]) / 2 - k * SIDE / 2, (ys[0] + ys[1]) / 2 - k * (h0 + ih / 2))
        }
        fun inside(f: DoubleArray, l: Double, north: Int): Boolean = pins.indices.all { i ->
            val x = (xs[i] - f[1]) / f[0]; val y = (ys[i] - f[2]) / f[0] - (if (i == north) l else 0.0)
            val c = SIDE / 2.0; val r = c - 9 * s; val w = plates[i].width / 2.0 - 3 * s
            listOf(x - w to y - high, x + w to y - high, x - w to y - tip, x + w to y - tip).all { (px, py) -> if (box) px >= inset - 3 * s && px <= SIDE - inset + 3 * s && py >= inset - 1 && py <= low + 1 else (px - c).pow(2) + (py - c).pow(2) <= r * r }
        }
        // a plate that would cover the other stands higher on a stem; the southern hotel keeps its place
        fun lift(k: Double) = if (dx / k < (plates[0].width + plates[1].width) / 2.0 + 5 * s && dy / k < high + 4 * s) high + 4 * s - dy / k else 0.0
        val north = if (ys[0] <= ys[1]) 0 else 1
        var f = fit(0.0)
        for (step in 0..(if (box) 24 else 12)) {
            f = fit(0.0)
            val up = lift(f[0])
            if (up > 0) f = fit(up)
            f[2] = f[2].coerceIn(0.0, maxOf(0.0, 1.0 - f[0] * SIDE))
            if (inside(f, lift(f[0]), north)) break
            side += 3f * s
        }

        val out = (base(ctx, f, fetch) ?: return null).copy(Bitmap.Config.ARGB_8888, true)
        val c = Canvas(out)
        val side0 = SIDE.toFloat()
        c.drawRect(0f, 0f, side0, side0, Paint().apply {
            shader = LinearGradient(0f, 0f, 0f, side0, intArrayOf(0x33000000, 0, 0, 0x40000000, 0x40000000), floatArrayOf(0f, 0.2f, 0.44f, WORDS_TOP - 0.01f, 1f), Shader.TileMode.CLAMP)
        })
        // the tile (WO-V13, a tile's background is black): the map is a picture in its own rounded box that stands whole
        // inside the round screen, black all round it; the name plates stand on it
        if (box) c.drawPath(Path().apply {
            fillType = Path.FillType.EVEN_ODD
            addRect(0f, 0f, side0, side0, Path.Direction.CW)
            addRoundRect(RectF(edge, edge, SIDE - edge, SIDE * WORDS_TOP - 5 * s), 14 * s, 14 * s, Path.Direction.CW)
        }, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF000000.toInt() })
        val white = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFFFFF.toInt(); setShadowLayer(3 * s, 0f, s, 0x59000000) }
        for (i in pins.indices.sortedBy { ys[it] }) {
            val x = ((xs[i] - f[1]) / f[0]).toFloat(); val y = ((ys[i] - f[2]) / f[0]).toFloat()
            val l = if (i == north) lift(f[0]).toFloat() else 0f
            val foot0 = y - l
            if (l > 0) c.drawRoundRect(RectF(x - 1.3f * s, foot0 - 2 * s, x + 1.3f * s, y), s, s, white)
            c.drawPath(Path().apply { moveTo(x - 5 * s, foot0 - tip - 0.5f * s); lineTo(x + 5 * s, foot0 - tip - 0.5f * s); lineTo(x, foot0); close() }, white)
            val left = x - plates[i].width / 2f; val t = foot0 - tip - plates[i].height
            c.drawRoundRect(RectF(left, t, left + plates[i].width, t + plates[i].height), 8 * s, 8 * s, white)
            c.drawBitmap(plates[i], left, t, null)
        }
        return out
    }

    private fun base(ctx: Context, f: DoubleArray, fetch: Boolean): Bitmap? {
        val dir = File(ctx.filesDir, "maps").apply { mkdirs() }
        val file = File(dir, "v1_" + "$SIDE,${f.joinToString(",") { "%.9f".format(java.util.Locale.ROOT, it) }}".hashCode().toUInt().toString(16) + ".jpg")
        if (file.exists()) BitmapFactory.decodeFile(file.path)?.let { return it }
        if (!fetch) return null
        val z = ceil(ln(1.0 / (256 * f[0])) / ln(2.0) - 0.3).toInt().coerceIn(1, 14)
        val n = 1 shl z
        val out = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888)
        val c = Canvas(out); val paint = Paint(Paint.FILTER_BITMAP_FLAG)
        fun edge(i: Int, from: Double) = Math.round((i.toDouble() / n - from) / f[0]).toFloat()
        for (y in floor(f[2] * n).toInt().coerceAtLeast(0)..floor((f[2] + f[0] * SIDE) * n).toInt().coerceAtMost(n - 1))
            for (x in floor(f[1] * n).toInt()..floor((f[1] + f[0] * SIDE) * n).toInt()) {
                val b = tile(z, Math.floorMod(x, n), y) ?: return null // a hole in the map is worse than waiting
                c.drawBitmap(b, null, RectF(edge(x, f[1]), edge(y, f[2]), edge(x + 1, f[1]), edge(y + 1, f[2])), paint)
            }
        dir.listFiles()?.sortedByDescending { it.lastModified() }?.drop(6)?.forEach { it.delete() }
        file.outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 90, it) }
        return out
    }

    private fun tile(z: Int, x: Int, y: Int): Bitmap? = try {
        val c = URL("$TILES/$z/$y/$x.jpg").openConnection() as HttpURLConnection
        c.connectTimeout = 15_000; c.readTimeout = 20_000
        c.setRequestProperty("User-Agent", "StayOdds-Wear")
        try { if (c.responseCode == 200) c.inputStream.use { BitmapFactory.decodeStream(it) } else null } finally { c.disconnect() }
    } catch (_: Throwable) { null }
}
