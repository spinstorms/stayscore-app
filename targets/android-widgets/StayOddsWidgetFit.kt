package com.stayodds.app.widgets

import android.content.Context
import android.os.Bundle
import android.text.Spanned
import android.text.TextUtils
import android.util.TypedValue
import android.view.View
import android.view.ViewGroup
import android.widget.Chronometer
import android.widget.FrameLayout
import android.widget.RemoteViews
import android.widget.TextClock
import android.widget.TextView
import com.stayodds.app.R

/**
 * N221 (Oliver 24 Dec: "I don't want anything cut off or missing … or anything with ... in it"): before a widget goes to
 * the Home Screen it is laid out here at its real size, with the phone's own font size, and every text that would end in
 * "…", be cut in half or break inside a word is said shorter: first the hotel's chain in one word ("InterCon Phu Quoc"),
 * then a little smaller, then without its last part or word. The same rules as the iPhone widgets (FitWords).
 */
internal object FitWords {
  private val brief = listOf(
    "Mandarin Oriental" to "Mandarin", "InterContinental" to "InterCon", "Waldorf Astoria" to "Waldorf",
    "Iberostar Selection" to "Iberostar", "The Ritz-Carlton" to "Ritz-Carlton", "The St. Regis" to "St. Regis",
    "The Luxury Collection" to "Luxury Collection", "Steigenberger Icon" to "Steigenberger", "Sofitel Legend" to "Sofitel",
    "Radisson Collection" to "Radisson", "Radisson Blu" to "Radisson", "DoubleTree by Hilton" to "DoubleTree",
    "Hyatt Regency" to "Hyatt", "Hyatt Centric" to "Hyatt", "JW Marriott" to "JW",
    "Closest to the airport" to "Nearest airport", "Shorter flight from home" to "Shorter flight",
    "Shortest flight from home" to "Shortest flight", "StayOdds winner" to "Winner", "Trip starts" to "Starts",
    // N249: the build-it-yourself blocks, in whole phrases as on the iPhone
    "Next flight" to "Flight", "Next check-in" to "Check-in", "Thunderstorms" to "Storms", "Partly cloudy" to "Cloudy",
    " less than you paid" to " less", "Usual for the time of year" to "Usual for now", " chance of rain" to " rain",
    // the lines a widget shows before there is anything to show
    "Plan a trip in StayOdds and its packing list shows here" to "Plan a trip in StayOdds", "Compare two hotels in StayOdds and the winner shows here" to "Compare two hotels in StayOdds",
    "Latest Uncharted Itinerary Stay" to "Our latest film",
    "Watch our latest luxury hotel review" to "Watch the film", "times round the world" to "times round Earth",
  )
  private val plainWords = setOf("resort", "hotel", "hôtel", "resorts", "hotels", "clifftop", "beach", "spa", "residences", "suites", "villas", "lodge", "boutique")
  private val kinds = setOf("the", "los", "las", "koh", "phu", "ras", "abu", "hong", "kuala", "buenos", "cape", "port", "golden", "punta", "costa", "château", "chateau", "hotel", "hôtel", "villa", "villas", "casa", "palazzo", "castello", "schloss", "resort", "grand", "park", "royal", "new", "san", "saint", "st.", "santa", "le", "la", "el", "our", "my", "lands")
  private val joiners = setOf("and", "&", "at", "in", "of", "the", "to", "by", "or", "for", "with", "de", "la", "le", "a", "·", "-", "–", "+", "is", "from", "on", "vs",
    "los", "las", "san", "santa", "saint", "st.", "koh", "phu", "ras", "abu", "hong", "kuala", "buenos", "cape", "port", "golden", "punta", "costa", "new", "el", "icon", "del", "des", "du", "di", "da", "der", "von", "y", "e")

