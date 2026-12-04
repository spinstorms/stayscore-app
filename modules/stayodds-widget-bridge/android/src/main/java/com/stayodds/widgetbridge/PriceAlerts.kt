package com.stayodds.widgetbridge

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

/** Price-drop alerts: the app checks prices for hotels the user asked about and calls this when one falls. */
object PriceAlerts {
  private const val CHANNEL_ID = "stayodds_price"

  fun notifyNow(context: Context, title: String, body: String, url: String): Boolean {
    if (Build.VERSION.SDK_INT >= 33 &&
      ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return false
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "Price drops", NotificationManager.IMPORTANCE_DEFAULT).apply {
          description = "When a hotel you set a price alert on gets cheaper for your dates."
        }
      )
    }
    val id = "price-$url-${System.currentTimeMillis() / 3600000}"
    val open = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
      setPackage(context.packageName)
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
    }
    val tap = PendingIntent.getActivity(context, id.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val n = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setColor(Color.parseColor("#16A34A"))
      .setAutoCancel(true)
      .setContentIntent(tap)
      .build()
    return try {
      manager.notify(id.hashCode(), n)
      true
    } catch (_: SecurityException) {
      false
    }
  }
}
