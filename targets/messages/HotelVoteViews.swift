import SwiftUI
import UIKit

// N150: the hotel vote's screens (picker, board) and the bubble picture sent into the chat.

// MARK: - Small pieces

/// The hotel photo filling whatever space it is given (navy while it loads or when there is none).
struct VotePhoto: View {
  let image: UIImage?

  var body: some View {
    ZStack {
      LinearGradient(colors: [VoteBrand.navyCard, VoteBrand.navy], startPoint: .top, endPoint: .bottom)
      if let img = image {
        Color.clear
          .overlay(Image(uiImage: img).resizable().interpolation(.high).aspectRatio(contentMode: .fill))
          .clipped()
      } else {
        Image("stayodds-key").resizable().scaledToFit().frame(width: 34, height: 34).opacity(0.35)
      }
    }
  }
}

/// The brand's logo in its own colours on a white plate (the app's BrandPlate), readable on any photo.
struct VoteLogoPlate: View {
  let image: UIImage?
  var height: CGFloat = 16

  var body: some View {
    if let img = image {
      let aspect = img.size.height > 0 ? img.size.width / img.size.height : 3
      let w = min(height * aspect, height * 4.5)
      Image(uiImage: img).resizable().interpolation(.high).scaledToFit()
        .frame(width: w, height: w / max(aspect, 0.1))
        .padding(.horizontal, height * 0.42)
        .padding(.vertical, height * 0.26)
        .background(RoundedRectangle(cornerRadius: height * 0.42, style: .continuous).fill(Color.white.opacity(0.97)))
        .shadow(color: .black.opacity(0.28), radius: 2, y: 1)
        .accessibilityHidden(true)
    }
  }
}

/// StayOdds score in orange: "97%"
struct VoteScore: View {
  let score: Int?
  var size: CGFloat = 17
  var label = false

  var body: some View {
    if let s = score {
      HStack(alignment: .firstTextBaseline, spacing: 4) {
        Text("\(s)%").font(.system(size: size, weight: .heavy, design: .rounded)).foregroundStyle(.white)
        if label {
          Text("StayOdds").font(.system(size: size * 0.55, weight: .bold)).foregroundStyle(.white.opacity(0.9))
        }
      }
      .padding(.horizontal, size * 0.5)
      .padding(.vertical, size * 0.18)
      .background(Capsule().fill(VoteBrand.orange))
      .accessibilityLabel("StayOdds score \(s) percent")
    }
  }
}

/// The leader's crown
struct LeaderBadge: View {
  var size: CGFloat = 14
  var text: String? = nil

  var body: some View {
    HStack(spacing: 4) {
      Image(systemName: "crown.fill").font(.system(size: size, weight: .bold))
      if let t = text { Text(t).font(.system(size: size * 0.95, weight: .heavy)) }
    }
    .foregroundStyle(VoteBrand.navy)
    .padding(.horizontal, text == nil ? size * 0.42 : size * 0.6)
    .padding(.vertical, size * 0.36)
    .background(Capsule().fill(VoteBrand.gold))
    .shadow(color: .black.opacity(0.3), radius: 2, y: 1)
  }
}

private let shade = LinearGradient(
  stops: [.init(color: .black.opacity(0.35), location: 0), .init(color: .black.opacity(0.0), location: 0.3),
          .init(color: .black.opacity(0.15), location: 0.5), .init(color: .black.opacity(0.85), location: 1)],
  startPoint: .top, endPoint: .bottom)

// MARK: - The bubble picture (drawn once per message with ImageRenderer)

struct VoteBubbleCard: View {
  let vote: HotelVote
  let photos: [String: UIImage]
  let logos: [String: UIImage]

  static let width: CGFloat = 320
  static let iconCorner: CGFloat = 56
  var height: CGFloat { vote.hotels.count == 4 ? 330 : 262 }

  var body: some View {
    VStack(spacing: 0) {
      HStack(spacing: 8) {
        Text("Hotel vote").font(.system(size: 17, weight: .heavy)).foregroundStyle(.white)
        Spacer(minLength: 4)
        Text(vote.total == 0 ? "Tap to vote" : vote.total == 1 ? "1 vote" : "\(vote.total) votes")
          .font(.system(size: 14, weight: .bold)).foregroundStyle(VoteBrand.apricot)
      }
      // Messages draws our app icon over this corner by itself: no key of our own there, and the words start clear of it
      // (Oliver 26 Dec: the icon sat on top of "Hotel vote")
      .padding(.leading, VoteBubbleCard.iconCorner)
      .padding(.trailing, 14)
      .frame(height: 50) // the icon hangs down to 43

      tiles.padding([.horizontal, .bottom], 6)
    }
    .frame(width: VoteBubbleCard.width, height: height)
    .background(VoteBrand.navy)
    .environment(\.colorScheme, .dark)
  }