  fun briefer(text: String): String? {
    var t = text
    for ((long, short) in brief) {
      val at = t.indexOf(long, ignoreCase = true)
      if (at >= 0) {
        val was = t.substring(at, at + long.length)
        t = t.replaceRange(at, at + long.length, if (was == was.uppercase()) short.uppercase() else short)
      }
    }
    // "Vana Belle, a Luxury Collection Resort" is "Vana Belle", never "Vana Belle, a Luxury"
    t.indexOf(", a ", ignoreCase = true).let { if (it > 3) t = t.substring(0, it) }
    val w = t.split(" ").filter { it.isNotEmpty() }.toMutableList()
    if (w.size > 2 && w[0] == "The") w.removeAt(0)
    while (w.size > 2 && (w.last().lowercase() in plainWords || w.last() == "&")) {
      val gone = w.removeAt(w.size - 1)
      if (gone.equals("beach", true) && w.size > 2 && w.last().equals("long", true)) w.removeAt(w.size - 1)
    }
    t = w.joinToString(" ")
    return t.takeIf { it != text && it.isNotEmpty() }
  }

  private fun loose(x: String) = x.lowercase() in joiners || x.replace(",", "").toDoubleOrNull() != null

  /** "Château Lafaurie-Peyraguey" → "Lafaurie-Peyraguey", when nothing shorter is left */
  fun withoutKind(text: String): String? {
    val at = text.indexOf(' ')
    if (at <= 0 || text.substring(0, at).lowercase() !in kinds) return null
    return text.substring(at + 1).takeIf { it.length > 4 }
  }

  /** where to cut a one-line text so it ends on a whole word: a position, or null when nothing sensible is left */
  fun cutBefore(text: CharSequence, from: Int): Int? {
    var end = from
    while (true) {
      end = text.subSequence(0, end).lastIndexOf(' ')
      if (end <= 0) return null
      val words = text.substring(0, end).split(" ").filter { it.isNotEmpty() }
      if (words.isEmpty()) return null
      if (loose(words.last())) continue
      // "W" says nothing of "W Maldives": the name gets smaller instead (the iPhone's rule)
      if (words.sumOf { it.length } < 3) return null
      if (words.size == 1 && words[0].lowercase().trimEnd(',') in kinds) return null
      while (end > 1 && text[end - 1] in " ,·–&-:") end--
      return end
    }
  }
}

/** the rows put into each widget's list, so a row that has no room can be taken out and a long name in it shortened */
private val rowsOf = java.util.WeakHashMap<RemoteViews, MutableList<RemoteViews>>()

internal fun addFitRow(views: RemoteViews, listId: Int, row: RemoteViews) {
  synchronized(rowsOf) { rowsOf.getOrPut(views) { mutableListOf() }.add(row) }
  views.addView(listId, row)
}

/** The whole widget at its size on the Home Screen. `first`: what goes first when the widget is too short. */
internal fun fitWidget(context: Context, views: RemoteViews, options: Bundle?, vararg first: Int): RemoteViews {
  // a widget must never fail to draw because of this check
  runCatching { WidgetFit(context, views, widgetWidthDp(options), widgetHeightDp(options), first.toList()).run() }
    .onFailure { android.util.Log.w("StayOddsWidgetFit", it) }
  synchronized(rowsOf) { rowsOf.remove(views) }
  return views
}

private class WidgetFit(context: Context, private val views: RemoteViews, widthDp: Int, heightDp: Int, private val first: List<Int>) {
  private val dm = context.resources.displayMetrics
  private val rows: List<RemoteViews> = synchronized(rowsOf) { rowsOf[views]?.toList() ?: emptyList() }
  private val root = views.apply(context.applicationContext, FrameLayout(context.applicationContext))
  // some launchers draw a widget a touch smaller than they say
  private val w = ((widthDp - 3) * dm.density).toInt()
  private val h = ((heightDp - 3) * dm.density).toInt()
  private val texts = HashMap<TextView, FitState>()
  private val shrunk = HashMap<View, Int>()
  private var tight = false

