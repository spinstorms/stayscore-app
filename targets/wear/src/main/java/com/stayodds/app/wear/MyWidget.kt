package com.stayodds.app.wear

import android.content.Context
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.watchface.complications.data.TimeDifferenceStyle
import org.json.JSONObject
import kotlin.math.abs

// My Widget (Oliver, 31 Dec 2026): the widgets a person makes in StayOdds on the phone ("Make a widget"), on the watch too. The
// phone sends the finished cards (snapshot.customWidgets, lib/widgetMaker.ts); the first block is the big one and the next two are
// the lines under it, the same words as MyFace in targets/watch-widgets/StayOddsWatchWidgets.swift.

data class MadeTile(val label: String, val value: String, val symbol: String?, val detail: String?, val countdownMs: Long?, val airlineLogoKey: String?)
data class MadeRow(val title: String, val value: String, val pic: Pic)

/** one widget a person made (WidgetCustom in lib/widgetMaker.ts) */
data class Made(
    val id: String, val title: String, val look: String, val pic: Pic, val logoKey: String?, val hero: MadeTile?, val tiles: List<MadeTile>,
    val rows: List<MadeRow>, val rowsFirst: Boolean, val rowsAt: Int?, val deepLink: String?,
) {
    companion object {
        private fun pic(o: JSONObject) = Pic(o.str("imageKey"), o.str("photoUrl"), o.str("regionKey"))
        private fun tile(o: JSONObject) = MadeTile(o.optString("label"), o.optString("value"), o.str("symbol"), o.str("detail"), o.dbl("countdownMs")?.toLong(), o.str("airlineLogoKey"))
        fun of(o: JSONObject) = Made(
            id = o.optString("id"), title = o.str("title") ?: o.optString("name"), look = o.str("look") ?: "photo", pic = pic(o), logoKey = o.str("logoKey"),
            hero = o.optJSONObject("hero")?.let(::tile), tiles = o.optJSONArray("tiles")?.objects()?.map(::tile).orEmpty(),
            rows = o.optJSONArray("rows")?.objects()?.map { MadeRow(it.optString("title"), it.optString("value"), pic(it)) }.orEmpty(),
            rowsFirst = o.optBoolean("rowsFirst", false), rowsAt = o.optInt("rowsAt", -1).takeIf { it >= 0 }, deepLink = o.str("deepLink"),
        )
    }
}

/** What a made widget says at one moment. Each line comes with its shorter wordings, the longest first */
class MyFace(w: Made?, snap: Snapshot?, now: Long) {
    var kicker = ""; private set
    var big = ""; private set
    var lines: List<List<String>> = emptyList(); private set
    var icon = R.drawable.ic_star; private set
    var logoKey: String? = null; private set
    var pic: Pic? = null; private set
    /** the big words' own colour; only a cancelled flight has one */
    var color = INK; private set
    /** the score as a share, for a ring slot on a watch face */
    var ring: Float? = null; private set
    // the tile (Sign.kt): what it stands on, and the app's own way of saying a gate, a belt or a score
    var ground = Ground.BLACK; private set
    var score: Int? = null; private set
    var top: String? = null; private set
    var huge: String? = null; private set
    var code: String? = null; private set
    var tile: List<List<String>>? = null; private set
    /** the lines under a flight whose code already stands beside the airline's logo */
    var besideCode: List<List<String>>? = null; private set
    var empty = false; private set
    var page = "trips"; private set
    var photoOnly = false; private set
    // for a small slot on a watch face
    var short = "-"; private set
    var unit: String? = null; private set
    /** counts down by itself on a watch face, while it is less than a day and a half away */
    var timer: Long? = null; private set
    /** in the air with the plane's facts on the line: where it is going, for beside the landing time */
    var where: String? = null; private set
    /** the same facts over two rows, for a tile with large words */
    var air: Pair<List<String>, String>? = null; private set
    /** the moments the words change by themselves */
    var turns: List<Long> = emptyList(); private set
    /** names, which keep a second row before they lose a word */
    val whole = HashSet<String>()
    /** wordings that say little by themselves ("31°", "£612"), only for when nothing longer fits */
    val bareWords = HashSet<String>()
    private fun few(vararg s: String?): List<String> = s.filterNotNull().distinct().also { if (it.size > 1) bareWords += it.last() }

