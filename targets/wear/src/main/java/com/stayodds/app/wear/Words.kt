package com.stayodds.app.wear

import android.content.Context
import java.text.NumberFormat
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

/** Words and numbers shared by the app, complications and tiles, in the watch's language (res/values-*). */

/** the app's context, set by WearApp, so tiles, complications and screens read words from the same resources */
object Tx {
    @Volatile var ctx: Context? = null
    @Volatile private var cached: Pair<String, Context>? = null

    /**
     * The app context in the language StayOdds is set to. A language chosen for this app alone (Android 13+ per-app
     * language) is not always applied to the Application's resources, so tiles and complications would stay in the
     * system language; build a context for it instead.
     */
    fun words(): Context {
        val base = ctx!!
        if (android.os.Build.VERSION.SDK_INT < 33) return base
        val chosen = try { base.getSystemService(android.app.LocaleManager::class.java)?.applicationLocales } catch (_: Throwable) { null }
        if (chosen == null || chosen.isEmpty) return base
        val tag = chosen.toLanguageTags()
        cached?.let { if (it.first == tag) return it.second }
        val conf = android.content.res.Configuration(base.resources.configuration).apply { setLocales(chosen) }
        val c = base.createConfigurationContext(conf)
        cached = tag to c
        return c
    }
}

fun t(id: Int, vararg a: Any): String = Tx.words().getString(id, *a)

/** the language StayOdds shows, for dates and day names */
fun appLocale(): Locale = try { Tx.words().resources.configuration.locales[0] } catch (_: Throwable) { Locale.getDefault() }
fun tq(id: Int, n: Int): String = Tx.words().resources.getQuantityString(id, n, n)

/** "97%", or "-" with no score */
fun pct(v: Int?): String = v?.let { "$it%" } ?: "-"

/** "now", "45m", "5h", "2d 10h", "9d" (the Apple complications' countdown) */
fun shortLeft(atMs: Long?, now: Long): String? {
    atMs ?: return null
    val secs = (atMs - now) / 1000
    if (secs <= 0) return t(R.string.short_now)
    val hours = secs / 3600
    if (hours < 1) return t(R.string.short_m, maxOf(1, secs / 60).toInt())
    if (hours < 24) return t(R.string.short_h, hours.toInt())
    // days and hours up to a week ("2d 10h"), never "58h" (Oliver 20 Dec), as the phone's Flights page
    if (hours < 168) return daysHours(hours)
    return shortDays(maxOf(1, ChronoUnit.DAYS.between(localDay(now), localDay(atMs)).toInt()))
}

/** "2d 10h" (or "2d" on the hour) */
fun daysHours(hours: Long): String {
    val d = t(R.string.short_d, (hours / 24).toInt())
    return if (hours % 24 == 0L) d else d + " " + t(R.string.short_h, (hours % 24).toInt())
}

/**
 * N79: a ticking timer only inside the last 24 hours ("5:12:03"), then "30 h" up to 3 days, then "45 days", then
 * "6 months", so each flight in a list reads differently.
 */
fun watchCountdown(atMs: Long, now: Long): String {
    val secs = (atMs - now) / 1000
    if (secs < 86_400) {
        val s = maxOf(0, secs)
        val h = s / 3600; val m = (s % 3600) / 60; val sec = s % 60
        return if (h > 0) String.format(Locale.UK, "%d:%02d:%02d", h, m, sec) else String.format(Locale.UK, "%d:%02d", m, sec)
    }
    val days = maxOf(1, ChronoUnit.DAYS.between(localDay(now), localDay(atMs)).toInt())
    return when {
        secs >= 7 * 86_400 -> farWords(days)
        else -> daysHours(secs / 3600)
    }
}

/**
 * lib/countdown.ts farOff: days up to two calendar months, then whole months, then years (Oliver, 27 Dec 2026: "don't show
 * 194 days. Show it as 2 months or 3 months or 1 year"). Never rounded up.
 */
