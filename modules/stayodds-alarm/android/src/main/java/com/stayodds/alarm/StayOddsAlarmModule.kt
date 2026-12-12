package com.stayodds.alarm

import android.content.ActivityNotFoundException
import android.content.Intent
import android.provider.AlarmClock
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Calendar

/**
 * Wake-up alarms from the bedside clock: hands the time to the phone's own Clock app with AlarmClock.ACTION_SET_ALARM
 * (permission com.android.alarm.permission.SET_ALARM, declared in this module's manifest; free, no prompt).
 * JS: requireOptionalNativeModule('StayOddsAlarm') in lib/alarm.ts.
 */
class StayOddsAlarmModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StayOddsAlarm")

    Function("isAvailable") {
      val ctx = appContext.reactContext ?: return@Function false
      Intent(AlarmClock.ACTION_SET_ALARM).resolveActivity(ctx.packageManager) != null
    }

    Function("authorizationStatus") { "authorized" }

    /** fireAtMs: when to ring (epoch ms); the Clock app takes the phone's local hour and minute. */
    AsyncFunction("setAlarm") { fireAtMs: Double, label: String, promise: Promise ->
      val cal = Calendar.getInstance().apply { timeInMillis = fireAtMs.toLong() }
      val intent = Intent(AlarmClock.ACTION_SET_ALARM).apply {
        putExtra(AlarmClock.EXTRA_HOUR, cal.get(Calendar.HOUR_OF_DAY))
        putExtra(AlarmClock.EXTRA_MINUTES, cal.get(Calendar.MINUTE))
        putExtra(AlarmClock.EXTRA_MESSAGE, if (label.isBlank()) "Wake up" else label)
        // set it straight away (Google Clock shows a short "Alarm set" note); clock apps that ignore this open pre-filled
        putExtra(AlarmClock.EXTRA_SKIP_UI, true)
      }
      val activity = appContext.currentActivity
      try {
        if (activity != null) {
          activity.startActivity(intent)
        } else {
          val ctx = appContext.reactContext
          if (ctx == null) {
            promise.resolve(mapOf("ok" to false, "reason" to "failed"))
            return@AsyncFunction
          }
          intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          ctx.startActivity(intent)
        }
        promise.resolve(mapOf("ok" to true))
      } catch (e: ActivityNotFoundException) {
        promise.resolve(mapOf("ok" to false, "reason" to "noclock"))
      } catch (e: SecurityException) {
        promise.resolve(mapOf("ok" to false, "reason" to "denied"))
      }
    }

    Function("cancelAlarm") { _: String -> false }
  }
}
