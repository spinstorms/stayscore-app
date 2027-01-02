package com.stayodds.app.wear

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.wear.compose.material3.LocalTextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.pager.VerticalPager
import androidx.wear.compose.foundation.pager.rememberPagerState
import androidx.wear.compose.material3.AnimatedPage
import androidx.wear.compose.material3.VerticalPagerScaffold
import java.time.temporal.ChronoUnit
import java.util.Locale

// The iPhone watch's design (N303, Oliver 30 Dec 2026) on Android: a first screen of big buttons, then one big thing on each
// screen and the Crown for the next. Every page is laid out by RoundPage, which never lets the round edge cut a word.

/** "38 min", "2h 10m", "2d 10h", "9 days", "6 months": whole words and minutes, no ticking seconds */
fun gap(ms: Long, now: Long): String {
    val m = maxOf(1L, (ms + 59_999) / 60_000).toInt()
    // a length of time never breaks over two lines
    return when {
        m < 60 -> t(R.string.min_n, m)
        m < 1440 -> if (m % 60 == 0) t(R.string.short_h, m / 60) else t(R.string.dur_hm, m / 60, m % 60)
        m < 7 * 1440 -> daysHours(m / 60L)
        else -> farWords(maxOf(1, ChronoUnit.DAYS.between(localDay(now), localDay(now + ms)).toInt()))
    }.replace(' ', '\u00A0')
}

/** the pages of one subject, one a screen */
@Composable
private fun Pages(count: Int, page: @Composable (Int) -> Unit) {
    if (count == 1) { page(0); return }
    val state = rememberPagerState(pageCount = { count })
    VerticalPagerScaffold(pagerState = state) {
        VerticalPager(state = state) { i -> AnimatedPage(pageIndex = i, pagerState = state) { page(i) } }
    }
}

/** centred words, in the page's ink */
@Composable
private fun Words(s: String, size: TextUnit, ink: Color, weight: FontWeight = FontWeight.Bold, share: Float = 0.7f) {
    // a word never breaks in its middle ("Thiruvananthapura-m"): only the very longest is drawn a little smaller
    val m = rememberTextMeasurer()
    val room = with(LocalDensity.current) { (LocalConfiguration.current.screenWidthDp * share).dp.toPx() } - 2f
    val st = LocalTextStyle.current.merge(TextStyle(fontSize = size, fontWeight = weight, letterSpacing = 0.sp))
    val word = remember(s, st, room) { s.split(' ').maxOf { m.measure(it, st, softWrap = false).size.width } }
    Text(s, color = ink, fontSize = if (word > room) size * (room / word) else size, fontWeight = weight, letterSpacing = 0.sp, textAlign = TextAlign.Center)
}

/** one line, as big as the width allows: never on two lines, never cut */
@Composable
private fun Big(s: String, size: Float, ink: Color) = FitText(listOf(s), max = size, min = 14f, color = ink, weight = FontWeight.Black)

// MARK: the first screen

/** a photo filling whatever it is put in; the country's stand-in photo is small, so it is only ever used on buttons and softly */
@Composable
private fun BoxScope.Photo(pic: Pic?, allowRegion: Boolean, area: Int, fade: List<Color>) {
    val bmp = rememberPhoto(pic, allowRegion, area)
    if (bmp != null) {
        Image(bmp.asImageBitmap(), null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
        Box(Modifier.matchParentSize().background(Brush.verticalGradient(fade)))
    }
}

private class Key(val label: String, val route: String, val fill: Color, val ink: Color, val edge: Color? = null, val pic: Pic? = null)

@Composable
fun HomePage() {
    val app = LocalApp.current
    val snap = app.snap
    val now = rememberNow(20_000L)
    val used = HashSet<String>()
    /** a photo for each button, never the same one twice */
    fun pick(all: List<Pic>): Pic? =
        (all.firstOrNull { it.imageKey != null && it.imageKey !in used }?.also { used += it.imageKey!! })
            ?: all.firstOrNull { it.regionKey != null && it.regionKey !in used }?.also { used += it.regionKey!! }
    val trip = snap?.upcomingTrip ?: snap?.allTrips?.firstOrNull()
    val keys = listOf(
        Key(t(R.string.home_trip), "trips", Ink.Card, Color.White, pic = pick(trip?.stops.orEmpty().map { it.pic } + listOfNotNull(trip?.pic))),
        Key(t(R.string.home_taxi), "taxi", Color.White, Ink.Plain),
        Key(t(R.string.home_near), "nearby", Ink.Card, Color.White, pic = pick(snap?.nearby.orEmpty().map { it.pic })),
        Key(t(R.string.home_clock), "bedside", Ink.Night, Amber, edge = Amber.copy(alpha = 0.35f)),
        Key(t(R.string.page_shortlist), "shortlist", Ink.Card, Color.White, pic = pick(snap?.shortlist.orEmpty().map { it.pic })),
        Key(t(R.string.page_compare), "compare", Ink.Card, Color.White, pic = pick(listOfNotNull(snap?.compare?.b?.pic, snap?.compare?.a?.pic))),
    )
    val wide = LocalConfiguration.current.screenWidthDp
    val m = rememberTextMeasurer()
    val style = androidx.wear.compose.material3.LocalTextStyle.current.merge(TextStyle(fontSize = 13.sp, fontWeight = FontWeight.Black, letterSpacing = 0.sp))
    val d = LocalDensity.current
    fun fits(k: Key, room: Float) = with(d) { m.measure(k.label, style, softWrap = false).size.width.toDp().value + 14 <= room }
    val noPhoneApp = phoneAppMissing()
    ListScreen(top = 0.155f, side = 0.05f, gap = 5.dp, shrink = false) {
        item(key = "flight") { FlightKey(now, Modifier.width((wide * if (d.fontScale > 1.1f) 0.8f else 0.72f).dp)) { app.go("flights") } }
        if (snap == null) item { InfoText(t(R.string.empty_not_synced)) }
        if (snap == null && noPhoneApp) item { PhoneAppHint() }
        // the second pair stands where the screen is narrower
        keys.chunked(2).forEachIndexed { i, pair ->
            val share = if (i == 0) 0.86f else 0.64f
            val each = (wide * share - 5) / 2
            // long words or large text: one button a row, so its words have the whole width
            if (pair.all { fits(it, each) }) item(key = "row$i") {
                Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) { pair.forEach { HomeKey(it, Modifier.width(each.dp)) { app.go(it.route) } } }
            } else pair.forEach { k -> item(key = k.route) { HomeKey(k, Modifier.width((wide * 0.72f).dp)) { app.go(k.route) } } }
        }
    }
}