    init {
        if (w == null) {
            kicker = "StayOdds"
            big = t(if (snap == null) R.string.open_the_app else R.string.my_make)
            lines = listOf(listOf(t(if (snap == null) R.string.no_phone else R.string.my_make_sub)))
            icon = R.drawable.ic_phone; empty = true
        } else fill(w, snap, now)
    }

    private fun bare(s: String) = s.replace(" ", "").uppercase()
    private fun weather(x: MadeTile) = x.value.contains("°")
    private fun days(x: MadeTile, now: Long): Int? = x.countdownMs?.takeIf { it - now > 36 * 3_600_000L }
        ?.let { maxOf(1, java.time.temporal.ChronoUnit.DAYS.between(localDay(now), localDay(it)).toInt()) }
    private fun place(x: MadeTile, snap: Snapshot?) = snap?.tripWeather?.stops?.map { it.place }?.filter { it.isNotBlank() && x.label.contains(it) }?.maxByOrNull { it.length }
    /** a name, then the same name in fewer words */
    private fun names(s: String) = whole.add(s).let { listOfNotNull(s, FitWords.briefer(s), FitWords.within(s, FitWords.TITLE), FitWords.within(s, 14)).distinct() }
    private fun parts(s: String?) = s?.let { listOf(it) + it.split(" · ").take(1) }?.distinct()

    /** a block as one line under the big one */
    private fun line(x: MadeTile, snap: Snapshot?, now: Long): List<String> {
        days(x, now)?.takeIf { x.symbol != "key.fill" }?.let { return listOf(inFar(it), farWords(it)) }
        if (weather(x)) return place(x, snap).let { p -> few(p?.let { "$it ${x.value}" }, x.value, p?.let { "$it ${x.value.substringBefore(" ")}" }, x.value.substringBefore(" ")) }
        if (x.airlineLogoKey != null || x.value.contains(" · ")) return few(x.value, x.value.substringBefore(" · "))
        return few("${x.label} ${x.value}", x.value)
    }

    /** the flight the big block is about, if it is one: the block's value is then the flight's code and nothing else */
    private fun leg(h: MadeTile, snap: Snapshot?): Leg? {
        val same = snap?.legs.orEmpty().filter { it.flightCode.isNotBlank() && bare(it.flightCode) == bare(h.value) }
        val ms = h.countdownMs ?: return same.firstOrNull()
        return same.minByOrNull { minOf(abs((it.departMs ?: 0L) - ms), abs((it.arriveMs ?: 0L) - ms)) }
    }

