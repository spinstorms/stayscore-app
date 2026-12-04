#if canImport(ActivityKit)
import ActivityKit
import SwiftUI
import UIKit
import WidgetKit

private enum LiveBrand {
  static let espresso = Color(red: 0.078, green: 0.071, blue: 0.063)
  static let coral = Color(red: 0.910, green: 0.314, blue: 0.102)
  static let apricot = Color(red: 1.0, green: 0.549, blue: 0.353)
  static let peach = Color(red: 1.0, green: 0.702, blue: 0.561)
  static let emerald = Color(red: 0.063, green: 0.725, blue: 0.506)
  static let sand = Color(red: 0.788, green: 0.749, blue: 0.702)
}

@available(iOS 16.2, *)
private struct LiveModel {
  let context: ActivityViewContext<StayOddsTripAttributes>
  var a: StayOddsTripAttributes { context.attributes }
  var s: StayOddsTripAttributes.ContentState { context.state }
  var isFlight: Bool { a.mode == "flight" }
  var depart: Date? { s.departAt }
  var arrive: Date? { s.arriveAt ?? (isFlight ? s.targetDate : nil) }
  var hasRoute: Bool { isFlight && a.fromCode != nil && a.toCode != nil }
  var beforeDeparture: Bool { (depart ?? .distantPast) > Date() }
  /** where the plane sits on the path right now (0…1) */
  var progress: Double {
    guard let d = depart, let r = arrive, r > d else { return beforeDeparture ? 0 : 0.5 }
    return min(1, max(0, Date().timeIntervalSince(d) / r.timeIntervalSince(d)))
  }
  var photo: UIImage? { SharedArtwork.picture(imageKey: a.imageKey, regionKey: a.regionKey) }
  /** boarding (last 45 min before departure), air, landed (stale after landing), stay (at the hotel) */
  var phase: String {
    if let p = s.phase { return p }
    if a.mode == "stay" { return "stay" }
    guard isFlight else { return a.arrival == "drive" ? "drive" : "checkin" }
    if context.isStale || (arrive.map { $0 < Date() } ?? false) { return "landed" }
    if let d = depart, d > Date(), d.timeIntervalSinceNow < 45 * 60 { return "boarding" }
    return beforeDeparture ? "before" : "air"
  }
  var isDemo: Bool { s.statusLabel.uppercased() == "DEMO" }
}

/// Flighty-style route: departure code + time, a curved dotted path with the flown part in coral and the plane on it,
/// arrival code + time. The bar underneath is a system progress view, so it keeps moving on its own between updates.
@available(iOS 16.2, *)
private struct FlightPath: View {
  let progress: Double
  let depart: Date?
  let arrive: Date?
  var height: CGFloat = 34

  var body: some View {
    VStack(spacing: 5) {
      GeometryReader { geo in
        let w = geo.size.width
        let h = geo.size.height
        let start = CGPoint(x: 4, y: h - 4)
        let end = CGPoint(x: w - 4, y: h - 4)
        let ctrl = CGPoint(x: w / 2, y: -h * 0.55)
        let p = progress
        // point and tangent on the quadratic curve
        let pt = CGPoint(
          x: (1 - p) * (1 - p) * start.x + 2 * (1 - p) * p * ctrl.x + p * p * end.x,
          y: (1 - p) * (1 - p) * start.y + 2 * (1 - p) * p * ctrl.y + p * p * end.y
        )
        let dx = 2 * (1 - p) * (ctrl.x - start.x) + 2 * p * (end.x - ctrl.x)
        let dy = 2 * (1 - p) * (ctrl.y - start.y) + 2 * p * (end.y - ctrl.y)
        let angle = Angle(radians: atan2(Double(dy), Double(dx)))
        ZStack {
          Path { path in
            path.move(to: start)
            path.addQuadCurve(to: end, control: ctrl)
          }
          .stroke(Color.white.opacity(0.28), style: StrokeStyle(lineWidth: 2, lineCap: .round, dash: [2, 5]))
          Path { path in
            path.move(to: start)
            path.addQuadCurve(to: end, control: ctrl)
          }
          .trim(from: 0, to: p)
          .stroke(LinearGradient(colors: [LiveBrand.apricot, LiveBrand.coral], startPoint: .leading, endPoint: .trailing), style: StrokeStyle(lineWidth: 3, lineCap: .round))
          Circle().fill(LiveBrand.apricot).frame(width: 7, height: 7).position(start)
          Circle().stroke(Color.white.opacity(0.7), lineWidth: 2).frame(width: 7, height: 7).position(end)
          ZStack {
            Circle().fill(LiveBrand.coral).frame(width: 22, height: 22)
              .shadow(color: LiveBrand.coral.opacity(0.7), radius: 5)
            Image(systemName: "airplane")
              .font(.system(size: 11, weight: .black))
              .foregroundStyle(.white)
              .rotationEffect(angle)
          }
          .position(pt)
        }
      }
      .frame(height: height)
      if let d = depart, let r = arrive, r > d {
        ProgressView(timerInterval: d...r, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
          .progressViewStyle(.linear)
          .tint(LiveBrand.coral)
          .labelsHidden()
          .frame(height: 3)
          .opacity(0.9)
      }
    }
  }
}

@available(iOS 16.2, *)
private struct CodeBlock: View {
  let code: String
  let time: String?
  let city: String?
  let alignment: HorizontalAlignment
  var big: CGFloat = 26

