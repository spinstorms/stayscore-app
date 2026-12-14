package com.stayodds.translate

import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.TranslateRemoteModel
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.TranslatorOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * On-device translation with Google ML Kit (free). Each language is a one-time download of about 30 MB, after which
 * it works offline. JS: requireOptionalNativeModule('StayOddsTranslate') in lib/translate.ts.
 */
class StayOddsTranslateModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("StayOddsTranslate")

    Function("isAvailable") { true }

    AsyncFunction("languageStatus") { from: String, to: String, promise: Promise ->
      val src = mlLang(from)
      val dst = mlLang(to)
      if (src == null || dst == null) {
        promise.resolve("unsupported")
        return@AsyncFunction
      }
      allDownloaded(listOf(src, dst)) { ok -> promise.resolve(if (ok) "installed" else "supported") }
    }

    AsyncFunction("translateBatch") { texts: List<String>, from: String, to: String, allowDownload: Boolean, promise: Promise ->
      val src = mlLang(from)
      val dst = mlLang(to)
      if (src == null || dst == null) {
        promise.resolve(null)
        return@AsyncFunction
      }
      if (texts.isEmpty()) {
        promise.resolve(emptyList<String>())
        return@AsyncFunction
      }
      allDownloaded(listOf(src, dst)) { ready ->
        if (!ready && !allowDownload) {
          promise.resolve(null)
          return@allDownloaded
        }
        val translator = Translation.getClient(
          TranslatorOptions.Builder().setSourceLanguage(src).setTargetLanguage(dst).build()
        )
        translator.downloadModelIfNeeded(DownloadConditions.Builder().build())
          .onSuccessTask { _ ->
            val jobs: List<Task<String>> = texts.map { translator.translate(it) }
            Tasks.whenAllSuccess<String>(jobs)
          }
          .addOnSuccessListener { out ->
            translator.close()
            promise.resolve(out)
          }
          .addOnFailureListener {
            translator.close()
            promise.resolve(null)
          }
      }
    }
  }

  /** "zh-Hans" / "pt-BR" style tags down to what ML Kit knows; null when ML Kit has no model for it. */
  private fun mlLang(code: String): String? {
    val base = code.trim().lowercase().substringBefore('-').substringBefore('_')
    if (base.isEmpty()) return null
    return TranslateLanguage.fromLanguageTag(base)
  }

  private fun allDownloaded(langs: List<String>, done: (Boolean) -> Unit) {
    // English is built in; the others need their model on the phone
    val needed = langs.filter { it != TranslateLanguage.ENGLISH }.toSet()
    if (needed.isEmpty()) {
      done(true)
      return
    }
    RemoteModelManager.getInstance()
      .getDownloadedModels(TranslateRemoteModel::class.java)
      .addOnSuccessListener { models ->
        val have = models.map { it.language }.toSet()
        done(have.containsAll(needed))
      }
      .addOnFailureListener { done(false) }
  }
}