    private fun fill(w: Made, snap: Snapshot?, now: Long) {
        // the map and the light look are the phone's: the photo and the dark one stand in for them
        pic = if (w.look == "photo" || w.look == "map") w.pic.takeIf { it.imageKey != null || it.regionKey != null } else null
        val colour = w.look == "colour"
        ground = if (pic != null) Ground.PHOTO else if (colour) Ground.TEAL else Ground.BLACK
        /** the gate or the belt is out: the app's own page for it, unless the person chose the dark look */
        fun sign(word: String, what: String, on: Ground, vararg l: List<String>) { top = word; huge = what; tile = l.toList().filter { it.isNotEmpty() && it[0].isNotBlank() }; if (w.look != "dark" || on == Ground.CARE) ground = on }
        var onTile: List<String>? = null
        var must = emptyList<List<String>>(); var extra = emptyList<List<String>>()
        // a flight that is over makes way for the rest of the widget (N367)
        val h = w.hero?.takeUnless { x -> leg(x, snap)?.let { snap?.boardFor(it) }?.stage(now) == Stage.OVER }; val row = w.rows.firstOrNull()
        // the picks under the big one, in the order they were tapped; the trip's hotels too (N349, Oliver, 31 Dec 2026)
        val picks = w.tiles.map { line(it, snap, now) }.toMutableList()
        if (h != null && !w.rowsFirst && w.rowsAt != null && row != null) picks.add(w.rowsAt.coerceIn(0, picks.size), names(row.title).map { "$it ${row.value}".trim() })
        val compare = w.deepLink?.contains("compare") == true
        val hotel = w.deepLink?.substringAfter("/hotel/", "")?.ifBlank { null }?.substringBefore("?")?.let { android.net.Uri.decode(it) }
            ?: w.deepLink?.substringAfter("://hotel/", "")?.ifBlank { null }?.substringBefore("?")?.let { android.net.Uri.decode(it) }
        page = if (compare) (if (snap?.compare != null) "compare" else "shortlist") else if (hotel != null && snap?.known(hotel) != null) "hotel:$hotel" else "trips"
        logoKey = w.logoKey
        fun score(v: String) { v.dropLast(1).toIntOrNull()?.let { ring = it / 100f; score = it }; if (colour) ground = Ground.OURS; unit = t(R.string.c_odds) }

        if (h != null && !(w.rowsFirst && row != null)) {
            icon = symbol(h.symbol)
            kicker = h.label; big = h.value
            // a hotel's name never fits a tiny slot: its number does ("6.9 mi", "94%")
            short = listOfNotNull(h.value, h.detail?.substringBefore(","), h.detail?.substringBefore(" ")).firstOrNull { v -> v.length <= FitWords.TINY && v.any { it.isDigit() } } ?: "-"
            val l = leg(h, snap); val dep = l?.departMs
            val far = days(h, now)
            val at = h.countdownMs
            val board = l?.let { snap?.boardFor(it) }
            if (l != null && dep != null && board != null) {
                page = "flights"; code = l.flightCode; logoKey = h.airlineLogoKey ?: l.airlineLogoKey; icon = modeIcon(l.mode)
                val to = l.arrivePlace ?: l.toCode ?: ""
                val name = listOfNotNull(to.ifBlank { null }?.let { t(R.string.a_to_b, l.flightCode, it) }, l.toCode?.let { t(R.string.a_to_b, l.flightCode, it) }, l.flightCode).distinct()
                val stage = board.stage(now)
                turns = board.turns(now) + (dep - 86_400_000L)
                unit = FitWords.tiny(l.toCode ?: "", t(R.string.c_flight))
                val lands = (clock24(board.arriveTime) ?: clock24(l.arriveLocal))?.substringBefore(" ")?.takeIf { it.isNotBlank() && !board.arriveUnknown }
                val due = lands?.let { few(t(R.string.due_to_land_x, it), it) }
                /** where the plane is, how high and how fast; then where it is going */
                val facts = board.plane(now)?.lines(now)?.takeIf { it.isNotEmpty() }
                if (stage == Stage.CANCELLED) { big = t(R.string.st_cancelled); kicker = l.flightCode; short = "✕"; color = RED; must = listOf(listOf(to)); ground = Ground.BLACK; top = "" }
                else if (stage == Stage.DIVERTED) { big = boardStatus(board, now).words; kicker = l.flightCode; short = board.said.divertedTo?.takeIf { it.length <= FitWords.TINY } ?: t(R.string.c_diverted); must = listOf(listOf(board.said.goes?.let { t(R.string.now_to_x, it) } ?: to)); extra = listOf(listOf(to)); ground = Ground.BLACK; top = "" }
                else if (stage == Stage.WAITING) { big = t(R.string.st_waiting).tied(); kicker = l.flightCode; short = t(R.string.c_waiting); icon = R.drawable.ic_takeoff; must = listOf(listOf(to)); extra = listOfNotNull(due) }
                else if (stage == Stage.LANDING) { big = t(R.string.st_landing_now); kicker = l.flightCode; short = t(R.string.short_now); unit = t(R.string.c_lands); icon = R.drawable.ic_landing; must = listOf(listOf(to)); extra = listOfNotNull(due) }
                else if (stage == Stage.LANDED) { big = t(if (board.isFlight) R.string.st_landed else R.string.st_arrived); kicker = l.flightCode; short = "✓"; icon = if (board.isFlight) R.drawable.ic_landing else icon; must = listOf(listOf(to)); top = ""
                    board.belt(now)?.let { b -> big = "${t(R.string.fl_belt)} $b"; if (b.length <= FitWords.TINY) { short = b; unit = t(R.string.c_belt) }; sign(t(R.string.fl_belt), b, Ground.TEAL, listOfNotNull(board.landedTime(now)?.let { t(R.string.fl_landed_x, it) }), listOf(to)) } }
                else if (stage == Stage.DUE) {
                    kicker = if (lands == null) l.flightCode else t(R.string.due_to_land); big = lands ?: t(R.string.no_news); short = lands ?: l.toCode ?: "-"; unit = t(if (lands == null) R.string.c_flight else R.string.c_due); icon = R.drawable.ic_landing
                    must = listOf(facts ?: listOf(to)); extra = listOf(listOf(if (facts != null) to else l.flightCode)); if (facts != null) { where = l.toCode; air = board.plane(now)?.two(now) }
                } else if (stage == Stage.AIR) {
                    kicker = t(if (lands == null) R.string.st_in_air else R.string.f_lands); big = lands ?: l.flightCode; short = lands ?: l.toCode ?: "-"; unit = t(if (lands == null) R.string.c_flight else R.string.c_lands)
                    must = listOf(facts ?: listOf(to)); extra = listOf(listOf(if (facts != null) to else l.flightCode)); if (facts != null) { where = l.toCode; air = board.plane(now)?.two(now) }
                } else if (!board.gate.isNullOrBlank()) {
                    big = t(R.string.gate_x, board.gate); kicker = l.flightCode; short = board.gate.take(FitWords.TINY); unit = t(R.string.c_gate)
                    must = listOf(listOfNotNull(l.departTime?.let { t(R.string.departs_x, it) }, l.departTime)); extra = listOf(listOf(to))
                    val was = board.gateWas?.takeIf { it.isNotBlank() && it != board.gate }
                    val leaves = few(l.departTime?.let { t(R.string.departs_x, it) }, l.departTime)
                    if (was != null) sign(t(R.string.fl_gate_new), board.gate, Ground.CARE, listOf(t(R.string.fl_was, was)), leaves) else sign(t(R.string.fl_gate), board.gate, Ground.TEAL, leaves, listOf(to))
                } else {
                    big = l.departTime ?: l.flightCode
                    // a time alone reads as tonight: more than a day away it says the day
                    val day = l.dateLabel?.takeIf { dep - now > 86_400_000L }
                    must = listOf(if (day != null) few("${l.flightCode} · $day", day) else name)
                    extra = listOf(listOf(to))
                    // its code already stands beside the airline's logo on the tile
                    if (day != null) onTile = listOf(day)
                    short = if (day != null) shortLeft(dep, now) ?: big else big
                }
            } else if (far != null) {
                big = farWords(far); short = shortDays(far); turns = listOf(at!! - 36 * 3_600_000L)
                unit = t(if (h.symbol == "key.fill") R.string.c_hotel else R.string.c_trip)
                if (h.symbol == "key.fill") { must = listOf(listOf(h.value)); extra = listOfNotNull(parts(h.detail)) }
                extra = extra + listOf(names(w.title))
            } else if (at != null && at > now) {
                timer = at; big = countdownText(at - now); short = shortLeft(at, now) ?: "-"; turns = listOf(at)
                unit = t(if (h.symbol == "key.fill") R.string.c_hotel else R.string.c_trip)
                extra = listOfNotNull(parts(h.detail), names(w.title))
            } else if (weather(h)) {
                big = h.value.substringBefore(" "); short = big; page = "weather"; if (colour) ground = Ground.SUN
                val where = place(h, snap)
                unit = FitWords.tiny(where ?: "", t(R.string.c_wx))
                val words = h.value.substringAfter(" ", "")
                if (words.isNotBlank()) { if (picks.size < 2) must = listOf(listOf(words)) else extra = listOf(listOf(words)) }
                extra = extra + listOfNotNull(parts(h.detail))
            } else if (h.symbol == "star.fill" && h.value.endsWith("%")) {
                score(h.value)
                must = listOf(names(if (compare) h.detail ?: w.title else w.title))
            } else if (h.symbol == "tag.fill") {
                unit = t(R.string.c_price)
                if (h.value.length > FitWords.TINY) short = h.value.dropWhile { !it.isDigit() }.take(FitWords.TINY)
                must = listOf(names(w.title)); extra = listOfNotNull(parts(h.detail))
            } else {
                if (h.symbol == "bag.fill") { unit = t(R.string.c_packed); short = Regex("\\d+").findAll(h.value).map { it.value }.take(2).joinToString("/") }
                extra = listOfNotNull(parts(h.detail), names(w.title))
                if (h.symbol == "suitcase" || h.symbol == "sparkles") {
                    // nothing to show yet: what is missing big, what to do under it
                    kicker = "StayOdds"; logoKey = null; must = listOfNotNull(h.label.takeIf { it != "StayOdds" }?.let { listOf(it) }, h.detail?.let { listOf(it) }); extra = emptyList(); short = "-"; unit = t(R.string.c_plan); empty = true
                }
            }
        } else if (row != null) {
            icon = R.drawable.ic_star; kicker = w.title
            big = row.value.ifBlank { row.title }; short = FitWords.within(big, FitWords.TINY) ?: "-"
            if (big.endsWith("%")) score(big)
            if (pic != null && row.pic.imageKey != null) pic = row.pic
            must = listOfNotNull(names(row.title).takeIf { row.value.isNotBlank() }, h?.let { line(it, snap, now) })
            extra = w.rows.drop(1).take(1).map { r -> names(r.title).map { "$it ${r.value}".trim() } }
        } else if (w.hero != null && snap?.hotelNow(now) != null) {
            // the flight it was made for is over: the hotel you are at, as on Flight board
            val s = snap.hotelNow(now)
            icon = R.drawable.ic_bed; kicker = t(R.string.your_hotel); big = s?.name ?: w.title; logoKey = s?.logoKey; short = pct(s?.stayOdds)
            if (pic != null && s != null) pic = s.pic
            if (s?.stayOdds != null) { big = pct(s.stayOdds); score(big); must = listOf(names(s.name)) }
        } else {
            photoOnly = true; big = w.title; unit = t(R.string.c_trip)
            // a tiny slot has no room for the picture: the days until the next trip
            val next = snap?.legs?.mapNotNull { it.departMs }?.filter { it > now }?.minOrNull()
            short = next?.let { shortLeft(it, now) } ?: "-"
            icon = R.drawable.ic_suitcase
        }
        val said = hashSetOf(big.lowercase(), kicker.lowercase())
        lines = (must + picks + extra).filter { l -> l.firstOrNull()?.isNotBlank() == true && said.add(l[0].lowercase()) }.take(2)
        if (onTile != null) besideCode = listOf(onTile!!) + lines.drop(1)
    }

