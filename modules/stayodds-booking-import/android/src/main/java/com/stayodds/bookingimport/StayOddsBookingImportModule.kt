package com.stayodds.bookingimport

import android.Manifest
import android.app.Activity
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import android.provider.CalendarContract
import android.provider.MediaStore
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.exifinterface.media.ExifInterface
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val PICK_IMAGE_REQUEST = 47021
private const val SCAN_REQUEST = 47023
private const val PICK_PASS_REQUEST = 47024
private const val PICK_PLACES_REQUEST = 47025

/**
 * Booking import, all on the phone: text from a screenshot or PDF (ML Kit text recognition), bookings shared to
 * StayOdds from Gmail, Files or Photos, and upcoming calendar events. Nothing is uploaded anywhere.
 */
class StayOddsBookingImportModule : Module() {
  private var pendingPick: Promise? = null
  private var pendingScan: Promise? = null
  private var pendingPass: Promise? = null
  private var pendingPlaces: Promise? = null
  private var pendingShare: Map<String, String>? = null

  private val context: Context?
    get() = appContext.reactContext

  override fun definition() = ModuleDefinition {
    Name("StayOddsBookingImport")

    Events("onShare")

    OnCreate {
      appContext.currentActivity?.intent?.let { readShareIntent(it, emit = false) }
    }

    OnNewIntent { intent ->
      readShareIntent(intent, emit = true)
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode == SCAN_REQUEST) {
        val scan = pendingScan ?: return@OnActivityResult
        pendingScan = null
        val data = payload.data
        val result = if (payload.resultCode == Activity.RESULT_OK && data != null) {
          GmsDocumentScanningResult.fromActivityResultIntent(data)
        } else {
          null
        }
        val pages = result?.pages?.map { it.imageUri }.orEmpty()
        if (pages.isEmpty()) {
          scan.resolve(mapOf("status" to "cancelled"))
          return@OnActivityResult
        }
        val bitmaps = pages.mapNotNull { loadBitmap(it) }
        if (bitmaps.isEmpty()) {
          scan.resolve(mapOf("status" to "cancelled"))
          return@OnActivityResult
        }
        recognise(bitmaps) { text ->
          val clean = text?.trim().orEmpty()
          scan.resolve(if (clean.isEmpty()) mapOf("status" to "cancelled") else mapOf("status" to "ok", "text" to clean))
        }
        return@OnActivityResult
      }
      if (payload.requestCode == PICK_PASS_REQUEST) {
        val pass = pendingPass ?: return@OnActivityResult
        pendingPass = null
        val picked = payload.data?.data
        if (payload.resultCode != Activity.RESULT_OK || picked == null) {
          pass.resolve(null)
          return@OnActivityResult
        }
        readBarcodes(picked) { pass.resolve(it) }
        return@OnActivityResult
      }
      if (payload.requestCode == PICK_PLACES_REQUEST) {
        val places = pendingPlaces ?: return@OnActivityResult
        pendingPlaces = null
        val data = payload.data
        val uris = data?.clipData?.let { c -> (0 until c.itemCount).mapNotNull { c.getItemAt(it).uri } } ?: listOfNotNull(data?.data)
        if (payload.resultCode != Activity.RESULT_OK || uris.isEmpty()) {
          places.resolve(mapOf("status" to "cancelled", "points" to emptyList<Double>(), "looked" to 0))
          return@OnActivityResult
        }
        Thread { places.resolve(readPlaces(uris)) }.start()
        return@OnActivityResult
      }
      if (payload.requestCode != PICK_IMAGE_REQUEST) return@OnActivityResult
      val promise = pendingPick ?: return@OnActivityResult
      pendingPick = null
      val uri = payload.data?.data
      if (payload.resultCode != Activity.RESULT_OK || uri == null) {
        promise.resolve(null)
        return@OnActivityResult
      }
      readImageText(uri) { promise.resolve(it) }
    }

    Function("isAvailable") { true }