@Composable
private fun HomeKey(k: Key, modifier: Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(24.dp)
    Box(
        modifier.edgeSafe(pill = true).height(BUTTON).clip(shape).background(k.fill).let { if (k.edge != null) it.border(1.dp, k.edge, shape) else it }
            .clickable(role = Role.Button, onClickLabel = k.label, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        if (k.pic != null) Photo(k.pic, true, PhotoStore.APP_AREA, listOf(Color.Black.copy(alpha = 0.30f), Color.Black.copy(alpha = 0.55f)))
        Box(Modifier.padding(horizontal = 7.dp)) { FitText(listOf(k.label), max = 16f, min = 12f, color = k.ink, weight = FontWeight.Black) }
    }
}

/** the flight button: the countdown before you even tap it */
@Composable
private fun FlightKey(now: Long, modifier: Modifier, onClick: () -> Unit) {
    val f = Flying.now(LocalApp.current.snap, now)
    val words: Pair<String, String?> = when {
        f == null -> t(R.string.home_flights) to null
        f.cancelled -> t(R.string.st_cancelled) to f.way
        f.stage(now) == Stage.DIVERTED -> t(R.string.st_diverted) to (f.board?.said?.goes?.let { t(R.string.now_to_x, it) } ?: f.way)
        f.belt(now) != null -> "${t(R.string.fl_belt)} ${f.belt(now)}" to f.way
        f.landed(now) -> t(if (f.flies) R.string.st_landed else R.string.st_arrived) to f.way
        f.stage(now) in setOf(Stage.WAITING, Stage.LANDING, Stage.DUE) -> (f.board?.let { boardStatus(it, now).words } ?: "") to f.way
        f.gone(now) -> (f.arrMs?.let { t(if (f.flies) R.string.lands_in_x else R.string.arrives_in_x, gap(it - now, now)) } ?: t(if (f.flies) R.string.st_in_air else R.string.st_on_way)) to f.way
        f.depMs != null -> t(R.string.departs_in_x, gap(f.depMs!! - now, now)) to (f.gate?.let { t(R.string.gate_x, it) } ?: f.way)
        else -> t(R.string.home_flights) to f.way
    }
    Column(
        modifier.edgeSafe(pill = true).heightIn(min = 56.dp).clip(RoundedCornerShape(28.dp)).background(Ink.Teal)
            .clickable(role = Role.Button, onClickLabel = t(R.string.home_flights), onClick = onClick).padding(horizontal = 10.dp, vertical = 6.dp)
            .semantics(mergeDescendants = true) { },
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Icon(modeIcon(f?.mode), Color.White, 14.dp)
        FitText(listOf(words.first), max = 18f, min = 12f, color = Color.White, weight = FontWeight.Black)
        words.second?.let { FitText(listOf(it), max = 13f, min = 12f, color = Color.White, weight = FontWeight.Bold) }
    }
}

// MARK: hotels, one a screen

/** the hotel's own photo over the whole screen, its score, logo and name at the foot; a tap opens its scores */
@Composable
private fun HotelPage(name: String, score: Int?, pic: Pic, logoKey: String?, above: String?, line: String?, stand: Boolean, lat: Double?, lng: Double?, directions: Boolean, open: () -> Unit) {
    val ctx = LocalContext.current
    val dim = LocalApp.current.ambient
    val go = directions && lat != null && lng != null && !dim
    RoundPage(low = true, gap = 2.dp, behind = {
        Photo(pic, stand, PhotoStore.FULL_AREA, listOf(Color.Black.copy(alpha = if (dim) 0.75f else 0.35f), Color.Black.copy(alpha = if (dim) 0.7f else 0.12f), Color.Black.copy(alpha = if (dim) 0.9f else 0.80f)))
        Box(Modifier.matchParentSize().clickable(role = Role.Button, onClickLabel = t(R.string.open_x, name), onClick = open).semantics { contentDescription = listOfNotNull(name, score?.let { t(R.string.a11y_score, it) }, line).joinToString(", ") })
    }) { k ->
        if (above != null && k > 0.7f) line { Shaded(above, 13.sp, FontWeight.Black) }
        line {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                if (score != null) ScorePlate(score, if (k > 0.8f) 20.sp else 17.sp)
                Logo(logoKey, if (k > 0.8f) 19.dp else 16.dp, maxWidthFactor = 4f)
            }
        }
        line { Shaded(name, if (k > 0.9f) 18.sp else if (k > 0.7f) 16.sp else 14.sp, FontWeight.Black) }
        if (!line.isNullOrBlank() && k > 0.6f) line { Shaded(line, 13.sp, FontWeight.Bold) }
        if (go) button(t(R.string.directions)) { openDirections(ctx, name, lat, lng) }
    }
}