    val said: String get() = (listOf(kicker, big) + lines.map { it.first() }).filter { it.isNotBlank() }.joinToString(", ")

    companion object {
        /** the phone's SF Symbol names, as this watch's own icons */
        fun symbol(s: String?): Int = when (s) {
            "airplane.departure", "airplane" -> R.drawable.ic_takeoff
            "car.fill" -> R.drawable.ic_car
            "tag.fill" -> R.drawable.ic_tag
            "bag.fill", "suitcase" -> R.drawable.ic_suitcase
            "key.fill" -> R.drawable.ic_bed
            "sun.horizon.fill" -> R.drawable.ic_sunrise
            "sun.max.fill" -> R.drawable.ic_wx_sun
            "cloud.sun.fill" -> R.drawable.ic_wx_partly
            "cloud.fill" -> R.drawable.ic_wx_cloud
            "cloud.fog.fill" -> R.drawable.ic_wx_fog
            "cloud.drizzle.fill", "cloud.rain.fill", "cloud.heavyrain.fill" -> R.drawable.ic_wx_rain
            "cloud.snow.fill" -> R.drawable.ic_wx_snow
            "cloud.bolt.rain.fill" -> R.drawable.ic_wx_storm
            "arrow.left.arrow.right" -> R.drawable.ic_compare
            else -> R.drawable.ic_star
        }
    }
}

