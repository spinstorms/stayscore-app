package com.stayodds.app.wear

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.PathMeasure
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.TransformingLazyColumnScope
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.lazy.TransformationSpec
import androidx.wear.compose.material3.lazy.rememberTransformationSpec
import androidx.wear.compose.material3.lazy.transformedHeight
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.unit.Density
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.wear.compose.material3.ScreenScaffold
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.atan2

/** a ticking clock for the screens that count down */
@Composable
fun rememberNow(periodMs: Long = 1000L): Long {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(periodMs) {
        while (true) {
            now = System.currentTimeMillis()
            delay(periodMs - now % periodMs)
        }
    }
    return now
}

/** the items of a [ListScreen]: each shrinks and dims a little towards the round edge, as Wear's own lists do */
class ListItems(private val scope: TransformingLazyColumnScope, private val spec: TransformationSpec, private val shrink: Boolean = true) {
    fun item(key: Any? = null, content: @Composable () -> Unit) = scope.item(key = key) {
        Box(
            if (shrink) Modifier.fillMaxWidth().transformedHeight(this, spec).graphicsLayer { with(spec) { applyContainerTransformation(scrollProgress) } } else Modifier.fillMaxWidth(),
            contentAlignment = Alignment.Center,
        ) { content() }
    }
}

/** a scrolling list page: the Crown scrolls it, the scroll bar shows on the edge. Words, logos and buttons that would
 *  meet the round edge or the clock fade out until they fit whole (EdgeSafe.kt) */
@Composable
fun ListScreen(background: Color = Color.Black, clock: Boolean = true, top: Float = 0.15f, clockInk: Color = Color.White, side: Float = 0.1f, gap: androidx.compose.ui.unit.Dp = 6.dp, shrink: Boolean = true, content: ListItems.() -> Unit) {
    val state = rememberTransformingLazyColumnState()
    val spec = rememberTransformationSpec()
    // margins in proportion to the screen, as Wear's round-screen layout asks (1.4.9 rejected 21 Dec, "Watch shapes":
    // text met the round edge), so cards and text stay inside the circle on any watch size
    val cfg = LocalConfiguration.current
    val edge = (cfg.screenWidthDp * side).dp
    // the last item can always be scrolled up to where the screen is wide
    val pads = PaddingValues(start = edge, end = edge, top = (cfg.screenHeightDp * top).dp, bottom = (cfg.screenHeightDp * 0.3f).dp)
    val body: @Composable androidx.compose.foundation.layout.BoxScope.(PaddingValues) -> Unit = { pad ->
        CompositionLocalProvider(LocalEdgeFade provides if (clock) EdgeFade.EDGE_AND_CLOCK else EdgeFade.EDGE) {
            TransformingLazyColumn(
                state = state,
                modifier = Modifier.fillMaxSize().background(background),
                contentPadding = pad,
                verticalArrangement = Arrangement.spacedBy(gap),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) { ListItems(this, spec, shrink).content() }
        }
    }
    if (clock) ScreenScaffold(scrollState = state, contentPadding = pads, timeText = { Clock(clockInk) }, content = body)
    else ScreenScaffold(scrollState = state, contentPadding = pads, timeText = {}, content = body)
}

/** what this page showed is no longer on the watch: the words sit in the middle, clear of the clock, or they would fade (29 Dec 2026) */
@Composable
private fun GoneScreen(words: String) = ListScreen(top = 0.34f) { item { InfoText(words) } }

// MARK: Trips (page 1)

/** A trip header card: photo, the StayOdds wordmark, name, score and countdown */
@Composable
fun TripHeaderCard(trip: Trip, onClick: (() -> Unit)? = null) {
    val desc = listOfNotNull(trip.name, trip.tripScore?.let { t(R.string.a11y_trip_score, it) }, trip.daysUntil?.let { inFar(it) }, tq(R.plurals.stops, trip.stopCount)).joinToString(", ")
    PhotoBackdrop(
        trip.cover,
        Modifier.fillMaxWidth().heightIn(min = 104.dp)
            .let { if (onClick != null) it.clickable(onClickLabel = t(R.string.open_x, trip.name), role = Role.Button, onClick = onClick) else it }
            .semantics(mergeDescendants = true) { contentDescription = desc },
        fade = listOf(Color.Black.copy(alpha = 0.25f), Color.Black.copy(alpha = 0.85f)),
    ) {
        Column(Modifier.align(Alignment.BottomStart).padding(horizontal = 14.dp, vertical = 10.dp)) {
            Wordmark(12.sp)
            // the name has the whole width and wraps, so it is never cut short; the score sits beside the countdown
            Text(trip.name, color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Black)
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Bottom) { Text(
                trip.daysUntil?.let { (if (it <= 0) t(R.string.today) else inFar(it)).replace(' ', '\u00A0') + ", " + tq(R.plurals.stops, trip.stopCount).replace(' ', '\u00A0') } ?: tq(R.plurals.stops, trip.stopCount),
                color = Apricot, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f),
            )
                trip.tripScore?.let { Text("$it%", color = Apricot, fontSize = 16.sp, fontWeight = FontWeight.Black) }
            }
        }
    }
}

