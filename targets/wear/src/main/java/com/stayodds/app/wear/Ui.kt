package com.stayodds.app.wear

import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.remote.interactions.RemoteActivityHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

val Coral = Color(0xFFE8501A)
val Apricot = Color(0xFFFF8C5A)
val CardBg = Color(0xFF1F1B18)
val CardDeep = Color(0xFF141210)
val Sub = Color(0xFFBDB3A7)
val Amber = Color(0xFFFFB066)
val TaxiCoral = Color(0xFFE5532E)
val Green = Color(0xFF34C76F)
val Red = Color(0xFFFF453A)
val Pill = Color(0xFF1F1F22)

/** what every screen shares: the snapshot, a stamp that changes when photos arrive, Always On, and navigation */
data class AppData(
    val snap: Snapshot?,
    val photoVersion: Int,
    val ambient: Boolean,
    val go: (String) -> Unit,
    val page: (Int) -> Unit,
    val reload: () -> Unit = {},
)

val LocalApp = staticCompositionLocalOf { AppData(null, 0, false, {}, {}) }

/** the hotel's photo (or its destination's), decoded off the main thread at app size */
@Composable
fun rememberPhoto(pic: Pic?, allowRegion: Boolean = true, area: Int = PhotoStore.APP_AREA): Bitmap? {
    val ctx = LocalContext.current
    val v = LocalApp.current.photoVersion
    val b by produceState<Bitmap?>(null, pic, allowRegion, v) {
        value = withContext(Dispatchers.IO) { PhotoStore.bitmap(ctx, pic, area, allowRegion) }
    }
    return b
}

/** N3/N6: a photo under a dark fade, so white text on it reads; the dark StayOdds card when there's no photo */
@Composable
fun PhotoBackdrop(
    pic: Pic?,
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(18.dp),
    allowRegion: Boolean = true,
    fade: List<Color> = listOf(Color.Black.copy(alpha = 0.30f), Color.Black.copy(alpha = 0.82f)),
    content: @Composable BoxScope.() -> Unit,
) {
    val bmp = rememberPhoto(pic, allowRegion)
    Box(modifier.clip(shape).background(Brush.verticalGradient(listOf(Color(0xFF29221D), CardDeep)))) {
        if (bmp != null) {
            Image(bmp.asImageBitmap(), contentDescription = null, contentScale = ContentScale.Crop, modifier = Modifier.matchParentSize())
            Box(Modifier.matchParentSize().background(Brush.verticalGradient(fade)))
        }
        content()
    }
}

/**
 * A brand, hotel or airline logo with no plate (Apple HIG and BareMark): on a photo, see-through marks show white;
 * solid badges keep their own colours. Wide wordmarks run to `maxWidthFactor` x the height.
 */
@Composable
fun Logo(key: String?, height: Dp, modifier: Modifier = Modifier, tint: Color? = Color.White, maxWidthFactor: Float = 6f) {
    val ctx = LocalContext.current
    val logo = remember(key) { Logos.get(ctx, key) } ?: return
    val (bmp, solid) = logo
    val aspect = if (bmp.height > 0) bmp.width.toFloat() / bmp.height else 3f
    // a crest over its name (Capella, Four Seasons) is hard to read at a wordmark's height: drawn taller (Oliver, 28 Dec 2026)
    val h = height.value * Logos.taller(aspect)
    val w = minOf(h * aspect, height.value * maxWidthFactor)
    Image(
        bmp.asImageBitmap(), contentDescription = null,
        colorFilter = if (!solid && tint != null) ColorFilter.tint(tint) else null,
        contentScale = ContentScale.Fit,
        modifier = modifier.edgeSafe().width(w.dp).height(w.dp / maxOf(aspect, 0.1f)).let { if (solid) it.clip(RoundedCornerShape(3.dp)) else it },
    )
}

/** an airline logo on a small white plate (the Apple Watch's flight rows) */
@Composable
fun AirlinePlate(key: String?, height: Dp = 12.dp, icon: Int = R.drawable.ic_plane) {
    val ctx = LocalContext.current
    val logo = remember(key) { Logos.get(ctx, key) }
    if (logo != null) {
        Box(Modifier.edgeSafe().clip(CircleShape).background(Color.White).padding(horizontal = 5.dp, vertical = 3.dp)) {
            val aspect = logo.first.width.toFloat() / maxOf(1, logo.first.height)
            val w = minOf(52f, height.value * aspect)
            Image(logo.first.asImageBitmap(), null, contentScale = ContentScale.Fit, modifier = Modifier.width(w.dp).height((w / aspect).dp))
        }
    } else {
        Icon(icon, Apricot, 14.dp)
    }
}