  @ViewBuilder private var tiles: some View {
    let hs = vote.hotels
    if hs.count == 4 {
      VStack(spacing: 6) {
        HStack(spacing: 6) { tile(hs[0]); tile(hs[1]) }
        HStack(spacing: 6) { tile(hs[2]); tile(hs[3]) }
      }
    } else {
      HStack(spacing: 6) { ForEach(hs) { tile($0) } }
    }
  }

  private func tile(_ h: VoteHotel) -> some View {
    let n = vote.count(h)
    let lead = vote.leader?.id == h.id
    let share = vote.total > 0 ? CGFloat(n) / CGFloat(vote.total) : 0
    let three = vote.hotels.count == 3
    return ZStack(alignment: .bottomLeading) {
      VotePhoto(image: photos[h.id])
      shade
      VStack(alignment: .leading, spacing: 0) {
        HStack(alignment: .top, spacing: 4) {
          VoteLogoPlate(image: logos[h.id], height: three ? 14 : 17)
          Spacer(minLength: 0)
          if lead { LeaderBadge(size: three ? 11 : 13) }
        }
        Spacer(minLength: 0)
        Text(h.shortName)
          .font(.system(size: three ? 14 : 16, weight: .bold))
          .foregroundStyle(.white)
          .lineLimit(2)
          .minimumScaleFactor(0.75)
          .shadow(color: .black.opacity(0.5), radius: 2)
        HStack(spacing: 5) {
          VoteScore(score: h.score, size: three ? 13 : 15)
          Spacer(minLength: 0)
          HStack(spacing: 2) {
            Image(systemName: "hand.thumbsup.fill").font(.system(size: three ? 10 : 12, weight: .bold))
            Text("\(n)").font(.system(size: three ? 14 : 16, weight: .heavy, design: .rounded))
          }
          .foregroundStyle(.white)
        }
        .padding(.top, 4)
        // share of the votes, in orange along the foot of the photo
        GeometryReader { g in
          ZStack(alignment: .leading) {
            Capsule().fill(.white.opacity(0.25))
            Capsule().fill(lead ? VoteBrand.gold : VoteBrand.orange).frame(width: max(share > 0 ? 6 : 0, g.size.width * share))
          }
        }
        .frame(height: 5)
        .padding(.top, 6)
      }
      .padding(8)
    }
    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
    .overlay(
      RoundedRectangle(cornerRadius: 14, style: .continuous)
        .strokeBorder(lead ? VoteBrand.gold : .white.opacity(0.08), lineWidth: lead ? 3 : 1)
    )
  }

  @MainActor
  static func render(_ vote: HotelVote, art: VoteArt) -> UIImage? {
    let card = VoteBubbleCard(vote: vote, photos: art.photosFor(vote.hotels), logos: art.logosFor(vote.hotels))
    let r = ImageRenderer(content: card)
    r.scale = 3
    r.isOpaque = true
    return r.uiImage
  }
}

extension VoteArt {
  func photosFor(_ hs: [VoteHotel]) -> [String: UIImage] {
    Dictionary(uniqueKeysWithValues: hs.compactMap { h in photo(h).map { (h.id, $0) } })
  }

  func logosFor(_ hs: [VoteHotel]) -> [String: UIImage] {
    Dictionary(uniqueKeysWithValues: hs.compactMap { h in logo(h).map { (h.id, $0) } })
  }
}

// MARK: - Picker: choose 2 to 4 hotels

enum PickerTab: String, CaseIterable, Identifiable {
  case shortlist = "Shortlist"
  case trips = "Trips"
  case search = "Search"
  var id: String { rawValue }
  var symbol: String {
    switch self {
    case .shortlist: return "heart.fill"
    case .trips: return "suitcase.rolling.fill"
    case .search: return "magnifyingglass"
    }
  }
}

@MainActor
final class PickerModel: ObservableObject {
  @Published var selected: [VoteHotel] = []
  @Published var tab: PickerTab
  @Published var query = ""
  @Published var sending = false
  let shortlist: [VoteHotel]
  let trips: [(name: String, hotels: [VoteHotel])]