private fun farPlural(days: Int, d: Int, m: Int, y: Int): String {
    val now = java.time.LocalDate.now()
    val months = ChronoUnit.MONTHS.between(now, now.plusDays(days.toLong())).toInt()
    return when {
        months < 2 -> tq(d, days)
        months == 12 || months >= 24 -> tq(y, months / 12)
        else -> tq(m, months)
    }
}
/** "45 days", "6 months", "1 year" */
fun farWords(days: Int): String = farPlural(days, R.plurals.days, R.plurals.months, R.plurals.years)
/** "In 45 days", "In 6 months", "In 1 year" */
fun inFar(days: Int): String = farPlural(days, R.plurals.in_days, R.plurals.in_months, R.plurals.in_years)
/** "45d", "6mo", "1y" */
fun shortDays(days: Int): String = farPlural(days, R.plurals.short_days, R.plurals.short_months, R.plurals.short_years)
/** far enough away to be counted in months */
fun isFar(atMs: Long, now: Long): Boolean = java.time.LocalDate.now().let { ChronoUnit.MONTHS.between(it, it.plusDays(ChronoUnit.DAYS.between(localDay(now), localDay(atMs)))) >= 2 }

/** "3 days", "5 hr 20 min", "12 min" */
fun countdownText(leftMs: Long): String {
    if (leftMs <= 0) return t(R.string.now)
    if (leftMs >= 7 * 86_400_000L) {
        // calendar days, as on the phone
        val now = System.currentTimeMillis()
        return farWords(maxOf(1, ChronoUnit.DAYS.between(localDay(now), localDay(now + leftMs)).toInt()))
    }
    if (leftMs >= 86_400_000L) return daysHours(leftMs / 3_600_000L)
    val h = (leftMs / 3_600_000L).toInt()
    val m = ((leftMs % 3_600_000L) / 60_000L).toInt()
    return if (h > 0) t(R.string.hr_min, h, m) else t(R.string.min_n, maxOf(1, m)) // never "0 min"
}

/** "£7,349"; "£12k" when `short` and it's 10,000 or more */
fun money(symbol: String, v: Int, short: Boolean = false): String {
    if (short) {
        // a complication's short text holds 7 characters: "£1,250", "HK$12k", and with a long currency sign the number alone
        val n = if (v >= 10_000) "${Math.round(v / 1000.0)}k" else NumberFormat.getIntegerInstance(Locale.UK).format(v)
        val plain = if (v >= 10_000) n else v.toString()
        return listOf(symbol + n, symbol + plain, n, plain).first { it.length <= 7 || it === plain }
    }
    return symbol + NumberFormat.getIntegerInstance(Locale.UK).format(v)
}

private val TWELVE = Regex("""^\s*(\d{1,2})[:.](\d{2})\s*([AaPp])\.?\s*[Mm]?\.?\s*$""")
fun clock24(s: String?): String? {
    val m = TWELVE.find(s ?: return null) ?: return s
    val h = m.groupValues[1].toInt() % 12 + if (m.groupValues[3].lowercase() == "p") 12 else 0
    return String.format(Locale.UK, "%02d:%s", h, m.groupValues[2])
}

fun grouped(v: Int): String = NumberFormat.getIntegerInstance(Locale.UK).format(v)

/** "20 to 24 Jan" (or "28 Jan to 2 Feb") from two yyyy-MM-dd dates */
fun stayDates(inIso: String, outIso: String): String? = try {
    val a = LocalDate.parse(inIso); val b = LocalDate.parse(outIso)
    val f = DateTimeFormatter.ofPattern(android.text.format.DateFormat.getBestDateTimePattern(appLocale(), "dMMM"), appLocale())
    t(R.string.date_range, a.format(f), b.format(f))
} catch (_: Throwable) { null }