  /** What goes when a widget is too short, least important first; ids in one list go together. */
  private val drops: List<List<Int>> = listOf(listOf(LAST_ROW)) + first.map { listOf(it) } + listOf(
    listOf(R.id.widget_aircraft_plate), listOf(LAST_LINE), listOf(R.id.widget_airline_plate), listOf(R.id.widget_detail),
    listOf(ONLY_ROW), listOf(R.id.widget_nav_bar), listOf(R.id.widget_brand_plate),
    listOf(R.id.fb_facts, R.id.fb_facts_row, R.id.fb_hotel_logo2, R.id.fb_pct2), listOf(R.id.fb_caption), listOf(R.id.fb_status), listOf(R.id.fb_dep_time, R.id.fb_arr_time), listOf(R.id.fb_track),
    listOf(R.id.nl_progress), listOf(R.id.nl_facts, R.id.nl_home_label, R.id.nl_home_clock), listOf(R.id.nl_landing), listOf(R.id.nl_time_small),
    listOf(R.id.wx_hilo), listOf(R.id.wx_logo), listOf(R.id.wx_hotel), listOf(R.id.wx_words),
    listOf(R.id.wx_d0_rain, R.id.wx_d1_rain, R.id.wx_d2_rain, R.id.wx_d3_rain, R.id.wx_d4_rain),
    listOf(R.id.wx_d0_lo, R.id.wx_d1_lo, R.id.wx_d2_lo, R.id.wx_d3_lo, R.id.wx_d4_lo),
    listOf(R.id.pp_route), listOf(R.id.pp_small_line), listOf(R.id.pp_stats_more), listOf(R.id.pp_laps), listOf(R.id.pp_eyebrow),
    listOf(R.id.pk_left), listOf(R.id.pk_pct),
    listOf(R.id.pw_dates), listOf(R.id.pw_was), listOf(R.id.pw_logo), listOf(R.id.pw_saving),
    listOf(R.id.h2h_eyebrow), listOf(R.id.h2h_a_logo, R.id.h2h_b_logo), listOf(R.id.h2h_a_lead, R.id.h2h_b_lead), listOf(R.id.h2h_vs_line),
    listOf(R.id.tp_detail), listOf(R.id.tp_logo),
    listOf(R.id.cw_t3), listOf(R.id.cw_t2_label, R.id.cw_t2_value), listOf(R.id.cw_r3), listOf(R.id.cw_sub), listOf(R.id.cw_logo),
    listOf(R.id.cw_summary), listOf(R.id.cw_r2), listOf(R.id.cw_small_line), listOf(R.id.cw_hero_detail),
    listOf(R.id.wm_title), listOf(R.id.wm_b1_detail, R.id.wm_b2_detail, R.id.wm_b3_detail),
  )

  private val optional: Set<Int> = drops.flatten().toSet() + setOf(
    R.id.widget_eyebrow, R.id.nl_eyebrow, R.id.pk_eyebrow, R.id.pw_eyebrow, R.id.tp_eyebrow, R.id.widget_page_label, R.id.fb_code,
  )

  /** A text squeezed by its neighbour: the neighbour goes before the text is made small. */
  private val neighbour = mapOf(
    R.id.row_name to R.id.row_logo_plate, R.id.cw_r1_title to R.id.cw_r1_photo, R.id.cw_r2_title to R.id.cw_r2_photo, R.id.cw_r3_title to R.id.cw_r3_photo,
    R.id.pp_miles to R.id.pp_stats, R.id.widget_badge to R.id.widget_logo,
    R.id.pw_price to R.id.pw_was, R.id.cw_title to R.id.cw_sub, R.id.nl_when to R.id.nl_facts, R.id.nl_timer to R.id.nl_facts,
    R.id.pk_count to R.id.pk_pct, R.id.nl_route to R.id.nl_dep_box,
  )

  private val second = mapOf(R.id.cw_r1_title to R.id.cw_r1_value, R.id.cw_r2_title to R.id.cw_r2_value, R.id.cw_r3_title to R.id.cw_r3_value)

  /** Large phone text (accessibility) grows a widget's words only as far as the widget has room: a little on the bigger ones, not at all on
   *  the smallest, where it would push a word or a number off the edge. */
  private val textScale = dm.scaledDensity / dm.density
  private val sp = dm.density * minOf(textScale, if (heightDp < 120 || widthDp < 150) 1f else 1.1f)

  /** A widget pulled out to half a tablet or an open fold grows its words with it, up to half as big again, so it never becomes a big
   *  empty photo with tiny writing (Oliver, 28 Dec 2026: "make your own widget gets very large. So check that"). */
  private val grow = minOf(1.5f, widthDp / 330f, heightDp / 290f).coerceAtLeast(1f)

