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
    return t(R.string.short_d, (hours / 24).toInt())
}

/** "2d 10h" (or "2d" on the hour) */
fun daysHours(hours: Long): String {
    val d = t(R.string.short_d, (hours / 24).toInt())
    return if (hours % 24 == 0L) d else d + " " + t(R.string.short_h, (hours % 24).toInt())
}

/**
 * N79: a ticking timer only inside the last 24 hours ("5:12:03"), then "30 h" up to 3 days, then "212 days" (months past
 * a year), so each flight in a list reads differently.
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
        days > 365 -> tq(R.plurals.months, Math.round(days / 30.44).toInt())
        secs >= 7 * 86_400 -> tq(R.plurals.days, days)
        else -> daysHours(secs / 3600)
    }
}

/** "3 days", "5 hr 20 min", "12 min" */
fun countdownText(leftMs: Long): String {
    if (leftMs <= 0) return t(R.string.now)
    if (leftMs >= 7 * 86_400_000L) return tq(R.plurals.days, Math.ceil(leftMs / 86_400_000.0).toInt())
    if (leftMs >= 86_400_000L) return daysHours(leftMs / 3_600_000L)
    val h = (leftMs / 3_600_000L).toInt()
    val m = ((leftMs % 3_600_000L) / 60_000L).toInt()
    return if (h > 0) t(R.string.hr_min, h, m) else t(R.string.min_n, m)
}

/** "£7,349"; "£12k" when `short` and it's 10,000 or more */
fun money(symbol: String, v: Int, short: Boolean = false): String {
    if (short && v >= 10_000) return "$symbol${Math.round(v / 1000.0)}k"
    return symbol + NumberFormat.getIntegerInstance(Locale.UK).format(v)
}

fun grouped(v: Int): String = NumberFormat.getIntegerInstance(Locale.UK).format(v)

/** "20 to 24 Jan" (or "28 Jan to 2 Feb") from two yyyy-MM-dd dates */
fun stayDates(inIso: String, outIso: String): String? = try {
    val a = LocalDate.parse(inIso); val b = LocalDate.parse(outIso)
    val f = DateTimeFormatter.ofPattern(android.text.format.DateFormat.getBestDateTimePattern(appLocale(), "dMMM"), appLocale())
    t(R.string.date_range, a.format(f), b.format(f))
} catch (_: Throwable) { null }

fun lapsText(laps: Double): String = if (laps >= 10) "${Math.round(laps)}" else String.format(Locale.UK, "%.1f", laps)

fun whenWords(days: Int): String = if (days <= 0) t(R.string.when_today) else if (days == 1) t(R.string.when_tomorrow) else tq(R.plurals.when_in_days, days)

/** "Four Seasons Resort Koh Samui" -> "Koh Samui" (head to head, where two names share a line) */
fun shortName(name: String): String {
    var n = name
    for (p in listOf("The ", "Four Seasons Resort ", "Four Seasons ")) if (n.startsWith(p) && n.length > p.length + 3) n = n.drop(p.length)
    return n.substringBefore(",")
}

/** "Mon" for a yyyy-MM-dd day */
fun dayLetter(iso: String): String = try { LocalDate.parse(iso).format(DateTimeFormatter.ofPattern("EEE", appLocale())) } catch (_: Throwable) { "" }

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

/** The one flight colour rule (lib/flightColors.ts): green on time, amber 15+ min late, red 45+ min late or cancelled */
fun flightTint(delay: Int?, cancelled: Boolean = false): Long = when {
    cancelled || (delay ?: 0) >= 45 -> RED
    (delay ?: 0) >= 15 -> AMBER
    else -> GREEN
}

fun boardStatus(b: Board, now: Long): BoardStatus {
    if (b.cancelled) return BoardStatus(t(R.string.st_cancelled), RED, R.drawable.ic_close)
    val stage = b.stage(now)
    if (!b.isFlight) return when (stage) {
        Stage.LANDED -> BoardStatus(t(R.string.st_arrived), GREEN, R.drawable.ic_check)
        Stage.AIR -> BoardStatus(t(if (b.mode == "boat") R.string.st_at_sea else if (b.mode == "seaplane") R.string.st_in_air else R.string.st_on_way), GREEN, modeIcon(b.mode))
        Stage.BOARDING -> BoardStatus(t(if (b.mode == "train") R.string.st_leaving_soon else R.string.st_boarding), APRICOT, modeIcon(b.mode))
        Stage.BEFORE -> BoardStatus(t(R.string.st_on_time), GREEN, modeIcon(b.mode))
    }
    return when (stage) {
        Stage.LANDED -> BoardStatus(b.baggage?.let { t(R.string.st_landed_belt, it) } ?: t(R.string.st_landed), GREEN, R.drawable.ic_landing)
        // in the flight colour: amber once the landing is 15+ min late (Oliver 19 Dec, same as the Apple Watch)
        Stage.AIR -> BoardStatus(t(R.string.st_in_air), flightTint(b.delayMinutes, b.cancelled), R.drawable.ic_plane)
        Stage.BOARDING -> BoardStatus(t(R.string.st_boarding), APRICOT, R.drawable.ic_walk)
        Stage.BEFORE -> {
            val d = b.delayMinutes
            if (d != null && d >= 5) BoardStatus(t(R.string.st_delayed, if (d >= 60) t(R.string.dur_hm, d / 60, d % 60) else t(R.string.dur_m, d)), APRICOT, R.drawable.ic_clock)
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
