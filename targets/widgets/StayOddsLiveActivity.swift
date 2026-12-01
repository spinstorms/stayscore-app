#if canImport(ActivityKit)
import ActivityKit
import SwiftUI
import WidgetKit

private enum LiveBrand {
  static let espresso = Color(red: 0.114, green: 0.098, blue: 0.086)
  static let coral = Color(red: 0.910, green: 0.314, blue: 0.102)
  static let apricot = Color(red: 1.0, green: 0.549, blue: 0.353)
  static let emerald = Color(red: 0.063, green: 0.725, blue: 0.506)
}

@available(iOS 16.2, *)
struct StayOddsTripLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: StayOddsTripAttributes.self) { context in
      // Lock Screen & Notification Banner
      VStack(alignment: .leading, spacing: 8) {
        HStack {
          HStack(spacing: 6) {
            Image(systemName: context.attributes.mode == "flight" ? "airplane" : "building.2.fill")
              .font(.system(size: 12, weight: .bold))
              .foregroundStyle(LiveBrand.apricot)
            Text(context.attributes.tripName.uppercased())
              .font(.system(size: 10, weight: .heavy))
              .foregroundStyle(LiveBrand.apricot)
              .lineLimit(1)
          }
          Spacer()
          if context.state.hasStarlink {
            HStack(spacing: 4) {
              Image(systemName: "wifi")
                .font(.system(size: 9, weight: .bold))
              Text("STARLINK")
                .font(.system(size: 9, weight: .black))
            }
            .foregroundStyle(LiveBrand.emerald)
            .padding(.horizontal, 7).padding(.vertical, 3)
            .background(LiveBrand.emerald.opacity(0.18), in: Capsule())
          }
          if let odds = context.state.stayOdds {
            Text("\(odds)%")
              .font(.system(size: 11, weight: .black, design: .rounded))
              .foregroundStyle(.white)
              .padding(.horizontal, 7).padding(.vertical, 3)
              .background(LiveBrand.coral, in: Capsule())
          }
        }

        HStack(alignment: .bottom) {
          VStack(alignment: .leading, spacing: 2) {
            Text(context.attributes.title)
              .font(.system(size: 16, weight: .black))
              .foregroundStyle(.white)
              .lineLimit(1)
            Text(context.state.subtitle)
              .font(.system(size: 12, weight: .semibold))
              .foregroundStyle(.white.opacity(0.75))
              .lineLimit(1)
          }
          Spacer()
          VStack(alignment: .trailing, spacing: 1) {
            Text(context.state.statusLabel)
              .font(.system(size: 9, weight: .heavy))
              .foregroundStyle(LiveBrand.apricot)
            Text(context.state.targetDate, style: .relative)
              .font(.system(size: 15, weight: .black, design: .rounded))
              .foregroundStyle(.white)
              .monospacedDigit()
          }
        }
      }
      .padding(14)
      .activityBackgroundTint(LiveBrand.espresso)
      .activitySystemActionForegroundColor(.white)
      .widgetURL(URL(string: context.attributes.deepLink))
    } dynamicIsland: { context in
      DynamicIsland {
        // Expanded Dynamic Island
        DynamicIslandExpandedRegion(.leading) {
          VStack(alignment: .leading, spacing: 2) {
            Image(systemName: context.attributes.mode == "flight" ? "airplane.departure" : "sparkles")
              .font(.system(size: 16, weight: .bold))
              .foregroundStyle(LiveBrand.coral)
            if let code = context.attributes.flightCode {
              Text(code)
                .font(.system(size: 12, weight: .black, design: .rounded))
                .foregroundStyle(.white)
            } else if let odds = context.state.stayOdds {
              Text("\(odds)%")
                .font(.system(size: 13, weight: .black, design: .rounded))
                .foregroundStyle(LiveBrand.apricot)
            }
          }
          .padding(.leading, 4)
        }
        DynamicIslandExpandedRegion(.trailing) {
          VStack(alignment: .trailing, spacing: 2) {
            Text(context.state.statusLabel)
              .font(.system(size: 9, weight: .heavy))
              .foregroundStyle(LiveBrand.apricot)
            Text(context.state.targetDate, style: .relative)
              .font(.system(size: 14, weight: .black, design: .rounded))
              .foregroundStyle(.white)
              .monospacedDigit()
          }
          .padding(.trailing, 4)
        }
        DynamicIslandExpandedRegion(.bottom) {
          HStack {
            VStack(alignment: .leading, spacing: 2) {
              Text(context.attributes.title)
                .font(.system(size: 14, weight: .black))
                .foregroundStyle(.white)
                .lineLimit(1)
              Text(context.state.subtitle)
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(.white.opacity(0.72))
                .lineLimit(1)
            }
            Spacer()
            if context.state.hasStarlink {
              HStack(spacing: 3) {
                Image(systemName: "wifi").font(.system(size: 9, weight: .bold))
                Text("Starlink").font(.system(size: 10, weight: .bold))
              }
              .foregroundStyle(LiveBrand.emerald)
              .padding(.horizontal, 8).padding(.vertical, 4)
              .background(LiveBrand.emerald.opacity(0.2), in: Capsule())
            }
          }
          .padding(.horizontal, 4)
        }
      } compactLeading: {
        HStack(spacing: 4) {
          Image(systemName: context.attributes.mode == "flight" ? "airplane" : "building.2.fill")
            .font(.system(size: 11, weight: .bold))
            .foregroundStyle(LiveBrand.coral)
          if let code = context.attributes.flightCode {
            Text(code)
              .font(.system(size: 11, weight: .black, design: .rounded))
              .foregroundStyle(.white)
          } else if let odds = context.state.stayOdds {
            Text("\(odds)%")
              .font(.system(size: 11, weight: .black, design: .rounded))
              .foregroundStyle(LiveBrand.apricot)
          }
        }
      } compactTrailing: {
        Text(context.state.targetDate, style: .relative)
          .font(.system(size: 11, weight: .bold, design: .rounded))
          .foregroundStyle(context.state.hasStarlink ? LiveBrand.emerald : LiveBrand.apricot)
          .monospacedDigit()
          .frame(maxWidth: 54)
      } minimal: {
        Image(systemName: context.attributes.mode == "flight" ? "airplane" : "sparkles")
          .font(.system(size: 12, weight: .bold))
          .foregroundStyle(LiveBrand.coral)
      }
      .widgetURL(URL(string: context.attributes.deepLink))
    }
  }
}
#endif