  private fun capText() {
    val by = sp / dm.scaledDensity * grow
    if (by > 0.99f && by < 1.01f) return
    fun walk(v: View) {
      if (v is TextView) {
        if (v.id == View.NO_ID) return
        val px = v.textSize * by
        v.setTextSize(TypedValue.COMPLEX_UNIT_PX, px); ownerOf(v).setTextViewTextSize(v.id, TypedValue.COMPLEX_UNIT_PX, px)
      } else if (v is ViewGroup) for (i in 0 until v.childCount) walk(v.getChildAt(i))
    }
    walk(root)
  }

  fun run() {
    capText()
    for (round in 0 until 90) {
      measure()
      // a logo squeezed to a sliver at the end of a line goes
      val sliver = listOf(R.id.widget_aircraft_logo, R.id.widget_airline_logo).mapNotNull { root.findViewById<android.widget.ImageView>(it) }
        .firstOrNull { it.isShown2() && it.drawable != null && it.width < it.drawable.intrinsicWidth * 0.8f }
      if (sliver != null) { hide(sliver.parent as View); continue }
      val tall = overflowing(root)
      if (tall != null) { if (shorten(tall)) continue }
      val cut = cutTexts(root).filter { it.id != View.NO_ID }
      if (cut.isEmpty()) { if (tall == null) break else return }
      var moved = false
      for (t in cut) {
        val st = texts.getOrPut(t) { FitState(t, ownerOf(t), sp) }
        val near = (neighbour[t.id]?.let { rowOf(t)?.second?.findViewById<View>(it) ?: if (rowOf(t) == null) root.findViewById<View>(it) else null })?.takeIf { it.isShown2() }
        // a logo or photo beside a name stays while the name can still be said shorter
        if (near != null && near.isShown2() && (!st.wordy || st.tried)) { hide(near); st.again(); if (near.id == R.id.pp_stats) show(R.id.pp_small_line); moved = true; break }
        if (st.next(t)) moved = true
        else if (second[t.id]?.let { root.findViewById<View>(it) }?.isShown2() == true) { hide(root.findViewById(second[t.id]!!)); st.again(); moved = true; break }
        else if (rowOf(t) != null) { dropRow(rowOf(t)!!.first); moved = true }
        else if (t.id in optional) { hide(t, keepRoom = (t.layoutParams as? android.widget.LinearLayout.LayoutParams)?.weight ?: 0f > 0f); moved = true }
      }
      if (!moved) break
    }
  }