/** One stay in a trip: dates, nights, score, directions and the full scorecard when we have it */
@Composable
fun StopScreen(tripId: String, index: Int) {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val trip = app.snap?.allTrips?.firstOrNull { it.id == tripId } ?: app.snap?.upcomingTrip
    val stop = trip?.stops?.getOrNull(index)
    if (stop == null) { GoneScreen(t(R.string.gone_stop)); return }
    val known = app.snap?.known(stop.id)
    ListScreen {
        item { SectionTitle(t(R.string.stop_n, index + 1)) }
        item { HotelHeader(stop.name, stop.pic, stop.logoKey, allowRegion = true) }
        item { Text(stop.place, color = Sub, fontSize = 12.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth()) }
        item {
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                ScoreRing(stop.stayOdds, 72.dp, 5.dp, textSize = 18.sp, label = "StayOdds")
                Spacer(Modifier.height(6.dp))
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    stop.checkInLabel?.let { Text(t(R.string.check_in_x, it), color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold) }
                    Text(tq(R.plurals.nights, stop.nights), color = Apricot, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
        if (stop.lat != null && stop.lng != null) item { ActionChip(t(R.string.directions), R.drawable.ic_car) { openDirections(ctx, stop.name, stop.lat, stop.lng) } }
        if (known != null) item { ActionChip(t(R.string.guest_critic_scores), R.drawable.ic_chart, CardBg) { app.go("hotel/${known.id}") } }
        item { ActionChip(t(R.string.page_taxi), R.drawable.ic_car, CardBg) { app.go("taxi/${stop.id}") } }
        item { ActionChip(t(R.string.open_on_phone), R.drawable.ic_phone, CardBg) { openOnPhone(ctx, stop.deepLink ?: "stayodds://hotel/${android.net.Uri.encode(stop.id)}") } }
    }
}

/** N79: the hotel's own photo with its logo; never its country's when `allowRegion` is false */
@Composable
fun HotelHeader(name: String, pic: Pic?, logoKey: String?, allowRegion: Boolean) {
    PhotoBackdrop(
        pic, Modifier.fillMaxWidth().heightIn(min = 96.dp).semantics(mergeDescendants = true) { contentDescription = name },
        allowRegion = allowRegion, fade = listOf(Color.Black.copy(alpha = 0.1f), Color.Black.copy(alpha = 0.78f)),
    ) {
        Column(Modifier.align(Alignment.BottomStart).padding(horizontal = 14.dp, vertical = 9.dp)) {
            Logo(logoKey, 16.dp)
            if (logoKey != null) Gap(3.dp)
            Text(name, color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Black)
        }
    }
}

/** The full scorecard for a hotel (shortlist, nearby, top-rated), with Open on phone */
@Composable
fun HotelScreen(id: String) {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val h = app.snap?.known(id)
    if (h == null) { GoneScreen(t(R.string.gone_hotel)); return }
    ListScreen {
        item { SectionTitle(t(R.string.scorecard)) }
        item { HotelHeader(h.name, h.pic, h.logoKey, allowRegion = false) }
        if (h.place.isNotBlank()) item { Text(h.place, color = Sub, fontSize = 12.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth()) }
        item {
            // the ring alone in the middle, its note under it: beside each other they met the round edge at large text
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                ScoreRing(h.stayOdds, 78.dp, 6.dp, textSize = 20.sp, label = "StayOdds")
                h.gapLabel?.let {
                    Spacer(Modifier.height(6.dp))
                    Text(it, color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold,
                        modifier = Modifier.clip(CircleShape).background(Color.White.copy(alpha = 0.16f)).padding(horizontal = 8.dp, vertical = 3.dp))
                }
            }
        }
        item {
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(CardBg).padding(horizontal = 16.dp, vertical = 8.dp)) {
                // a lone Guests score sits in the middle (Oliver 21 Dec, real Pixel Watch: alone on the left it looked off)
                val alone = h.criticScore == null
                ScoreFact(t(R.string.guests_caps), pct(h.guestScore), Modifier.weight(1f), center = alone)
                // N79: no bare dash when a hotel has no critics' score yet
                h.criticScore?.let { ScoreFact(t(R.string.critics_caps), "$it%", Modifier.weight(1f), end = true) }
            }
        }
        h.ourStay?.let { ours ->
            item {
                Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(CardBg).padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(t(R.string.our_stay_caps), color = Sub, fontSize = 12.sp, fontWeight = FontWeight.Black, modifier = Modifier.weight(1f))
                    Text(ours, color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Black)
                }
            }
        }
        h.awardLabel?.let { item { Text(it, color = Apricot, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth()) } }
        item { ActionChip(t(R.string.open_on_phone), R.drawable.ic_phone) { openOnPhone(ctx, h.deepLink ?: "stayodds://hotel/${android.net.Uri.encode(h.id)}") } }
    }
}