  var body: some View {
    VStack(alignment: alignment, spacing: 0) {
      Text(code)
        .font(.system(size: big, weight: .black, design: .rounded))
        .foregroundStyle(.white)
        .minimumScaleFactor(0.7)
        .lineLimit(1)
      if let time {
        Text(time)
          .font(.system(size: 13, weight: .bold, design: .rounded))
          .foregroundStyle(LiveBrand.peach)
          .monospacedDigit()
      }
      if let city {
        Text(city)
          .font(.system(size: 10, weight: .semibold))
          .foregroundStyle(LiveBrand.sand)
          .lineLimit(1)
      }
    }
  }
}

/// The destination photo behind the Lock Screen card, darkened so the text always reads.
@available(iOS 16.2, *)
private struct PhotoBackdrop: View {
  let image: UIImage?
  var body: some View {
    ZStack {
      LiveBrand.espresso
      if let image {
        Image(uiImage: image)
          .resizable()
          .scaledToFill()
          .opacity(0.55)
        LinearGradient(
          colors: [LiveBrand.espresso.opacity(0.92), LiveBrand.espresso.opacity(0.55), LiveBrand.espresso.opacity(0.9)],
          startPoint: .leading, endPoint: .trailing
        )
      }
    }
  }
}

@available(iOS 16.2, *)
private struct StatusPill: View {
  let text: String
  var color: Color = LiveBrand.coral
  var body: some View {
    Text(text.uppercased())
      .font(.system(size: 9.5, weight: .black))
      .foregroundStyle(.white)
      .padding(.horizontal, 7).padding(.vertical, 3)
      .background(color, in: Capsule())
  }
}

// MARK: Lock Screen

@available(iOS 16.2, *)
private struct FlightLockScreen: View {
  let m: LiveModel
  var body: some View {
    VStack(spacing: 8) {
      HStack(spacing: 6) {
        // the airline's and the aircraft maker's own logos instead of a generic plane, when bundled
        if SharedArtwork.logo(m.a.airlineLogoKey) != nil || SharedArtwork.logo(m.a.aircraftLogoKey) != nil {
          FlightLogoStrip(airlineKey: m.a.airlineLogoKey, aircraftKey: m.a.aircraftLogoKey, aircraft: nil, height: 12)
        } else {
          Image(systemName: "airplane")
            .font(.system(size: 11, weight: .black))
            .foregroundStyle(LiveBrand.apricot)
        }
        Text([m.a.flightCode, m.a.tripName.replacingOccurrences(of: " · demo", with: "")].compactMap { $0 }.joined(separator: " · ").uppercased())
          .font(.system(size: 10, weight: .heavy))
          .foregroundStyle(LiveBrand.apricot)
          .lineLimit(1)
        Spacer(minLength: 4)
        if m.s.hasStarlink { StatusPill(text: "Starlink", color: LiveBrand.emerald) }
        StatusPill(text: m.isDemo ? "Demo" : (m.beforeDeparture ? "On time" : "In the air"), color: m.isDemo ? LiveBrand.coral : LiveBrand.emerald)
      }
      HStack(alignment: .center, spacing: 10) {
        CodeBlock(code: m.a.fromCode ?? "", time: m.a.departTime, city: m.a.fromCity, alignment: .leading)
        FlightPath(progress: m.progress, depart: m.depart, arrive: m.arrive)
        CodeBlock(code: m.a.toCode ?? "", time: m.a.arriveTime, city: m.a.toCity, alignment: .trailing)
      }
      HStack(alignment: .firstTextBaseline) {
        VStack(alignment: .leading, spacing: 0) {
          Text(m.beforeDeparture ? "DEPARTS IN" : "LANDS IN")
            .font(.system(size: 9, weight: .heavy))
            .foregroundStyle(LiveBrand.sand)
          Text(timerInterval: Date()...max(Date(), m.beforeDeparture ? (m.depart ?? m.s.targetDate) : (m.arrive ?? m.s.targetDate)), countsDown: true)
            .font(.system(size: 20, weight: .black, design: .rounded))
            .foregroundStyle(.white)
            .monospacedDigit()
        }
        Spacer()
        VStack(alignment: .trailing, spacing: 0) {
          if let home = m.s.homeArrive {
            Text(home)
              .font(.system(size: 11, weight: .bold))
              .foregroundStyle(LiveBrand.peach)
              .lineLimit(1)
          }
          if let odds = m.s.stayOdds {
            Text(m.a.title.contains("→") ? "Next stay · \(odds)%" : "\(m.a.title) · \(odds)%")
              .font(.system(size: 11, weight: .semibold))
              .foregroundStyle(.white.opacity(0.8))
              .lineLimit(1)
          }
        }
      }
    }
    .padding(14)
  }
}

@available(iOS 16.2, *)
private struct StayLockScreen: View {
  let m: LiveModel
  var body: some View {
    HStack(spacing: 12) {
      ZStack(alignment: .bottomLeading) {
        if let img = m.photo {
          Image(uiImage: img).resizable().scaledToFill()
        } else {
          LiveBrand.coral.opacity(0.3)
        }
        if let odds = m.s.stayOdds {
          Text("\(odds)%")
            .font(.system(size: 17, weight: .black, design: .rounded))
            .foregroundStyle(.white)
            .padding(.horizontal, 6).padding(.vertical, 2)
            .background(LiveBrand.coral, in: RoundedRectangle(cornerRadius: 8))
            .padding(5)
        }
      }
      .frame(width: 84, height: 84)
      .clipShape(RoundedRectangle(cornerRadius: 16))
      VStack(alignment: .leading, spacing: 3) {
        HStack(spacing: 5) {
          if m.isFlight, let logo = SharedArtwork.logo(m.a.airlineLogoKey) {
            Image(uiImage: logo).resizable().scaledToFit().frame(height: 10)
              .padding(.horizontal, 5).padding(.vertical, 2).background(Capsule().fill(Color.white))
          } else {
            Image(systemName: m.isFlight ? "airplane" : "car.fill")
              .font(.system(size: 10, weight: .black))
          }
          Text(m.a.tripName.uppercased()).font(.system(size: 10, weight: .heavy)).lineLimit(1)
        }
        .foregroundStyle(LiveBrand.apricot)
        Text(m.a.title)
          .font(.system(size: 16, weight: .black))
          .foregroundStyle(.white)
          .lineLimit(1)
        Text(m.s.subtitle)
          .font(.system(size: 11.5, weight: .semibold))
          .foregroundStyle(.white.opacity(0.75))
          .lineLimit(1)
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Text(m.s.statusLabel.uppercased())
            .font(.system(size: 9, weight: .heavy))
            .foregroundStyle(LiveBrand.sand)
          Text(timerInterval: Date()...max(Date(), m.s.targetDate), countsDown: true)
            .font(.system(size: 18, weight: .black, design: .rounded))
            .foregroundStyle(.white)
            .monospacedDigit()
          if let n = m.a.nights {
            Spacer()
            HStack(spacing: 3) {
              ForEach(0..<min(n, 7), id: \.self) { _ in
                Circle().fill(LiveBrand.apricot).frame(width: 5, height: 5)
              }
            }
          }
        }
      }
      Spacer(minLength: 0)
    }
    .padding(12)
  }
}

