package com.stayodds.app.wear

import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.layout.LayoutCoordinates
import androidx.compose.ui.layout.findRootCoordinates
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.TextUnit
import kotlin.math.hypot

/**
 * Nothing on the watch is ever shown cut (Google's Wear quality WO-V1 and WO-V16; rejected 21 and 24 Dec 2026: "texts
 * are cut off when a default and large font size is selected"). In a scrolling page a line of words, a logo or a button
 * that would meet the round edge of the screen, or run under the clock at the top, fades out and comes back as soon as
 * it fits whole. It is worked out line by line, on any watch size and at any text size.
 */
enum class EdgeFade { OFF, EDGE, EDGE_AND_CLOCK }
val LocalEdgeFade = compositionLocalOf { EdgeFade.OFF }

private const val SOFT_DP = 7f

/** 0 (would be cut) to 1 (fits whole) for a box in root coordinates */
private fun fit(r: Rect, w: Float, h: Float, density: Float, clock: Boolean, round: Boolean = false, pill: Boolean = false): Float {
    val cx = w / 2; val cy = h / 2; val radius = minOf(w, h) / 2
    var room = Float.MAX_VALUE
    // a round thing (the score ring) is judged as the circle it is, not by the corners of its box
    if (round) room = radius - (hypot(r.center.x - cx, r.center.y - cy) + minOf(r.width, r.height) / 2)
    // a button's ends are round: judged as the two half circles they are
    else if (pill) { val e = minOf(r.height, r.width) / 2; for (x in listOf(r.left + e, r.right - e)) room = minOf(room, radius - e - hypot(x - cx, r.center.y - cy)) }
    else for (p in listOf(r.topLeft, r.topRight, r.bottomLeft, r.bottomRight)) room = minOf(room, radius - hypot(p.x - cx, p.y - cy))
    // the clock: a pill at the top, about 34 dp each side of the middle and 25 dp tall
    val clockW = 36f * density; val clockH = 25f * density
    if (clock && r.left < cx + clockW && r.right > cx - clockW) room = minOf(room, r.top - clockH)
    return ((room / density) / (if (pill) 3f else SOFT_DP)).coerceIn(0f, 1f)
}

private fun ContentDrawScope.faded(alpha: Float, top: Float, bottom: Float, whole: Boolean) {
    if (alpha <= 0.02f) return
    // a little room each side, so a letter's tail is never shaved
    val more = 0f // no extra room: it let a sliver of the next, hidden line show (seen in the 24 Dec test photos)
    val draw = { if (whole) drawContent() else clipRect(-size.width, top - more, size.width * 2, bottom + more) { this@faded.drawContent() } }
    if (alpha >= 0.99f) { draw(); return }
    drawIntoCanvas { c ->
        c.saveLayer(Rect(-size.width, top - more, size.width * 2, bottom + more), Paint().apply { this.alpha = alpha })
        draw()
        c.restore()
    }
}

/** shows this whole or not at all; `lines` gives the words' own lines, each judged alone */
fun Modifier.edgeSafe(round: Boolean = false, pill: Boolean = false, lines: (() -> TextLayoutResult?)? = null): Modifier = composed {
    val mode = LocalEdgeFade.current
    if (mode == EdgeFade.OFF) return@composed Modifier
    val clock = mode == EdgeFade.EDGE_AND_CLOCK
    var tick by remember { mutableIntStateOf(0) }
    val at = remember { arrayOfNulls<LayoutCoordinates>(1) }
    val density = androidx.compose.ui.platform.LocalDensity.current.density
    Modifier
        .onGloballyPositioned { at[0] = it; tick++ }
        .drawWithContent {
            @Suppress("UNUSED_EXPRESSION") tick
            val lc = at[0]
            if (lc == null || !lc.isAttached) { drawContent(); return@drawWithContent }
            val root = lc.findRootCoordinates()
            val w = root.size.width.toFloat(); val h = root.size.height.toFloat()
            fun box(l: Float, t: Float, r: Float, b: Float): Rect {
                val p = root.localPositionOf(lc, Offset(l, t)); val q = root.localPositionOf(lc, Offset(r, b))
                return Rect(minOf(p.x, q.x), p.y, maxOf(p.x, q.x), q.y)
            }
            val text = lines?.invoke()
            // a short block (a name on two or three lines) shows whole or not at all, so half a name is never left
            // standing; a long one (an address, a message) goes line by line, or it might never fit
            val block = text == null || text.lineCount <= 1 || size.height <= h * 0.42f
            if (block) {
                var a = 1f
                if (text == null) a = fit(box(0f, 0f, size.width, size.height), w, h, density, clock, round, pill)
                else for (i in 0 until text.lineCount) a = minOf(a, fit(box(text.getLineLeft(i), text.getLineTop(i), text.getLineRight(i), text.getLineBottom(i)), w, h, density, clock))
                faded(a, -size.height, size.height * 2, whole = true)
            } else {
                val fits = (0 until text!!.lineCount).map { i -> fit(box(text.getLineLeft(i), text.getLineTop(i), text.getLineRight(i), text.getLineBottom(i)), w, h, density, clock) }
                if (fits.all { it >= 0.99f }) drawContent()
                else fits.forEachIndexed { i, al -> faded(al, text.getLineTop(i), text.getLineBottom(i), whole = false) }
            }
        }
}

/** the app's Text: Wear Material's, whole at the round edge (edgeSafe). Every page uses this one. */
@Composable
fun Text(
    text: String, modifier: Modifier = Modifier, color: Color = Color.Unspecified, fontSize: TextUnit = TextUnit.Unspecified,
    fontWeight: FontWeight? = null, letterSpacing: TextUnit = TextUnit.Unspecified, textDecoration: TextDecoration? = null,
    textAlign: TextAlign? = null, lineHeight: TextUnit = TextUnit.Unspecified, overflow: TextOverflow = TextOverflow.Clip,
    softWrap: Boolean = true, maxLines: Int = Int.MAX_VALUE,
) = Text(AnnotatedString(text), modifier, color, fontSize, fontWeight, letterSpacing, textDecoration, textAlign, lineHeight, overflow, softWrap, maxLines)

@Composable
fun Text(
    text: AnnotatedString, modifier: Modifier = Modifier, color: Color = Color.Unspecified, fontSize: TextUnit = TextUnit.Unspecified,
    fontWeight: FontWeight? = null, letterSpacing: TextUnit = TextUnit.Unspecified, textDecoration: TextDecoration? = null,
    textAlign: TextAlign? = null, lineHeight: TextUnit = TextUnit.Unspecified, overflow: TextOverflow = TextOverflow.Clip,
    softWrap: Boolean = true, maxLines: Int = Int.MAX_VALUE,
) {
    var laid by remember { mutableStateOf<TextLayoutResult?>(null) }
    androidx.wear.compose.material3.Text(
        text, modifier.edgeSafe { laid }, color = color, fontSize = fontSize, fontWeight = fontWeight, letterSpacing = letterSpacing,
        textDecoration = textDecoration, textAlign = textAlign, lineHeight = lineHeight, overflow = overflow, softWrap = softWrap,
        maxLines = maxLines, onTextLayout = { laid = it },
    )
}
