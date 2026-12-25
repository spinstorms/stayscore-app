import ExpoModulesCore
import StoreKit

/// Subscriptions through the App Store (StoreKit 2), for lib/flightPlus.ts. Nothing here runs unless the paywall is
/// switched on (stayodds.com/data/app-flags.json). There is no account: Apple keeps the record, and `proofs` lets our
/// server check it (supabase/functions/flight-plus in the website repo).
public class StayOddsPurchasesModule: Module {
  private var updates: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("StayOddsPurchases")
    Events("onPurchasesChanged")

    OnStartObserving {
      self.updates?.cancel()
      // renewals, refunds, a purchase approved by a parent, or one made on another device
      self.updates = Task.detached { [weak self] in
        for await r in Transaction.updates {
          if case .verified(let t) = r { await t.finish() }
          self?.sendEvent("onPurchasesChanged", [:])
        }
      }
    }
    OnStopObserving {
      self.updates?.cancel()
      self.updates = nil
    }

    AsyncFunction("products") { (ids: [String]) async -> [[String: Any]] in
      let list = (try? await Product.products(for: ids)) ?? []
      var out: [[String: Any]] = []
      for p in list {
        var row: [String: Any] = ["id": p.id, "price": p.displayPrice, "name": p.displayName]
        if let s = p.subscription {
          row["period"] = Self.period(s.subscriptionPeriod)
          if let o = s.introductoryOffer, o.paymentMode == .freeTrial, await s.isEligibleForIntroOffer {
            row["trialDays"] = Self.days(o.period) * o.periodCount
          }
        }
        out.append(row)
      }
      return out
    }

    /// "bought", "cancelled", "pending" (waiting for a parent or the bank) or "failed"
    AsyncFunction("buy") { (id: String) async -> String in
      guard let p = try? await Product.products(for: [id]).first else { return "failed" }
      do {
        let r: Product.PurchaseResult
        if #available(iOS 17.0, *), let scene = await Self.scene() { r = try await p.purchase(confirmIn: scene) } else { r = try await p.purchase() }
        switch r {
        case .success(let v):
          guard case .verified(let t) = v else { return "failed" }
          await t.finish()
          return "bought"
        case .userCancelled: return "cancelled"
        case .pending: return "pending"
        @unknown default: return "failed"
        }
      } catch {
        return "failed"
      }
    }

    /// the ids this person has now
    AsyncFunction("active") { () async -> [String] in
      var ids: [String] = []
      for await r in Transaction.currentEntitlements {
        if case .verified(let t) = r, t.revocationDate == nil { ids.append(t.productID) }
      }
      return ids
    }

    /// what this person has now, signed by Apple, for the server to check
    AsyncFunction("proofs") { () async -> [String] in
      var out: [String] = []
      for await r in Transaction.currentEntitlements {
        if case .verified(let t) = r, t.revocationDate == nil { out.append(r.jwsRepresentation) }
      }
      return out
    }

    AsyncFunction("restore") { () async -> Bool in
      (try? await AppStore.sync()) != nil
    }

    AsyncFunction("manage") { () async in
      if let s = await Self.scene() { try? await AppStore.showManageSubscriptions(in: s) }
    }
  }

  @MainActor private static func scene() -> UIWindowScene? {
    let all = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return all.first { $0.activationState == .foregroundActive } ?? all.first
  }
  private static func days(_ p: Product.SubscriptionPeriod) -> Int {
    switch p.unit {
    case .day: return p.value
    case .week: return p.value * 7
    case .month: return p.value * 30
    case .year: return p.value * 365
    @unknown default: return p.value
    }
  }
  private static func period(_ p: Product.SubscriptionPeriod) -> String {
    switch p.unit {
    case .year: return "year"
    case .month: return p.value == 12 ? "year" : "month"
    case .week: return "week"
    default: return "day"
    }
  }
}