@Composable
private fun ScoreFact(label: String, value: String, modifier: Modifier, end: Boolean = false, center: Boolean = false) {
    Column(modifier.semantics(mergeDescendants = true) { }, horizontalAlignment = if (center) Alignment.CenterHorizontally else if (end) Alignment.End else Alignment.Start) {
        Text(label, color = Sub, fontSize = 12.sp, fontWeight = FontWeight.Black)
        Text(value, color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Black)
    }
}

fun notificationsAllowed(ctx: android.content.Context): Boolean =
    android.os.Build.VERSION.SDK_INT < 33 || ctx.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) == android.content.pm.PackageManager.PERMISSION_GRANTED

/** WO-P5: StayOdds is not on the phone: say so, with a button that opens its store page there */
@Composable
fun PhoneAppHint() {
    val ctx = LocalContext.current
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(CardBg).padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(t(R.string.phone_missing), color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
        Spacer(Modifier.height(6.dp))
        SmallButton(t(R.string.get_app), Coral) { openStoreOnPhone(ctx) }
    }
}

@Composable
fun NotifyHint() {
    val ctx = LocalContext.current
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(CardBg).padding(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(t(R.string.notify_hint), color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
        Spacer(Modifier.height(6.dp))
        SmallButton(t(R.string.notify_allow), Coral) {
            // the hint only shows once the system's own question has been refused (the app asks at launch and on
            // Start), and Android stops showing that question after two refusals, so go straight to the settings
            runCatching {
                ctx.startActivity(android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, ctx.packageName).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
            }.onFailure {
                runCatching { ctx.startActivity(android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + ctx.packageName)).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)) }
            }
        }
    }
}

fun askNotifications(ctx: android.content.Context) {
    val a = ctx as? android.app.Activity ?: return
    if (android.os.Build.VERSION.SDK_INT >= 33 && a.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED)
        a.requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 1)
}

@Composable
private fun SmallButton(label: String, color: Color, onClick: () -> Unit) {
    Text(
        label, color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Bold,
        softWrap = false, maxLines = 1, textAlign = TextAlign.Center,
        modifier = Modifier.edgeSafe().widthIn(min = 48.dp).heightIn(min = 48.dp).clip(CircleShape).background(color).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 14.dp, vertical = 16.dp),   // 48 dp (WO-V2)
    )
}

