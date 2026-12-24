package com.stayodds.app.wear

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.wear.ambient.AmbientLifecycleObserver
import androidx.wear.compose.foundation.pager.VerticalPager
import androidx.wear.compose.foundation.pager.rememberPagerState
import androidx.wear.compose.material3.AnimatedPage
import androidx.wear.compose.material3.AppScaffold
import androidx.wear.compose.material3.ColorScheme
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.VerticalPagerScaffold
import androidx.wear.compose.navigation.SwipeDismissableNavHost
import androidx.wear.compose.navigation.composable
import androidx.wear.compose.navigation.rememberSwipeDismissableNavController
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * StayOdds on Wear OS: the Apple Watch app's seven pages, top to bottom, the Crown or a swipe moving between them
 * (Trips, Travel, Taxi card, Bedside clock, Near you, Shortlist, Compare), each opening its details. Complications and tiles
 * open the matching page (extra "page": trips, flights, taxi, bedside, nearby, shortlist, compare, weather, hotel:<id>).
 */
class MainActivity : ComponentActivity() {
    private val target = mutableStateOf<String?>(null)
    private val ambient = mutableStateOf(false)

    private val ambientCallback = object : AmbientLifecycleObserver.AmbientLifecycleCallback {
        override fun onEnterAmbient(ambientDetails: AmbientLifecycleObserver.AmbientDetails) { ambient.value = true }
        override fun onExitAmbient() { ambient.value = false }
        override fun onUpdateAmbient() {}
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        with(androidx.core.splashscreen.SplashScreen) { installSplashScreen() } // WO-V15
        super.onCreate(savedInstanceState)
        lifecycle.addObserver(AmbientLifecycleObserver(this, ambientCallback))
        target.value = intent?.getStringExtra(EXTRA_PAGE)
        // a fresh start while you're travelling opens on the flight. Coming back to the app later keeps the screen
        // you left open (WO-V5), so this is not done again in onResume
        if (savedInstanceState == null && target.value == null && (SnapshotStore.load(this)?.let { it.travelling(System.currentTimeMillis()) || it.ongoing(System.currentTimeMillis()) != null } == true || FlightTimer.startedAt(this) > 0)) target.value = "flights"
        // the flight's Ongoing Activity is a notification: ask once (Wear OS 4+)
        if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 1)
        }
        setContent { StayOddsWear(target.value, ambient.value) { target.value = null } }
    }

    override fun onResume() {
        super.onResume()
        // back from Settings with notifications now allowed: the ongoing activity must appear at once (WO-V4)
        runCatching { FlightOngoing.update(this) }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        FlightOngoing.update(this)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        intent.getStringExtra(EXTRA_PAGE)?.let { target.value = it }
    }

    companion object {
        const val EXTRA_PAGE = "page"
        val PAGES = listOf("trips", "flights", "taxi", "bedside", "nearby", "shortlist", "compare")

        fun intent(ctx: Context, page: String): Intent =
            Intent(ctx, MainActivity::class.java).putExtra(EXTRA_PAGE, page).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
}

private val StayScheme = ColorScheme(
    primary = Coral,
    onPrimary = Color.White,
    primaryContainer = Coral,
    onPrimaryContainer = Color.White,
    secondary = Apricot,
    background = Color.Black,
    onBackground = Color.White,
    surfaceContainer = CardBg,
    onSurface = Color.White,
    onSurfaceVariant = Sub,
)

@Composable
fun StayOddsWear(target: String?, ambient: Boolean, consumed: () -> Unit) {
    val context = LocalContext.current
    var snap by remember { mutableStateOf(SnapshotStore.load(context)) }
    var photoVersion by remember { mutableIntStateOf(0) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(Unit) {
        if (pullLatest(context)) snap = SnapshotStore.load(context)
        if (PhotoStore.fetchMissing(context, snap)) { photoVersion++; refreshSurfaces(context) }
    }
    LaunchedEffect(Unit) {
        while (true) {
            delay(20_000)
            val fresh = SnapshotStore.load(context)
            if (fresh != null && fresh !== snap) {
                snap = fresh
                if (PhotoStore.fetchMissing(context, fresh)) { photoVersion++; refreshSurfaces(context) }
            }
        }
    }
    val pager = rememberPagerState(pageCount = { 7 })
    val nav = rememberSwipeDismissableNavController()
    LaunchedEffect(target) {
        val t = target ?: return@LaunchedEffect
        val i = MainActivity.PAGES.indexOf(t)
        if (nav.currentDestination?.route != "home") nav.popBackStack("home", false)
        when {
            i >= 0 -> pager.scrollToPage(i)
            t == "weather" -> nav.navigate("weather/_")
            t.startsWith("hotel:") -> nav.navigate("hotel/${t.removePrefix("hotel:")}")
            // any inner screen by its route (trip/<id>, stop/<trip>/<i>, weather/<trip>, compare, taxipick): used by the tests
            t.startsWith("go:") -> runCatching { nav.navigate(t.removePrefix("go:")) }
        }
        consumed()
    }
    val app = AppData(
        snap = snap,
        photoVersion = photoVersion,
        ambient = ambient,
        go = { route -> nav.navigate(route) },
        page = { i -> scope.launch { pager.animateScrollToPage(i) } },
        reload = { snap = SnapshotStore.load(context) },
    )
    MaterialTheme(colorScheme = StayScheme) {
        CompositionLocalProvider(LocalApp provides app) {
            AppScaffold {
                SwipeDismissableNavHost(navController = nav, startDestination = "home", modifier = Modifier.fillMaxSize().background(Color.Black)) {
                    composable("home") {
                        VerticalPagerScaffold(pagerState = pager) {
                            VerticalPager(state = pager) { page ->
                                AnimatedPage(pageIndex = page, pagerState = pager) {
                                    when (page) {
                                        0 -> TripsPage()
                                        1 -> TravelPage()
                                        2 -> TaxiPage()
                                        3 -> BedsidePage()
                                        4 -> NearbyPage()
                                        5 -> ShortlistPage()
                                        else -> ComparePage()
                                    }
                                }
                            }
                        }
                    }
                    composable("trip/{id}") { TripDetailScreen(it.arguments?.getString("id").orEmpty()) }
                    composable("stop/{trip}/{i}") { StopScreen(it.arguments?.getString("trip").orEmpty(), it.arguments?.getString("i")?.toIntOrNull() ?: 0) }
                    composable("hotel/{id}") { HotelScreen(it.arguments?.getString("id").orEmpty()) }
                    composable("weather/{trip}") { WeatherScreen(it.arguments?.getString("trip")) }
                    composable("compare") { CompareScreen() }
                    composable("taxipick") { TaxiPickScreen() }
                    composable("taxi/{id}") { TaxiPage(it.arguments?.getString("id"), showPill = false) }
                }
            }
        }
    }
}
