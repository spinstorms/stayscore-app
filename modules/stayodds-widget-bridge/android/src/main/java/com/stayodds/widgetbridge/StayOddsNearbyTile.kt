package com.stayodds.widgetbridge

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import org.json.JSONObject

/**
 * Quick Settings tile: "Best hotel near me". Shows the top-scoring hotel near where StayOdds last saw you
 * (from the same data the widgets use) and opens it in the app. Nothing is fetched by the tile itself.
 */
class StayOddsNearbyTile : TileService() {
  private fun top(): JSONObject? {
    val raw = getSharedPreferences("stayodds_widget_prefs", Context.MODE_PRIVATE)
      .getString("stayodds_widget_snapshot_v1", null) ?: return null
    return try { JSONObject(raw).optJSONArray("nearby")?.optJSONObject(0) } catch (_: Exception) { null }
  }

  override fun onStartListening() {
    super.onStartListening()
    val tile = qsTile ?: return
    val h = top()
    tile.label = "Best near me"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      tile.subtitle = if (h != null) {
        val score = if (!h.isNull("stayOdds")) " · ${h.optInt("stayOdds")}%" else ""
        "${h.optString("name")}$score"
      } else "StayOdds"
    }
    tile.state = Tile.STATE_INACTIVE
    tile.updateTile()
  }

  @SuppressLint("StartActivityAndCollapseDeprecated")
  override fun onClick() {
    super.onClick()
    val link = top()?.optString("deepLink")?.takeIf { it.isNotBlank() } ?: "stayodds://explore"
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(link)).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    if (Build.VERSION.SDK_INT >= 34) {
      val pending = PendingIntent.getActivity(this, 4301, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      startActivityAndCollapse(pending)
    } else {
      @Suppress("DEPRECATION")
      startActivityAndCollapse(intent)
    }
  }
}