@Composable
fun Icon(res: Int, tint: Color, size: Dp, modifier: Modifier = Modifier) {
    Image(painterResource(res), contentDescription = null, colorFilter = ColorFilter.tint(tint), modifier = modifier.edgeSafe().size(size))
}

/** "StayOdds." in white with the orange dot */
@Composable
fun Wordmark(size: TextUnit = 12.sp) {
    Text(
        buildAnnotatedString { append("StayOdds"); withStyle(SpanStyle(color = Coral)) { append(".") } },
        color = Color.White, fontSize = size, fontWeight = FontWeight.Black,
        modifier = Modifier.clearAndSetSemantics { },
    )
}

/** a score ring: the StayOdds score as a share of the circle, the number in the middle */
@Composable
fun ScoreRing(score: Int?, size: Dp, stroke: Dp = 4.dp, color: Color = Coral, label: String? = null, textSize: TextUnit = 15.sp) {
    // the ring grows with the text size setting, so the number and the word under it always sit clear of the ring
    val ring = size * androidx.compose.ui.platform.LocalDensity.current.fontScale.coerceAtLeast(1f)
    Box(
        Modifier.edgeSafe(round = true).size(ring).semantics { contentDescription = score?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score) },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.matchParentSize()) {
            val sw = stroke.toPx()
            val inset = sw / 2
            val arcSize = Size(this.size.width - sw, this.size.height - sw)
            drawArc(Color.White.copy(alpha = 0.18f), 0f, 360f, false, Offset(inset, inset), arcSize, style = Stroke(sw))
            if (score != null) drawArc(color, -90f, 360f * (score.coerceIn(0, 100) / 100f), false, Offset(inset, inset), arcSize, style = Stroke(sw, cap = StrokeCap.Round))
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(score?.toString() ?: "-", color = Color.White, fontSize = textSize, fontWeight = FontWeight.Black, maxLines = 1)
            if (label != null) Text(label, color = Sub, fontSize = 12.sp, letterSpacing = 0.sp, lineHeight = 13.sp, fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false)
        }
    }
}

@Composable
fun ScorePill(score: Int?, small: Boolean = false) {
    Box(
        Modifier.edgeSafe().clip(CircleShape).background(Coral).padding(horizontal = if (small) 6.dp else 8.dp, vertical = 2.dp)
            .semantics { contentDescription = score?.let { t(R.string.a11y_score, it) } ?: t(R.string.a11y_no_score) },
    ) {
        Text(pct(score), color = Color.White, fontSize = if (small) 12.sp else 13.sp, fontWeight = FontWeight.Black, maxLines = 1)
    }
}

/** a title stands near the top, where the round screen is narrow: it takes a second line there instead of meeting the
 *  edge and fading (Indonesian "Di dekat Anda", Portuguese "Frente a frente" at the largest text, 28 Dec 2026) */
@Composable
private fun titleSide(): Dp = (androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp * 0.055f).dp

/** a small section title in the list, apricot capitals */
@Composable
fun SectionTitle(text: String, modifier: Modifier = Modifier) {
    val side = titleSide()
    Text(
        text.uppercase(), color = Apricot, fontSize = 12.sp, fontWeight = FontWeight.Black, letterSpacing = 0.6.sp,
        textAlign = TextAlign.Center,
        modifier = modifier.fillMaxWidth().padding(start = side, end = side, top = 6.dp, bottom = 1.dp).semantics { heading() },
    )
}

/** the page title at the top of each page */
@Composable
fun PageTitle(text: String) {
    val side = titleSide()
    Text(
        text, color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center,
        modifier = Modifier.fillMaxWidth().padding(start = side, end = side, top = 4.dp).semantics { heading() },
    )
}

/**
 * N148: a small "Travel ⌄" pill at the foot of every page but the last, so the seven pages are easy to find. "1 of 6 · "
 * on the first page says how many there are; the bedside clock's own version is dim amber so it never lights a room.
 */
