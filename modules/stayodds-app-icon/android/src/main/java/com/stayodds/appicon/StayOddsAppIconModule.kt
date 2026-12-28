package com.stayodds.appicon

import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private val ICONS = listOf("classic", "midnight", "passport", "coralplane", "original", "sunset", "morning", "bluesky", "black", "night", "runway", "sunsetflight", "nightflight", "dayflight", "fuji", "maldives", "bali", "bangkok", "borabora", "iceland", "london", "newyork")

/**
 * The app's icon on the Home Screen (lib/appIcon.ts). Android shows one icon per launcher entry, so each icon has its
 * own (plugins/withAppIcons.js) and one is switched on at a time. The change is made when the app is left: some
 * phones close an app whose launcher entry changes while it is open.
 */
class StayOddsAppIconModule : Module() {
  private val context: Context? get() = appContext.reactContext
  private fun prefs(c: Context) = c.getSharedPreferences("stayodds_app_icon", Context.MODE_PRIVATE)

  override fun definition() = ModuleDefinition {
    Name("StayOddsAppIcon")

    AsyncFunction("get") { -> context?.let { prefs(it).getString("chosen", "classic") } ?: "classic" }

    AsyncFunction("set") { id: String ->
      val c = context
      if (c == null || id !in ICONS) false else prefs(c).edit().putString("chosen", id).commit()
    }

    OnActivityEntersBackground { context?.let { show(it) } }
  }

  private fun entry(c: Context, id: String) = ComponentName(c.packageName, "com.stayodds.app.Icon_$id")

  private fun isOn(c: Context, id: String) = when (c.packageManager.getComponentEnabledSetting(entry(c, id))) {
    PackageManager.COMPONENT_ENABLED_STATE_ENABLED -> true
    // never changed: the way the app is installed
    PackageManager.COMPONENT_ENABLED_STATE_DEFAULT -> id == "classic"
    else -> false
  }

  private fun show(c: Context) {
    val chosen = prefs(c).getString("chosen", null) ?: return
    if (chosen !in ICONS) return
    try {
      // what the phone really shows, not a note of it: a restored backup brings the note but not the icon
      if (ICONS.all { isOn(c, it) == (it == chosen) }) return
      // the new one first, so there is never a moment without an icon
      for (id in listOf(chosen) + ICONS.filter { it != chosen }) {
        val on = if (id == chosen) PackageManager.COMPONENT_ENABLED_STATE_ENABLED else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        c.packageManager.setComponentEnabledSetting(entry(c, id), on, PackageManager.DONT_KILL_APP)
      }
    } catch (_: Throwable) {
      // an entry is missing: keep the icon there is
    }
  }
}
