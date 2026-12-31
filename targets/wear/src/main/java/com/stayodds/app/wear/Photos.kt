package com.stayodds.app.wear

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.Shader
import android.util.LruCache
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.sqrt

/**
 * Hotel photos on the watch. The phone sends only JSON, so the watch downloads each hotel's photo itself from the
 * `photoUrl` beside its `imageKey` (lib/widgetSync.ts addWatchPhotoUrls: the site's card photo, else the hotel's own
 * gallery picture) over the phone's Bluetooth link or Wi-Fi, and keeps it as a file named by the image key.
 *
 * Sizes (same idea as the Apple Watch's WatchPhotos, N57: big images made complications fail and show grey):
 * - saved on the watch: at most 960 px on the long side, JPEG 85 (about 90 KB each)
 * - complication photos (SMALL_IMAGE and the photo beside text): 36,000 px, as the Apple Watch
 * - PHOTO_IMAGE complications (full-slot or background photos): 454 x 454, sent as JPEG bytes (about 40 KB)
 * - tiles: the photo fills the screen, 454 x 454 JPEG, darkened at the foot, sent as encoded bytes (about 60 KB)
 * - in-app headers and rows: 120,000 px (the Apple Watch app's WatchThumb budget)
 *
 * With no photo of the hotel's own it falls back to the destination's bundled photo (region_<key>, 77 of them),
 * else nothing (the dark StayOdds card). Never another hotel's photo.
 */
object PhotoStore {
    const val COMPLICATION_AREA = 36_000
    const val PHOTO_IMAGE_SIDE = 454
    const val PHOTO_IMAGE_AREA = 640 * 640  // the saved photo uncut, so the 454 crop is not blown up
    const val APP_AREA = 120_000
    /** a photo over the whole screen: 454 px tall and as wide as the photo is */
    const val FULL_AREA = 640_000
    private const val SAVED_SIDE = 960
    private const val OLD_SIDE = 640
    private const val REFRESH_MS = 14 * 86_400_000L
    private const val RETRY_MS = 6 * 3_600_000L

    private val mutex = Mutex()
    private val cache = object : LruCache<String, Bitmap>(12 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }

    private fun dir(ctx: Context) = File(ctx.filesDir, "photos").apply { mkdirs() }
    private fun safe(key: String) = key.replace(Regex("[^A-Za-z0-9_-]"), "_").take(80)
    fun file(ctx: Context, imageKey: String) = File(dir(ctx), safe(imageKey) + ".jpg")
    private fun failFile(ctx: Context, imageKey: String) = File(dir(ctx), safe(imageKey) + ".fail")

    fun hasOwn(ctx: Context, pic: Pic?): Boolean = pic?.imageKey?.let { file(ctx, it).exists() } ?: false

    /** Downloads the photos the snapshot names that the watch hasn't got (or that are two weeks old). True if any arrived. */
    suspend fun fetchMissing(ctx: Context, snap: Snapshot?): Boolean {
        snap ?: return false
        return withContext(Dispatchers.IO) {
            mutex.withLock {
                var any = false
                val now = System.currentTimeMillis()
                val updated = runCatching { ctx.packageManager.getPackageInfo(ctx.packageName, 0).lastUpdateTime }.getOrDefault(0L)
                for (p in snap.pics()) {
                    val key = p.imageKey ?: continue
                    val url = p.photoUrl ?: continue
                    val f = file(ctx, key)
                    // one saved at the old, smaller size is fetched again once: it now fills the screen
                    if (f.exists() && now - f.lastModified() < REFRESH_MS && !small(f, updated)) continue
                    val fail = failFile(ctx, key)
                    if (!f.exists() && fail.exists() && now - fail.lastModified() < RETRY_MS) continue
                    if (download(url, f)) {
                        fail.delete(); any = true
                        synchronized(cache) { cache.evictAll() }
                    } else if (!f.exists()) {
                        try { fail.writeText(url) } catch (_: Throwable) {}
                    }
                }
                any
            }
        }
    }

    private fun small(f: File, updated: Long): Boolean {
        if (f.lastModified() >= updated) return false
        val b = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(f.path, b)
        return maxOf(b.outWidth, b.outHeight) == OLD_SIDE
    }