  init() {
    let snap = VoteSources.snapshot()
    shortlist = VoteSources.shortlist(snap)
    trips = VoteSources.trips(snap)
    tab = !shortlist.isEmpty ? .shortlist : !trips.isEmpty ? .trips : .search
  }

  func isOn(_ h: VoteHotel) -> Bool { selected.contains(where: { $0.id == h.id }) }

  func toggle(_ h: VoteHotel) {
    if let i = selected.firstIndex(where: { $0.id == h.id }) {
      selected.remove(at: i)
    } else if selected.count < 4 {
      selected.append(h)
    } else {
      UINotificationFeedbackGenerator().notificationOccurred(.warning)
      return
    }
    UISelectionFeedbackGenerator().selectionChanged()
  }
}

struct VotePickerView: View {
  @ObservedObject var model: PickerModel
  @ObservedObject var art = VoteArt.shared
  let expanded: Bool
  let onExpand: () -> Void
  let onSend: ([VoteHotel]) -> Void
  @FocusState private var searching: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      header
      if !model.selected.isEmpty { tray }
      tabs
      if model.tab == .search { searchField }
      ScrollView {
        LazyVStack(spacing: 8) { listContent }
          .padding(.horizontal, 14)
          .padding(.bottom, 16)
      }
      .scrollDismissesKeyboard(.interactively)
    }
    .padding(.top, 10)
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .background(VoteBrand.navy.ignoresSafeArea())
    .environment(\.colorScheme, .dark)
  }

  private var header: some View {
    HStack(spacing: 10) {
      Image("stayodds-key").resizable().scaledToFit().frame(width: 28, height: 28)
      VStack(alignment: .leading, spacing: 1) {
        Text("Hotel vote").font(.system(size: 22, weight: .heavy)).foregroundStyle(.white)
        Text(model.selected.count < 2 ? "Pick 2 to 4 hotels for the chat" : "Everyone taps their favourite")
          .font(.system(size: 14, weight: .medium)).foregroundStyle(.white.opacity(0.7))
      }
      Spacer(minLength: 6)
      Button {
        onSend(model.selected)
      } label: {
        HStack(spacing: 6) {
          if model.sending { ProgressView().tint(.white) } else { Image(systemName: "paperplane.fill") }
          Text(model.selected.count >= 2 ? "Send \(model.selected.count)" : "Send")
        }
        .font(.system(size: 17, weight: .bold))
        .foregroundStyle(.white)
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(Capsule().fill(model.selected.count >= 2 ? VoteBrand.orange : Color.white.opacity(0.15)))
      }
      .disabled(model.selected.count < 2 || model.sending)
      .accessibilityLabel("Send the vote")
    }
    .padding(.horizontal, 14)
  }

  private var tray: some View {
    ScrollView(.horizontal, showsIndicators: false) {
      HStack(spacing: 8) {
        ForEach(model.selected) { h in
          ZStack(alignment: .topTrailing) {
            ZStack(alignment: .bottomLeading) {
              VotePhoto(image: art.photo(h))
              shade
              Text(h.shortName).font(.system(size: 13, weight: .bold)).foregroundStyle(.white).lineLimit(2)
                .padding(6)
            }
            .frame(width: 112, height: 72)
            .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            Button { model.toggle(h) } label: {
              Image(systemName: "xmark.circle.fill").font(.system(size: 20)).symbolRenderingMode(.palette)
                .foregroundStyle(.white, .black.opacity(0.55))
            }
            .padding(3)
            .accessibilityLabel("Remove \(h.shortName)")
          }
          .onAppear { art.ensure(h) }
        }
      }
      .padding(.horizontal, 14)
    }
  }

  private var tabs: some View {
    HStack(spacing: 6) {
      ForEach(PickerTab.allCases) { t in
        Button {
          model.tab = t
          if t == .search {
            onExpand()
            searching = true
          } else {
            searching = false
          }
        } label: {
          Label(t.rawValue, systemImage: t.symbol)
            .font(.system(size: 15, weight: .bold))
            .foregroundStyle(model.tab == t ? VoteBrand.navy : .white)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 9)
            .background(Capsule().fill(model.tab == t ? Color.white : Color.white.opacity(0.1)))
        }
      }
    }
    .padding(.horizontal, 14)
  }

  private var searchField: some View {
    HStack(spacing: 8) {
      Image(systemName: "magnifyingglass").foregroundStyle(.white.opacity(0.6))
      TextField("Hotel, town or country", text: $model.query)
        .font(.system(size: 17))
        .foregroundStyle(.white)
        .focused($searching)
        .submitLabel(.search)
        .autocorrectionDisabled()
        .onTapGesture { onExpand() }
      if !model.query.isEmpty {
        Button { model.query = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(.white.opacity(0.5)) }
      }
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 10)
    .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.white.opacity(0.1)))
    .padding(.horizontal, 14)
  }

  @ViewBuilder private var listContent: some View {
    switch model.tab {
    case .shortlist:
      if model.shortlist.isEmpty {
        empty("Your shortlist is empty", "Save hotels in StayOdds and they appear here. Or search every hotel.")
      } else {
        ForEach(model.shortlist) { row($0) }
      }
    case .trips:
      if model.trips.isEmpty {
        empty("No trips yet", "Plan a trip in StayOdds and its hotels appear here.")
      } else {
        ForEach(Array(model.trips.enumerated()), id: \.offset) { n, t in
          Text(t.name.uppercased()).font(.system(size: 13, weight: .heavy)).foregroundStyle(VoteBrand.apricot)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 6)
          // a hotel can be in two trips: the row's id carries the trip, or the lazy list leaves the second one blank
          ForEach(t.hotels.map { (key: "\(n)-\($0.id)", hotel: $0) }, id: \.key) { row($0.hotel) }
        }
      }
    case .search:
      let hits = VoteSources.search(model.query)
      if hits.isEmpty {
        empty(model.query.isEmpty ? "Open StayOdds once" : "No hotel found",
              model.query.isEmpty ? "StayOdds brings its hotel list here the first time it opens." : "Try a town, a country or part of the name.")
      } else {
        if model.query.isEmpty {
          Text("TOP RATED").font(.system(size: 13, weight: .heavy)).foregroundStyle(VoteBrand.apricot)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 2)
        }
        ForEach(hits) { row($0) }
      }
    }
  }

  private func empty(_ title: String, _ text: String) -> some View {
    VStack(spacing: 6) {
      Text(title).font(.system(size: 18, weight: .bold)).foregroundStyle(.white)
      Text(text).font(.system(size: 15)).foregroundStyle(.white.opacity(0.7)).multilineTextAlignment(.center)
    }
    .frame(maxWidth: .infinity)
    .padding(.vertical, 24)
  }

  private func row(_ h: VoteHotel) -> some View {
    let on = model.isOn(h)
    return Button { model.toggle(h) } label: {
      HStack(spacing: 12) {
        ZStack(alignment: .topLeading) {
          VotePhoto(image: art.photo(h))
          VoteLogoPlate(image: art.logo(h), height: 9).padding(4)
        }
        .frame(width: 88, height: 64)
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        VStack(alignment: .leading, spacing: 3) {
          Text(h.shortName).font(.system(size: 17, weight: .semibold)).foregroundStyle(.white).lineLimit(2)
            .multilineTextAlignment(.leading)
          if !h.place.isEmpty {
            Text(h.place).font(.system(size: 14)).foregroundStyle(.white.opacity(0.65)).lineLimit(1)
          }
        }
        Spacer(minLength: 4)
        if let s = h.score {
          Text("\(s)%").font(.system(size: 18, weight: .heavy, design: .rounded)).foregroundStyle(VoteBrand.apricot)
        }
        Image(systemName: on ? "checkmark.circle.fill" : "circle")
          .font(.system(size: 26, weight: .semibold))
          .foregroundStyle(on ? VoteBrand.orange : .white.opacity(0.35))
      }
      .padding(8)
      .background(
        RoundedRectangle(cornerRadius: 16, style: .continuous)
          .fill(on ? VoteBrand.orange.opacity(0.16) : VoteBrand.navyCard.opacity(0.7))
      )
      .overlay(
        RoundedRectangle(cornerRadius: 16, style: .continuous)
          .strokeBorder(on ? VoteBrand.orange : .clear, lineWidth: 2)
      )
    }
    .buttonStyle(.plain)
    .onAppear { art.ensure(h) }
    .accessibilityAddTraits(on ? .isSelected : [])
  }
}

