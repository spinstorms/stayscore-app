package com.stayodds.widgetbridge

import android.os.Build
import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.common.GenAiException
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.GenerativeModel
import com.google.mlkit.genai.prompt.SystemInstruction
import com.google.mlkit.genai.prompt.TextPart
import com.google.mlkit.genai.prompt.generateContentRequest
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

/**
 * On-device Gemini Nano through ML Kit GenAI Prompt API (N69). Free, private, offline: AICore runs the model on the
 * phone, no server and no API key. Only some recent phones have it (Pixel 9/10, Galaxy S26 and others); everywhere
 * else status() says unavailable and the app hides the features. The library needs Android 8 (API 26); the manifest
 * overrides its minSdk so older phones still install the app, and every entry point checks the version first.
 */
object StayOddsOnDeviceAI {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  @Volatile private var model: GenerativeModel? = null
  @Volatile private var downloading = false

  private fun client(): GenerativeModel {
    return model ?: Generation.getClient().also { model = it }
  }

  fun status(done: (Map<String, Any>) -> Unit) {
    if (Build.VERSION.SDK_INT < 26) {
      done(mapOf("available" to false, "engine" to "gemini-nano", "reason" to "os"))
      return
    }
    scope.launch {
      try {
        when (val st = client().checkStatus()) {
          FeatureStatus.AVAILABLE -> done(mapOf("available" to true, "engine" to "gemini-nano"))
          FeatureStatus.DOWNLOADABLE -> {
            startDownload()
            done(mapOf("available" to false, "engine" to "gemini-nano", "reason" to "downloading"))
          }
          FeatureStatus.DOWNLOADING -> done(mapOf("available" to false, "engine" to "gemini-nano", "reason" to "downloading"))
          // N77 (Oliver 9 Dec, Pixel 11 Pro Fold): say what Google actually reported, not just "device"
          else -> done(mapOf("available" to false, "engine" to "gemini-nano", "reason" to "device (status ${if (st == FeatureStatus.UNAVAILABLE) "UNAVAILABLE" else st.toString()})"))
        }
      } catch (e: Throwable) {
        done(mapOf("available" to false, "engine" to "gemini-nano", "reason" to "device (${describe(e)})"))
      }
    }
  }

  /** The model is a one-off system download (shared by every app); start it quietly so the features appear later. */
  private fun startDownload() {
    if (downloading) return
    downloading = true
    scope.launch {
      try {
        client().download().collect { s ->
          if (s is DownloadStatus.DownloadCompleted || s is DownloadStatus.DownloadFailed) downloading = false
        }
      } catch (e: Throwable) {
        downloading = false
      }
    }
  }

  fun generate(
    instructions: String,
    prompt: String,
    maxTokens: Int,
    temperature: Double,
    done: (String?, String?) -> Unit
  ) {
    if (Build.VERSION.SDK_INT < 26) {
      done(null, "unsupported")
      return
    }
    scope.launch {
      try {
        val request = generateContentRequest(SystemInstruction(instructions), TextPart(prompt)) {
          this.temperature = temperature.toFloat()
          this.topK = 16
          this.maxOutputTokens = maxTokens.coerceIn(32, 1200)
        }
        val response = client().generateContent(request)
        val text = response.candidates.firstOrNull()?.text
        if (text.isNullOrBlank()) done(null, "empty") else done(text, null)
      } catch (e: Throwable) {
        done(null, describe(e))
      }
    }
  }

  /** The error's type, Google's error code when it has one, and the message and cause, so the in-app test shows the real reason. */
  private fun describe(e: Throwable): String {
    // N80: read Google's code directly (looking the method up by name failed once R8 renamed it)
    val code = (e as? GenAiException)?.errorCode?.toString()
    val cause = e.cause?.let { c -> "; cause ${c.javaClass.simpleName}: ${c.message ?: ""}" } ?: ""
    return "${e.javaClass.simpleName}${if (code != null) " (code $code)" else ""}: ${e.message ?: "no message"}$cause".take(400)
  }
}
