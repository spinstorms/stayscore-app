package com.stayodds.app.wear

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.wear.compose.foundation.lazy.ScalingLazyColumn
import androidx.wear.compose.foundation.lazy.ScalingLazyListScope
import androidx.wear.compose.foundation.lazy.rememberScalingLazyListState
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.compose.material3.Card
import androidx.wear.compose.material3.CardDefaults
import androidx.wear.compose.material3.LinearProgressIndicator
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import androidx.wear.compose.material3.dynamicColorScheme
import androidx.wear.compose.navigation.SwipeDismissableNavHost
import androidx.wear.compose.navigation.composable
import androidx.wear.compose.navigation.rememberSwipeDismissableNavController
import androidx.wear.remote.interactions.RemoteActivityHelper
import kotlinx.coroutines.delay

val Orange = Color(0xFFE8501A)
val OrangeSoft = Color(0xFFFF8A57)
val CardBg = Color(0xFF1F1A17)
val Sub = Color(0xFFBDB3A7)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent { StayOddsWear() }
    }
}

@Composable
fun StayOddsWear() {
    val context = LocalContext.current
    var snap by remember { mutableStateOf(SnapshotStore.load(context)) }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        if (pullLatest(context)) snap = SnapshotStore.load(context)
    }
    LaunchedEffect(Unit) {
        while (true) {
            delay(30_000)
            now = System.currentTimeMillis()
            snap = SnapshotStore.load(context) ?: snap
        }
    }
    MaterialTheme(colorScheme = dynamicColorScheme(context) ?: MaterialTheme.colorScheme) {
        AppScaffold {
            val nav = rememberSwipeDismissableNavController()
            SwipeDismissableNavHost(navController = nav, startDestination = "home") {
                composable("home") { HomeScreen(snap, now) { nav.navigate(it) } }
                composable("flight") { snap?.board?.let { FlightScreen(it, now) } }
                composable("stays") { snap?.trip?.let { StaysScreen(it) } }
                composable("shortlist") { HotelsScreen("Shortlist", snap?.shortlist.orEmpty()) }
                composable("nearby") { HotelsScreen("Near you", snap?.nearby.orEmpty()) }
                composable("taxi") { snap?.taxi?.let { TaxiScreen(it) } }
            }
        }
    }
}

@Composable
private fun ListScreen(content: ScalingLazyListScope.() -> Unit) {
    val state = rememberScalingLazyListState()
    ScreenScaffold(scrollState = state) {
        ScalingLazyColumn(
            state = state,
            modifier = Modifier.fillMaxSize().background(Color.Black),
            verticalArrangement = Arrangement.spacedBy(6.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            content = content,
        )
    }
}

@Composable
fun HomeScreen(snap: Snapshot?, now: Long, go: (String) -> Unit) {
    ListScreen {
        item {
            Text(
                buildAnnotatedString {
                    append("StayOdds")
                    withStyle(SpanStyle(color = Orange)) { append(".") }
                },
                color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Black,
                modifier = Modifier.padding(top = 18.dp, bottom = 2.dp),
            )
        }
        if (snap == null) {
            item {
                InfoCard(
                    "Open StayOdds on your phone",
                    "Your trips, flights and shortlist appear here once the phone app has opened once.",
                )
            }
            return@ListScreen
        }
        snap.board?.takeIf { it.isCurrent(now) }?.let { b ->
            item { FlightCard(b, now) { go("flight") } }
        }
        snap.trip?.let { t ->
            item { TripCard(t, now) { go("stays") } }
        }
        snap.taxi?.let { item { NavRow("Taxi card", "Show the driver your hotel") { go("taxi") } } }
        if (snap.shortlist.isNotEmpty()) item { NavRow("Shortlist", "${snap.shortlist.size} hotels") { go("shortlist") } }
        if (snap.nearby.isNotEmpty()) item { NavRow("Near you", "Best odds close by") { go("nearby") } }
        if (snap.board == null && snap.trip == null && snap.shortlist.isEmpty()) {
            item { InfoCard("Nothing planned yet", "Add a trip or shortlist a hotel in the phone app.") }
        }
    }
}

@Composable
fun FlightCard(b: Board, now: Long, onClick: () -> Unit) {
    Card(onClick = onClick, modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = CardBg)) {
        Column(Modifier.fillMaxWidth()) {
            Text("${b.flightCode} · ${b.phase(now)}", color = OrangeSoft, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(b.fromCode, color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Black)
                Text("  →  ", color = Sub, fontSize = 16.sp)
                Text(b.toCode, color = Color.White, fontSize = 22.sp, fontWeight = FontWeight.Black)
            }
            val line = when {
                now < b.departMs -> "Departs in ${countdownText(b.departMs - now)}"
                now < b.arriveMs -> "Lands in ${countdownText(b.arriveMs - now)}"
                else -> "Landed ${b.arriveTime ?: ""}".trim()
            }
            Text(line, color = Sub, fontSize = 13.sp)
            if (now in b.departMs until b.arriveMs) {
                Spacer(Modifier.height(6.dp))
                LinearProgressIndicator(progress = { b.progress(now) }, modifier = Modifier.fillMaxWidth())
            }
        }
    }
}

@Composable
fun TripCard(t: Trip, now: Long, onClick: () -> Unit) {
    Card(onClick = onClick, modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = CardBg)) {
        Column(Modifier.fillMaxWidth()) {
            Text("NEXT TRIP", color = OrangeSoft, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            Text(t.name, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis)
            val start = t.startMs()
            val left = when {
                start != null && start > now -> "Starts in ${countdownText(start - now)}"
                t.daysUntil != null && t.daysUntil > 0 -> "Starts in ${t.daysUntil} days"
                else -> t.startLabel ?: "${t.stops.size} stays"
            }
            Text(left, color = Sub, fontSize = 13.sp)
            Row(Modifier.padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("${t.stops.size} ${if (t.stops.size == 1) "stay" else "stays"}", color = Sub, fontSize = 12.sp)
                t.tripScore?.let { Spacer(Modifier.width(8.dp)); ScorePill(it) }
            }
        }
    }
}