fun lapsText(laps: Double): String = if (laps >= 10) "${Math.round(laps)}" else String.format(Locale.UK, "%.1f", laps)

fun whenWords(days: Int): String = if (days <= 0) t(R.string.when_today) else if (days == 1) t(R.string.when_tomorrow) else farPlural(days, R.plurals.when_in_days, R.plurals.when_in_months, R.plurals.when_in_years)

/** "Four Seasons Resort Koh Samui" -> "Koh Samui" (head to head, where two names share a line) */
fun shortName(name: String): String {
    var n = name
    for (p in listOf("The ", "Four Seasons Resort ", "Four Seasons ")) if (n.startsWith(p) && n.length > p.length + 3) n = n.drop(p.length)
    return n.substringBefore(",")
}

/** "Mon" for a yyyy-MM-dd day */
// Arabic and Farsi have no short day names ("الأربعاء" broke over three lines in a weather column): their one-letter ones
fun dayLetter(iso: String): String = try { LocalDate.parse(iso).format(DateTimeFormatter.ofPattern(if (appLocale().language in setOf("ar", "fa")) "EEEEE" else "EEE", appLocale())) } catch (_: Throwable) { "" }

/** Weather words and icon for a WMO code (the app's weather page, WxLook) */
object Wx {
    fun words(code: Int): String = when {
        code >= 95 -> t(R.string.wx_storms)
        code == 85 || code == 86 || code in 71..77 -> t(R.string.wx_snow)
        code == 65 || code == 82 -> t(R.string.wx_heavy_rain)
        code in 80..81 -> t(R.string.wx_showers)
        code in 61..67 -> t(R.string.wx_rain)
        code in 51..57 -> t(R.string.wx_drizzle)
        code == 45 || code == 48 -> t(R.string.wx_fog)
        code == 3 -> t(R.string.wx_cloudy)
        code == 2 -> t(R.string.wx_partly_cloudy)
        code == 1 -> t(R.string.wx_mostly_sunny)
        else -> t(R.string.wx_sunny)
    }

    fun icon(code: Int?): Int = when {
        code == null -> R.drawable.ic_wx_partly
        code >= 95 -> R.drawable.ic_wx_storm
        code == 85 || code == 86 || code in 71..77 -> R.drawable.ic_wx_snow
        code in 51..67 || code in 80..82 -> R.drawable.ic_wx_rain
        code == 45 || code == 48 -> R.drawable.ic_wx_fog
        code == 3 -> R.drawable.ic_wx_cloud
        code == 2 -> R.drawable.ic_wx_partly
        else -> R.drawable.ic_wx_sun
    }
}

/** The board's status in words, colour and icon (BoardStatus) */
data class BoardStatus(val words: String, val color: Long, val icon: Int)

const val GREEN = 0xFF34C76FL
const val RED = 0xFFFF453AL
const val APRICOT = 0xFFFF8C5AL
const val CORAL = 0xFFE8501AL
const val AMBER = 0xFFFFA31AL
const val PLAIN = 0xFFF5F2ECL
/** behind the white plane, where PLAIN would hide it */
const val PLAIN_BADGE = 0xFF6B5C4FL

/** The one flight colour rule (lib/flightColors.ts): green on time, amber 15+ min late, red 45+ min late or cancelled */
fun flightTint(delay: Int?, cancelled: Boolean = false): Long = when {
    cancelled || (delay ?: 0) >= 45 -> RED
    (delay ?: 0) >= 15 -> AMBER
    else -> GREEN
}

/** in the air, or should be: the rule above, and plain while nobody has heard it (N254, N367) */
fun airTint(b: Board, now: Long): Long = if (b.stage(now) == Stage.DUE && (!b.liveKnown || b.arriveUnknown) && (b.delayMinutes ?: 0) < 15) PLAIN else flightTint(b.delayMinutes, b.cancelled)