  private fun measure() {
    root.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY))
    root.layout(0, 0, root.measuredWidth, root.measuredHeight)
  }

  private fun View.isShown2(): Boolean {
    var v: View? = this
    while (v != null) { if (v.visibility != View.VISIBLE) return false; v = v.parent as? View }
    return true
  }

  /** the row a view is in: its place in the list and the row itself */
  private fun rowOf(v: View): Pair<Int, View>? {
    var x: View = v
    while (true) {
      val p = x.parent as? ViewGroup ?: return null
      if (p.id in LISTS) return p.indexOfChild(x) to x
      x = p
    }
  }

  private fun ownerOf(v: View): RemoteViews = rowOf(v)?.let { rows.getOrNull(it.first) } ?: views

  private fun hide(v: View, keepRoom: Boolean = false) {
    val how = if (keepRoom) View.INVISIBLE else View.GONE
    v.visibility = how
    ownerOf(v).setViewVisibility(v.id, how)
  }

  /** the list of rows this widget has: hotels, the next best, or the blocks and hotels of a large "Make your own" */
  private fun rowList(): ViewGroup? = root.findViewById<ViewGroup>(R.id.widget_rows)?.takeIf { it.isShown2() } ?: root.findViewById(R.id.tp_rows) ?: root.findViewById(R.id.cwb_panel)

  private fun dropRow(i: Int) {
    val list = rowList() ?: return
    list.getChildAt(i).visibility = View.GONE
    rows[i].setViewVisibility(R.id.row_root, View.GONE)
    if ((0 until list.childCount).none { list.getChildAt(it).visibility == View.VISIBLE }) hide(if (list.id == R.id.tp_rows) root.findViewById(R.id.tp_more) else list)
  }

  private fun show(id: Int) {
    val v = root.findViewById<TextView>(id) ?: return
    if (v.text.isNullOrBlank()) return
    v.visibility = View.VISIBLE
    views.setViewVisibility(id, View.VISIBLE)
  }

  /** The column (or the tall item in a row of columns) that needs more height than it has. */
  private fun overflowing(v: View): ViewGroup? {
    if (v.visibility != View.VISIBLE || v !is ViewGroup) return null
    if (v is android.widget.LinearLayout) {
      val room = v.height - v.paddingTop - v.paddingBottom + 2
      if (v.orientation == android.widget.LinearLayout.VERTICAL) {
        var need = 0
        for (i in 0 until v.childCount) need += natural(v.getChildAt(i))
        if (need > room) return v
      } else for (i in 0 until v.childCount) {
        val c = v.getChildAt(i)
        if (c is ViewGroup && c.layoutParams.height == ViewGroup.LayoutParams.WRAP_CONTENT && natural(c) > room) return c
      }
    }
    for (i in 0 until v.childCount) overflowing(v.getChildAt(i))?.let { return it }
    return null
  }

  private fun natural(c: View): Int {
    if (c.visibility == View.GONE) return 0
    val lp = c.layoutParams as ViewGroup.MarginLayoutParams
    val own = when {
      lp.height > 0 -> lp.height
      lp.height == 0 && c !is TextView -> c.minimumHeight
      lp.height == ViewGroup.LayoutParams.MATCH_PARENT -> 0
      else -> {
        val was = c.width to c.height
        val left = c.left; val top = c.top
        c.measure(View.MeasureSpec.makeMeasureSpec(c.width, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED))
        val n = c.measuredHeight
        // put it back as it was laid out
        c.measure(View.MeasureSpec.makeMeasureSpec(was.first, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(was.second, View.MeasureSpec.EXACTLY))
        c.layout(left, top, left + was.first, top + was.second)
        c.requestLayout()
        n
      }
    }
    return own + lp.topMargin + lp.bottomMargin
  }

  private fun inside(v: View, box: View): Boolean {
    var x: View? = v
    while (x != null) { if (x === box) return true; x = x.parent as? View }
    return false
  }

  /** One step to make a column shorter; false when nothing is left to try. */
  private fun shorten(box: ViewGroup): Boolean {
    // the edges first
    if (!tight) {
      tight = true
      val v = (9 * dm.density).toInt()
      val bodies = listOf(R.id.widget_body, R.id.widget_body_b).mapNotNull { root.findViewById<View>(it) }.filter { it.paddingTop > v }
      for (b in bodies) { b.setPadding(b.paddingLeft, v, b.paddingRight, v); views.setViewPadding(b.id, b.paddingLeft, v, b.paddingRight, v) }
      if (bodies.isNotEmpty()) return true
    }
    for (group in drops) {
      when (group[0]) {
        LAST_LINE -> {
          val t = root.findViewById<TextView>(R.id.widget_detail) ?: continue
          val at = TextUtils.lastIndexOf(t.text, '\n')
          if (!t.isShown2() || !inside(t, box) || at <= 0) continue
          var end = at
          while (end > 0 && t.text[end - 1] == '\n') end--
          val c = t.text.subSequence(0, end)
          t.text = c; views.setTextViewText(t.id, c)
          return true
        }
        LAST_ROW, ONLY_ROW -> {
          val list = rowList() ?: continue
          val i = (list.childCount - 1 downTo 0).firstOrNull { list.getChildAt(it).visibility == View.VISIBLE } ?: continue
          if (!list.isShown2() || !inside(list, box) || i >= rows.size || (group[0] == LAST_ROW && i == 0)) continue
          // a list with only one hotel left keeps it, and the line above it goes instead
          if (i == 0 && R.id.widget_title in first) { val top = root.findViewById<View>(R.id.widget_top)?.takeIf { it.isShown2() } ?: continue; hide(top); return true }
          dropRow(i)
          return true
        }
        else -> {
          val on = group.mapNotNull { root.findViewById<View>(it) }.filter { it.isShown2() }
          if (on.none { inside(it, box) }) continue
          // on the wide flight board the status shares the top line, so taking it out saves no height
          if (group[0] == R.id.fb_status && (on[0].parent as? android.widget.LinearLayout)?.orientation == android.widget.LinearLayout.HORIZONTAL) continue
          on.forEach { hide(it) }
          return true
        }
      }
    }
    // then everything in it a little smaller, twice, and last a shorter name
    val all = ArrayList<TextView>()
    fun walk(v: View) { if (v.visibility == View.VISIBLE) { if (v is TextView) all.add(v) else if (v is ViewGroup) for (i in 0 until v.childCount) walk(v.getChildAt(i)) } }
    walk(box)
    val n = shrunk[box] ?: 0
    if (n < 3) {
      shrunk[box] = n + 1
      for (t in all) if (t.id != View.NO_ID && t.textSize > 10.5f * sp) {
        val px = maxOf(t.textSize * 0.9f, 11f * sp)
        t.setTextSize(TypedValue.COMPLEX_UNIT_PX, px); ownerOf(t).setTextViewTextSize(t.id, TypedValue.COMPLEX_UNIT_PX, px)
      }
      return true
    }
    for (group in listOf(listOf(R.id.nl_when, R.id.nl_timer), listOf(R.id.pk_progress))) {
      val on = group.mapNotNull { root.findViewById<View>(it) }.filter { it.isShown2() && inside(it, box) }
      if (on.isNotEmpty()) { on.forEach { hide(it) }; return true }
    }
    val long = all.filter { it.lineCount > 1 && it.id != View.NO_ID }.maxByOrNull { it.lineCount } ?: return false
    return texts.getOrPut(long) { FitState(long, ownerOf(long), sp) }.next(long)
  }

  companion object { private const val LAST_LINE = -101; private const val LAST_ROW = -102; private const val ONLY_ROW = -103 }
}