@Composable
fun NavRow(title: String, sub: String, onClick: () -> Unit) {
    Card(onClick = onClick, modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = CardBg)) {
        Column {
            Text(title, color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Bold)
            Text(sub, color = Sub, fontSize = 12.sp)
        }
    }
}

@Composable
fun InfoCard(title: String, body: String) {
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(CardBg).padding(14.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(title, color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center)
        Text(body, color = Sub, fontSize = 12.sp, textAlign = TextAlign.Center)
    }
}

@Composable
fun ScorePill(score: Int) {
    Box(Modifier.clip(RoundedCornerShape(50)).background(Orange).padding(horizontal = 8.dp, vertical = 2.dp)) {
        Text("$score%", color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Black)
    }
}

@Composable
fun FlightScreen(b: Board, now: Long) {
    ListScreen {
        item { ListHeader { Text(b.flightCode, color = OrangeSoft, fontWeight = FontWeight.Bold) } }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly, verticalAlignment = Alignment.CenterVertically) {
                Airport(b.fromCode, b.departTime, b.fromCity)
                Text("✈", color = Orange, fontSize = 18.sp)
                Airport(b.toCode, b.arriveTime, b.toCity)
            }
        }
        item {
            Text(
                when {
                    b.cancelled -> "Cancelled"
                    now < b.departMs -> "Departs in ${countdownText(b.departMs - now)}"
                    now < b.arriveMs -> "Lands in ${countdownText(b.arriveMs - now)}"
                    else -> "Landed"
                },
                color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.Bold,
            )
        }
        if (now in b.departMs until b.arriveMs) {
            item { LinearProgressIndicator(progress = { b.progress(now) }, modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp)) }
        }
        b.delayMinutes?.takeIf { it > 0 }?.let { item { Text("Delayed $it min", color = OrangeSoft, fontSize = 13.sp) } }
        val facts = listOfNotNull(
            b.terminal?.let { "Terminal" to it }, b.gate?.let { "Gate" to it }, b.seat?.let { "Seat" to it }, b.baggage?.let { "Bags" to it },
        )
        facts.forEach { (k, v) -> item { Fact(k, v) } }
        b.hotelName?.let { h -> item { InfoCard("Tonight", listOfNotNull(h, b.stayOdds?.let { "$it% StayOdds" }).joinToString(" · ")) } }
    }
}

@Composable
private fun Airport(code: String, time: String?, city: String?) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(code, color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.Black)
        time?.let { Text(it, color = Sub, fontSize = 12.sp) }
        city?.let { Text(it, color = Sub, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
    }
}

@Composable
private fun Fact(k: String, v: String) {
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(CardBg).padding(horizontal = 14.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Text(k, color = Sub, fontSize = 13.sp)
        Text(v, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun StaysScreen(t: Trip) {
    val open = rememberOpenOnPhone()
    ListScreen {
        item { ListHeader { Text(t.name, color = OrangeSoft, fontWeight = FontWeight.Bold, maxLines = 2, textAlign = TextAlign.Center) } }
        t.stops.forEach { s ->
            item {
                Card(onClick = { open(s.deepLink ?: t.deepLink) }, modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = CardBg)) {
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(s.name, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                            s.stayOdds?.let { Spacer(Modifier.width(6.dp)); ScorePill(it) }
                        }
                        Text(
                            listOfNotNull(s.checkInLabel, "${s.nights} ${if (s.nights == 1) "night" else "nights"}").joinToString(" · "),
                            color = Sub, fontSize = 12.sp,
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun HotelsScreen(title: String, hotels: List<Hotel>) {
    val open = rememberOpenOnPhone()
    ListScreen {
        item { ListHeader { Text(title, color = OrangeSoft, fontWeight = FontWeight.Bold) } }
        hotels.forEach { h ->
            item {
                Card(onClick = { open(h.deepLink) }, modifier = Modifier.fillMaxWidth(), colors = CardDefaults.cardColors(containerColor = CardBg)) {
                    Column {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(h.name, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                            h.stayOdds?.let { Spacer(Modifier.width(6.dp)); ScorePill(it) }
                        }
                        if (h.place.isNotBlank()) Text(h.place, color = Sub, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }
}

@Composable
fun TaxiScreen(t: TaxiStay) {
    ListScreen {
        item { Text(t.head ?: "Please take me to", color = OrangeSoft, fontSize = 14.sp, fontWeight = FontWeight.Bold, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 20.dp)) }
        item {
            Column(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(Color.White).padding(14.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(t.localName ?: t.name, color = Color.Black, fontSize = 22.sp, fontWeight = FontWeight.Black, textAlign = TextAlign.Center)
                t.localAddress?.let { Text(it, color = Color(0xFF333333), fontSize = 14.sp, textAlign = TextAlign.Center) }
            }
        }
        item { Text(t.name, color = Sub, fontSize = 12.sp, textAlign = TextAlign.Center) }
    }
}

/** opens a hotel or trip in the phone app (stayodds:// deep link) */
@Composable
fun rememberOpenOnPhone(): (String?) -> Unit {
    val context = LocalContext.current
    return remember {
        { link: String? ->
            if (!link.isNullOrBlank()) {
                try {
                    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(link)).addCategory(Intent.CATEGORY_BROWSABLE)
                    RemoteActivityHelper(context).startRemoteActivity(intent)
                } catch (_: Throwable) {}
            }
        }
    }
}