@available(iOS 16.2, *)
private struct InfoCell: View {
  let label: String
  let value: String
  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(label).font(.system(size: 9, weight: .heavy)).foregroundStyle(LiveBrand.sand)
      Text(value).font(.system(size: 24, weight: .black, design: .rounded)).foregroundStyle(.white).minimumScaleFactor(0.6).lineLimit(1)
    }
  }
}

/// Last 45 minutes before take-off: gate, seat and terminal big, boarding countdown.
@available(iOS 16.2, *)
private struct BoardingLockScreen: View {
  let m: LiveModel
  var body: some View {
    VStack(spacing: 9) {
      HStack(spacing: 6) {
        if let logo = SharedArtwork.logo(m.a.airlineLogoKey) {
          Image(uiImage: logo).resizable().scaledToFit().frame(height: 12)
            .padding(.horizontal, 6).padding(.vertical, 3).background(Capsule().fill(Color.white))
        } else {
          Image(systemName: "airplane.departure").font(.system(size: 11, weight: .black)).foregroundStyle(LiveBrand.apricot)
        }
        Text("BOARDING · \(m.a.flightCode ?? "") · \(m.a.fromCode ?? "") → \(m.a.toCode ?? "")")
          .font(.system(size: 10, weight: .heavy)).foregroundStyle(LiveBrand.apricot).lineLimit(1)
        Spacer(minLength: 4)
        StatusPill(text: m.isDemo ? "Demo" : "Boarding", color: LiveBrand.coral)
      }
      HStack(alignment: .top, spacing: 18) {
        InfoCell(label: "GATE", value: m.s.gate ?? "—")
        InfoCell(label: "SEAT", value: m.a.seat ?? "—")
        if let term = m.a.terminal { InfoCell(label: "TERMINAL", value: term) }
        Spacer()
        VStack(alignment: .trailing, spacing: 0) {
          Text("DEPARTS IN").font(.system(size: 9, weight: .heavy)).foregroundStyle(LiveBrand.sand)
          Text(timerInterval: Date()...max(Date(), m.depart ?? m.s.targetDate), countsDown: true)
            .font(.system(size: 24, weight: .black, design: .rounded)).foregroundStyle(LiveBrand.apricot).monospacedDigit()
        }
      }
      FlightPath(progress: 0, depart: m.depart, arrive: m.arrive, height: 20)
    }
    .padding(14)
  }
}