/** My Widget: the newest widget made in StayOdds on the phone, its first block big with the next two under it */
class MyWidgetTileService : StayTile() {
    override fun face(ctx: Context, snap: Snapshot?, now: Long): TileFace {
        val m = MyFace(snap?.made?.firstOrNull(), snap, now)
        val fresh = if (m.timer != null) 60_000L else if (m.page == "flights") 5 * 60_000L else 30 * 60_000L
        if (m.empty) return emptyFace(m.page, m.big, m.lines.joinToString(". ") { it.first() }.ifBlank { null }, m.icon, m.said)
        return TileFace(m.page, m.said, recipes(ctx, m), m.ground, m.pic, m.icon, m.logoKey, freshMs = fresh)
    }

    private fun recipes(ctx: Context, m: MyFace): List<List<Part>> {
        // a flight wears its airline's logo and code as in the app; anything else its hotel's logo
        val mark = if (m.code != null) codeRow(ctx, m.logoKey, m.code!!, m.icon) else logoMark(ctx, m.logoKey)?.let { Beside(listOf(listOf(it))) }
        if (m.photoOnly) return listOf(recipe(mark, name(m.big, size = 24f)), recipe(name(m.big, size = 24f)), recipe(Say((2..5).map { m.big to it }, 17f)), recipe(name(m.big, true, 24f)))
        val said = (m.tile ?: m.lines).filter { m.code == null || it.firstOrNull() != m.code } // the code stands beside the logo
        fun line(i: Int, shorter: Boolean, from: List<List<String>> = said): Part? = from.getOrNull(i)?.let { l ->
            // a name is given a second and a third row before it is shortened; anything else says less instead
            val less = l.drop(1).filter { shorter || it !in m.bareWords }.map { it to 1 }
            Say(if (l[0] in m.whole) listOf(l[0] to 1, l[0] to 2, l[0] to 3) + (if (shorter) less else emptyList()) else listOf(l[0] to 1) + less + (l[0] to 2) + (l[0] to 3),
                if (m.score != null) (if (i == 0) 18f else 13f) else if (i == 0) 15f else 14f, color = if (i == 0) INK else SOFT)
        }
        val out = ArrayList<List<Part>>()
        if (m.score != null) {
            val plate = plateRow(m.score, logoMark(ctx, m.logoKey)); val top = say(m.kicker.takeIf { it != "StayOdds" && it != t(R.string.c_odds) }, 13f, 2)
            for (n in minOf(2, said.size) downTo 1) for (s in listOf(false, true)) { if (n == 2 || said.size == 1) out += recipe(top, plate, line(0, s), if (n > 1) line(1, s) else null); out += recipe(plate, line(0, s), if (n > 1) line(1, s) else null) }
            return out + listOf(recipe(plate))
        }
        val head = m.huge ?: m.big
        // a countdown ("4 hr 59 min") never breaks over two rows; a long name may
        val long = m.timer == null && head.length > 14
        fun big(s: Boolean) = Say(listOf(head to 1) + (if (m.huge != null) emptyList() else (if (long || (head.length > 9 && head.none { it.isDigit() })) (2..(if (long) 4 else 3)).map { head to it } else emptyList()) + (FitWords.within(head, FitWords.TITLE)?.takeIf { s && it != head }?.let { listOf(it to 1, it to 2) } ?: emptyList())),
            if (m.huge != null) 78f else if (long) 24f else 40f, if (head.length > 9) 15f else 20f, m.color)
        val top = say(m.top ?: m.kicker, if (m.ground == Ground.PHOTO || m.kicker.length > 14) 14f else 16f, 2)
        val under = top.takeIf { (m.top ?: m.kicker) != m.code } // the code is never said twice
        val most = minOf(2, said.size)
        // a name is said in full, with fewer lines under it, before it loses a word
        val order = if (long || said.firstOrNull()?.firstOrNull() in m.whole) (most downTo 1).map { it to false } + (most downTo 1).map { it to true } + listOf(0 to false, 0 to true)
            else (most downTo 0).flatMap { listOf(it to false, it to true) }
        // in the air: where the plane is, how high and how fast, whole, before anything beside it
        if (m.where != null) said.firstOrNull()?.firstOrNull()?.let { l -> val full = Say(said[0].filter { it.count { c -> c == '·' } == l.count { c -> c == '·' } }.map { it to 1 }, 14f, 12f); out += recipe(mark, under, big(false), full, line(1, false)); out += recipe(mark, under, big(false), full); out += recipe(top, big(false), full) }
        if (m.air != null) said.firstOrNull()?.firstOrNull()?.let { val full = Say(listOf(it to 1), 14f, 12f); out += recipe(full, top, big(false), line(1, false)); out += recipe(full, top, big(false)) }
        m.air?.let { (place, how) -> val p = Say(place.map { it to 1 }, 15f); val h = Say(listOf(how to 1), 14f); out += recipe(p, h, top, big(false), line(1, false)); out += recipe(p, h, top, big(false)) }
        m.air?.let { (place, how) -> val p = Say(place.map { it to 1 }, 15f); val h = Say(listOf(how to 1), 14f); out += recipe(mark, under, big(false), p, h); out += recipe(mark, big(false), p, h); out += recipe(top, big(false), p, h) }
        for ((n, s) in order) {
            if (long && s && out.none { it.size == 2 }) { if (said.size > 1) out += recipe(top, big(false), line(1, false)); out += recipe(top, big(false)) }
            val a = if (n > 0) line(0, s) else null; val b = if (n > 1) line(1, s) else null
            if (mark != null && n > 0) { val l = m.besideCode ?: said; out += recipe(mark, under, big(s), line(0, s, l), if (n > 1) line(1, s, l) else null) }
            out += recipe(top, big(s), a, b)
        }
        return out + listOf(recipe(big(true)))
    }
}