/** one journey in Getting around: logo, code, duration, route, departs and lands lines, countdown, seat */
@Composable
fun LegRow(l: Leg, now: Long) {
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(CardBg).padding(horizontal = 12.dp, vertical = 8.dp)
            .semantics(mergeDescendants = true) { contentDescription = "${l.modeLabel} ${l.flightCode}, ${l.route}, ${l.departingLine ?: ""}" },
    ) {
        // logo, code and duration each stay whole: what doesn't fit beside the others goes on the next line, and a
        // flight code is never broken in two (WO-V1)
        @OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
        androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(2.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            AirlinePlate(l.airlineLogoKey, 11.dp, modeIcon(l.mode))
            Text(l.flightCode.ifBlank { l.modeLabel }, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Black, softWrap = l.flightCode.isBlank(), maxLines = if (l.flightCode.isBlank()) Int.MAX_VALUE else 1)
            l.duration?.let { Text(it, color = Sub, fontSize = 12.sp, softWrap = false, maxLines = 1) }
        }
        Text(l.route, color = Color.White.copy(alpha = 0.85f), fontSize = 12.sp)
        l.departingLine?.let { Text(it, color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold) }
        l.landingLine?.let { Text(it, color = Apricot, fontSize = 12.sp, fontWeight = FontWeight.Bold) }
        val d = l.departMs
        if (d != null && d > now) {
            Text(t(R.string.in_x, watchCountdown(d, now)), color = Apricot, fontSize = 12.sp, fontWeight = FontWeight.Black)
        } else if (l.dateLabel != null || l.departTime != null) {
            Text(listOfNotNull(l.dateLabel, l.departTime).joinToString(", "), color = Sub, fontSize = 12.sp)
        }
        l.seat?.let { Text(t(R.string.seat_x, it), color = Sub, fontSize = 12.sp) }
        l.starlinkBadge?.let {
            Text(it, color = Color(0xFF5EEAD4), fontSize = 12.sp, fontWeight = FontWeight.Bold,
                modifier = Modifier.padding(top = 2.dp).clip(CircleShape).background(Color(0xFF143833)).padding(horizontal = 6.dp, vertical = 2.dp))
        }
    }
}

// MARK: Taxi card (page 3)

/**
 * Taxi card (Oliver 11 Dec): the hotel in the driver's own script, black on white, as big as the screen allows (the
 * name and address pick the biggest size that fits). In Always On it turns white on black.
 */
@Composable
fun TaxiPage(pickedId: String? = null, others: Boolean = true) {
    val app = LocalApp.current
    val now = rememberNow(60_000L)
    val trip = app.snap?.stayTrip(demo = true)
    val stop = pickedId?.let { id -> trip?.stops?.firstOrNull { it.id == id } } ?: app.snap?.currentStop(now, demo = true)
    val dim = app.ambient
    if (stop == null) {
        ListScreen(clock = false, top = 0.2f) {
            item { Icon(R.drawable.ic_car, Apricot, 28.dp) }
            item { Text(t(R.string.page_taxi), color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold) }
            item { InfoText(if (app.snap != null) t(R.string.add_trip_on_phone) else t(R.string.empty_not_synced), size = 12.sp) }
        }
        return
    }
    TaxiCard(stop, app.snap?.extras?.stay(stop.id), dim, many = (trip?.stops?.size ?: 0) > 1 && others)
}

/** the biggest size from `max` down to `min` sp at which `text` breaks no word and stays within `tall` px, `wide` px */
@Composable
private fun biggest(text: String, max: Int, min: Int, weight: FontWeight, wide: Int, tall: Float): Int {
    val m = androidx.compose.ui.text.rememberTextMeasurer()
    val scale = LocalDensity.current
    return remember(text, wide, tall, scale) {
        (max downTo min).firstOrNull { sp ->
            val st = TextStyle(fontSize = sp.sp, fontWeight = weight)
            text.split(' ').all { w -> m.measure(w, st, softWrap = false).size.width <= wide } &&
                m.measure(text, st, constraints = androidx.compose.ui.unit.Constraints(maxWidth = wide)).size.height <= tall
        } ?: min
    }
}