/** white words on a photo, with a soft shadow so they read on any picture */
@Composable
private fun Shaded(s: String, size: TextUnit, weight: FontWeight) {
    androidx.compose.runtime.CompositionLocalProvider(
        androidx.wear.compose.material3.LocalTextStyle provides androidx.wear.compose.material3.LocalTextStyle.current.merge(
            TextStyle(shadow = androidx.compose.ui.graphics.Shadow(Color.Black.copy(alpha = 0.8f), Offset(0f, 1f), 8f))),
    ) { Words(s, size, Color.White, weight) }
}

/** the one score plate: orange on white, wherever a score stands on a photo */
@Composable
fun ScorePlate(score: Int, size: TextUnit) {
    Box(Modifier.edgeSafe().clip(RoundedCornerShape(10.dp)).background(Color.White).padding(horizontal = 8.dp, vertical = 1.dp).semantics { contentDescription = t(R.string.a11y_score, score) }) {
        Text("$score%", color = Coral, fontSize = size, fontWeight = FontWeight.Black, letterSpacing = 0.sp, maxLines = 1, softWrap = false)
    }
}

/** a page that only says something: nothing here yet */
@Composable
private fun EmptyPage(icon: Int, words: String, phoneHint: Boolean = false) {
    if (phoneHint) { ListScreen(top = 0.24f) { item { Icon(icon, Apricot, 28.dp) }; item { InfoText(words, color = Ink.Paper) }; item { PhoneAppHint() } }; return }
    RoundPage(gap = 8.dp) { line { Icon(icon, Apricot, 30.dp) }; line { Words(words, 14.sp, Ink.Paper) } }
}

/** a trip: a screen for each hotel, the best hotel near them, then the trip itself and the other trips */
@Composable
fun TripsPage(tripId: String? = null) {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val trips = app.snap?.allTrips.orEmpty()
    val trip = trips.firstOrNull { it.id == tripId } ?: app.snap?.upcomingTrip?.takeIf { tripId == null || it.id == tripId } ?: if (tripId == null) trips.firstOrNull() else null
    if (trip == null) {
        EmptyPage(R.drawable.ic_suitcase, t(if (tripId != null) R.string.gone_trip else if (app.snap != null) R.string.empty_trips else R.string.empty_not_synced), app.snap == null && phoneAppMissing())
        return
    }
    val top = trip.topRated
    val stand = trip.stops.indexOfFirst { !PhotoStore.hasOwn(ctx, it.pic) }
    Pages(trip.stops.size + (if (top != null) 1 else 0) + 1) { i ->
        when {
            i < trip.stops.size -> trip.stops[i].let { s ->
                HotelPage(s.name, s.stayOdds, s.pic, s.logoKey, System.currentTimeMillis().let { n -> trip.dayWords(n)?.takeIf { i == 0 && it != t(R.string.on_your_trip) } },
                    listOfNotNull(s.checkInLabel, tq(R.plurals.nights, s.nights)).joinToString(", "), i == stand, s.lat, s.lng, true) { app.go("stop/${trip.id}/$i") }
            }
            top != null && i == trip.stops.size -> HotelPage(top.name, top.stayOdds, top.pic, top.logoKey, t(R.string.top_rated_in, top.country), null, false, null, null, false) { app.go("hotel/${top.id}") }
            else -> TripList(trip, if (tripId == null) trips.filter { it.id != trip.id } else emptyList())
        }
    }
}

@Composable
private fun TripList(trip: Trip, others: List<Trip>) {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val wx = app.snap?.weatherFor(trip)
    ListScreen(top = 0.2f) {
        item { TripHeaderCard(trip) }
        if (wx != null && wx.stops.isNotEmpty()) item { WeatherSummaryRow(wx) { app.go("weather/${trip.id}") } }
        others.forEach { o -> item(key = "trip-${o.id}") { TripHeaderCard(o) { app.go("trip/${o.id}") } } }
        item { BigButton(t(R.string.open_on_phone), Modifier.edgeSafe(pill = true).fillMaxWidth(), Ink.Card, Ink.Paper) { openOnPhone(ctx, "stayodds://my-trips?trip=${android.net.Uri.encode(trip.id)}") } }
    }
}

@Composable
private fun HotelsPage(hotels: List<Hotel>, icon: Int, empty: String, directions: Boolean) {
    val app = LocalApp.current
    val ctx = LocalContext.current
    if (hotels.isEmpty()) { EmptyPage(icon, empty); return }
    // 1.3.8: the country's photo for one hotel at most, so one photo never repeats
    val stand = hotels.indexOfFirst { !PhotoStore.hasOwn(ctx, it.pic) }
    Pages(hotels.size) { i ->
        val h = hotels[i]
        HotelPage(h.name, h.stayOdds, h.pic, h.logoKey, null, h.location.ifBlank { h.country }, i == stand, h.lat, h.lng, directions) { app.go("hotel/${h.id}") }
    }
}

