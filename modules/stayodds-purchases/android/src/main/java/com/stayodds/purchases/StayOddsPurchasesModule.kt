package com.stayodds.purchases

import android.content.Intent
import android.net.Uri
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClient.BillingResponseCode
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.ConsumeParams
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Subscriptions through Google Play, for lib/flightPlus.ts. The same calls as the iPhone module. Google Play is only
 * contacted when one of them is called: when the paywall is switched on, or when Settings opens (lib/support.ts).
 *
 * Tips (ids with ".tip.") are one-off products, used up at once so the same one can be given again (N336).
 */
class StayOddsPurchasesModule : Module() {
  private var client: BillingClient? = null
  private var buying: Promise? = null
  private val found = HashMap<String, ProductDetails>()
  private fun isTip(id: String) = ".tip." in id

  override fun definition() = ModuleDefinition {
    Name("StayOddsPurchases")
    Events("onPurchasesChanged")

    AsyncFunction("products") { ids: List<String>, promise: Promise ->
      withClient({ promise.resolve(emptyList<Any>()) }) { c ->
        // Google answers for one kind at a time; the app never asks for both together
        val tips = ids.any { isTip(it) }
        val kind = if (tips) BillingClient.ProductType.INAPP else BillingClient.ProductType.SUBS
        if (tips) useUpTips(c)
        val params = QueryProductDetailsParams.newBuilder()
          .setProductList(ids.filter { isTip(it) == tips }.map { QueryProductDetailsParams.Product.newBuilder().setProductId(it).setProductType(kind).build() })
          .build()
        c.queryProductDetailsAsync(params) { _, r ->
          r.productDetailsList.forEach { found[it.productId] = it }
          promise.resolve(r.productDetailsList.mapNotNull { row(it) })
        }
      }
    }

    AsyncFunction("buy") { id: String, promise: Promise ->
      val activity = appContext.currentActivity
      val details = found[id]
      val offer = details?.let { bestOffer(it) }
      if (activity == null || details == null || (offer == null && !isTip(id)) || buying != null) {
        promise.resolve("failed")
      } else {
        withClient({ promise.resolve("failed") }) { c ->
          buying = promise
          val params = BillingFlowParams.newBuilder()
            .setProductDetailsParamsList(listOf(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(details).apply { offer?.let { setOfferToken(it.offerToken) } }.build()))
            .build()
          activity.runOnUiThread {
            val r = c.launchBillingFlow(activity, params)
            if (r.responseCode != BillingResponseCode.OK) finish(if (r.responseCode == BillingResponseCode.ITEM_ALREADY_OWNED) "bought" else "failed")
          }
        }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("active") { promise: Promise -> owned { ids -> if (ids == null) promise.reject("offline", "Google Play did not answer", null) else promise.resolve(ids) } }

    /** Google's token for each subscription, for our server to check with Google */
    AsyncFunction("proofs") { promise: Promise -> paid { list -> promise.resolve(list.orEmpty().map { it.purchaseToken }) } }

    AsyncFunction("restore") { promise: Promise -> owned { ids -> promise.resolve(ids != null) } }

    AsyncFunction("manage") {
      val c = appContext.reactContext
      if (c != null) {
        val i = Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/account/subscriptions?package=${c.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { c.startActivity(i) }
      }
      Unit
    }

    OnDestroy {
      client?.endConnection()
      client = null
    }
  }

  private fun finish(result: String) {
    buying?.resolve(result)
    buying = null
  }

  /** what this Google account has now; Google cancels a purchase that isn't acknowledged within three days */
  private fun owned(done: (List<String>?) -> Unit) = paid { list -> done(list?.flatMap { it.products }) }

  private fun paid(done: (List<Purchase>?) -> Unit) {
    withClient({ done(null) }) { c ->
      c.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build()) { r, list ->
        if (r.responseCode != BillingResponseCode.OK) {
          done(null)
        } else {
          val paid = list.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }
          paid.forEach { acknowledge(c, it) }
          done(paid)
        }
      }
    }
  }

  /** a tip whose thank-you never finished (the app closed, or the bank said yes later): Google gives the money back after three days otherwise */
  private fun useUpTips(c: BillingClient) {
    c.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()) { r, list ->
      if (r.responseCode == BillingResponseCode.OK) list.filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }.forEach { acknowledge(c, it) }
    }
  }

  private fun acknowledge(c: BillingClient, p: Purchase) {
    if (p.products.any { isTip(it) }) {
      c.consumeAsync(ConsumeParams.newBuilder().setPurchaseToken(p.purchaseToken).build()) { _, _ -> }
      return
    }
    if (p.isAcknowledged) return
    c.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.purchaseToken).build()) { }
  }

  private fun withClient(fail: () -> Unit, ready: (BillingClient) -> Unit) {
    val context = appContext.reactContext ?: return fail()
    val c = client ?: BillingClient.newBuilder(context)
      .setListener { r, list ->
        when (r.responseCode) {
          BillingResponseCode.OK -> {
            val paid = list.orEmpty().filter { it.purchaseState == Purchase.PurchaseState.PURCHASED }
            client?.let { cl -> paid.forEach { acknowledge(cl, it) } }
            finish(if (paid.isNotEmpty()) "bought" else "pending")
            sendEvent("onPurchasesChanged", emptyMap<String, Any>())
          }
          BillingResponseCode.USER_CANCELED -> finish("cancelled")
          BillingResponseCode.ITEM_ALREADY_OWNED -> finish("bought")
          else -> finish("failed")
        }
      }
      .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
      .enableAutoServiceReconnection()
      .build()
      .also { client = it }
    if (c.isReady) return ready(c)
    var answered = false
    c.startConnection(object : BillingClientStateListener {
      override fun onBillingSetupFinished(r: BillingResult) {
        if (answered) return
        answered = true
        if (r.responseCode == BillingResponseCode.OK) ready(c) else fail()
      }
      override fun onBillingServiceDisconnected() {
        if (answered) return
        answered = true
        fail()
      }
    })
  }

  /** the offer with a free trial when this person can have one, else the plain price */
  private fun bestOffer(d: ProductDetails): ProductDetails.SubscriptionOfferDetails? {
    val all = d.subscriptionOfferDetails ?: return null
    return all.firstOrNull { o -> o.pricingPhases.pricingPhaseList.any { it.priceAmountMicros == 0L } } ?: all.firstOrNull { it.offerId == null } ?: all.firstOrNull()
  }

  private fun row(d: ProductDetails): Map<String, Any>? {
    d.oneTimePurchaseOfferDetails?.let { return mapOf("id" to d.productId, "name" to d.name, "price" to it.formattedPrice) }
    val phases = bestOffer(d)?.pricingPhases?.pricingPhaseList ?: return null
    val price = phases.lastOrNull { it.priceAmountMicros > 0L } ?: return null
    val out = HashMap<String, Any>()
    out["id"] = d.productId
    out["name"] = d.name
    out["price"] = price.formattedPrice
    out["period"] = when {
      price.billingPeriod.endsWith("Y") || price.billingPeriod == "P12M" -> "year"
      price.billingPeriod.endsWith("M") -> "month"
      price.billingPeriod.endsWith("W") -> "week"
      else -> "day"
    }
    phases.firstOrNull { it.priceAmountMicros == 0L }?.let { t -> days(t.billingPeriod)?.let { out["trialDays"] = it * t.billingCycleCount.coerceAtLeast(1) } }
    return out
  }

  /** "P1W" or "P7D" -> 7 */
  private fun days(p: String): Int? {
    val m = Regex("^P(\\d+)([DWMY])$").find(p) ?: return null
    return m.groupValues[1].toInt() * when (m.groupValues[2]) { "D" -> 1; "W" -> 7; "M" -> 30; else -> 365 }
  }
}