/** "Due to land 20:40", true whoever has or has not been heard; with no landing time known, "No news yet", as on the Apple Watch */
fun dueWords(b: Board): String = clock24(b.arriveTime)?.substringBefore(" ")?.ifBlank { null }?.takeIf { !b.arriveUnknown }?.let { t(R.string.due_to_land_x, it) } ?: t(R.string.no_news)

/** the last two words stay together, so a short one is never left alone on a row ("Waiting to / take off") */
fun String.tied(): String = lastIndexOf(' ').let { if (it < 0 || count { c -> c == ' ' } < 2) this else replaceRange(it, it + 1, "\u00A0") }

/** "1 hour, 8 minutes" in the watch's own language, for where it fits; null from a day on (Oliver, 1 Jan 2027: time left in words) */
fun gapWords(ms: Long): String? {
    val m = maxOf(1L, (ms + 59_999) / 60_000).toInt()
    if (m >= 1440) return null
    val l = ArrayList<android.icu.util.Measure>()
    if (m >= 60) l += android.icu.util.Measure(m / 60, android.icu.util.MeasureUnit.HOUR)
    if (m % 60 > 0) l += android.icu.util.Measure(m % 60, android.icu.util.MeasureUnit.MINUTE)
    return android.icu.text.MeasureFormat.getInstance(java.util.Locale.getDefault(), android.icu.text.MeasureFormat.FormatWidth.WIDE).formatMeasures(*l.toTypedArray())
}

fun boardStatus(b: Board, now: Long): BoardStatus {
    if (b.cancelled) return BoardStatus(t(R.string.st_cancelled), RED, R.drawable.ic_close)
    val stage = b.stage(now)
    if (stage == Stage.DIVERTED) return BoardStatus(t(R.string.st_diverted), AMBER, modeIcon(b.mode))
    if (!b.isFlight) return when (stage) {
        Stage.LANDED, Stage.OVER -> BoardStatus(t(R.string.st_arrived), GREEN, R.drawable.ic_check)
        Stage.AIR -> BoardStatus(t(if (b.mode == "boat") R.string.st_at_sea else if (b.mode == "seaplane") R.string.st_in_air else R.string.st_on_way), GREEN, modeIcon(b.mode))
        Stage.BOARDING -> BoardStatus(t(if (b.mode == "train") R.string.st_leaving_soon else R.string.st_boarding), APRICOT, modeIcon(b.mode))
        else -> BoardStatus(t(R.string.st_on_time), GREEN, modeIcon(b.mode))
    }
    return when (stage) {
        Stage.LANDED, Stage.OVER -> BoardStatus(b.belt(now)?.let { t(R.string.st_landed_belt, it) } ?: t(R.string.st_landed), GREEN, R.drawable.ic_landing)
        Stage.WAITING -> BoardStatus(t(R.string.st_waiting), flightTint(b.delayMinutes), R.drawable.ic_takeoff)
        Stage.LANDING -> BoardStatus(t(R.string.st_landing_now), flightTint(b.delayMinutes), R.drawable.ic_landing)
        Stage.DUE -> BoardStatus(dueWords(b), airTint(b, now), R.drawable.ic_plane)
        // in the flight colour: amber once the landing is 15+ min late (Oliver 19 Dec, same as the Apple Watch)
        Stage.AIR -> BoardStatus(t(R.string.st_in_air), flightTint(b.delayMinutes, b.cancelled), R.drawable.ic_plane)
        Stage.BOARDING -> BoardStatus(t(R.string.st_boarding), APRICOT, R.drawable.ic_walk)
        else -> {
            val d = b.delayMinutes
            if (d != null && d >= 5) BoardStatus(t(R.string.st_delayed, if (d >= 60) t(R.string.dur_hm, d / 60, d % 60) else t(R.string.min_n, d)), flightTint(d), R.drawable.ic_clock)
            // only the timetable so far: no guess, no flight colour (N254)
            else if (!b.liveKnown) BoardStatus(t(R.string.st_scheduled), PLAIN, R.drawable.ic_takeoff)
            else BoardStatus(t(R.string.st_on_time), GREEN, R.drawable.ic_takeoff)
        }
    }
}