    private fun download(url: String, dest: File): Boolean = try {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 15_000
        c.readTimeout = 20_000
        c.setRequestProperty("User-Agent", "StayOdds-Wear")
        c.instanceFollowRedirects = true
        val ok = c.responseCode == 200
        val bytes = if (ok) c.inputStream.use { it.readBytes() } else null
        c.disconnect()
        if (bytes == null || bytes.size < 200) false else {
            // decode (WebP or JPEG) at about 640 px and keep a small JPEG
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            var sample = 1
            while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= SAVED_SIDE) sample *= 2
            val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
            if (bmp == null) false else {
                val scaled = fitSide(bmp, SAVED_SIDE)
                val tmp = File(dest.parentFile, dest.name + ".tmp")
                tmp.outputStream().use { scaled.compress(Bitmap.CompressFormat.JPEG, 85, it) }
                tmp.renameTo(dest)
            }
        }
    } catch (_: Throwable) {
        false
    }

    /**
     * The picture for a hotel or trip: its own photo, else its destination's bundled one, scaled down (never up) so
     * width x height stays under `maxArea` pixels. Null means draw the dark StayOdds card.
     */
    fun bitmap(ctx: Context, pic: Pic?, maxArea: Int, allowRegion: Boolean = true): Bitmap? {
        pic ?: return null
        pic.imageKey?.let { key ->
            val f = file(ctx, key)
            if (f.exists()) {
                val id = "f|$key|$maxArea"
                synchronized(cache) { cache.get(id) }?.let { return it }
                val b = decodeFile(f, maxArea)
                if (b != null) { synchronized(cache) { cache.put(id, b) }; return b }
            }
        }
        if (!allowRegion) return null
        return region(ctx, pic.regionKey, maxArea)
    }

    /** the destination's own bundled photo (region_<key>, 640 x 455: it can fill a tile) */
    fun region(ctx: Context, regionKey: String?, maxArea: Int): Bitmap? {
        val res = regionRes(ctx, regionKey) ?: return null
        val id = "r|$res|$maxArea"
        synchronized(cache) { cache.get(id) }?.let { return it }
        val b = BitmapFactory.decodeResource(ctx.resources, res)?.let { fitArea(it, maxArea) } ?: return null
        synchronized(cache) { cache.put(id, b) }
        return b
    }

    @SuppressLint("DiscouragedApi")
    fun regionRes(ctx: Context, regionKey: String?): Int? {
        val k = regionKey?.takeIf { it.isNotBlank() }?.replace("-", "_")?.lowercase() ?: return null
        val alias = mapOf("bora_bora" to "bora_bora", "bali" to "bali")
        val name = "region_" + (alias[k] ?: k)
        val id = ctx.resources.getIdentifier(name, "drawable", ctx.packageName)
        return id.takeIf { it != 0 }
    }

    private fun decodeFile(f: File, maxArea: Int): Bitmap? = try {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(f.path, bounds)
        val area = bounds.outWidth.toLong() * bounds.outHeight
        var sample = 1
        while (area / ((sample * 2L) * (sample * 2L)) >= maxArea) sample *= 2
        BitmapFactory.decodeFile(f.path, BitmapFactory.Options().apply { inSampleSize = sample })?.let { fitArea(it, maxArea) }
    } catch (_: Throwable) { null }

    fun fitArea(b: Bitmap, maxArea: Int): Bitmap {
        val area = b.width.toDouble() * b.height
        if (area <= maxArea) return b
        val s = sqrt(maxArea / area)
        // one pixel short of the limit, so rounding can't tip it over
        val w = maxOf(1, (b.width * s).toInt() - 1)
        val h = maxOf(1, (b.height * s).toInt() - 1)
        return Bitmap.createScaledBitmap(b, w, h, true)
    }

    private fun fitSide(b: Bitmap, side: Int): Bitmap {
        val m = maxOf(b.width, b.height)
        if (m <= side) return b
        val s = side.toDouble() / m
        return Bitmap.createScaledBitmap(b, (b.width * s).toInt(), (b.height * s).toInt(), true)
    }

    /** a centred square (or any shape) crop at exactly w x h */
    /** JPEG bytes for a complication photo that would be too big as a raw bitmap */
    fun jpeg(b: Bitmap, quality: Int = 88): ByteArray =
        ByteArrayOutputStream().use { o -> b.compress(Bitmap.CompressFormat.JPEG, quality, o); o.toByteArray() }

    fun cover(b: Bitmap, w: Int, h: Int): Bitmap {
        val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        val scale = maxOf(w.toFloat() / b.width, h.toFloat() / b.height)
        val sw = (w / scale).toInt(); val sh = (h / scale).toInt()
        val sx = (b.width - sw) / 2; val sy = (b.height - sh) / 2
        Canvas(out).drawBitmap(b, Rect(sx, sy, sx + sw, sy + sh), Rect(0, 0, w, h), Paint(Paint.FILTER_BITMAP_FLAG))
        return out
    }

    /**
     * A tile's photo: it fills the whole round screen, with the watch app's own shade over it (HotelPage: light at the top,
     * dark at the foot). `words` is where the words begin, as a share of the height: from there down it is dark enough for
     * white words on any picture. JPEG bytes, about 60 KB. Null when there's no photo (the tile stays black).
     */
    fun tileBackground(ctx: Context, pic: Pic?, words: Float, side: Int = PHOTO_IMAGE_SIDE): ByteArray? {
        val src = bitmap(ctx, pic, FULL_AREA) ?: return null
        val sq = cover(src, side, side)
        fun black(a: Float) = android.graphics.Color.argb((255 * a).toInt(), 0, 0, 0)
        val w = words.coerceIn(0.14f, 0.8f)
        val p = Paint().apply {
            // eased between these, so no edge of the shade shows across a plain sky
            val at = floatArrayOf(0f, w * 0.25f, w, w + (1f - w) * 0.45f, 1f); val dark = floatArrayOf(0.24f, 0.16f, 0.54f, 0.66f, 0.82f)
            val n = 32
            val steps = FloatArray(n + 1) { it / n.toFloat() }
            val shades = IntArray(n + 1) { i ->
                val y = steps[i]; val j = (1 until at.size).first { y <= at[it] || it == at.size - 1 }
                val u = ((y - at[j - 1]) / (at[j] - at[j - 1])).coerceIn(0f, 1f); val e = (u + u * u * (3 - 2 * u)) / 2
                black(dark[j - 1] + (dark[j] - dark[j - 1]) * e)
            }
            shader = LinearGradient(0f, 0f, 0f, side.toFloat(), shades, steps, Shader.TileMode.CLAMP)
        }
        Canvas(sq).drawRect(0f, 0f, side.toFloat(), side.toFloat(), p)
        return jpeg(sq, 84)
    }

    /** a stamp of which photo a surface shows, so tiles reload their images only when it changes */
    fun version(ctx: Context, pic: Pic?): String {
        val key = pic?.imageKey
        val f = key?.let { file(ctx, it) }
        return if (f != null && f.exists()) "${safe(key)}-${f.lastModified()}" else "r-${pic?.regionKey ?: "none"}"
    }
}