    AsyncFunction("pickImageAndReadText") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(null)
        return@AsyncFunction
      }
      pendingPick?.resolve(null)
      pendingPick = promise
      val intent = if (Build.VERSION.SDK_INT >= 33) {
        Intent(MediaStore.ACTION_PICK_IMAGES).apply { type = "image/*" }
      } else {
        Intent(Intent.ACTION_GET_CONTENT).apply {
          type = "image/*"
          addCategory(Intent.CATEGORY_OPENABLE)
        }
      }
      try {
        activity.startActivityForResult(intent, PICK_IMAGE_REQUEST)
      } catch (_: Throwable) {
        pendingPick = null
        promise.resolve(null)
      }
    }

    // N-scan (1.3.4): read a printed booking confirmation with the camera. Google's document scanner (Play services,
    // runs on the phone, no camera permission needed) finds and flattens the page, then ML Kit reads the text.
    AsyncFunction("canScanConfirmation") { true }

    AsyncFunction("scanConfirmationText") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(mapOf("status" to "unavailable"))
        return@AsyncFunction
      }
      pendingScan?.resolve(mapOf("status" to "cancelled"))
      pendingScan = promise
      val options = GmsDocumentScannerOptions.Builder()
        .setGalleryImportAllowed(false)
        .setPageLimit(3)
        .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
        .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_BASE_WITH_FILTER)
        .build()
      try {
        GmsDocumentScanning.getClient(options)
          .getStartScanIntent(activity)
          .addOnSuccessListener { sender ->
            try {
              activity.startIntentSenderForResult(sender, SCAN_REQUEST, null, 0, 0, 0)
            } catch (_: Throwable) {
              pendingScan = null
              promise.resolve(mapOf("status" to "unavailable"))
            }
          }
          .addOnFailureListener {
            // no Google Play services, not enough memory, or the scanner could not be downloaded
            pendingScan = null
            promise.resolve(mapOf("status" to "unavailable"))
          }
      } catch (_: Throwable) {
        pendingScan = null
        promise.resolve(mapOf("status" to "unavailable"))
      }
    }

    // N226 (1.7.0): boarding passes, with Google's code scanner (no camera permission) or from a screenshot
    AsyncFunction("canScanBoardingPass") { true }

    AsyncFunction("scanBoardingPass") { _: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(mapOf("status" to "unavailable"))
        return@AsyncFunction
      }
      try {
        val options = GmsBarcodeScannerOptions.Builder()
          .setBarcodeFormats(Barcode.FORMAT_PDF417, Barcode.FORMAT_AZTEC, Barcode.FORMAT_QR_CODE, Barcode.FORMAT_DATA_MATRIX)
          .enableAutoZoom()
          .build()
        GmsBarcodeScanning.getClient(activity, options).startScan()
          .addOnSuccessListener { code ->
            val text = code.rawValue
            promise.resolve(if (text.isNullOrEmpty()) mapOf("status" to "cancelled") else mapOf("status" to "ok", "text" to text))
          }
          .addOnCanceledListener { promise.resolve(mapOf("status" to "cancelled")) }
          .addOnFailureListener { promise.resolve(mapOf("status" to "unavailable")) }
      } catch (_: Throwable) {
        promise.resolve(mapOf("status" to "unavailable"))
      }
    }

    AsyncFunction("pickImageAndReadBarcodes") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(null)
        return@AsyncFunction
      }
      pendingPass?.resolve(null)
      pendingPass = promise
      val intent = if (Build.VERSION.SDK_INT >= 33) {
        Intent(MediaStore.ACTION_PICK_IMAGES).apply { type = "image/*" }
      } else {
        Intent(Intent.ACTION_GET_CONTENT).apply {
          type = "image/*"
          addCategory(Intent.CATEGORY_OPENABLE)
        }
      }
      try {
        activity.startActivityForResult(intent, PICK_PASS_REQUEST)
      } catch (_: Throwable) {
        pendingPass = null
        promise.resolve(null)
      }
    }

    // N227 (1.7.0): when and where the photos you pick were taken, for "Past trips from your photos". You choose the
    // photos, so no access to the whole library is asked for; ACCESS_MEDIA_LOCATION lets Android leave the place in.
    // N247: Android's own photo picker shows Google Photos too, and since SDK extension 23 (Android 13 and later) an app can
    // ask it to leave the place in. Older phones keep the file chooser, the only one that did not strip it.
    AsyncFunction("readPhotoPlaces") { promise: Promise -> pickPlaces(promise, pickerKeepsPlace()) }

    // the same from the file chooser, for photos whose place the picker did not hand over
    AsyncFunction("readPhotoPlacesFromFiles") { promise: Promise -> pickPlaces(promise, false) }

    AsyncFunction("readTextFromFile") { uriString: String, promise: Promise ->
      val uri = Uri.parse(uriString)
      readUriText(uri, null) { promise.resolve(it) }
    }

    AsyncFunction("getSharedPayload") { promise: Promise ->
      val share = pendingShare
      if (share == null) {
        promise.resolve(null)
        return@AsyncFunction
      }
      resolveShare(share) { promise.resolve(it) }
    }

    AsyncFunction("clearSharedPayload") {
      pendingShare = null
    }

    AsyncFunction("readUpcomingCalendarEvents") { daysAhead: Int, promise: Promise ->
      val ctx = context
      if (ctx == null) {
        promise.resolve(null)
        return@AsyncFunction
      }
      val granted = ContextCompat.checkSelfPermission(ctx, Manifest.permission.READ_CALENDAR) == PackageManager.PERMISSION_GRANTED
      if (granted) {
        promise.resolve(queryCalendar(ctx, daysAhead))
        return@AsyncFunction
      }
      // ask, then the traveller taps "Find in my calendar" again once they have allowed it
      appContext.currentActivity?.let {
        ActivityCompat.requestPermissions(it, arrayOf(Manifest.permission.READ_CALENDAR), 47022)
      }
      promise.resolve(null)
    }
  }

  // --- sharing -----------------------------------------------------------------------------------------------

  private fun readShareIntent(intent: Intent, emit: Boolean) {
    if (intent.action != Intent.ACTION_SEND) return
    val text = intent.getStringExtra(Intent.EXTRA_TEXT)
    val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)
    @Suppress("DEPRECATION")
    val stream: Uri? = if (Build.VERSION.SDK_INT >= 33) {
      intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    } else {
      intent.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri
    }
    val share = mutableMapOf<String, String>()
    if (!text.isNullOrBlank()) share["text"] = listOfNotNull(subject, text).joinToString("\n")
    if (stream != null) {
      share["uri"] = stream.toString()
      share["mime"] = intent.type ?: ""
    }
    if (share.isEmpty()) return
    pendingShare = share
    // stop the same share being read again when the app comes back to the front
    intent.action = Intent.ACTION_MAIN
    if (emit) resolveShare(share) { payload -> if (payload != null) sendEvent("onShare", payload) }
  }

  private fun resolveShare(share: Map<String, String>, done: (Map<String, String>?) -> Unit) {
    val uri = share["uri"]
    if (uri == null) {
      done(mapOf("text" to (share["text"] ?: ""), "label" to "Shared text"))
      return
    }
    readUriText(Uri.parse(uri), share["mime"]) { extracted ->
      val label = Uri.parse(uri).lastPathSegment ?: "Shared file"
      done(
        mapOf(
          "text" to (share["text"] ?: ""),
          "extractedText" to (extracted ?: ""),
          "label" to label
        )
      )
    }
  }

  // --- reading text ------------------------------------------------------------------------------------------

  private fun readUriText(uri: Uri, mimeHint: String?, done: (String?) -> Unit) {
    val ctx = context ?: return done(null)
    val mime = mimeHint?.takeIf { it.isNotBlank() } ?: ctx.contentResolver.getType(uri) ?: ""
    when {
      mime == "application/pdf" || uri.toString().lowercase().endsWith(".pdf") -> readPdfText(uri, done)
      mime.startsWith("image/") -> readImageText(uri, done)
      mime.startsWith("text/") -> {
        try {
          val text = ctx.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
          done(text?.take(60000))
        } catch (_: Throwable) {
          done(null)
        }
      }
      else -> readImageText(uri, done)
    }
  }

  private fun loadBitmap(uri: Uri): Bitmap? {
    val ctx = context ?: return null
    return try {
      if (Build.VERSION.SDK_INT >= 28) {
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(ctx.contentResolver, uri)) { decoder, info, _ ->
          decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
          val maxSide = maxOf(info.size.width, info.size.height)
          if (maxSide > 2400) {
            val scale = 2400.0 / maxSide
            decoder.setTargetSize((info.size.width * scale).toInt(), (info.size.height * scale).toInt())
          }
        }
      } else {
        @Suppress("DEPRECATION")
        MediaStore.Images.Media.getBitmap(ctx.contentResolver, uri)
      }
    } catch (_: Throwable) {
      null
    }
  }

  private fun readImageText(uri: Uri, done: (String?) -> Unit) {
    val bmp = loadBitmap(uri) ?: return done(null)
    recognise(listOf(bmp), done)
  }

  /** every barcode's text in a picture, the longest first (a boarding pass is far longer than a web address) */
  /** [ms, latitude, longitude] for each photo that knows where it was taken, in one flat list; the pictures are not kept */
  /** can the phone's photo picker (Google Photos included) hand over where a photo was taken? */
  private fun pickerKeepsPlace(): Boolean =
    Build.VERSION.SDK_INT >= 33 &&
      try {
        android.os.ext.SdkExtensions.getExtensionVersion(Build.VERSION_CODES.TIRAMISU) >= 23
      } catch (_: Throwable) {
        false
      }

  private fun pickPlaces(promise: Promise, photoPicker: Boolean) {
    val none = { status: String -> mapOf("status" to status, "points" to emptyList<Double>(), "looked" to 0) }
    val open = {
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve(none("unavailable"))
      } else {
        pendingPlaces?.resolve(none("cancelled"))
        pendingPlaces = promise
        val intent = if (photoPicker && Build.VERSION.SDK_INT >= 33) {
          Intent(MediaStore.ACTION_PICK_IMAGES).apply {
            type = "image/*"
            putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, MediaStore.getPickImagesMaxLimit())
            // MediaStore.EXTRA_REQUEST_LOCATION_METADATA_ACCESS (by its text: our compile SDK may be older)
            putExtra("android.provider.extra.REQUEST_LOCATION_METADATA_ACCESS", true)
          }
        } else {
          Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "image/*"
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
          }
        }
        try {
          activity.startActivityForResult(intent, PICK_PLACES_REQUEST)
        } catch (_: Throwable) {
          pendingPlaces = null
          promise.resolve(none("unavailable"))
        }
      }
    }
    val permissions = appContext.permissions
    if (Build.VERSION.SDK_INT < 29 || permissions == null) open()
    else permissions.askForPermissions({ open() }, Manifest.permission.ACCESS_MEDIA_LOCATION)
  }

  private fun readPlaces(uris: List<Uri>): Map<String, Any> {
    val resolver = context?.contentResolver ?: return mapOf("status" to "unavailable", "points" to emptyList<Double>(), "looked" to 0)
    val format = java.text.SimpleDateFormat("yyyy:MM:dd HH:mm:ss", java.util.Locale.US).apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
    val points = ArrayList<Double>()
    for (uri in uris) {
      try {
        resolver.openInputStream(uri)?.use { stream ->
          val exif = ExifInterface(stream)
          val at = exif.latLong ?: return@use
          // a place that was taken out can come back as zeros
          if (at[0] == 0.0 && at[1] == 0.0) return@use
          val taken = exif.getAttribute(ExifInterface.TAG_DATETIME_ORIGINAL) ?: exif.getAttribute(ExifInterface.TAG_DATETIME) ?: return@use
          val clock = format.parse(taken)?.time ?: return@use
          // the camera writes the local time: with no time zone beside it, how far round the world it was is near enough
          val offset = Regex("([+-])(\\d\\d):(\\d\\d)").matchEntire(exif.getAttribute(ExifInterface.TAG_OFFSET_TIME_ORIGINAL)?.trim().orEmpty())
            ?.destructured?.let { (sign, h, m) -> (h.toInt() * 60 + m.toInt()) * (if (sign == "-") -60000L else 60000L) }
            ?: (Math.round(at[1] / 15.0) * 3600000L)
          points.add((clock - offset).toDouble())
          points.add(at[0])
          points.add(at[1])
        }
      } catch (_: Throwable) {
        // not readable: the others still count
      }
    }
    return mapOf("status" to "ok", "points" to points, "looked" to uris.size)
  }

  private fun readBarcodes(uri: Uri, done: (List<String>) -> Unit) {
    val bmp = loadBitmap(uri) ?: return done(emptyList())
    val scanner = BarcodeScanning.getClient(
      BarcodeScannerOptions.Builder()
        .setBarcodeFormats(Barcode.FORMAT_PDF417, Barcode.FORMAT_AZTEC, Barcode.FORMAT_QR_CODE, Barcode.FORMAT_DATA_MATRIX)
        .build()
    )
    scanner.process(InputImage.fromBitmap(bmp, 0))
      .addOnSuccessListener { codes -> done(codes.mapNotNull { it.rawValue }.sortedByDescending { it.length }) }
      .addOnFailureListener { done(emptyList()) }
      .addOnCompleteListener { scanner.close() }
  }

  private fun readPdfText(uri: Uri, done: (String?) -> Unit) {
    val ctx = context ?: return done(null)
    val pages = mutableListOf<Bitmap>()
    try {
      val pfd: ParcelFileDescriptor = ctx.contentResolver.openFileDescriptor(uri, "r") ?: return done(null)
      pfd.use { fd ->
        PdfRenderer(fd).use { renderer ->
          for (i in 0 until minOf(renderer.pageCount, 3)) {
            renderer.openPage(i).use { page ->
              val scale = 1600f / maxOf(page.width, 1)
              val bmp = Bitmap.createBitmap(
                (page.width * scale).toInt().coerceAtLeast(1),
                (page.height * scale).toInt().coerceAtLeast(1),
                Bitmap.Config.ARGB_8888
              )
              bmp.eraseColor(Color.WHITE)
              page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
              pages.add(bmp)
            }
          }
        }
      }
    } catch (_: Throwable) {
      return done(null)
    }
    if (pages.isEmpty()) return done(null)
    recognise(pages, done)
  }

  private fun recognise(images: List<Bitmap>, done: (String?) -> Unit) {
    val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    val parts = arrayOfNulls<String>(images.size)
    var remaining = images.size
    val lock = Any()
    images.forEachIndexed { i, bmp ->
      recognizer.process(InputImage.fromBitmap(bmp, 0))
        .addOnSuccessListener { parts[i] = it.text }
        .addOnFailureListener { parts[i] = "" }
        .addOnCompleteListener {
          val finished = synchronized(lock) {
            remaining -= 1
            remaining == 0
          }
          if (finished) {
            recognizer.close()
            done(parts.filterNotNull().joinToString("\n").take(60000))
          }
        }
    }
  }

  // --- calendar ----------------------------------------------------------------------------------------------

  private fun queryCalendar(ctx: Context, daysAhead: Int): List<Map<String, Any>> {
    val now = System.currentTimeMillis()
    val start = now - 24L * 3600 * 1000
    val end = now + daysAhead.coerceIn(1, 730).toLong() * 24 * 3600 * 1000
    val builder = CalendarContract.Instances.CONTENT_URI.buildUpon()
    ContentUris.appendId(builder, start)
    ContentUris.appendId(builder, end)
    val projection = arrayOf(
      CalendarContract.Instances.TITLE,
      CalendarContract.Instances.BEGIN,
      CalendarContract.Instances.END,
      CalendarContract.Instances.EVENT_LOCATION,
      CalendarContract.Instances.DESCRIPTION
    )
    val out = mutableListOf<Map<String, Any>>()
    try {
      ctx.contentResolver.query(builder.build(), projection, null, null, "${CalendarContract.Instances.BEGIN} ASC")?.use { c ->
        while (c.moveToNext() && out.size < 800) {
          val item = mutableMapOf<String, Any>(
            "title" to (c.getString(0) ?: ""),
            "start" to c.getLong(1).toDouble()
          )
          if (!c.isNull(2)) item["end"] = c.getLong(2).toDouble()
          c.getString(3)?.takeIf { it.isNotBlank() }?.let { item["location"] = it }
          c.getString(4)?.takeIf { it.isNotBlank() }?.let { item["notes"] = it.take(4000) }
          out.add(item)
        }
      }
    } catch (_: Throwable) {
      // no calendar provider or permission revoked
    }
    return out
  }
}