// MARK: - Board: the expanded vote, one big photo card per hotel

struct VoteBoardView: View {
  let vote: HotelVote
  let me: String
  @ObservedObject var art = VoteArt.shared
  let onVote: (VoteHotel) -> Void
  let onOpen: (VoteHotel) -> Void
  let onNew: () -> Void

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        header
        ForEach(vote.hotels) { card($0) }
        Button(action: onNew) {
          Label("Start a new vote", systemImage: "plus.circle.fill")
            .font(.system(size: 17, weight: .bold))
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.white.opacity(0.1)))
        }
      }
      .padding(16)
    }
    .background(VoteBrand.navy.ignoresSafeArea())
    .environment(\.colorScheme, .dark)
  }

  private var header: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(spacing: 10) {
        Image("stayodds-key").resizable().scaledToFit().frame(width: 30, height: 30)
        Text("Which hotel?").font(.system(size: 30, weight: .heavy)).foregroundStyle(.white)
      }
      if let l = vote.leader {
        HStack(spacing: 8) {
          LeaderBadge(size: 14)
          Text("\(l.shortName) leads with \(vote.count(l)) of \(vote.total)")
            .font(.system(size: 17, weight: .bold)).foregroundStyle(VoteBrand.gold)
        }
      } else {
        Text(vote.total == 0 ? "No votes yet. Tap Vote on your favourite." : "It's a tie. Your vote could settle it.")
          .font(.system(size: 17, weight: .semibold)).foregroundStyle(.white.opacity(0.8))
      }
    }
  }

  private func card(_ h: VoteHotel) -> some View {
    let n = vote.count(h)
    let lead = vote.leader?.id == h.id
    let mine = vote.votes[me] == h.id
    let share = vote.total > 0 ? CGFloat(n) / CGFloat(vote.total) : 0
    return VStack(alignment: .leading, spacing: 0) {
      ZStack(alignment: .bottomLeading) {
        VotePhoto(image: art.photo(h))
        shade
        VStack(alignment: .leading, spacing: 0) {
          HStack(alignment: .top) {
            VoteLogoPlate(image: art.logo(h), height: 22)
            Spacer()
            if lead { LeaderBadge(size: 15, text: "Leading") }
          }
          Spacer()
          Text(h.shortName).font(.system(size: 26, weight: .heavy)).foregroundStyle(.white).lineLimit(2)
            .minimumScaleFactor(0.8).shadow(color: .black.opacity(0.5), radius: 3)
          HStack(spacing: 10) {
            if !h.place.isEmpty {
              Label(h.place, systemImage: "mappin.and.ellipse").font(.system(size: 16, weight: .semibold))
                .foregroundStyle(.white.opacity(0.92)).lineLimit(1)
            }
            Spacer(minLength: 4)
            VoteScore(score: h.score, size: 19, label: true)
          }
          .padding(.top, 4)
        }
        .padding(14)
      }
      .frame(height: 230)
      .clipped()

      VStack(alignment: .leading, spacing: 12) {
        HStack(spacing: 10) {
          GeometryReader { g in
            ZStack(alignment: .leading) {
              Capsule().fill(.white.opacity(0.14))
              Capsule().fill(lead ? VoteBrand.gold : VoteBrand.orange).frame(width: max(share > 0 ? 10 : 0, g.size.width * share))
            }
          }
          .frame(height: 10)
          Text(n == 1 ? "1 vote" : "\(n) votes").font(.system(size: 17, weight: .bold)).foregroundStyle(.white)
            .fixedSize()
        }
        HStack(spacing: 10) {
          Button { onVote(h) } label: {
            Label(mine ? "Your vote" : "Vote", systemImage: mine ? "checkmark.circle.fill" : "hand.thumbsup.fill")
              .font(.system(size: 17, weight: .bold))
              .foregroundStyle(mine ? VoteBrand.navy : .white)
              .frame(maxWidth: .infinity)
              .padding(.vertical, 13)
              .background(Capsule().fill(mine ? Color.white : VoteBrand.orange))
          }
          .disabled(mine)
          Button { onOpen(h) } label: {
            Label("Open in StayOdds", systemImage: "arrow.up.forward.app.fill")
              .font(.system(size: 16, weight: .bold))
              .foregroundStyle(.white)
              .lineLimit(1)
              .minimumScaleFactor(0.8)
              .frame(maxWidth: .infinity)
              .padding(.vertical, 13)
              .background(Capsule().fill(Color.white.opacity(0.14)))
          }
        }
      }
      .padding(14)
    }
    .background(VoteBrand.navyCard)
    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    .overlay(
      RoundedRectangle(cornerRadius: 22, style: .continuous)
        .strokeBorder(lead ? VoteBrand.gold : mine ? VoteBrand.orange : .clear, lineWidth: 3)
    )
    .onAppear { art.ensure(h) }
  }
}