/** Brand, hotel and airline logos bundled in the watch (logo_<slug>, logo_h_<id>, airline_<iata>), 48 px tall. */
object Logos {
    private val cache = HashMap<String, Pair<Bitmap, Boolean>?>()

    @SuppressLint("DiscouragedApi")
    fun res(ctx: Context, key: String?): Int? {
        val k = key?.takeIf { it.isNotBlank() }?.lowercase()?.replace("-", "_") ?: return null
        return ctx.resources.getIdentifier(k, "drawable", ctx.packageName).takeIf { it != 0 }
    }

    /** how much taller than a wordmark a logo of this shape is drawn (the files are 48 px tall, sharp to 24 dp) */
    fun taller(aspect: Float) = if (aspect < 2.7f) 1.5f else if (aspect < 3.6f) 1.25f else 1f

    /** the logo and whether it is a solid badge (keeps its own colours) rather than a see-through mark (drawn white) */
    fun get(ctx: Context, key: String?): Pair<Bitmap, Boolean>? {
        key ?: return null
        synchronized(cache) { if (cache.containsKey(key)) return cache[key] }
        val r = res(ctx, key)?.let { id ->
            BitmapFactory.decodeResource(ctx.resources, id)?.let { b ->
                // BareMark.isSolidBadge: an opaque first pixel means a badge with its own background
                val solid = !b.hasAlpha() || android.graphics.Color.alpha(b.getPixel(0, 0)) > 200
                b to solid
            }
        }
        synchronized(cache) { cache[key] = r }
        return r
    }
}