/** 14. My Widget on the watch face: the big block with its lines, in whichever shape the face has room for */
class MyWidgetComplicationService : StayComplication() {
    private fun my(snap: Snapshot?, now: Long) = MyFace(snap?.made?.firstOrNull(), snap, now)
    override fun page(snap: Snapshot?, now: Long) = my(snap, now).page
    override fun sample(now: Long) = spec(Samples.snapshot(now), now)
    override fun moments(snap: Snapshot?, now: Long) = my(snap, now).turns + java.time.LocalDate.now().plusDays(1).atTime(0, 1).atZone(java.time.ZoneId.systemDefault()).toInstant().toEpochMilli()
    override fun spec(snap: Snapshot?, now: Long): Spec {
        val m = my(snap, now)
        if (snap?.made.isNullOrEmpty()) return Spec(plain("-"), plain(t(R.string.c_plan)), plain(FitWords.within(t(if (snap == null) R.string.c_not_synced else R.string.my_make_sub), 30) ?: "StayOdds"),
            plain(FitWords.within(t(if (snap == null) R.string.open_the_app else R.string.my_make), FitWords.TITLE) ?: "StayOdds"), m.said, R.drawable.ic_star, ring = Ring(0f, 0f, 100f))
        val until = m.timer
        // the lines that fit whole, each in its longest wording that does
        val words = m.lines.mapNotNull { l -> l.firstOrNull { it.length <= FitWords.LINE } }
        val first = words.firstOrNull(); val both = words.joinToString(" · ").takeIf { words.size > 1 && it.length <= FitWords.LINE && !words[0].contains(words[1]) }
        val label = m.kicker.ifBlank { null }
        return Spec(
            short = if (until != null) countdown(until, style = TimeDifferenceStyle.SHORT_SINGLE_UNIT) else plain(m.short), shortTitle = m.unit?.let { plain(it) },
            long = plain(both ?: first ?: FitWords.within(label ?: m.big, FitWords.LINE) ?: "StayOdds"),
            longTitle = if (until != null) countdown(until, FitWords.facts(listOf(label), FitWords.TITLE, "^1").let { s -> if (s.contains(" · ")) s.replace(" · ^1", " ^1") else s })
                else plain(FitWords.facts(listOf(FitWords.within(m.big, FitWords.TITLE) ?: m.short, label, m.where), FitWords.TITLE)),
            description = m.said, icon = m.icon, pic = m.pic,
            ring = m.ring?.let { Ring(it * 100f, 0f, 100f) }, ringText = null,
        )
    }
}
