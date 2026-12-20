package com.stayodds.wallet

import android.app.Activity
import com.google.android.gms.pay.Pay
import com.google.android.gms.pay.PayApiAvailabilityStatus
import com.google.android.gms.pay.PayClient
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * N204: adds a server-signed Google Wallet pass (the JWT from the wallet-pass function) with Google Wallet's own sheet
 * over StayOdds, instead of opening the pay.google.com save link in a browser. The signing key never leaves the
 * server. Needs the app listed under Wallet console > Additional features > App permissions. The JS side falls back
 * to the save link whenever this says "unavailable" or "error".
 */
class StayOddsWalletModule : Module() {
  private var pending: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("StayOddsWallet")

    AsyncFunction("canSaveGooglePasses") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) { promise.resolve(false); return@AsyncFunction }
      try {
        Pay.getClient(activity)
          .getPayApiAvailabilityStatus(PayClient.RequestType.SAVE_PASSES)
          .addOnSuccessListener { promise.resolve(it == PayApiAvailabilityStatus.AVAILABLE) }
          .addOnFailureListener { promise.resolve(false) }
      } catch (e: Throwable) {
        promise.resolve(false)
      }
    }

    AsyncFunction("savePassesJwt") { jwt: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) { promise.resolve("unavailable"); return@AsyncFunction }
      // one sheet at a time: a second tap while one is open is answered "busy"
      if (pending != null) { promise.resolve("busy"); return@AsyncFunction }
      try {
        pending = promise
        Pay.getClient(activity).savePassesJwt(jwt, activity, REQUEST_CODE)
      } catch (e: Throwable) {
        pending = null
        promise.resolve("error")
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST_CODE) return@OnActivityResult
      val p = pending ?: return@OnActivityResult
      pending = null
      p.resolve(
        when (payload.resultCode) {
          Activity.RESULT_OK -> "added"
          Activity.RESULT_CANCELED -> "cancelled"
          else -> "error" // PayClient.SavePassesResult.API_ERROR / INTERNAL_ERROR: the JS opens the save link instead
        }
      )
    }
  }

  companion object {
    private const val REQUEST_CODE = 8204
  }
}