@Composable
fun NearbyPage() = HotelsPage(LocalApp.current.snap?.nearby.orEmpty(), R.drawable.ic_near, t(R.string.near_empty), true)

@Composable
fun ShortlistPage() = HotelsPage(LocalApp.current.snap?.shortlist.orEmpty(), R.drawable.ic_star, t(R.string.shortlist_empty), false)

// MARK: the flight, one big thing at a time

/** the flight to show and all that is known of it: the board, and the leg when it is the same flight */
class Flying(val board: Board?, val leg: Leg?) {
    val code: String get() = board?.flightCode ?: leg!!.flightCode
    val mode: String get() = board?.mode ?: leg?.mode ?: "flight"
    val flies: Boolean get() = mode == "flight" || mode == "seaplane"
    val depMs: Long? get() = board?.departMs ?: leg?.departMs
    val arrMs: Long? get() = if (board?.arriveUnknown == true) null else board?.arriveMs ?: leg?.arriveMs
    val gate: String? get() = board?.gate?.takeIf { it.isNotBlank() }
    val gateWas: String? get() = board?.gateWas?.takeIf { it.isNotBlank() && it != gate }
    fun belt(now: Long): String? = board?.belt(now)
    val seat: String? get() = (leg?.seat ?: board?.seat)?.takeIf { it.isNotBlank() }
    val late: Int get() = board?.delayMinutes ?: 0
    val cancelled: Boolean get() = board?.cancelled == true
    /** only the timetable so far (N254): never "on time" until live data has said so */
    val timetableOnly: Boolean get() = late < 5 && board?.liveKnown != true
    /** the same stage as everywhere else (FlightFacts); only a journey with no leaving time has none */
    fun stage(now: Long): Stage = board?.stage(now) ?: Stage.BEFORE
    fun plane(now: Long): Heard? = board?.plane(now)
    /** "Gate not out yet" stands until four hours before; from then on only for a flight live data follows: nobody else would know (N367) */
    fun gateComes(now: Long) = mode == "flight" && (board == null || board.liveKnown || board.departMs - now >= 4 * 3_600_000L)
    private val from get() = board?.fromCode ?: leg?.fromCode
    private val to get() = board?.toCode ?: leg?.toCode
    val way: String? get() = from?.let { a -> to?.let { b -> t(R.string.a_to_b, place(a), place(b)) } }
    val place: String get() = leg?.arrivePlace ?: board?.toCity ?: to ?: ""
    val tint: Color get() = Color(flightTint(late, cancelled))
    /** past its leaving time, or heard to have left; what to say then is the stage's */
    fun gone(now: Long) = stage(now) !in setOf(Stage.BEFORE, Stage.BOARDING, Stage.CANCELLED)
    fun landed(now: Long) = stage(now) in setOf(Stage.LANDED, Stage.OVER)
    /** "15:00 +1d" as its time and its day */
    val here: Pair<String, String?>? get() = split(leg?.arriveLocal ?: board?.arriveTime?.takeIf { board.arriveUnknown != true })
    val home: Pair<String, String?>? get() = if (leg?.arriveHome == leg?.arriveLocal) null else split(leg?.arriveHome)
    /** "20:44 at home": when it landed by home's clock, or that clock now when nobody has said when it landed, as on the Apple Watch */
    fun homeAt(now: Long): String? = homeNow(now)?.let { _ -> leg?.homeZoneIfAway?.let { tz ->
        val at = if (board?.facts?.assumed(now) != false) now else board.said.landedAt ?: board.arriveMs
        java.text.SimpleDateFormat("HH:mm", Locale.UK).apply { timeZone = tz }.format(java.util.Date(at)) + " " + t(R.string.at_home) } }
    /** "UK now 22:45", while the clocks differ */
    fun homeNow(now: Long): String? = leg?.homeZoneIfAway?.let { tz -> leg.homeName?.takeIf { it.isNotBlank() }?.let { n -> t(R.string.home_now_x, n) + " " + java.text.SimpleDateFormat("HH:mm", Locale.UK).apply { timeZone = tz }.format(java.util.Date(now)) } }
    /** a delay can be set from 3 hours before it leaves until it lands, and taken off for as long as one is set */
    fun canBeLate(now: Long, mine: Int): Boolean {
        if (mine > 0) return true
        val d = depMs ?: return false
        return !cancelled && code.isNotBlank() && now > d - 3 * 3_600_000L && now < maxOf(d + 3 * 3_600_000L, arrMs ?: d)
    }

    companion object {
        /** a boat or a train goes between places, not airport codes: "KOH SAMUI" reads as "Koh Samui" */
        private fun place(s: String) = if (s.length <= 4 || s != s.uppercase()) s else s.lowercase().split(" ").joinToString(" ") { it.replaceFirstChar(Char::uppercase) }
        private fun split(s: String?): Pair<String, String?>? = clock24(s)?.takeIf { it.isNotBlank() }?.let { it.substringBefore(" ") to it.substringAfter(" ", "").ifBlank { null } }
        fun now(snap: Snapshot?, now: Long): Flying? {
            snap ?: return null
            val b = snap.boardNow(now)
            if (b != null) return Flying(b, snap.legFor(b))
            return snap.nextLeg(now)?.let { Flying(snap.boardFor(it), it) }
        }
    }
}