@Composable
fun NextPagePill(title: String, first: Boolean = false, bedside: Boolean = false, fill: Boolean = true, onClick: () -> Unit) {
    val ink = if (bedside) Amber else Color.White
    Box(if (fill) Modifier.fillMaxWidth() else Modifier, contentAlignment = Alignment.Center) {
        Row(
            Modifier.edgeSafe()
                .clip(CircleShape)
                .background(if (bedside) Color(0xFF120C06) else Pill)
                .border(1.dp, if (bedside) Amber.copy(alpha = 0.2f) else Color(0xFF333333), CircleShape)
                .clickable(onClickLabel = t(R.string.next_page, title), role = Role.Button, onClick = onClick)
                .heightIn(min = 48.dp)   // Wear quality WO-V2: touch targets of at least 48 dp
                .padding(horizontal = 14.dp, vertical = 7.dp)
                .semantics(mergeDescendants = true) { contentDescription = t(R.string.next_page, title) },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            // one whole line: "1 of 7 · Travel" when it fits, else just the page's name (a long word broke in two)
            FitText(
                listOfNotNull(if (first) t(R.string.page_position, 1, 7) + " · " + title else null, title), max = 12f, min = 10f,
                color = ink.copy(alpha = if (bedside) 0.8f else 0.92f), weight = FontWeight.SemiBold, modifier = Modifier.weight(1f, fill = false),
            )
            Spacer(Modifier.width(4.dp))
            Icon(R.drawable.ic_chevron_down, if (bedside) Amber else Apricot, 14.dp)
        }
    }
}

/** a big round action button (Directions, Open on phone) */
@Composable
fun ActionChip(label: String, icon: Int, color: Color = Coral, onClick: () -> Unit) {
    Row(
        Modifier.edgeSafe().fillMaxWidth().heightIn(min = 48.dp).clip(CircleShape).background(color)
            .clickable(role = Role.Button, onClickLabel = label, onClick = onClick).padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center,
    ) {
        Icon(icon, Color.White, 18.dp)
        Spacer(Modifier.width(8.dp))
        // one whole line where it fits (a long word used to break in two at the largest text size)
        FitText(listOf(label), max = 14f, min = 12f, color = Color.White, weight = FontWeight.Bold, modifier = Modifier.weight(1f, fill = false))
    }
}

/**
 * One line that is never cut (Wear quality WO-V1, WO-V16): the first of `options` that fits the width between `max` and
 * `min` sp, so a long line says less before it gets too small to read. Give the fullest wording first.
 */
@Composable
fun FitText(options: List<String>, max: Float, min: Float, color: Color, weight: FontWeight, modifier: Modifier = Modifier) {
    val m = androidx.compose.ui.text.rememberTextMeasurer()
    androidx.compose.foundation.layout.BoxWithConstraints(modifier, contentAlignment = Alignment.Center) {
        val room = constraints.maxWidth
        // measured in the font the words are drawn in
        val base = androidx.wear.compose.material3.LocalTextStyle.current
        fun style(sp: Float) = base.merge(androidx.compose.ui.text.TextStyle(color = color, fontSize = sp.sp, fontWeight = weight, letterSpacing = 0.sp))
        fun size(s: String): Float? {
            var sp = max
            while (sp >= min) { if (m.measure(s, style(sp), softWrap = false, maxLines = 1).size.width <= room - 2) return sp; sp -= 0.5f }
            return null
        }
        val fits = options.firstNotNullOfOrNull { s -> size(s)?.let { s to it } }
        val pick = fits ?: (options.last() to min)
        // nothing fits on one line: it wraps, never "…"
        Text(pick.first, color = color, fontSize = pick.second.sp, fontWeight = weight, letterSpacing = 0.sp, textAlign = TextAlign.Center, maxLines = if (fits != null) 1 else Int.MAX_VALUE, softWrap = fits == null)
    }
}

/**
 * N127: a hotel row on its own photo (else its country's), darkened for the text: logo, name, a detail line and the
 * score at the end. One tap opens it; TalkBack reads it as one line.
 */
