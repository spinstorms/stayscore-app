package com.stayodds.app
import android.app.Activity
import android.appwidget.*
import android.content.*
import android.graphics.*
import android.os.*
import android.view.*
import android.widget.*
/** test only, never in the store app: real widgets at given sizes, photographed, with a list of anything cut */
class WidgetSheet : Activity() {
  private lateinit var host: AppWidgetHost
  override fun onCreate(b: Bundle?) {
    super.onCreate(b)
    val m = AppWidgetManager.getInstance(this); host = AppWidgetHost(this, 77); host.deleteHost(); host = AppWidgetHost(this, 77); host.startListening()
    val d = resources.displayMetrics.density; val gap = (8 * d).toInt()
    val out = StringBuilder(); val page = FrameLayout(this).apply { setBackgroundColor(0xFF7FA6B8.toInt()) }
    val W = (intent.getIntExtra("w", 800) * d).toInt(); var x = gap; var y = gap; var row = 0
    val shown = mutableListOf<Pair<String, AppWidgetHostView>>()
    for (cls in intent.getStringExtra("cls")!!.split(",")) for (sz in intent.getStringExtra("sizes")!!.split(",")) {
      val (w, h) = sz.split("x").map { it.toInt() }
      val id = host.allocateAppWidgetId()
      val opt = Bundle().apply { putInt("appWidgetMinWidth", w); putInt("appWidgetMaxWidth", w); putInt("appWidgetMinHeight", h); putInt("appWidgetMaxHeight", h) }
      val cn = ComponentName(this, "com.stayodds.app.widgets.$cls")
      if (!m.bindAppWidgetIdIfAllowed(id, cn, opt)) { out.append("NOBIND $cls\n"); continue }
      val info = m.getAppWidgetInfo(id); val v = host.createView(this, id, info); v.setPadding(0, 0, 0, 0)
      val pw = (w * d).toInt(); val ph = (h * d).toInt()
      if (x + pw + gap > W) { x = gap; y += row + gap; row = 0 }
      page.addView(v, FrameLayout.LayoutParams(pw, ph).apply { leftMargin = x; topMargin = y }); x += pw + gap; row = maxOf(row, ph)
      m.updateAppWidgetOptions(id, opt); shown.add("$cls $sz" to v)
    }
    val H = y + row + gap
    setContentView(ScrollView(this).apply { addView(page, FrameLayout.LayoutParams(W, H)) })
    // the picture is taken when every widget has drawn itself (never while one still shows the loading layout), then a
    // moment more for the last ones; one that never does is reported, since that is what "Can't load widget" looks like
    val main = Handler(Looper.getMainLooper()); val started = SystemClock.uptimeMillis(); var since = 0L
    fun words(v: View): Boolean = v.visibility == View.VISIBLE && (v is TextView && v.text.isNotBlank() || v is ViewGroup && (0 until v.childCount).any { words(v.getChildAt(it)) })
    val shoot = Runnable {
      for ((n, v) in shown) { if (!words(v)) out.append("$n | never drew itself | still loading\n"); val mb = pixels(v) / 1048576f; if (mb > 5.5f) out.append("$n | pictures use ${"%.1f".format(mb)} MB | too much for a small phone\n") }
      for ((n, v) in shown) walk(v, v, n, out)
      page.measure(View.MeasureSpec.makeMeasureSpec(W, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(H, View.MeasureSpec.EXACTLY)); page.layout(0, 0, W, H)
      val bmp = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888); page.draw(Canvas(bmp))
      java.io.File(cacheDir, "sheet.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
      java.io.File(cacheDir, "sheet.txt").writeText(out.append("done ${shown.size}\n").toString()); host.deleteHost(); finish()
    }
    val look = object : Runnable { override fun run() {
      val now = SystemClock.uptimeMillis(); if (shown.all { words(it.second) }) { if (since == 0L) since = now } else since = 0L
      if (since > 0 && now - since > intent.getIntExtra("settle", 1200) || now - started > 15000) shoot.run() else main.postDelayed(this, 100)
    } }
    main.postDelayed(look, 300)
  }
  /** the memory a widget's pictures take: Android refuses a widget past six bytes for every point of the screen */
  private fun pixels(v: View): Long = when (v) {
    is ImageView -> ((v.drawable as? android.graphics.drawable.BitmapDrawable)?.bitmap?.allocationByteCount ?: 0).toLong()
    is ViewGroup -> (0 until v.childCount).sumOf { pixels(v.getChildAt(it)) }
    else -> 0L
  }
  private fun walk(root: View, v: View, n: String, out: StringBuilder) {
    if (v.visibility != View.VISIBLE) return
    if (v is TextView && v.text.isNotBlank() && v.layout != null) {
      val l = v.layout; val p = IntArray(2); val r = IntArray(2); v.getLocationInWindow(p); root.getLocationInWindow(r)
      val x = p[0] - r[0]; val y = p[1] - r[1]; val why = mutableListOf<String>()
      for (i in 0 until l.lineCount) { if (l.getEllipsisCount(i) > 0) why.add("shortened"); if (l.getLineMax(i) > v.width - v.paddingLeft - v.paddingRight + 2) why.add("wider than its room") }
      if (l.height > v.height - v.paddingTop - v.paddingBottom + 3) why.add("cut below")
      if (x < 0 || y < 0 || x + v.width > root.width + 1 || y + v.height > root.height + 1) why.add("off the edge")
      val sp = v.textSize / resources.displayMetrics.density /* the size it really is, with the phone's own text size */; if (sp < 10.9f) why.add("small ${"%.1f".format(sp)}")
      if (why.isNotEmpty()) out.append("$n | ${v.text} | ${why.distinct().joinToString()}\n")
    }
    if (v is ViewGroup) for (i in 0 until v.childCount) walk(root, v.getChildAt(i), n, out)
  }
}