fun modeIcon(mode: String?): Int = when (mode) {
    "boat" -> R.drawable.ic_boat
    "train" -> R.drawable.ic_train
    "transfer" -> R.drawable.ic_car
    else -> R.drawable.ic_plane
}

/** "Please take me to" in the local language, for when the phone couldn't translate it (TaxiWords) */
object TaxiWords {
    fun lang(country: String): String? = when (country.trim().lowercase(Locale.ROOT)) {
        "thailand" -> "th"
        "japan" -> "ja"
        "china", "hong kong", "taiwan", "macau" -> "zh"
        "south korea", "korea" -> "ko"
        "united arab emirates", "uae", "qatar", "oman", "saudi arabia", "egypt", "morocco", "jordan", "bahrain", "kuwait" -> "ar"
        "greece" -> "el"
        "russia" -> "ru"
        "vietnam" -> "vi"
        "israel" -> "he"
        "türkiye", "turkey" -> "tr"
        "indonesia" -> "id"
        "malaysia" -> "ms"
        "india" -> "hi"
        "cambodia" -> "km"
        "laos" -> "lo"
        else -> null
    }

    fun head(lang: String?, country: String): String? {
        val traditional = country.trim().lowercase(Locale.ROOT) in setOf("hong kong", "taiwan", "macau")
        return when (lang) {
            "th" -> "กรุณาไปส่งที่"
            "ja" -> "ここまでお願いします"
            "zh" -> if (traditional) "請帶我去" else "请带我去"
            "ko" -> "여기로 가 주세요"
            "ar" -> "من فضلك خذني إلى"
            "el" -> "Παρακαλώ, πηγαίνετέ με εδώ"
            "ru" -> "Отвезите меня, пожалуйста, сюда"
            "vi" -> "Vui lòng đưa tôi đến"
            "he" -> "בבקשה, קח אותי לכאן"
            "tr" -> "Lütfen beni buraya götürün"
            "id" -> "Tolong antar saya ke"
            "ms" -> "Tolong bawa saya ke"
            "hi" -> "कृपया मुझे यहाँ ले चलिए"
            "km" -> "សូមជូនខ្ញុំទៅ"
            "lo" -> "ກະລຸນາພາຂ້ອຍໄປ"
            else -> null
        }
    }

    fun rtl(lang: String?) = lang in setOf("ar", "he", "fa", "ur", "dv")
}

/**
 * N221 (Oliver 24 Dec: nothing cut off, nothing with "…" in it; "make names shorter on small widgets and complications"):
 * a watch face cuts a line that is too long for its slot and never tells the app, so every line is made to fit first.
 * The same rules as the Apple Watch (FitWords): the chain in one word and the area, then fewer words, always whole ones.
 */
object FitWords {
    /** the two lines of a rectangular slot, and a small round slot's label */
    const val TITLE = 23
    const val LINE = 27
    const val TINY = 7
    private val brief = listOf(
        "Mandarin Oriental" to "Mandarin", "InterContinental" to "InterCon", "Waldorf Astoria" to "Waldorf", "Iberostar Selection" to "Iberostar",
        "The Ritz-Carlton" to "Ritz-Carlton", "The St. Regis" to "St. Regis", "The Luxury Collection" to "Luxury Collection",
        "Steigenberger Icon" to "Steigenberger", "Sofitel Legend" to "Sofitel", "Radisson Collection" to "Radisson", "Radisson Blu" to "Radisson",
        "DoubleTree by Hilton" to "DoubleTree", "Hyatt Regency" to "Hyatt", "Hyatt Centric" to "Hyatt", "JW Marriott" to "JW",
    )
    private val plainWords = setOf("resort", "hotel", "hôtel", "resorts", "hotels", "clifftop", "beach", "spa", "residences", "suites", "villas", "lodge", "boutique")
    private val joiners = setOf("and", "&", "at", "in", "of", "the", "to", "by", "or", "for", "with", "de", "la", "le", "a", "·", "-", "–", "+", "is", "from", "on", "vs",
        "los", "las", "san", "santa", "saint", "st.", "koh", "phu", "ras", "abu", "hong", "kuala", "buenos", "cape", "port", "golden", "punta", "costa", "new", "el", "icon",
        "del", "des", "du", "di", "da", "der", "von", "y", "e")
    private val kinds = setOf("the", "château", "chateau", "hotel", "hôtel", "villa", "villas", "casa", "palazzo", "castello", "schloss", "resort", "grand", "park", "royal", "new", "our", "my") + joiners