@Composable
fun HotelRow(
    name: String,
    detail: String?,
    score: Int?,
    pic: Pic?,
    logoKey: String?,
    allowRegion: Boolean = true,
    number: Int? = null,
    onClick: () -> Unit,
) {
    PhotoBackdrop(
        pic, Modifier.fillMaxWidth().heightIn(min = 64.dp)
            .clickable(onClickLabel = t(R.string.open_x, name), role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) {
                contentDescription = listOfNotNull(number?.let { t(R.string.stop_n, it) }, name, detail, score?.let { t(R.string.a11y_score, it) }).joinToString(", ")
            },
        allowRegion = allowRegion,
        fade = listOf(Color.Black.copy(alpha = 0.35f), Color.Black.copy(alpha = 0.8f)),
    ) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 9.dp), verticalAlignment = Alignment.CenterVertically) {
            // the name has the whole width and wraps, so it is never cut short at a large text size; the score sits beside the place
            Column(Modifier.weight(1f)) {
                Logo(logoKey, 13.dp)
                if (logoKey != null) Gap(3.dp)
                Text(
                    (number?.let { "$it. " } ?: "") + name, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold,
                )
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(detail.orEmpty(), color = Color.White.copy(alpha = 0.75f), fontSize = 12.sp, modifier = Modifier.weight(1f))
                    Spacer(Modifier.width(6.dp))
                    Text(pct(score), color = Apricot, fontSize = 15.sp, fontWeight = FontWeight.Black)
                }
            }
        }
    }
}

/** a plain dark row (settings-like actions and facts) */
@Composable
fun InfoText(text: String, modifier: Modifier = Modifier, color: Color = Sub, size: TextUnit = 13.sp) {
    Text(text, color = color, fontSize = size, textAlign = TextAlign.Center, modifier = modifier.fillMaxWidth().padding(horizontal = 8.dp))
}

/** opens a hotel or trip in the phone app (stayodds:// deep link) */
fun openOnPhone(ctx: android.content.Context, link: String?) {
    if (link.isNullOrBlank()) return
    try {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(link)).addCategory(Intent.CATEGORY_BROWSABLE)
        RemoteActivityHelper(ctx).startRemoteActivity(intent)
        android.widget.Toast.makeText(ctx, t(R.string.opening_phone), android.widget.Toast.LENGTH_SHORT).show()
    } catch (_: Throwable) {}
}

const val PHONE_CAPABILITY = "stayodds_phone_app"

/** WO-P5: true when a phone is paired but no phone on this watch has StayOdds (the phone app names itself in its wear.xml) */
@Composable
fun phoneAppMissing(): Boolean {
    val ctx = LocalContext.current
    val missing by androidx.compose.runtime.produceState(false) {
        value = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
            runCatching {
                com.google.android.gms.tasks.Tasks.await(
                    com.google.android.gms.wearable.Wearable.getCapabilityClient(ctx).getCapability(PHONE_CAPABILITY, com.google.android.gms.wearable.CapabilityClient.FILTER_ALL),
                    5, java.util.concurrent.TimeUnit.SECONDS,
                ).nodes.isEmpty()
            }.getOrDefault(false)
        }
    }
    return missing
}

/** opens StayOdds' store page on the phone: Google Play, or the App Store on an iPhone */
fun openStoreOnPhone(ctx: android.content.Context) {
    val ios = runCatching { androidx.wear.phone.interactions.PhoneTypeHelper.getPhoneDeviceType(ctx) == androidx.wear.phone.interactions.PhoneTypeHelper.DEVICE_TYPE_IOS }.getOrDefault(false)
    val uri = if (ios) "https://apps.apple.com/app/id6839838086" else "market://details?id=" + ctx.packageName
    try {
        RemoteActivityHelper(ctx).startRemoteActivity(Intent(Intent.ACTION_VIEW, Uri.parse(uri)).addCategory(Intent.CATEGORY_BROWSABLE))
        android.widget.Toast.makeText(ctx, t(R.string.opening_phone), android.widget.Toast.LENGTH_SHORT).show()
    } catch (_: Throwable) {}
}

/** directions to a hotel: Google Maps on the watch when it is there, else on the phone */
fun openDirections(ctx: android.content.Context, name: String, lat: Double?, lng: Double?) {
    if (lat == null || lng == null) return
    val nav = Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=$lat,$lng&mode=d")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
        ctx.startActivity(nav)
        return
    } catch (_: Throwable) {}
    try {
        val web = Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/dir/?api=1&destination=$lat,$lng&travelmode=driving&destination_place_id=${Uri.encode(name)}"))
            .addCategory(Intent.CATEGORY_BROWSABLE)
        RemoteActivityHelper(ctx).startRemoteActivity(web)
        android.widget.Toast.makeText(ctx, t(R.string.directions_phone), android.widget.Toast.LENGTH_SHORT).show()
    } catch (_: Throwable) {}
}

@Composable
fun Gap(h: Dp) = Spacer(Modifier.height(h))

@Composable
fun FullCentre(content: @Composable BoxScope.() -> Unit) = Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center, content = content)

@Composable
fun MaxW(content: @Composable () -> Unit) = Box(Modifier.widthIn(max = 200.dp)) { content() }
