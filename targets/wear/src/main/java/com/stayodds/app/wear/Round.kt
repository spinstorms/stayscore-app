package com.stayodds.app.wear

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.SubcomposeLayout
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.material3.LocalTextStyle
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.TimeText
import androidx.wear.compose.material3.TimeTextDefaults
import androidx.wear.compose.material3.timeTextCurvedText
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.sqrt

/**
 * The watch's full-screen pages (Oliver, 30 Dec 2026: the iPhone watch's design on Android, "just make sure that no text is
 * cut off as per the guidelines and the original rejections"). A page is a few lines and buttons, one under the other. Each
 * is measured against the round screen and the clock before it is drawn: the one big number gives way first, then the page
 * becomes a list that scrolls. Nothing is ever drawn where the edge would cut it, on any watch, text size or language.
 */
object Ink {
    val Teal = Color(0xFF0B6E73)      // flights and getting there
    val Care = Color(0xFFFFE3B8)      // take care
    val CareInk = Color(0xFF5A2E05)
    val Plain = Color(0xFF0F2B33)
    val Card = Color(0xFF26211D)
    val Paper = Color(0xFFF5F2EC)
    val Soft = Color(0xFFC4B9AD)
    val Night = Color(0xFF120C06)
}

class RoundLines {
    internal class Line(val button: String?, val gap: Dp?, val whole: Boolean, val content: @Composable () -> Unit)
    internal val all = ArrayList<Line>()

    /** words, a logo or a number: as wide as they are. `whole`: a row that must not be squeezed (its last word would be lost) */
    fun line(gap: Dp? = null, whole: Boolean = false, content: @Composable () -> Unit) { all += Line(null, gap, whole, content) }

    /** a button: as wide as the screen is where it stands, 48 dp tall (WO-V2) */
    fun button(label: String, fill: Color = Coral, ink: Color = Color.White, onClick: () -> Unit) {
        all += Line(label, null, false) { BigButton(label, Modifier.fillMaxSize(), fill, ink, onClick = onClick) }
    }
}

val BUTTON = 48.dp

@Composable
fun BigButton(label: String, modifier: Modifier = Modifier, fill: Color = Coral, ink: Color = Color.White, max: Float = 17f, onClick: () -> Unit) {
    Box(
        modifier.heightIn(min = BUTTON).clip(RoundedCornerShape(24.dp)).background(fill)
            .clickable(role = Role.Button, onClickLabel = label, onClick = onClick).padding(horizontal = 12.dp, vertical = 4.dp),
        contentAlignment = Alignment.Center,
    ) { FitText(listOf(label), max = max, min = 12f, color = ink, weight = FontWeight.Black) }
}

/** the clock at the top, in the page's own ink */
@Composable
fun Clock(ink: Color) {
    val style = TimeTextDefaults.timeTextStyle(color = ink)
    TimeText(backgroundColor = Color.Transparent) { time -> timeTextCurvedText(time, style = style) }
}

/** the top of the screen belongs to the clock (as in EdgeSafe) */
private val CLOCK_TALL = 25.dp

/**
 * `low`: the words stand at the foot of the page, over a photo. `back` fills the whole screen under them.
 */