/// After landing: "Welcome to Bangkok", the landing time and the hotel, tap for directions.
@available(iOS 16.2, *)
private struct LandedLockScreen: View {
  let m: LiveModel
  var body: some View {
    HStack(spacing: 12) {
      VStack(alignment: .leading, spacing: 3) {
        HStack(spacing: 5) {
          Image(systemName: "airplane.arrival").font(.system(size: 11, weight: .black))
          Text("LANDED · \(m.a.flightCode ?? "")").font(.system(size: 10, weight: .heavy)).lineLimit(1)
        }
        .foregroundStyle(LiveBrand.emerald)
        Text("Welcome to \(m.a.toCity ?? m.a.toCode ?? "")")
          .font(.system(size: 22, weight: .black)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
        if let t = m.a.arriveTime {
          Text("Landed \(t) local\(m.s.homeArrive.map { " · \($0)" } ?? "")")
            .font(.system(size: 12, weight: .semibold)).foregroundStyle(LiveBrand.peach).lineLimit(1)
        }
        HStack(spacing: 5) {
          Image(systemName: "location.fill").font(.system(size: 10, weight: .bold))
          Text(m.a.title.contains("→") ? "Tap for directions to your hotel" : "\(m.a.title)\(m.s.stayOdds.map { " · \($0)%" } ?? "") · tap for directions")
            .font(.system(size: 11.5, weight: .bold)).lineLimit(1)
        }
        .foregroundStyle(.white.opacity(0.85))
      }
      Spacer(minLength: 0)
    }
    .padding(14)
  }
}

/// At the hotel: "Night 1 of 3", the score and the countdown to check-out, nights as dots.
@available(iOS 16.2, *)
private struct NightsLockScreen: View {
  let m: LiveModel
  var body: some View {
    let n = max(1, m.a.nights ?? 1)
    let i = min(n, max(1, m.s.nightIndex ?? 1))
    VStack(alignment: .leading, spacing: 6) {
      HStack(spacing: 6) {
        Image(systemName: "moon.stars.fill").font(.system(size: 11, weight: .black)).foregroundStyle(LiveBrand.apricot)
        Text("NIGHT \(i) OF \(n) · \(m.a.tripName.uppercased())").font(.system(size: 10, weight: .heavy)).foregroundStyle(LiveBrand.apricot).lineLimit(1)
        Spacer()
        if let odds = m.s.stayOdds { StatusPill(text: "\(odds)% StayOdds") }
      }
      Text(m.a.title).font(.system(size: 20, weight: .black)).foregroundStyle(.white).lineLimit(1)
      HStack(alignment: .center) {
        HStack(spacing: 5) {
          ForEach(1...min(n, 10), id: \.self) { k in
            Capsule().fill(k <= i ? LiveBrand.coral : Color.white.opacity(0.25)).frame(width: k == i ? 18 : 8, height: 8)
          }
        }
        Spacer()
        VStack(alignment: .trailing, spacing: 0) {
          Text(m.s.statusLabel.uppercased()).font(.system(size: 9, weight: .heavy)).foregroundStyle(LiveBrand.sand)
          Text(timerInterval: Date()...max(Date(), m.s.targetDate), countsDown: true)
            .font(.system(size: 18, weight: .black, design: .rounded)).foregroundStyle(.white).monospacedDigit()
        }
      }
    }
    .padding(14)
  }
}

/// No flight or drive planned: "Checking in at …" over a big photo of the hotel, its score and the countdown to check-in.
@available(iOS 16.2, *)
private struct CheckInLockScreen: View {
  let m: LiveModel
  var body: some View {
    let n = m.a.nights ?? 0
    VStack(alignment: .leading, spacing: 5) {
      HStack(spacing: 6) {
        Image(systemName: "key.fill").font(.system(size: 11, weight: .black)).foregroundStyle(LiveBrand.apricot)
        Text("CHECK-IN · \(m.a.tripName.uppercased())").font(.system(size: 10, weight: .heavy)).foregroundStyle(LiveBrand.apricot).lineLimit(1)
        Spacer(minLength: 4)
        if let odds = m.s.stayOdds {
          Text("\(odds)%")
            .font(.system(size: 15, weight: .black, design: .rounded))
            .foregroundStyle(.white)
            .padding(.horizontal, 8).padding(.vertical, 2)
            .background(LiveBrand.coral, in: Capsule())
        }
      }
      Text("Checking in at")
        .font(.system(size: 12, weight: .semibold)).foregroundStyle(LiveBrand.sand)
      Text(m.a.title)
        .font(.system(size: 21, weight: .black)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.7)
      HStack(alignment: .firstTextBaseline) {
        Text(m.s.subtitle).font(.system(size: 11.5, weight: .semibold)).foregroundStyle(.white.opacity(0.8)).lineLimit(1)
        Spacer()
        Text(timerInterval: Date()...max(Date(), m.s.targetDate), countsDown: true)
          .font(.system(size: 20, weight: .black, design: .rounded)).foregroundStyle(LiveBrand.apricot).monospacedDigit()
      }
      if n > 0 {
        HStack(spacing: 4) {
          ForEach(0..<min(n, 10), id: \.self) { _ in Circle().fill(Color.white.opacity(0.6)).frame(width: 5, height: 5) }
          Text("\(n) \(n == 1 ? "night" : "nights")").font(.system(size: 10, weight: .bold)).foregroundStyle(.white.opacity(0.75))
        }
      }
    }
    .padding(14)
  }
}

// MARK: Widget

@available(iOS 16.2, *)
struct StayOddsTripLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: StayOddsTripAttributes.self) { context in
      let m = LiveModel(context: context)
      Group {
        switch m.phase {
        case "stay": NightsLockScreen(m: m)
        case "checkin": CheckInLockScreen(m: m)
        case "landed": LandedLockScreen(m: m)
        case "boarding" where m.hasRoute: BoardingLockScreen(m: m)
        default:
          if m.hasRoute { FlightLockScreen(m: m) } else { StayLockScreen(m: m) }
        }
      }
      .background(PhotoBackdrop(image: (m.hasRoute || m.phase == "stay" || m.phase == "landed" || m.phase == "checkin") ? m.photo : nil))
      .activityBackgroundTint(LiveBrand.espresso)
      .activitySystemActionForegroundColor(.white)
      .widgetURL(URL(string: context.attributes.deepLink))
    } dynamicIsland: { context in
      let m = LiveModel(context: context)
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          if m.hasRoute {
            CodeBlock(code: m.a.fromCode ?? "", time: m.a.departTime, city: nil, alignment: .leading, big: 22)
              .padding(.leading, 6)
          } else if let img = m.photo {
            Image(uiImage: img).resizable().scaledToFill()
              .frame(width: 52, height: 52)
              .clipShape(RoundedRectangle(cornerRadius: 12))
          }
        }
        DynamicIslandExpandedRegion(.trailing) {
          if m.hasRoute {
            CodeBlock(code: m.a.toCode ?? "", time: m.a.arriveTime, city: nil, alignment: .trailing, big: 22)
              .padding(.trailing, 6)
          } else if let odds = m.s.stayOdds {
            VStack(alignment: .trailing, spacing: 0) {
              Text("\(odds)%")
                .font(.system(size: 24, weight: .black, design: .rounded))
                .foregroundStyle(LiveBrand.apricot)
              Text("STAYODDS").font(.system(size: 8, weight: .heavy)).foregroundStyle(LiveBrand.sand)
            }
          }
        }
        DynamicIslandExpandedRegion(.center) {
          if m.hasRoute {
            Text([m.a.flightCode, m.isDemo ? "DEMO" : nil].compactMap { $0 }.joined(separator: " · "))
              .font(.system(size: 11, weight: .heavy))
              .foregroundStyle(LiveBrand.apricot)
          } else {
            Text(m.a.title)
              .font(.system(size: 14, weight: .black))
              .foregroundStyle(.white)
              .lineLimit(1)
          }
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(spacing: 6) {
            if m.hasRoute {
              FlightPath(progress: m.progress, depart: m.depart, arrive: m.arrive, height: 26)
            }
            HStack(alignment: .firstTextBaseline) {
              Text(m.hasRoute ? (m.beforeDeparture ? "Departs in" : "Lands in") : m.s.statusLabel.capitalized)
                .font(.system(size: 11, weight: .semibold))
                .foregroundStyle(LiveBrand.sand)
              Text(timerInterval: Date()...max(Date(), m.hasRoute && m.beforeDeparture ? (m.depart ?? m.s.targetDate) : m.s.targetDate), countsDown: true)
                .font(.system(size: 15, weight: .black, design: .rounded))
                .foregroundStyle(.white)
                .monospacedDigit()
              Spacer()
              if let home = m.s.homeArrive {
                Text(home).font(.system(size: 11, weight: .bold)).foregroundStyle(LiveBrand.peach).lineLimit(1)
              } else if m.s.hasStarlink {
                Text("Starlink").font(.system(size: 10, weight: .bold)).foregroundStyle(LiveBrand.emerald)
              }
            }
          }
          .padding(.horizontal, 6)
        }
      } compactLeading: {
        // icon only, so narrow islands (the Duo) never squash the timer
        Image(systemName: m.phase == "checkin" ? "key.fill" : m.phase == "stay" ? "moon.stars.fill" : m.phase == "landed" ? "airplane.arrival" : m.isFlight ? "airplane" : "building.2.fill")
          .font(.system(size: 12, weight: .black))
          .foregroundStyle(m.phase == "landed" ? LiveBrand.emerald : LiveBrand.coral)
      } compactTrailing: {
        if m.phase == "landed" {
          Text("Landed").font(.system(size: 12, weight: .heavy)).foregroundStyle(LiveBrand.emerald)
        } else if m.phase == "boarding", let gate = m.s.gate {
          Text("Gate \(gate)").font(.system(size: 12, weight: .heavy, design: .rounded)).foregroundStyle(LiveBrand.apricot).lineLimit(1).minimumScaleFactor(0.6)
        } else if m.phase == "stay", let i = m.s.nightIndex, let n = m.a.nights {
          Text("\(i)/\(n)").font(.system(size: 12, weight: .heavy, design: .rounded)).foregroundStyle(LiveBrand.apricot)
        } else {
        Text(timerInterval: Date()...max(Date(), m.hasRoute && m.beforeDeparture ? (m.depart ?? m.s.targetDate) : m.s.targetDate), countsDown: true)
          .font(.system(size: 12, weight: .bold, design: .rounded))
          .foregroundStyle(m.s.hasStarlink ? LiveBrand.emerald : LiveBrand.apricot)
          .monospacedDigit()
          .minimumScaleFactor(0.6)
          .lineLimit(1)
          .frame(maxWidth: 50)
        }
      } minimal: {
        // a ring that fills as the flight goes, with the plane in the middle
        if let d = m.depart, let r = m.arrive, r > d {
          ProgressView(timerInterval: d...r, countsDown: false) { EmptyView() } currentValueLabel: {
            Image(systemName: "airplane").font(.system(size: 9, weight: .black)).foregroundStyle(.white)
          }
          .progressViewStyle(.circular)
          .tint(LiveBrand.coral)
        } else {
          Image(systemName: m.isFlight ? "airplane" : "sparkles")
            .font(.system(size: 12, weight: .bold))
            .foregroundStyle(LiveBrand.coral)
        }
      }
      .widgetURL(URL(string: context.attributes.deepLink))
    }
  }
}
#endif