@Composable
fun FlightsPage() {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val now = rememberNow(10_000L)
    val f = Flying.now(app.snap, now)
    val others = app.snap?.legs.orEmpty().filter { it.id != f?.leg?.id }
    if (f == null && others.isEmpty()) {
        EmptyPage(R.drawable.ic_plane, t(if (app.snap != null) R.string.empty_legs else R.string.empty_not_synced), app.snap == null && phoneAppMissing())
        return
    }
    val pages = ArrayList<@Composable () -> Unit>()
    if (f != null) {
        val mine = ManualDelay.minutes(ctx, f.code)
        pages += { FlightStage(f, now, mine) }
        val heard = f.plane(now)
        if (heard != null) pages += { PlanePage(heard, now) }
        pages += { FactsPage(f, now) }
        pages += { ActionsPage(f, now, mine) }
    }
    if (others.isNotEmpty()) pages += { LegsPage(others, now) }
    Pages(pages.size) { i -> pages.getOrNull(i)?.invoke() }
}

@Composable
private fun FlightStage(f: Flying, now: Long, mine: Int) {
    val app = LocalApp.current
    val dim = app.ambient
    val leaves = f.depMs?.let { t(R.string.departs_in_x, gap(it - now, now)) }
    val lateLine = if (f.late >= 5) t(R.string.st_delayed, gap(f.late * 60_000L, now)) else null
    /** a word, one very big thing, and a word */
    @Composable
    fun Sign(top: String, big: String, size: Float, foot: String?, back: Color, ink: Color, bigInk: Color = ink, extra: String? = null, brief: String? = null) =
        RoundPage(back = if (dim) Color.Black else back, clockInk = if (dim) Color.White else ink, gap = 0.dp) { k ->
            val say = if (dim) Color.White else ink
            line { Words(top, 18.sp, say, FontWeight.Black) }
            line { Big(big, size * k, if (dim && bigInk == ink) Color.White else bigInk) }
            foot?.takeIf { it.isNotBlank() }?.let { line { if (it.length <= 18) FitText(listOf(it), max = 16f, min = 12f, color = say, weight = FontWeight.Black) else Words(it, 16.sp, say, FontWeight.Black) } }
            // large words on a small watch: the last line in short, rather than a page to scroll
            (if (k < 0.7f && brief != null) brief else extra)?.takeIf { it.isNotBlank() }?.let { line { Words(it, 14.sp, say) } }
        }
    val belt = f.belt(now); val boards = t(R.string.st_boarding).takeIf { f.stage(now) == Stage.BOARDING }
    val landTime = if (f.board?.facts?.assumed(now) == true) null else f.board?.landedTime(now) ?: f.here?.first
    when {
        f.cancelled -> Sign(f.code, t(R.string.st_cancelled), 34f, f.way, Color.Black, Color.White, Color(RED))
        f.stage(now) == Stage.DIVERTED -> Sign(f.code, t(R.string.st_diverted), 34f, f.board?.said?.goes?.let { t(R.string.now_to_x, it) } ?: f.way, Color.Black, Color.White, extra = t(R.string.check_airline))
        belt != null -> Sign(t(R.string.fl_belt), belt, 78f, landTime?.let { t(R.string.fl_landed_x, it) }, Ink.Teal, Color.White, extra = f.homeAt(now))
        f.landed(now) -> RoundPage { k ->
            val landed = t(if (f.flies) R.string.st_landed else R.string.st_arrived)
            line { Words(if (landTime != null) landed else f.code, 18.sp, Color.White, FontWeight.Black) }
            line { Big(landTime ?: landed, (if (landTime != null) 52f else 42f) * k, Color.White) }
            line { Words(f.place, 16.sp, Color.White, FontWeight.Black) }
            f.homeAt(now)?.let { line { Words(it, 14.sp, Ink.Soft) } }
            if (!dim) button(t(R.string.page_taxi), Color.White, Ink.Plain) { app.go("taxi") }
        }
        f.gone(now) -> InAir(f, now)
        f.gate != null && f.gateWas != null -> Sign(t(R.string.fl_gate_new), f.gate!!, 78f, listOfNotNull(t(R.string.fl_was, f.gateWas!!), boards).joinToString(" · "), Ink.Care, Ink.CareInk, extra = leaves, brief = f.depMs?.takeIf { it > now }?.let { t(R.string.in_x, gap(it - now, now)) })
        f.gate != null -> Sign(t(R.string.fl_gate), f.gate!!, 78f, leaves, Ink.Teal, Color.White, extra = listOfNotNull(boards, lateLine).joinToString(" · "))
        else -> RoundPage(gap = 1.dp) { k ->
            line { Words(t(R.string.departs_in), 16.sp, Color.White, FontWeight.Black) }
            line { Big(f.depMs?.let { gap(it - now, now) } ?: (f.leg?.dateLabel ?: ""), 42f * k, Color.White) }
            if (lateLine != null) line { Words(lateLine, 14.sp, f.tint, FontWeight.Black) }
            else if (!f.timetableOnly) line { Words(t(R.string.st_on_time), 14.sp, f.tint, FontWeight.Black) }
            line { Words(boards ?: if (f.gateComes(now)) t(R.string.fl_gate_wait) else f.way ?: f.place, 14.sp, Ink.Soft) }
            if (!dim && f.canBeLate(now, mine)) lateButton(mine) { app.go("late") }
        }
    }
}

