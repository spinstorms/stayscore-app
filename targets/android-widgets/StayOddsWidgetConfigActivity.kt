package com.stayodds.app.widgets

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Outline
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.os.Build
import android.os.Bundle
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.WindowInsets
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONObject

/**
 * N149 (Oliver 14 Dec): long-press a StayOdds widget, tap the pencil (Android 12+ "reconfigure"), choose what this one
 * widget shows. Opened by the launcher with EXTRA_APPWIDGET_ID (android:configure in each appwidget-provider XML, with
 * widgetFeatures="reconfigurable|configuration_optional", so adding a widget stays one step). The first row is always
 * "automatic" (the widget keeps choosing by itself, as before 1.4.3). A tap saves the choice, redraws the widget and
 * closes; Head to head asks for the first hotel, then the second.
 *
 * On Android 11 and older the launcher opens this when the widget is added. The result is RESULT_OK from the start, so
 * backing out still adds the widget, set to automatic.
 */
class StayOddsWidgetConfigActivity : Activity() {
  private enum class Kind { TRIP, STOP, HOTELS, COMPARE, WATCH, CUSTOM, NONE }

  /** one row in the list: a title, a dim second line, a photo, and what choosing it saves */
  private class Option(
    val title: String,
    val detail: String,
    val choice: WidgetChoice?,
    val imageKey: String? = null,
    val regionKey: String? = null,
    val automatic: Boolean = false,
    val selected: Boolean = false,
    val onPick: (() -> Unit)? = null,
  )

  private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID
  private var kind = Kind.NONE
  private var snap: JSONObject? = null
  private var current = WidgetChoice()
  private var compareFirst: JSONObject? = null
  private lateinit var content: LinearLayout
  private lateinit var scroll: ScrollView