    fun briefer(text: String): String {
        var s = text
        for ((long, short) in brief) s = s.replace(long, short, ignoreCase = true)
        val w = s.split(" ").filter { it.isNotEmpty() }.toMutableList()
        if (w.size > 2 && w[0] == "The") w.removeAt(0)
        while (w.size > 2 && (w.last().lowercase() in plainWords || w.last() == "&")) w.removeAt(w.size - 1)
        return w.joinToString(" ").ifEmpty { text }
    }

    /** the name in at most `n` letters, in whole words; null when not even its first word fits */
    fun within(text: String, n: Int): String? {
        if (text.length <= n) return text
        val b = briefer(text)
        if (b.length <= n) return b
        val at = b.indexOf(' ')
        if (at > 0 && b.substring(0, at).lowercase() in kinds && b.length - at - 1 <= n) return b.substring(at + 1)
        val w = b.split(" ").toMutableList()
        while (w.size > 1) {
            w.removeAt(w.size - 1)
            while (w.size > 1 && (w.last().lowercase() in joiners || w.last().toIntOrNull() != null)) w.removeAt(w.size - 1)
            val s = w.joinToString(" ").trimEnd(' ', ',', '·', '-', '&')
            if (s.length in 2..n && !(w.size == 1 && s.lowercase() in kinds)) return s
        }
        if (at > 0 && (b.substring(0, at).lowercase() in kinds)) return within(b.substring(at + 1), n)
        return null
    }

    /** a name and what must stay beside it: "Mandarin Pudong · 92%", or the second part alone */
    fun named(name: String, tail: String?, n: Int): String {
        if (tail.isNullOrBlank()) return within(name, n) ?: name
        val s = within(name, n - tail.length - 3) ?: return tail
        return "$s · $tail"
    }

    /** as many of these facts as fit, the first ones first; "^1" stands for a time left of up to 7 letters */
    fun facts(list: List<String?>, n: Int, last: String? = null): String {
        fun len(s: String) = s.replace("^1", "23h 59m").length
        val all = list.filterNot { it.isNullOrBlank() }.map { it!! }
        for (k in all.size downTo 0) {
            val s = (all.take(k) + listOfNotNull(last)).joinToString(" · ")
            if (s.isNotEmpty() && len(s) <= n) return s
        }
        return last ?: all.firstOrNull()?.let { within(it, n) ?: it } ?: ""
    }

    /** a word for a small round slot, whole or not at all */
    fun tiny(text: String, instead: String): String = text.split(" ", ",").firstOrNull { it.isNotBlank() }?.takeIf { it.length <= TINY && it.lowercase() !in kinds } ?: instead

    /** "TG 917" as it is, "SQ12345" without its space, else the other word */
    fun code(text: String, instead: String): String = text.takeIf { it.length in 1..TINY } ?: text.replace(" ", "").takeIf { it.length in 1..TINY } ?: instead
}

/** "T4" or "T4 North", but "Satellite" on its own */
fun terminalShort(x: String): String = if (x.firstOrNull()?.isDigit() == true || x.length <= 2) "T$x" else x