@Composable
fun RoundPage(
    back: Color = Color.Black,
    clockInk: Color = Color.White,
    low: Boolean = false,
    gap: Dp = 3.dp,
    behind: @Composable BoxScope.() -> Unit = {},
    lines: RoundLines.(big: Float) -> Unit,
) {
    val m = rememberTextMeasurer()
    val base = LocalTextStyle.current
    Box(Modifier.fillMaxSize().background(back)) {
        behind()
        SubcomposeLayout(Modifier.fillMaxSize()) { c ->
            val w = c.maxWidth; val h = c.maxHeight
            val r = minOf(w, h) / 2f; val cx = w / 2f; val cy = h / 2f
            val clear = 4.dp.toPx(); val pill = BUTTON.roundToPx()
            /** how far from the middle something may reach between y0 and y1 */
            fun half(y0: Float, y1: Float): Float {
                val dy = maxOf(abs(y0 - cy), abs(y1 - cy)); val q = (r - clear) * (r - clear) - dy * dy
                return if (q <= 0) 0f else sqrt(q)
            }
            /** a button's ends are round, so it may be a little wider than a box */
            fun halfPill(y0: Float): Float {
                val e = pill / 2f; val dy = abs(y0 + e - cy); val room = r - clear - e
                return if (room <= dy) 0f else sqrt(room * room - dy * dy) + e
            }
            val full = Constraints(maxWidth = w, maxHeight = h, minWidth = w, minHeight = h)
            for ((n, k) in listOf(1f, 0.87f, 0.75f, 0.64f, 0.54f).withIndex()) for ((j, wide) in listOf(0.80f, 0.70f).withIndex()) {
                val all = RoundLines().apply { lines(k) }.all
                val most = (w * wide).toInt()
                val parts = all.mapIndexed { i, l -> if (l.button != null) null else subcompose("$n-$j-$i") { Box(contentAlignment = Alignment.Center) { l.content() } }.first() }
                if (all.indices.any { all[it].whole && parts[it]!!.maxIntrinsicWidth(h) > most }) continue
                val put = parts.map { it?.measure(Constraints(maxWidth = most)) }
                val tall = IntArray(all.size) { put[it]?.height ?: pill }
                val gaps = IntArray(all.size) { i -> if (i == 0) 0 else (all[i].gap ?: if (all[i].button != null) 6.dp else gap).roundToPx() }
                val total = tall.sum() + gaps.sum()
                val lowest = h - total - 8.dp.toPx(); val highest = CLOCK_TALL.toPx()
                if (lowest < highest) continue
                // a sign stands in the middle of the room under the clock; words over a photo as low as they fit whole
                val want = if (low) lowest else ((highest + h - 6.dp.toPx() - total) / 2f).coerceIn(highest, lowest)
                val step = 2.dp.toPx()
                val tries = generateSequence(0) { it + 1 }.flatMap { s -> if (s == 0) sequenceOf(want) else sequenceOf(want - s * step, want + s * step) }
                    .take(2 * ((lowest - highest) / step).toInt() + 3).filter { it in highest..lowest }
                fun widthOf(i: Int, y: Float): Float? {
                    val y1 = y + tall[i]
                    val b = all[i].button
                    if (b == null) {
                        val mine = put[i]!!.width / 2f
                        if (mine == 0f) return 0f
                        return if (mine <= half(y, y1)) mine * 2 else null
                    }
                    val room = minOf(halfPill(y) * 2, w * 0.86f)
                    val need = m.measure(b, base.merge(TextStyle(fontSize = 12.sp, fontWeight = FontWeight.Black, letterSpacing = 0.sp)), softWrap = false).size.width + 26.dp.toPx()
                    return if (room >= maxOf(need, w * 0.44f)) room else null
                }
                val at = tries.firstOrNull { y0 ->
                    var y = y0
                    all.indices.all { i -> y += gaps[i]; val ok = widthOf(i, y) != null; y += tall[i]; ok }
                } ?: continue
                val ys = FloatArray(all.size); var y = at
                for (i in all.indices) { y += gaps[i]; ys[i] = y; y += tall[i] }
                val done = all.mapIndexed { i, l ->
                    put[i] ?: subcompose("$n-$j-$i") { l.content() }.first().measure(Constraints.fixed(widthOf(i, ys[i])!!.toInt(), pill))
                }
                val clock = subcompose("clock") { ScreenScaffold(timeText = { Clock(clockInk) }) { } }.map { it.measure(full) }
                return@SubcomposeLayout layout(w, h) {
                    clock.forEach { it.place(0, 0) }
                    done.forEachIndexed { i, p -> p.place(((w - p.width) / 2f).toInt(), ys[i].toInt()) }
                }
            }
            // the largest text on the smallest watch: every line at a readable size, in a list that scrolls
            val list = subcompose("list") {
                ListScreen(background = Color.Transparent, clockInk = clockInk, top = 0.215f) {
                    RoundLines().apply { lines(0.75f) }.all.forEachIndexed { i, l -> item { if (i == 0 && l.button == null) Box(Modifier.fillMaxWidth(0.76f), contentAlignment = Alignment.Center) { l.content() } else if (l.button != null) Box(Modifier.edgeSafe(pill = true).fillMaxWidth(0.92f).height(BUTTON)) { l.content() } else l.content() } }
                }
            }.map { it.measure(full) }
            layout(w, h) { list.forEach { it.place(0, 0) } }
        }
    }
}