/** the card scrolls, so the whole address and every button can be read at any text size; nothing ends in "…" */
@Composable
private fun TaxiCard(stop: Stop, extra: StayExtra?, dim: Boolean, many: Boolean) {
    val app = LocalApp.current
    // black on white, as big as it goes, for the driver to read (Oliver, 30 Dec 2026: the iPhone watch's design); white on
    // black with the wrist down
    val ink = if (dim) Color.White else Color(0xFF111111)
    val accent = if (dim) Apricot else Color(0xFFC2410C)
    val lang = extra?.lang ?: TaxiWords.lang(stop.country)
    val localName = extra?.localName?.takeIf { it.isNotBlank() && it != stop.name }
    val address = extra?.localAddress?.takeIf { it.isNotBlank() }
    val big = localName ?: stop.name
    val head = extra?.head ?: TaxiWords.head(lang, stop.country) ?: "Please take me to"
    val rtl = TaxiWords.rtl(lang) && (localName != null || address != null)
    val cfg = LocalConfiguration.current
    val d = LocalDensity.current
    val wide = with(d) { (cfg.screenWidthDp * 0.8f).dp.roundToPx() - 8.dp.roundToPx() }
    val high = with(d) { cfg.screenHeightDp.dp.toPx() }
    val nameSp = biggest(big, 30, 16, FontWeight.ExtraBold, wide, high * if (address != null) 0.3f else 0.42f)
    val addressSp = if (address != null) biggest(address, 20, 13, FontWeight.Bold, wide, high * 0.26f) else 13
    ListScreen(background = if (dim) Color.Black else Color.White, top = 0.19f, clockInk = if (dim) Color.White else Color(0xFF55504A)) {
        item {
            CompositionLocalProvider(LocalLayoutDirection provides if (TaxiWords.rtl(lang) && head != "Please take me to") LayoutDirection.Rtl else LayoutDirection.Ltr) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center, modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp)) {
                    Icon(R.drawable.ic_car, accent, 13.dp)
                    Spacer(Modifier.width(4.dp))
                    FitText(listOf(head), 13f, 10f, accent, FontWeight.Black, Modifier.weight(1f, fill = false))
                }
            }
        }
        item {
            CompositionLocalProvider(LocalLayoutDirection provides if (rtl) LayoutDirection.Rtl else LayoutDirection.Ltr) {
                Column(Modifier.fillMaxWidth().padding(horizontal = 4.dp).semantics(mergeDescendants = true) { contentDescription = t(R.string.page_taxi) + ": $big. ${address ?: ""}" }) {
                    Text(big, color = ink, fontSize = nameSp.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = 0.sp, lineHeight = 1.1.em(), textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth())
                    if (address != null) { Gap(3.dp); Text(address, color = ink, fontSize = addressSp.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.sp, lineHeight = 1.2.em(), textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth()) }
                }
            }
        }
        item {
            Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                Box(Modifier.edgeSafe().fillMaxWidth().height(1.dp).background(ink.copy(alpha = 0.18f)))
                Gap(3.dp)
                Logo(stop.logoKey, 12.dp, tint = ink)
                if (big != stop.name) Text(stop.name, color = ink.copy(alpha = 0.75f), fontSize = 12.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                if (stop.place.isNotBlank()) Text(stop.place, color = ink.copy(alpha = 0.65f), fontSize = 12.sp, textAlign = TextAlign.Center)
                if (extra?.translated == true) Text(t(R.string.taxi_translated), color = ink.copy(alpha = 0.65f), fontSize = 12.sp, textAlign = TextAlign.Center)
            }
        }
        // hidden in Always On, so the driver sees only the card
        if (!dim && many) item { BigButton(t(R.string.other_hotels), Modifier.edgeSafe(pill = true).fillMaxWidth(0.72f), Coral) { app.go("taxipick") } }
    }
}

private fun Double.em() = androidx.compose.ui.unit.TextUnit(this.toFloat(), androidx.compose.ui.unit.TextUnitType.Em)

/** "Taxi to": choose another hotel of the trip */
@Composable
fun TaxiPickScreen() {
    val app = LocalApp.current
    val trip = app.snap?.stayTrip(demo = true)
    ListScreen {
        item { PageTitle(t(R.string.taxi_to)) }
        if (trip?.stops.isNullOrEmpty()) item { InfoText(t(R.string.add_trip_on_phone)) }
        trip?.stops?.forEach { st ->
            item(key = st.id) {
                HotelRow(st.name, listOfNotNull(st.checkInLabel, st.location.takeIf { it.isNotBlank() }).joinToString(", "), st.stayOdds, st.pic, st.logoKey) {
                    app.go("taxi/${st.id}")
                }
            }
        }
    }
}

// MARK: Bedside clock (page 4)

/**
 * Bedside clock: a dim amber clock in the hotel's time zone with sunrise and the weather for the morning, for the
 * nightstand and Always On. Black everywhere else, so it doesn't light up the room. No system time above it.
 */