private fun RoundLines.lateButton(mine: Int, open: () -> Unit) {
    if (mine > 0) button(t(R.string.late_edit), Ink.Care, Ink.CareInk, open) else button(t(R.string.late_ask), onClick = open)
}

@Composable
private fun InAir(f: Flying, now: Long) {
    val arr = f.arrMs; val dep = f.depMs
    val stage = f.stage(now); val due = stage == Stage.DUE
    val lands = f.here?.first.takeIf { arr != null }
    val tint = if (due) Color(f.board?.let { airTint(it, now) } ?: 0xFFFFFFFF) else if (f.timetableOnly || stage == Stage.WAITING) Color.White else f.board?.let { Color(airTint(it, now)) } ?: f.tint
    RoundPage(gap = 2.dp) { k ->
        when {
            // a word for what is known, never a countdown nobody heard (N367)
            stage == Stage.WAITING || stage == Stage.LANDING -> line { Big(t(if (stage == Stage.WAITING) R.string.st_waiting else R.string.st_landing_now), 26f * maxOf(k, 0.75f), tint) }
            due && (lands == null || arr == null) -> line { Words(f.board?.let(::dueWords) ?: f.place, 20.sp, tint, FontWeight.Black) }
            due -> {
                t(R.string.due_to_land_x, lands ?: "").let { w -> line { if (w.length <= 18) Big(w, 16f, tint) else Words(w, 16.sp, tint, FontWeight.Black) } }
                line { Big(gap((arr ?: now) - now, now), 40f * k, tint) }
            }
            else -> {
                if (arr != null) line { Words(t(if (f.flies) R.string.lands_in else R.string.arrives_in), 16.sp, tint, FontWeight.Black) }
                line { Big(arr?.let { gap(it - now, now) } ?: t(if (f.flies) R.string.st_in_air else R.string.st_on_way), 40f * k, tint) }
            }
        }
        if (arr != null && dep != null && arr > dep) line { PlaneLine(f.board?.progress(now) ?: 0f, tint, f.board?.part(now)?.icon ?: modeIcon(f.mode)) }
        val here = if (due) null else f.here; val home = f.home // its landing time stands in the words already
        if (here != null && home != null) line(whole = true) { TwoClocks(here, f.place, home, t(R.string.at_home), k) }
        else (here ?: home)?.let { c -> line { Stamp(c, 20.sp) }; line { Words(if (here == null) t(R.string.at_home) else f.place, 13.sp, Ink.Soft) } }
        // no arrival time to show: where it is going
        if (arr == null && here == null && home == null) (f.way ?: f.place).takeIf { it.isNotBlank() }?.let { line { Words(it, 15.sp, Ink.Soft) } }
        if (k > 0.7f) f.plane(now)?.let { p -> p.name()?.let { n -> if (p.old(now)) p.lines(now).firstOrNull() else t(R.string.over_x, n) } }?.let { over ->
            // a small plane beside it, so the country it is over is never read as where it lands
            line { Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) { Icon(modeIcon(f.mode), tint, 13.dp); Words(over, 14.sp, Color.White, FontWeight.Black) } }
        }
    }
}

/** the plane on its line, the flown part in the flight's colour */
@Composable
private fun PlaneLine(p: Float, tint: Color, icon: Int) {
    val plane = painterResource(icon)
    val wide = (LocalConfiguration.current.screenWidthDp * 0.76f).dp
    Canvas(Modifier.edgeSafe().width(wide).height(20.dp)) {
        scale(if (layoutDirection == LayoutDirection.Rtl) -1f else 1f, 1f) {
            val y = size.height / 2; val r = 9.dp.toPx(); val x = r + (size.width - 2 * r) * p; val thick = 5.dp.toPx(); val e = thick / 2
            if (x + r + e < size.width - e) drawLine(Color(0xFF3A3A3E), Offset(x + r + e, y), Offset(size.width - e, y), thick, StrokeCap.Round)
            if (x - r - e > e) drawLine(tint, Offset(e, y), Offset(x - r - e, y), thick, StrokeCap.Round)
            val s = 16.dp.toPx()
            translate(x - s / 2, y - s / 2) {
                rotate(if (icon == R.drawable.ic_plane) 90f else 0f, pivot = Offset(s / 2, s / 2)) { with(plane) { draw(androidx.compose.ui.geometry.Size(s, s), colorFilter = ColorFilter.tint(tint)) } }
            }
        }
    }
}

@Composable
private fun Stamp(c: Pair<String, String?>, size: TextUnit) = Row(verticalAlignment = Alignment.Bottom) {
    Text(c.first, color = Color.White, fontSize = size, fontWeight = FontWeight.Black, letterSpacing = 0.sp, maxLines = 1, softWrap = false)
    c.second?.let { Text(" $it", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 0.sp, maxLines = 1, softWrap = false, modifier = Modifier.padding(bottom = 2.dp)) }
}

/** the landing on the clock there and on the clock at home (Oliver: home time is non-negotiable) */
@Composable
private fun TwoClocks(a: Pair<String, String?>, wordA: String, b: Pair<String, String?>, wordB: String, k: Float) {
    @Composable
    fun One(c: Pair<String, String?>, w: String) = Column(horizontalAlignment = Alignment.CenterHorizontally) { Stamp(c, (if (k > 0.9f) 19 else if (k > 0.8f) 17 else 15).sp); Words(w, 13.sp, Ink.Soft) }
    if (LocalDensity.current.fontScale > 1.15f || wordA.length > 13) Column(horizontalAlignment = Alignment.CenterHorizontally) { One(a, wordA); One(b, wordB) }
    else Row(horizontalArrangement = Arrangement.spacedBy(if (k > 0.9f) 16.dp else 10.dp)) { One(a, wordA); One(b, wordB) }
}