  // StayOdds dark and orange (the widget card colours)
  private val bg = Color.parseColor("#141110")
  private val card = Color.parseColor("#1D1916")
  private val cardStroke = Color.parseColor("#3A312B")
  private val orange = Color.parseColor("#E8501A")
  private val apricot = Color.parseColor("#FF8C5A")
  private val textMain = Color.parseColor("#F7F3EE")
  private val textDim = Color.parseColor("#A89C90")

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    widgetId = intent?.extras?.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
      ?: AppWidgetManager.INVALID_APPWIDGET_ID
    // OK from the start: backing out keeps the widget (automatic), never removes a widget being added
    setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
    if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
      setResult(RESULT_CANCELED)
      finish()
      return
    }
    val provider = AppWidgetManager.getInstance(this).getAppWidgetInfo(widgetId)?.provider?.className ?: ""
    kind = kindFor(provider)
    snap = readSnapshot(this)
    current = readWidgetChoice(this, widgetId)

    scroll = ScrollView(this).apply {
      setBackgroundColor(bg)
      isFillViewport = true
      isVerticalScrollBarEnabled = false
    }
    content = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      setPadding(dp(20), dp(20), dp(20), dp(28))
    }
    scroll.addView(content, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    // edge to edge (Android 15 draws behind the bars): keep the list clear of them
    scroll.setOnApplyWindowInsetsListener { v, insets ->
      val (top, bottom) = barInsets(insets)
      v.setPadding(0, top, 0, bottom)
      insets
    }
    setContentView(scroll)
    if (kind == Kind.NONE) {
      finish()
      return
    }
    showFirstStep()
  }

  /** the status and navigation bars' heights (top, bottom) */
  @Suppress("DEPRECATION")
  private fun barInsets(insets: WindowInsets): Pair<Int, Int> =
    if (Build.VERSION.SDK_INT >= 30) {
      val bars = insets.getInsets(WindowInsets.Type.systemBars())
      Pair(bars.top, bars.bottom)
    } else {
      Pair(insets.systemWindowInsetTop, insets.systemWindowInsetBottom)
    }

  override fun finish() {
    refreshWidget()
    super.finish()
  }

  @Deprecated("Back from the second Head to head step goes to the first")
  override fun onBackPressed() {
    if (kind == Kind.COMPARE && compareFirst != null) {
      compareFirst = null
      showFirstStep()
      return
    }
    @Suppress("DEPRECATION")
    super.onBackPressed()
  }

  private fun kindFor(className: String): Kind = when (className.substringAfterLast('.')) {
    "TripCountdownWidgetProvider", "NextLegWidgetProvider", "FlightBoardWidgetProvider",
    "TripWeatherWidgetProvider", "PackingWidgetProvider" -> Kind.TRIP
    "DriveHotelWidgetProvider" -> Kind.STOP
    "TopPickWidgetProvider", "ShortlistWatchlistWidgetProvider" -> Kind.HOTELS
    "HeadToHeadWidgetProvider", "CompareMapWidgetProvider" -> Kind.COMPARE
    "PriceWatchWidgetProvider" -> Kind.WATCH
    "MyWidgetProvider" -> Kind.CUSTOM
    else -> Kind.NONE
  }

  // MARK: the lists

  private fun tripLine(t: JSONObject): String {
    val n = t.optInt("stopCount", jsonList(t.optJSONArray("stops")).size)
    return listOfNotNull(jstr(t, "startLabel"), if (n > 0) "$n hotel${if (n == 1) "" else "s"}" else null).joinToString(" · ")
  }

  private fun showFirstStep() {
    val trips = allTripsOf(snap)
    when (kind) {
      Kind.TRIP -> render(
        "Choose a trip",
        "This widget can follow your next trip, or always show the same one.",
        listOf(Option("Next trip", "Changes by itself as your trips come up", WidgetChoice(), automatic = true, selected = current.tripId == null)) +
          trips.map { t ->
            Option(t.optString("name").ifBlank { "Trip" }, tripLine(t), WidgetChoice(tripId = t.optString("id")),
              imageKey = jstr(t, "imageKey"), regionKey = jstr(t, "regionKey"), selected = current.tripId == t.optString("id"))
          },
        emptyNote = if (trips.isEmpty()) "Plan a trip in StayOdds and it shows here." else null,
      )
      Kind.STOP -> {
        val seen = HashSet<String>()
        val stops = ArrayList<Option>()
        for (t in trips) for (st in jsonList(t.optJSONArray("stops"))) {
          val sid = st.optString("id")
          if (sid.isBlank() || !seen.add(sid)) continue
          stops.add(Option(st.optString("name").ifBlank { "Hotel" },
            listOfNotNull(jstr(st, "location"), jstr(t, "name")).joinToString(" · "),
            WidgetChoice(stopId = sid), imageKey = jstr(st, "imageKey") ?: hotelImageKey(sid.substringBefore("~r")),
            regionKey = jstr(st, "regionKey"), selected = current.stopId == sid))
        }
        render("Choose a hotel", "Drive to your next hotel, or always the same one.",
          listOf(Option("Your next hotel", "Changes by itself as your trip goes on", WidgetChoice(), automatic = true, selected = current.stopId == null)) + stops,
          emptyNote = if (stops.isEmpty()) "Add a hotel to a trip in StayOdds and it shows here." else null)
      }
      Kind.HOTELS -> render(
        "Choose hotels",
        "Your whole shortlist, or only one trip's hotels.",
        listOf(Option("Your whole shortlist", "Every hotel you've saved", WidgetChoice(), automatic = true, selected = !current.tripHotelsOnly)) +
          trips.map { t ->
            Option(t.optString("name").ifBlank { "Trip" }, "Only this trip's hotels", WidgetChoice(tripId = t.optString("id"), tripHotelsOnly = true),
              imageKey = jstr(t, "imageKey"), regionKey = jstr(t, "regionKey"),
              selected = current.tripHotelsOnly && current.tripId == t.optString("id"))
          },
      )
      Kind.COMPARE -> {
        val hotels = shortlistHotels()
        render(
          "Choose two hotels",
          "Your last comparison, or two hotels from your shortlist. Pick the first hotel.",
          listOf(Option("Your last comparison", "Follows Compare in the app", WidgetChoice(), automatic = true, selected = current.compareA == null)) +
            hotels.map { h ->
              Option(h.optString("name").ifBlank { "Hotel" }, hotelLine(h), null,
                imageKey = jstr(h, "imageKey") ?: hotelImageKey(h.optString("id")), regionKey = jstr(h, "regionKey"),
                selected = current.compareA == h.optString("id"),
                onPick = { compareFirst = h; showSecondHotel() })
            },
          step = if (hotels.size >= 2) "STEP 1 OF 2" else null,
          emptyNote = if (hotels.size < 2) "Save at least two hotels in StayOdds to choose them here." else null,
        )
      }
      Kind.WATCH -> {
        val watches = jsonList(snap?.optJSONArray("priceWatches"))
        render(
          "Choose a stay",
          "Show the biggest price news, or always the same watched stay.",
          listOf(Option("Biggest news first", "A new low, then your next booked stay", WidgetChoice(), automatic = true, selected = current.watchKey == null)) +
            watches.map { w ->
              val key = priceWatchKey(w)
              Option(jstr(w, "hotelName") ?: "Hotel",
                listOfNotNull(datesText(jstr(w, "checkIn"), jstr(w, "checkOut")), if (w.optBoolean("booked", false)) "Booked" else "Watching").joinToString(" · "),
                WidgetChoice(watchKey = key), imageKey = jstr(w, "imageKey") ?: hotelImageKey(jstr(w, "hotelId")),
                regionKey = jstr(w, "regionKey"), selected = current.watchKey == key)
            },
          emptyNote = if (watches.isEmpty()) "Watch a hotel's price in StayOdds and it shows here." else null,
        )
      }
      Kind.CUSTOM -> {
        val made = jsonList(snap?.optJSONArray("customWidgets"))
        render(
          "Choose your widget",
          "Show the newest widget you made, or always the same one.",
          listOf(Option("Your newest widget", "The last one you made in StayOdds", WidgetChoice(), automatic = true, selected = current.customId == null)) +
            made.map { m ->
              Option(jstr(m, "name") ?: "My widget", jstr(m, "subtitle") ?: (jstr(m, "title") ?: ""),
                WidgetChoice(customId = m.optString("id")), imageKey = jstr(m, "imageKey"), regionKey = jstr(m, "regionKey"),
                selected = current.customId == m.optString("id"))
            },
          emptyNote = if (made.isEmpty()) "Open StayOdds, tap Make a widget and say what you want to see." else null,
        )
      }
      Kind.NONE -> finish()
    }
  }

  private fun showSecondHotel() {
    val first = compareFirst ?: return showFirstStep()
    val firstId = first.optString("id")
    val hotels = shortlistHotels().filter { it.optString("id") != firstId }
    render(
      "And the second hotel",
      "${first.optString("name")} against…",
      hotels.map { h ->
        Option(h.optString("name").ifBlank { "Hotel" }, hotelLine(h), WidgetChoice(compareA = firstId, compareB = h.optString("id")),
          imageKey = jstr(h, "imageKey") ?: hotelImageKey(h.optString("id")), regionKey = jstr(h, "regionKey"),
          selected = current.compareA == firstId && current.compareB == h.optString("id"))
      },
      step = "STEP 2 OF 2",
      backLabel = "‹ Choose the first hotel again",
    )
  }

  private fun shortlistHotels(): List<JSONObject> {
    val seen = HashSet<String>()
    return jsonList(snap?.optJSONArray("shortlist")).filter { val id = it.optString("id"); id.isNotBlank() && seen.add(id) }
  }

  private fun hotelLine(h: JSONObject): String =
    listOfNotNull(if (h.has("stayOdds") && !h.isNull("stayOdds")) "StayOdds ${h.optInt("stayOdds")}%" else null, jstr(h, "location"))
      .joinToString(" · ")

  /** "20 Jan to 24 Jan" */
  private fun datesText(checkIn: String?, checkOut: String?): String? = try {
    val f = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
    val o = java.text.SimpleDateFormat("d MMM", java.util.Locale.UK).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
    "${o.format(f.parse(checkIn ?: "")!!)} to ${o.format(f.parse(checkOut ?: "")!!)}"
  } catch (_: Throwable) {
    null
  }

  private fun pick(o: Option) {
    val handler = o.onPick
    if (handler != null) {
      handler()
      return
    }
    saveWidgetChoice(this, widgetId, o.choice ?: WidgetChoice())
    setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
    finish()
  }

  /** Redraw this kind of widget (all of its ids, so the providers' alarms keep every one ticking). */
  private fun refreshWidget() {
    if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return
    try {
      val manager = AppWidgetManager.getInstance(this)
      val provider = manager.getAppWidgetInfo(widgetId)?.provider ?: return
      val ids = manager.getAppWidgetIds(provider)
      sendBroadcast(Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).apply {
        component = provider
        putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, if (ids.contains(widgetId)) ids else ids + widgetId)
      })
    } catch (_: Throwable) {
    }
  }

  // MARK: drawing

  private fun render(
    title: String,
    subtitle: String,
    options: List<Option>,
    step: String? = null,
    emptyNote: String? = null,
    backLabel: String? = null,
  ) {
    content.removeAllViews()
    content.addView(TextView(this).apply {
      text = step ?: "STAYODDS WIDGET"
      setTextColor(apricot)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
      typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
      letterSpacing = 0.14f
    }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(12) })
    content.addView(TextView(this).apply {
      text = title
      setTextColor(textMain)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 30f)
      typeface = Typeface.create("sans-serif", Typeface.BOLD)
    }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(6) })
    content.addView(TextView(this).apply {
      text = subtitle
      setTextColor(textDim)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
      setLineSpacing(0f, 1.15f)
    }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
      topMargin = dp(6); bottomMargin = dp(18)
    })
    if (backLabel != null) {
      content.addView(TextView(this).apply {
        text = backLabel
        setTextColor(apricot)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        setPadding(0, dp(4), 0, dp(14))
        setOnClickListener { compareFirst = null; showFirstStep() }
      })
    }
    for (o in options) content.addView(row(o), LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
      bottomMargin = dp(10)
    })
    if (emptyNote != null) {
      content.addView(TextView(this).apply {
        text = emptyNote
        setTextColor(textDim)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        gravity = Gravity.CENTER
        setPadding(dp(12), dp(18), dp(12), 0)
      }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
    }
    scroll.scrollTo(0, 0)
  }

  private fun row(o: Option): View {
    val cardShape = GradientDrawable().apply {
      setColor(card)
      cornerRadius = dp(18).toFloat()
      setStroke(if (o.selected) dp(2) else dp(1), if (o.selected) orange else cardStroke)
    }
    val mask = GradientDrawable().apply { setColor(Color.WHITE); cornerRadius = dp(18).toFloat() }
    val r = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER_VERTICAL
      background = RippleDrawable(ColorStateList.valueOf(Color.argb(60, 255, 140, 90)), cardShape, mask)
      setPadding(dp(12), dp(12), dp(16), dp(12))
      minimumHeight = dp(76)
      isClickable = true
      isFocusable = true
      setOnClickListener { pick(o) }
    }
    // the picture: the hotel's or trip's own photo, else its destination, else a warm orange tile
    val size = dp(56)
    val thumb = FrameLayout(this).apply {
      outlineProvider = object : ViewOutlineProvider() {
        override fun getOutline(view: View, outline: Outline) {
          outline.setRoundRect(0, 0, view.width, view.height, dp(14).toFloat())
        }
      }
      clipToOutline = true
      background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(apricot, orange))
    }
    if (o.automatic) {
      thumb.addView(TextView(this).apply {
        text = "✦"
        setTextColor(Color.WHITE)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
        gravity = Gravity.CENTER
      }, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    } else {
      thumb.addView(TextView(this).apply {
        text = o.title.trim().take(1).uppercase()
        setTextColor(Color.WHITE)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
        typeface = Typeface.create("sans-serif", Typeface.BOLD)
        gravity = Gravity.CENTER
      }, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
      val img = ImageView(this).apply { scaleType = ImageView.ScaleType.CENTER_CROP }
      thumb.addView(img, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
      loadThumb(img, o.imageKey, o.regionKey)
    }
    r.addView(thumb, LinearLayout.LayoutParams(size, size))

    val texts = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    texts.addView(TextView(this).apply {
      text = o.title
      setTextColor(textMain)
      setTextSize(TypedValue.COMPLEX_UNIT_SP, 18f)
      typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
      maxLines = 2
      ellipsize = TextUtils.TruncateAt.END
    })
    if (o.detail.isNotBlank()) {
      texts.addView(TextView(this).apply {
        text = o.detail
        setTextColor(textDim)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
        maxLines = 2
        ellipsize = TextUtils.TruncateAt.END
      }, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { topMargin = dp(2) })
    }
    r.addView(texts, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply { marginStart = dp(14); marginEnd = dp(10) })

    // a filled orange tick on the current choice, a quiet chevron on the rest
    r.addView(TextView(this).apply {
      gravity = Gravity.CENTER
      if (o.selected) {
        text = "✓"
        setTextColor(Color.WHITE)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
        typeface = Typeface.DEFAULT_BOLD
        background = GradientDrawable().apply { setShape(GradientDrawable.OVAL); setColor(orange) }
      } else {
        text = "›"
        setTextColor(textDim)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
      }
    }, LinearLayout.LayoutParams(dp(28), dp(28)))
    return r
  }

  /** the photo off the main thread, small (thumbnails are 56 dp) */
  private fun loadThumb(img: ImageView, imageKey: String?, regionKey: String?) {
    val ctx: Context = applicationContext
    Thread {
      val bmp: Bitmap? = try {
        loadWidgetPhoto(ctx, imageKey, 240) ?: run {
          if (regionKey.isNullOrBlank()) return@run null
          val res = regionArtFor(ctx, regionKey, 0)
          if (res == 0) return@run null
          val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
          BitmapFactory.decodeResource(ctx.resources, res, bounds)
          var sample = 1
          while (bounds.outWidth / sample > 480 || bounds.outHeight / sample > 480) sample *= 2
          BitmapFactory.decodeResource(ctx.resources, res, BitmapFactory.Options().apply { inSampleSize = sample })
        }
      } catch (_: Throwable) {
        null
      }
      if (bmp != null) runOnUiThread { img.setImageBitmap(bmp) }
    }.start()
  }

  private fun dp(v: Int): Int = (v * resources.displayMetrics.density + 0.5f).toInt()
}