/** Every text on show that is cut across: "…", a word broken in two, too many lines, or past the edge of what holds it. */
internal fun cutTexts(root: View, tallToo: Boolean = false): List<TextView> {
  val out = ArrayList<TextView>()
  fun walk(v: View, right: Int, bottom: Int) {
    if (v.visibility != View.VISIBLE) return
    if (v is TextView) {
      if (v.text.isNullOrBlank()) return
      val l = v.layout ?: return
      val innerW = v.width - v.compoundPaddingLeft - v.compoundPaddingRight
      val innerH = v.height - v.compoundPaddingTop - v.compoundPaddingBottom
      val s = l.text
      val bad = (0 until l.lineCount).any { i ->
        val e = l.getLineEnd(i)
        l.getEllipsisCount(i) > 0 || l.getLineWidth(i) > innerW + 1.5f ||
          (i < l.lineCount - 1 && e in 1 until s.length && (s[e - 1].isLetterOrDigit() || s[e - 1] in ",.") && (s[e].isLetterOrDigit() || s[e] == '-'))
      } || l.lineCount > v.maxLines || (v.id in CARDS && l.height > innerH + 2) || v.right > right + 2 || (tallToo && (l.height > innerH + 2 || v.bottom > bottom + 2))
      if (bad) out.add(v)
      return
    }
    if (v is ViewGroup) for (i in 0 until v.childCount) walk(v.getChildAt(i), v.width - v.paddingRight, v.height - v.paddingBottom)
  }
  walk(root, root.width, root.height)
  return out
}

/** the texts that may lose a word at the end: hotel, trip and film names */
/** the lists whose rows are their own small layouts */
private val LISTS = setOf(R.id.widget_rows, R.id.tp_rows, R.id.cwb_panel)
private val NAMES = setOf(
  R.id.widget_title, R.id.row_name, R.id.tp_name, R.id.h2h_a_name, R.id.h2h_b_name, R.id.h2h_vs_line, R.id.pw_name, R.id.pk_trip, R.id.wx_place,
  R.id.cw_title, R.id.cw_hero_label, R.id.cw_t1_label, R.id.cw_t2_label, R.id.cw_hero_value, R.id.cw_t1_value, R.id.cw_t2_value, R.id.cw_t3, R.id.cw_small_line,
  R.id.cw_r1_title, R.id.cw_r2_title, R.id.cw_r3_title, R.id.cw_ca1_title, R.id.cw_ca2_title, R.id.cw_ca3_title, R.id.cw_cb1_title, R.id.cw_cb2_title,
  R.id.cwh_title, R.id.cwc_a_title, R.id.cwc_b_title, R.id.cwt_a_value, R.id.cwt_b_value,
  R.id.wm_title, R.id.wm_b1_value, R.id.wm_b2_value, R.id.wm_b3_value, R.id.fb_pct,
)
/** names on photo cards: the card is as tall as it is, so a name of two lines can be cut across */
private val CARDS = setOf(R.id.cwc_a_title, R.id.cwc_b_title, R.id.cw_ca1_title, R.id.cw_ca2_title, R.id.cw_ca3_title, R.id.cw_cb1_title, R.id.cw_cb2_title)
private val BREAKS = listOf("\n", "     ", "  ·  ", " · ", ": ", ", ")