@Composable
fun BedsidePage() {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val now = rememberNow(15_000L)
    val stop = app.snap?.currentStop(now, demo = true)
    var wxVersion by remember { mutableStateOf(0) }
    val zone = remember(stop?.id, app.snap, wxVersion) { OwnWeather.zone(ctx, app.snap, stop) }
    val here = Instant.ofEpochMilli(now).atZone(zone)
    val (morning, morningLabel) = OwnWeather.morning(here)
    val day = remember(stop?.id, app.snap, wxVersion, morning) { OwnWeather.forecast(ctx, app.snap, stop)?.days?.firstOrNull { it.date == morning } }
    LaunchedEffect(stop?.id, morning) { if (OwnWeather.refreshIfNeeded(ctx, app.snap, stop, morning)) wxVersion++ }
    val twelve = !android.text.format.DateFormat.is24HourFormat(ctx)
    val time = here.format(DateTimeFormatter.ofPattern(if (twelve) "h:mm" else "HH:mm", appLocale()))
    val ampm = if (twelve) here.format(DateTimeFormatter.ofPattern("a", appLocale())) else null
    val dayLine = here.format(DateTimeFormatter.ofPattern(android.text.format.DateFormat.getBestDateTimePattern(appLocale(), "EEEEdMMMM"), appLocale()))
    val away = zone.rules.getOffset(Instant.ofEpochMilli(now)) != ZoneId.systemDefault().rules.getOffset(Instant.ofEpochMilli(now))
    val alpha = if (app.ambient) 0.6f else 0.92f
    val tight = LocalConfiguration.current.screenHeightDp < 210
    fun date(skeleton: String) = here.format(DateTimeFormatter.ofPattern(android.text.format.DateFormat.getBestDateTimePattern(appLocale(), skeleton), appLocale()))
    val soft = Amber.copy(alpha = alpha * 0.7f)
    // it scrolls, so at the largest text size nothing is squeezed or pushed past the edge
    ListScreen(clock = false, top = 0.2f) {
        item {
            Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.semantics(mergeDescendants = true) { contentDescription = t(R.string.page_bedside) + ", $time ${ampm ?: ""}, $dayLine" }) {
                // the time and its AM or PM are one thing: shown together or not at all, and sized to the width the round
                // screen has there (on the smallest watch at the largest text the time had faded and left "PM" alone)
                Row(Modifier.padding(horizontal = 14.dp).edgeSafe(), verticalAlignment = Alignment.Bottom) {
                    CompositionLocalProvider(LocalEdgeFade provides EdgeFade.OFF) {
                        FitText(listOf(time), if (tight) 36f else 42f, 22f, Amber.copy(alpha = alpha), FontWeight.Light, Modifier.weight(1f, fill = false))
                        ampm?.let { Text(" $it", color = Amber.copy(alpha = alpha), fontSize = 14.sp, fontWeight = FontWeight.Medium, softWrap = false, maxLines = 1, modifier = Modifier.padding(bottom = if (tight) 5.dp else 8.dp)) }
                    }
                }
                FitText(listOf(dayLine, date("EEEdMMMM"), date("EEEdMMM")), 13f, 12f, soft, FontWeight.SemiBold)
                if (away && stop != null && stop.location.isNotBlank()) FitText(listOf(t(R.string.zone_time, stop.location), stop.location), 11f, 10f, soft, FontWeight.Medium)
            }
        }
        if (day?.sunrise != null || day?.maxC != null) item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.Top) {
                day.sunrise?.let { sr ->
                    Column(Modifier.weight(0.8f), horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(R.drawable.ic_sunrise, Amber.copy(alpha = alpha), if (tight) 13.dp else 16.dp)
                        FitText(listOf(sr), 17f, 12f, Amber.copy(alpha = alpha), FontWeight.Medium)
                        FitText(listOf(t(R.string.sunrise)), 11f, 10f, soft, FontWeight.SemiBold)
                    }
                }
                tempRange(day.maxC, day.minC, app.snap?.tripWeather?.fahrenheit)?.let { temps ->
                    Column(Modifier.weight(1.2f), horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(Wx.icon(day.code), Amber.copy(alpha = alpha), if (tight) 13.dp else 16.dp)
                        FitText(listOf(temps), 17f, 12f, Amber.copy(alpha = alpha), FontWeight.Medium)
                        val words = day.code?.let { t(R.string.list_sep) + Wx.words(it).lowercase(appLocale()) }.orEmpty()
                        val rain = day.rainPct?.takeIf { it >= 40 }?.let { t(R.string.list_sep) + t(R.string.rain_pct, it.toInt()) }.orEmpty()
                        FitText(listOf(morningLabel + words + rain, morningLabel + rain, morningLabel + words, morningLabel), 11f, 10f, soft, FontWeight.SemiBold)
                    }
                }
            }
        }
        item {
            if (stop != null) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                    Logo(stop.logoKey, 11.dp, tint = soft)
                    Spacer(Modifier.width(5.dp))
                    FitText(listOf(stop.name, shortName(stop.name)), 11f, 10f, soft, FontWeight.SemiBold, Modifier.weight(1f, fill = false))
                }
            } else InfoText(t(R.string.add_trip_on_phone), color = soft, size = 12.sp)
        }
    }
}