/** a figure with its word under it */
@Composable
private fun Figure(value: String, word: String, modifier: Modifier = Modifier, size: Float = 22f, share: Float = 0.7f) = Box(modifier.semantics(mergeDescendants = true) { }, contentAlignment = Alignment.TopCenter) {
    // the figure and its word are one thing: shown together or not at all
    Column(Modifier.edgeSafe(), horizontalAlignment = Alignment.CenterHorizontally) {
        androidx.compose.runtime.CompositionLocalProvider(LocalEdgeFade provides EdgeFade.OFF) {
            FitText(listOf(value), max = size, min = 14f, color = Color.White, weight = FontWeight.Black)
            Words(word, 13.sp, Ink.Soft, share = share)
        }
    }
}

/** N250: where the plane was last heard, how high, how fast and how far there is to go */
@Composable
private fun PlanePage(p: Heard, now: Long) {
    val ago = now - p.at
    fun n(x: Double, step: Int) = grouped((Math.round(x / step) * step).toInt())
    val mi = p.inMiles
    val high = p.altM?.takeIf { it > 30 }?.let { if (mi) n(it * 3.28084, 100) to t(R.string.u_feet) else n(it, 100) to t(R.string.u_metres) }
    val fast = p.kmh?.takeIf { it > 30 }?.let { if (mi) n(it / 1.609344, 1) to "mph" else n(it, 1) to "km/h" }
    val left = p.left?.takeIf { !p.old(now) && it > 1 }?.let { if (mi) n(it / 1.609344, 1) to t(R.string.u_mi_left) else n(it, 1) to t(R.string.u_km_left) }
    val large = LocalDensity.current.fontScale > 1.15f
    RoundPage(gap = 4.dp) { k ->
        line { Words(if (ago < 60_000) t(R.string.pl_now) else t(R.string.pl_ago, gap(ago, now)), 13.sp, Ink.Soft) }
        p.name()?.let { line(0.dp) { Words(it, (if (it.length > 14) 20f else 28f * maxOf(k, 0.7f)).sp, Color.White, FontWeight.Black) } }
        val two = listOfNotNull(high, fast)
        if (two.size == 2 && !large) line { Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) { two.forEach { Figure(it.first, it.second) } } }
        else two.forEach { line { Figure(it.first, it.second) } }
        left?.let { line { Figure(it.first, it.second) } }
    }
}

/** everything else about the flight */
@Composable
private fun FactsPage(f: Flying, now: Long) {
    val b = f.board; val l = f.leg
    val gone = f.gone(now)
    fun term(x: String?) = x?.takeIf { it.isNotBlank() }?.let(::terminalShort)
    // the time it had before it moved, beside its word: "left, was 10:40" (as on the Apple Watch)
    fun was(word: String, old: String?, now: String?) = clock24(old)?.substringBefore(" ")?.takeIf { it.isNotBlank() && now != null && it != now.substringBefore(" ") }?.let { word + ", " + t(R.string.fl_was, it) } ?: word
    val leaves = clock24(b?.departTime ?: l?.departTime)?.takeIf { it.isNotBlank() }
    val facts = listOfNotNull(
        leaves?.let { it to was(t(if (gone && f.stage(now) != Stage.WAITING && f.stage(now) != Stage.DUE) R.string.f_left else R.string.f_leaves), b?.departWas, it) },
        f.here?.let { it.first + (it.second?.let { d -> " $d" } ?: "") to was(t(R.string.f_lands), b?.arriveWas, it.first) },
        f.home?.let { it.first + (it.second?.let { d -> " $d" } ?: "") to t(R.string.f_lands_home) },
        l?.homeZoneIfAway?.let { tz -> java.text.SimpleDateFormat("HH:mm", Locale.UK).apply { timeZone = tz }.format(java.util.Date(now)) to t(R.string.f_home_now) },
        term(l?.terminal ?: b?.terminal)?.takeIf { !gone }?.let { it to t(R.string.f_terminal) },
        term(b?.arriveTerminal)?.takeIf { gone }?.let { it to t(R.string.f_terminal) },
        f.gate?.takeIf { !gone }?.let { it to t(R.string.fl_gate) },
        f.seat?.let { it to t(R.string.f_seat) },
        l?.driveMinutes?.takeIf { !gone && it > 0 }?.let { gap(it * 60_000L, now) to t(R.string.f_drive) },
        l?.duration?.takeIf { it.isNotBlank() }?.let { it to t(R.string.f_length) },
    )
    val two = LocalDensity.current.fontScale <= 1.1f && facts.all { it.second.length <= 22 }
    ListScreen(top = 0.2f) {
        item { Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) { AirlinePlate(l?.airlineLogoKey ?: b?.airlineLogoKey, 15.dp, modeIcon(f.mode)); Text(f.code.ifBlank { l?.modeLabel ?: "" }, color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Black, maxLines = 1, softWrap = false) } }
        f.way?.let { item { Words(it, 14.sp, Ink.Soft) } }
        if (two) facts.chunked(2).forEach { r -> item { Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) { r.forEach { Figure(it.first, it.second, Modifier.weight(1f), 20f, 0.36f) } } } }
        else facts.forEach { item { Figure(it.first, it.second) } }
        l?.aircraft?.takeIf { it.isNotBlank() }?.let { item { Words(it, 14.sp, Color.White) } }
        l?.starlinkBadge?.let { item { Words(it, 14.sp, Color.White) } }
    }
}