private class FitState(t: TextView, private val owner: RemoteViews, private val sp: Float) {
  private val full = t.textSize
  private var step = 0
  private var scale = 1f
  val wordy = t.id in NAMES
  /** the plain shorter wordings have been tried */
  val tried get() = step >= 4
  fun again() { step = 0 }
  // a hotel's score at the end of a line stays when the name in front of it is shortened ("VS InterCon Phu Quoc 84%")
  private val tail = Regex(" \\d+%$").find(t.text)?.value ?: ""

  private fun size(t: TextView, s: Float) {
    scale = s
    t.setTextSize(TypedValue.COMPLEX_UNIT_PX, full * s)
    owner.setTextViewTextSize(t.id, TypedValue.COMPLEX_UNIT_PX, full * s)
  }

  private fun text(t: TextView, c: CharSequence) {
    t.text = c
    owner.setTextViewText(t.id, c)
  }

  /** the next shorter way to say it; false when there is nothing left to try */
  fun next(t: TextView): Boolean {
    val least = maxOf(0.8f, 11f * sp / full).coerceAtMost(1f)
    val ticks = t is Chronometer || t is TextClock
    while (true) {
      when (step++) {
        0 -> if (full * 0.92f >= 11f * sp) { size(t, 0.92f); return true }
        1 -> if (!ticks && (t.text !is Spanned || t.id in NAMES)) FitWords.briefer(t.text.toString())?.let { size(t, 1f); text(t, it); return true }
        2 -> if (least < 0.88f) { size(t, 0.88f); return true }
        3 -> if (least < scale - 0.01f) { size(t, least); return true }
        4 -> {
          if (ticks) continue
          val c = t.text
          val body = c.toString().removeSuffix(tail)
          // whole facts go first, from the end; a name then loses its last word
          var at = BREAKS.maxOf { body.lastIndexOf(it) }
          if (at > 0 && body[at - 1] == '-') at = -1
          // one long word that is wider than its place gets smaller instead
          val wide = body.split(" ", "\n").maxOf { t.paint.measureText(it) } > t.width - t.compoundPaddingLeft - t.compoundPaddingRight
          val hyphen = body.trimEnd().lastIndexOf('-')
          val split = t.layout?.let { l -> (0 until l.lineCount - 1).any { i -> val e = l.getLineEnd(i); e in 1 until l.text.length && l.text[e - 1].isLetterOrDigit() && (l.text[e].isLetterOrDigit() || l.text[e] == '-') } } ?: false
          if ((wide || split) && hyphen > 3 && body.length - hyphen > 3 && !body.contains("-\n") && t.maxLines > 1) {
            // "Château Lafaurie-" over "Peyraguey"
            step = 2
            size(t, 1f)
            text(t, body.substring(0, hyphen + 1) + "\n" + body.substring(hyphen + 1) + tail)
            return true
          }
          if (wide && scale > 0.72f && full * 0.7f >= 10.9f * sp) { step = 4; size(t, 0.7f); return true }
          if (at < 3 || body.substring(0, at).count { it.isLetterOrDigit() } < 3) at = if (t.id in NAMES) FitWords.cutBefore(body, body.length) ?: -1 else -1
          if (at > 0) {
            step = 4
            text(t, if (tail.isEmpty()) c.subSequence(0, at) else body.substring(0, at) + tail)
            return true
          }
        }
        5 -> if (full * 0.7f >= 10.9f * sp) { size(t, minOf(scale, 0.7f)); return true }
        6 -> if (wordy) FitWords.withoutKind(t.text.toString())?.let { size(t, least); text(t, it); return true }
        7 -> if (ticks || t.text.none { it.isLetter() }) { size(t, 0.55f); return true }
        else -> return false
      }
    }
  }
}