/** "12° / 4°C": the high without its unit, the low with it, in the watch's own unit */
fun tempRange(hi: Double?, lo: Double?, phoneF: Boolean? = null): String? {
    // the phone's own choice when it sent one (as Trip weather does), else the watch's region
    val f = phoneF ?: (Locale.getDefault().country in setOf("US", "LR", "MM", "BS", "BZ", "KY", "PW"))
    fun one(c: Double) = "${Math.round(if (f) c * 9 / 5 + 32 else c)}°${if (f) "F" else "C"}"
    if (hi == null) return lo?.let(::one)
    if (lo == null) return one(hi)
    // isolated left to right, so Arabic and Persian keep high before low
    return "\u2066${Math.round(if (f) hi * 9 / 5 + 32 else hi)}° / ${one(lo)}\u2069"
}

// MARK: Near you (page 5) and Shortlist (page 6)

// MARK: Compare (page 7): the two hotels you last compared on a satellite map card, the words under it

@Composable
fun ComparePage() {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val c = app.snap?.compare
    if (c == null) {
        ListScreen { item { PageTitle(t(R.string.page_compare)) }; item { InfoText(t(R.string.compare_two) + ". " + t(R.string.tap_compare)) } }
        return
    }
    val map by androidx.compose.runtime.produceState<android.graphics.Bitmap?>(null, c, app.photoVersion) {
        value = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { CompareMap.draw(ctx, c, false) ?: CompareMap.draw(ctx, c, true) }
        // the tile's own picture of the same map (in a box), saved while the watch is in hand
        kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) { CompareMap.draw(ctx, c, false, box = true) ?: CompareMap.draw(ctx, c, true, box = true) }
    }
    val far = CompareMap.apart(c, app.snap.miles)
    // A page like the others (Oliver 24 Dec: the map filled the whole screen and its words ran out to the round edge,
    // unlike every other page). The map is a card that sits whole inside the circle, under the clock, and the words come
    // straight after it at the watch's own text size.
    val side = (LocalConfiguration.current.screenWidthDp * 0.72f).dp
    val says = listOf(c.a, c.b).joinToString(", ") { "${it.name} ${pct(it.stayOdds)}" }
    ListScreen(top = 0.22f) {
        item(key = "map") {
            Box(
                Modifier.edgeSafe().size(side, side * CompareMap.WORDS_TOP).clip(RoundedCornerShape(20.dp)).background(CardDeep)
                    .clickable(onClickLabel = t(R.string.head_to_head), role = Role.Button) { app.go("compareboth") },
            ) {
                val m = map
                if (m != null) androidx.compose.foundation.Image(m.asImageBitmap(), says, Modifier.fillMaxSize(), alignment = Alignment.TopCenter, contentScale = androidx.compose.ui.layout.ContentScale.Crop)
                else PhotoBackdrop((if ((c.b.stayOdds ?: 0) > (c.a.stayOdds ?: 0)) c.b else c.a).pic, Modifier.fillMaxSize()) {}
            }
        }
        CompareMap.words(c)?.let { (n, l) ->
            item(key = "who") {
                Column(Modifier.fillMaxWidth().padding(horizontal = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(n, color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                    Text(l.replace(Regex("(\\d) (mi|km)\\b"), "$1\u00A0$2"), color = Apricot, fontSize = 13.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
                }
            }
        }
        far?.let { item(key = "far") { InfoText(t(R.string.x_apart, it), color = Color.White, size = 15.sp) } }
        item(key = "more") { ActionChip(t(R.string.head_to_head), R.drawable.ic_chart, CardBg) { app.go("compareboth") } }
    }
}

/** a tap on the map: both hotels, each opening its scores, and who took the satellite picture */
@Composable
fun CompareScreen() {
    val app = LocalApp.current
    val c = app.snap?.compare
    ListScreen {
        item { PageTitle(t(R.string.head_to_head)) }
        if (c != null) {
            listOf(c.a, c.b).forEach { h -> item(key = "cmp-${h.id}") { HotelRow(h.name, h.location, h.stayOdds, h.pic, h.logoKey) { app.go("hotel/${h.id}") } } }
            CompareMap.words(c)?.let { (n, l) -> item { InfoText("$n: $l", color = Color.White) } }
            CompareMap.apart(c, app.snap.miles)?.let { item { InfoText(t(R.string.x_apart, it), color = Color.White) } }
            item { InfoText(CompareMap.CREDIT, size = 12.sp) }
        }
    }
}

// MARK: Trip weather

@Composable
fun WeatherSummaryRow(wx: TripWeather, onClick: () -> Unit) {
    val now = rememberNow(600_000L)
    val stop = wx.current(now) ?: return
    val d = wx.daysAhead(stop, now).firstOrNull()
    PhotoBackdrop(
        stop.pic, Modifier.fillMaxWidth().heightIn(min = 60.dp).clickable(onClickLabel = t(R.string.trip_weather), role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) { contentDescription = t(R.string.weather_in, stop.place, d?.let { Wx.words(it.code) + ", " + wx.temp(it.hi) } ?: "") },
    ) {
        // a long place or large text: the place has the whole width, so none of its words break in the middle
        if (stop.place.length > 12 || LocalConfiguration.current.screenWidthDp < 210 || LocalDensity.current.fontScale > 1.1f) Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 9.dp)) {
            d?.let { Row(verticalAlignment = Alignment.CenterVertically) { Icon(Wx.icon(it.code), Color.White, 22.dp); Spacer(Modifier.width(8.dp)); Text(wx.temp(it.hi), color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Black) } }
            Text(stop.place, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Black)
            d?.let { Text(Wx.words(it.code), color = Apricot, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
        } else Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 9.dp), verticalAlignment = Alignment.CenterVertically) {
            d?.let { Icon(Wx.icon(it.code), Color.White, 26.dp) }
            Spacer(Modifier.width(8.dp))
            Column(Modifier.weight(1f)) {
                Text(stop.place, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Black)
                d?.let { Text(Wx.words(it.code), color = Apricot, fontSize = 12.sp, fontWeight = FontWeight.SemiBold) }
            }
            d?.let { Text(wx.temp(it.hi), color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Black) }
        }
    }
}

