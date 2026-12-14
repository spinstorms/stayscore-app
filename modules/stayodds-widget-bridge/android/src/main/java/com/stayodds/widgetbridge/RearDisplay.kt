package com.stayodds.widgetbridge

import android.app.Activity
import androidx.window.area.WindowAreaCapability
import androidx.window.area.WindowAreaController
import androidx.window.area.WindowAreaInfo
import androidx.window.area.WindowAreaSession
import androidx.window.area.WindowAreaSessionCallback
import androidx.window.core.ExperimentalWindowApi
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/**
 * N139 (Oliver 13 Dec, Pixel Fold): tent mode on a phone that folds inwards. Opening it a little turned the inside
 * screen on, so the flight board landed inside the tent. Android's rear display mode (Jetpack WindowManager
 * WindowAreaController, the API the Pixel camera uses for selfies on the cover screen) moves the app to the outer
 * screen while the phone is open, so the board faces the seat. Free, on-device.
 */
@OptIn(ExperimentalWindowApi::class)
object RearDisplay {
  private var session: WindowAreaSession? = null
  private val scope = CoroutineScope(Dispatchers.Main)

  private suspend fun rearInfo(): WindowAreaInfo? = try {
    val infos = withTimeoutOrNull(1500) { WindowAreaController.getOrCreate().windowAreaInfos.first() } ?: emptyList()
    infos.firstOrNull { it.type == WindowAreaInfo.Type.TYPE_REAR_FACING }
  } catch (_: Throwable) {
    null
  }

  /** "available", "active", "unavailable" (closed, not a foldable, or the system won't now) */
  fun status(done: (String) -> Unit) {
    if (session != null) return done("active")
    scope.launch {
      val info = rearInfo()
      val cap = info?.getCapability(WindowAreaCapability.Operation.OPERATION_TRANSFER_ACTIVITY_TO_AREA)
      done(
        when (cap?.status) {
          WindowAreaCapability.Status.WINDOW_AREA_STATUS_AVAILABLE -> "available"
          WindowAreaCapability.Status.WINDOW_AREA_STATUS_ACTIVE -> "active"
          else -> "unavailable"
        }
      )
    }
  }

  fun start(activity: Activity?, done: (Boolean) -> Unit) {
    if (activity == null) return done(false)
    if (session != null) return done(true)
    scope.launch {
      val info = rearInfo()
      val cap = info?.getCapability(WindowAreaCapability.Operation.OPERATION_TRANSFER_ACTIVITY_TO_AREA)
      if (info == null || cap?.status != WindowAreaCapability.Status.WINDOW_AREA_STATUS_AVAILABLE) return@launch done(false)
      var answered = false
      try {
        WindowAreaController.getOrCreate().transferActivityToWindowArea(
          info.token,
          activity,
          { r -> activity.runOnUiThread(r) },
          object : WindowAreaSessionCallback {
            override fun onSessionStarted(s: WindowAreaSession) {
              session = s
              if (!answered) { answered = true; done(true) }
            }
            // (onContainerVisibilityChanged is on the presentation callback only, not this one: androidx.window 1.4.0)
            override fun onSessionEnded(t: Throwable?) {
              session = null
              if (!answered) { answered = true; done(false) }
            }
          }
        )
      } catch (_: Throwable) {
        if (!answered) { answered = true; done(false) }
      }
    }
  }

  fun stop() {
    try { session?.close() } catch (_: Throwable) {}
    session = null
  }
}
