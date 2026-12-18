package com.stayodds.app.wear

import java.text.NumberFormat
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

/** Words and numbers shared by the app, complications and tiles (British English, as the Apple Watch). */

/** "97%", or "-" with no score */
fun pct(v: Int?): String = v?.let { "$it%" } ?: "-"

/** "now", "45m", "5h", "3d" (the Apple complications' countdown) */
fun shortLeft(atMs: Long?, now: Long): String? {
    atMs ?: return null
    val secs = (atMs - now) / 1000
    if (secs <= 0) return "now"
    val hours = secs / 3600
    if (hours < 1) return "${maxOf(1, secs / 60)}m"
    if (hours < 48) return "${hours}h"
    return "${hours / 24}d"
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
        days > 365 -> "${Math.round(days / 30.44)} months"
        secs >= 72 * 3600 -> "$days days"
        else -> "${secs / 3600} h"
    }
}

/** "3 days", "5 hr 20 min", "12 min" */
fun countdownText(leftMs: Long): String {
    if (leftMs <= 0) return "Now"
    if (leftMs > 36 * 3_600_000L) return "${Math.ceil(leftMs / 86_400_000.0).toInt()} days"
    val h = leftMs / 3_600_000L
    val m = (leftMs % 3_600_000L) / 60_000L
    return if (h > 0) "$h hr $m min" else "$m min"
}

fun plural(n: Int, one: String, many: String = one + "s") = "$n ${if (n == 1) one else many}"

/** "£7,349"; "£12k" when `short` and it's 10,000 or more */
fun money(symbol: String, v: Int, short: Boolean = false): String {
    if (short && v >= 10_000) return "$symbol${Math.round(v / 1000.0)}k"
    return symbol + NumberFormat.getIntegerInstance(Locale.UK).format(v)
}

fun grouped(v: Int): String = NumberFormat.getIntegerInstance(Locale.UK).format(v)

/** "20 to 24 Jan" (or "28 Jan to 2 Feb") from two yyyy-MM-dd dates */
fun stayDates(inIso: String, outIso: String): String? = try {
    val a = LocalDate.parse(inIso); val b = LocalDate.parse(outIso)
    val f = DateTimeFormatter.ofPattern("d MMM", Locale.UK)
    if (a.month == b.month) "${a.dayOfMonth} to ${b.format(f)}" else "${a.format(f)} to ${b.format(f)}"
} catch (_: Throwable) { null }

fun lapsText(laps: Double): String = if (laps >= 10) "${Math.round(laps)}" else String.format(Locale.UK, "%.1f", laps)

fun whenWords(days: Int): String = if (days <= 0) "today" else if (days == 1) "tomorrow" else "in $days days"

/** "Four Seasons Resort Koh Samui" -> "Koh Samui" (head to head, where two names share a line) */
fun shortName(name: String): String {
    var n = name
    for (p in listOf("The ", "Four Seasons Resort ", "Four Seasons ")) if (n.startsWith(p) && n.length > p.length + 3) n = n.drop(p.length)
    return n.substringBefore(",")
}

/** "Mon" for a yyyy-MM-dd day */
fun dayLetter(iso: String): String = try { LocalDate.parse(iso).format(DateTimeFormatter.ofPattern("EEE", Locale.UK)) } catch (_: Throwable) { "" }

/** Weather words and icon for a WMO code (the app's weather page, WxLook) */
object Wx {
    fun words(code: Int): String = when {
        code >= 95 -> "Storms"
        code == 85 || code == 86 || code in 71..77 -> "Snow"
        code == 65 || code == 82 -> "Heavy rain"
        code in 80..81 -> "Showers"
        code in 61..67 -> "Rain"
        code in 51..57 -> "Drizzle"
        code == 45 || code == 48 -> "Fog"
        code == 3 -> "Cloudy"
        code == 2 -> "Partly cloudy"
        code == 1 -> "Mostly sunny"
        else -> "Sunny"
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

fun boardStatus(b: Board, now: Long): BoardStatus {
    if (b.cancelled) return BoardStatus("Cancelled", RED, R.drawable.ic_close)
    val stage = b.stage(now)
    if (!b.isFlight) return when (stage) {
        Stage.LANDED -> BoardStatus("Arrived", GREEN, R.drawable.ic_check)
        Stage.AIR -> BoardStatus(if (b.mode == "boat") "At sea" else if (b.mode == "seaplane") "In the air" else "On the way", GREEN, modeIcon(b.mode))
        Stage.BOARDING -> BoardStatus(if (b.mode == "train") "Leaving soon" else "Boarding", APRICOT, modeIcon(b.mode))
        Stage.BEFORE -> BoardStatus("On time", GREEN, modeIcon(b.mode))
    }
    return when (stage) {
        Stage.LANDED -> BoardStatus(b.baggage?.let { "Landed · Belt $it" } ?: "Landed", GREEN, R.drawable.ic_landing)
        Stage.AIR -> BoardStatus("In the air", GREEN, R.drawable.ic_plane)
        Stage.BOARDING -> BoardStatus("Boarding", APRICOT, R.drawable.ic_walk)
        Stage.BEFORE -> {
            val d = b.delayMinutes
            if (d != null && d >= 5) BoardStatus("Delayed ${if (d >= 60) "${d / 60}h ${d % 60}m" else "${d}m"}", APRICOT, R.drawable.ic_clock)
            else BoardStatus("On time", GREEN, R.drawable.ic_takeoff)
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
