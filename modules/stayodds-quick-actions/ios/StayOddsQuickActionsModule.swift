import ExpoModulesCore

/// Home Screen quick actions for JS (build 1.3.4+): the action the app was opened with, and an event for the ones
/// tapped while it is running. Older builds don't have this module, so the JS side simply does nothing there.
public class StayOddsQuickActionsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("StayOddsQuickActions")

    Events("onQuickAction")

    Function("takeInitialAction") { () -> String? in
      QuickActionStore.shared.take()
    }

    OnStartObserving {
      QuickActionStore.shared.setListener { [weak self] action in
        self?.sendEvent("onQuickAction", ["action": action])
      }
    }

    OnStopObserving {
      QuickActionStore.shared.setListener(nil)
    }

    OnDestroy {
      QuickActionStore.shared.setListener(nil)
    }
  }
}