/** Trip weather: each stop of the trip with its days (the phone's Trip weather widget on the wrist) */
@Composable
fun WeatherScreen(tripId: String?) {
    val app = LocalApp.current
    val trip = app.snap?.allTrips?.firstOrNull { it.id == tripId }
    val wx = app.snap?.weatherFor(trip) ?: app.snap?.tripWeather
    val now = rememberNow(600_000L)
    ListScreen {
        item { PageTitle(t(R.string.trip_weather)) }
        if (wx == null || wx.stops.isEmpty()) {
            item { InfoText(t(R.string.weather_empty)) }
            return@ListScreen
        }
        item { Text(wx.tripName, color = Sub, fontSize = 12.sp, textAlign = TextAlign.Center, modifier = Modifier.fillMaxWidth()) }
        wx.stops.forEach { s ->
            item(key = "wx-${s.id}") {
                val days = wx.daysAhead(s, now)
                PhotoBackdrop(s.pic, Modifier.fillMaxWidth().semantics(mergeDescendants = true) {
                    contentDescription = "${s.place}, ${s.dates}. " + days.take(4).joinToString(". ") { "${dayLetter(it.date)} ${Wx.words(it.code)} ${wx.temp(it.hi)}" }
                }, fade = listOf(Color.Black.copy(alpha = 0.5f), Color.Black.copy(alpha = 0.85f))) {
                    Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 9.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Logo(s.logoKey, 11.dp)
                            if (s.logoKey != null) Spacer(Modifier.width(5.dp))
                            Text(s.place, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Black, modifier = Modifier.weight(1f))
                            s.sea?.let { Text(t(R.string.sea_x, wx.temp(it)), color = Color(0xFF7DD3FC), fontSize = 12.sp, fontWeight = FontWeight.Bold) }
                        }
                        Text(s.dates, color = Apricot, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                        Gap(4.dp)
                        Row(Modifier.fillMaxWidth().padding(horizontal = 10.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                            days.take(3).forEach { d ->
                                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text(dayLetter(d.date), color = Sub, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                    Icon(Wx.icon(d.code), Color.White, 18.dp)
                                    Text(wx.temp(d.hi), color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Black)
                                    Text(wx.temp(d.lo), color = Sub, fontSize = 12.sp)
                                    if (d.rain >= 30) Text("${d.rain}%", color = Color(0xFF7DD3FC), fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Suppress("unused")
private val keepImports = listOf(Brush::class, Size::class)

@Composable
fun BlankBox() = Box(Modifier.size(1.dp))
