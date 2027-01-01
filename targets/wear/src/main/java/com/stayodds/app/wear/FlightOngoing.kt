package com.stayodds.app.wear

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.wear.ongoing.OngoingActivity
import androidx.wear.ongoing.Status
import androidx.wear.phone.interactions.notifications.BridgingConfig
import androidx.wear.phone.interactions.notifications.BridgingManager

/**
 * The flight (the phone's demo flight too) as a Wear OS Ongoing Activity, from 3 h before take-off until 1 h after
 * landing (Snapshot.ongoing), and the watch's own flight timer while it runs.
 * Google's Wear quality rules (1.4.9 rejected 21 Dec, "Missing ongoing activity"): while something is ongoing, the
 * watch face shows the app's ongoing icon, recent apps shows the app's chip, and a tile in the carousel points at it.
 * The phone's live flight notification carries the bridge tag [BRIDGE_TAG]; with this app on the watch it isn't
 * mirrored (this activity replaces it), and without the app the watch still gets the phone's notification.
 */
object FlightOngoing {
    const val BRIDGE_TAG = "stayodds_flight"
    private const val CHANNEL = "stayodds_flight_ongoing"
    private const val ID = 4201
    private const val TIMER_ID = 4202

    fun excludePhoneCopy(ctx: Context) {
        try {
            BridgingManager.fromContext(ctx).setConfig(BridgingConfig.Builder(ctx, true).addExcludedTag(BRIDGE_TAG).build())
        } catch (_: Throwable) {}
    }

    fun update(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
        val now = System.currentTimeMillis()
        val snap = SnapshotStore.load(ctx)
        schedule(ctx, snap, now)
        val allowed = Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
        val b = snap?.ongoing(now)
        if (b == null || !allowed) {
            nm.cancel(ID)
            // no flight: the flight timer, while it runs, is what's ongoing
            if (allowed) timer(ctx, nm) else nm.cancel(TIMER_ID)
            return
        }
        nm.cancel(TIMER_ID) // one at a time: the flight comes first
        nm.createNotificationChannel(NotificationChannel(CHANNEL, t(R.string.flight_board), NotificationManager.IMPORTANCE_DEFAULT))
        val st = boardStatus(b, now)
        // the clock, not "in 2 minutes": this text stands still until the watch next wakes, 5 to 15 minutes, and would be wrong by then
        fun at(s: String?, words: Int) = clock24(s)?.substringBefore(" ")?.ifBlank { null }?.let { t(words, it) } ?: ""
        val line = when (b.stage(now)) {
            Stage.BEFORE, Stage.BOARDING -> at(b.departTime, R.string.departs_x)
            Stage.AIR -> if (b.arriveUnknown) "" else at(b.arriveTime, if (b.isFlight) R.string.lands_x else R.string.arrives_x)
            Stage.WAITING, Stage.LANDING -> if (b.arriveUnknown) "" else dueWords(b)
            Stage.DIVERTED -> listOfNotNull(b.said.goes?.let { t(R.string.now_to_x, it) }, t(R.string.check_airline)).joinToString(" · ")
            Stage.LANDED -> b.hotelName?.let { t(R.string.next_x, it) } ?: ""
            else -> ""
        }
        // where the plane is, how high and how fast, as in the flight box on the face (Oliver, 1 Jan 2027); an old place with its time
        val place = if (b.stage(now) == Stage.AIR) b.plane(now)?.lines(now)?.firstOrNull().orEmpty() else ""
        val title = "${b.flightCode} · ${b.fromCode} → ${b.toCode}"
        // never the plain plane: on a watch face that is the sign for aeroplane mode (Oliver, 24 Dec). A flight shows
        // a plane taking off over its runway line, the same icon for the whole activity
        val icon = if (modeIcon(b.mode) != R.drawable.ic_plane) modeIcon(b.mode) else R.drawable.ic_takeoff
        val open = PendingIntent.getActivity(ctx, ID, MainActivity.intent(ctx, "flights"), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val builder = NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(icon)
            .setContentTitle(title)
            .setContentText(listOf(st.words, line, place).filter { it.isNotBlank() }.joinToString(" · "))
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setContentIntent(open)
            .setTimeoutAfter((b.facts.ends - now).coerceAtLeast(60_000L)) // gone by itself, even when nothing wakes us
        val status = Status.Builder().addTemplate("#t# · #s#")
            .addPart("t", Status.TextPart(b.flightCode))
            .addPart("s", Status.TextPart(st.words))
            .build()
        OngoingActivity.Builder(ctx, ID, builder)
            .setStaticIcon(icon)
            .setTouchIntent(open)
            .setStatus(status)
            .setTitle(title)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .build()
            .apply(ctx)
        nm.notify(ID, builder.build())
    }

    private fun timer(ctx: Context, nm: NotificationManager) {
        val start = FlightTimer.startedAt(ctx)
        if (start <= 0L) { nm.cancel(TIMER_ID); return }
        nm.createNotificationChannel(NotificationChannel(CHANNEL, t(R.string.flight_board), NotificationManager.IMPORTANCE_DEFAULT))
        val title = t(R.string.flight_timer)
        val open = PendingIntent.getActivity(ctx, TIMER_ID, MainActivity.intent(ctx, "flights"), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val builder = NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(R.drawable.ic_takeoff).setContentTitle(title)
            .setWhen(start).setShowWhen(true).setUsesChronometer(true)
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setOngoing(true).setOnlyAlertOnce(true).setSilent(true).setContentIntent(open)
        val zero = android.os.SystemClock.elapsedRealtime() - (System.currentTimeMillis() - start)
        OngoingActivity.Builder(ctx, TIMER_ID, builder)
            .setStaticIcon(R.drawable.ic_takeoff).setTouchIntent(open).setTitle(title)
            .setStatus(Status.Builder().addPart("t", Status.StopwatchPart(zero)).build())
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .build().apply(ctx)
        nm.notify(TIMER_ID, builder.build())
    }

    /** wake at the next moment a flight says something else (3 h before, boarding, leaving, landing, over: Snapshot.flightTurns), and
     *  every 15 min while travelling, 5 in the last half hour, so it is right even when the phone sends nothing new */
    private fun schedule(ctx: Context, snap: Snapshot?, now: Long) {
        val am = ctx.getSystemService(AlarmManager::class.java) ?: return
        val pi = PendingIntent.getBroadcast(ctx, ID, Intent(ctx, FlightOngoingReceiver::class.java), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val b = snap?.ongoing(now)
        val turn = (snap?.flightTurns(now).orEmpty() + snap?.legs.orEmpty().mapNotNull { it.departMs?.minus(3 * 3_600_000L) } + listOfNotNull(snap?.board?.departMs?.minus(3 * 3_600_000L))).filter { it > now }.minOrNull()?.plus(1_000L)
        val near = b != null && !b.arriveUnknown && b.arriveMs - now in 0..30 * 60_000L
        val beat = if (b != null || snap?.travelling(now) == true) now + (if (near) 5 else 15) * 60_000L else null
        val next = listOfNotNull(turn, beat).minOrNull()
        if (next == null) { am.cancel(pi); return }
        am.setAndAllowWhileIdle(if (next == turn) AlarmManager.RTC_WAKEUP else AlarmManager.RTC, next, pi)
    }
}

class FlightOngoingReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        FlightOngoing.update(context)
        refreshSurfaces(context)
    }
}