/** what you can do about the flight: your own delay, the timer and the taxi card */
@Composable
private fun ActionsPage(f: Flying, now: Long, mine: Int) {
    val app = LocalApp.current
    val ctx = LocalContext.current
    // the flight shows on the watch face as an ongoing activity, which is a notification: when that is off, say so (WO-V4)
    if (!notificationsAllowed(ctx) && now > 0) {
        ListScreen(top = 0.2f) {
            if (f.canBeLate(now, mine)) item { BigButton(t(if (mine > 0) R.string.late_edit else R.string.late_ask), Modifier.edgeSafe(pill = true).fillMaxWidth(), if (mine > 0) Ink.Care else Coral, if (mine > 0) Ink.CareInk else Color.White) { app.go("late") } }
            item { BigButton(t(R.string.flight_timer), Modifier.edgeSafe(pill = true).fillMaxWidth(), Ink.Card, Ink.Paper) { app.go("timer") } }
            item { BigButton(t(R.string.page_taxi), Modifier.edgeSafe(pill = true).fillMaxWidth(), Color.White, Ink.Plain) { app.go("taxi") } }
            item { NotifyHint() }
        }
        return
    }
    RoundPage {
        if (f.canBeLate(now, mine)) lateButton(mine) { app.go("late") }
        button(t(R.string.flight_timer), Ink.Card, Ink.Paper) { app.go("timer") }
        button(t(R.string.page_taxi), Color.White, Ink.Plain) { app.go("taxi") }
    }
}

@Composable
private fun LegsPage(legs: List<Leg>, now: Long) = ListScreen(top = 0.2f) {
    item { Words(t(R.string.more_journeys), 16.sp, Color.White, FontWeight.Black) }
    legs.forEach { l -> item(key = "leg-${l.id}") { LegRow(l, now) } }
}

/** your own delay on this flight's times, taken off again with one tap */
@Composable
fun LatePage() {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val now = rememberNow(10_000L)
    val f = Flying.now(app.snap, now)
    if (f == null) { EmptyPage(R.drawable.ic_plane, t(R.string.late_none)); return }
    var mine by remember(f.code) { mutableIntStateOf(ManualDelay.minutes(ctx, f.code)) }
    var changing by remember { mutableStateOf(false) }
    fun set(v: Int, more: Int) { ManualDelay.set(ctx, f.code, f.depMs ?: 0L, v, more, f.stage(now) in setOf(Stage.BEFORE, Stage.BOARDING, Stage.WAITING)); mine = v; changing = false; app.reload() }
    if (mine > 0 && !changing) RoundPage(gap = 0.dp) { k ->
        line { Words(t(R.string.late_mine), 15.sp, Color.White, FontWeight.Black) }
        line { Big(gap(mine * 60_000L, now), 38f * k, Color.White) }
        if (mine < 180) button(t(R.string.late_change), Ink.Care, Ink.CareInk) { changing = true }
        button(t(R.string.late_cancel)) { set(0, 0) }
    } else {
        // at most 3 hours in all, however often it's tapped (Oliver 19 Dec); on top of the delay already shown
        val so = maxOf(mine, f.late)
        RoundPage(gap = 0.dp) {
            line { Words(if (so >= 5) t(R.string.st_delayed, gap(so * 60_000L, now)) else t(R.string.late_how), 15.sp, Color.White, FontWeight.Black) }
            for (m in listOf(15, 30, 60)) button((if (so >= 5) "+" else "") + t(R.string.min_n, m), Ink.Care, Ink.CareInk) { minOf(180, so + m).let { set(it, it - so) } }
        }
    }
}

/** the flight timer: start, pause, reset; kept if the app closes */
@Composable
fun TimerPage() {
    val ctx = LocalContext.current
    val now = rememberNow(1000L)
    var start by remember { mutableLongStateOf(FlightTimer.startedAt(ctx)) }
    var paused by remember { mutableLongStateOf(FlightTimer.pausedElapsed(ctx)) }
    val running = start > 0
    val s = maxOf(0L, (if (running) now - start else paused) / 1000)
    RoundPage(gap = 0.dp) { k ->
        line { Words(t(R.string.flight_timer), 16.sp, Color.White, FontWeight.Black) }
        line { Box(Modifier.semantics { contentDescription = t(R.string.timer_a11y, (s / 3600).toInt(), ((s % 3600) / 60).toInt()) }) { Big(String.format(Locale.UK, "%02d:%02d:%02d", s / 3600, (s % 3600) / 60, s % 60), 36f * k, Color.White) } }
        if (!running && paused > 0) button(t(R.string.timer_reset), Ink.Card, Ink.Paper) { start = 0; paused = 0; FlightTimer.set(ctx, 0, 0); refreshSurfaces(ctx) }
        button(t(if (running) R.string.timer_pause else R.string.timer_start)) {
            val starting = !running
            if (running) { paused = System.currentTimeMillis() - start; start = 0 } else start = System.currentTimeMillis() - paused
            FlightTimer.set(ctx, start, paused)
            if (starting) askNotifications(ctx) // it shows on the watch face as ongoing
            refreshSurfaces(ctx)
        }
    }
}
