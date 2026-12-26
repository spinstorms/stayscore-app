@preconcurrency import Messages
import SwiftUI
import UIKit

/// N150 (Oliver 16 Dec): StayOdds in the Messages app drawer. Pick 2 to 4 hotels (shortlist, trips or any hotel) and
/// send one bubble; everyone in the chat taps their favourite and the bubble updates in place to show the votes and
/// the leader. Tapping the bubble opens the board: each hotel on its own photo with its logo, StayOdds score, place,
/// a Vote button and Open in StayOdds.
final class MessagesViewController: MSMessagesAppViewController {
  private var host: UIHostingController<AnyView>?
  private var picker = PickerModel()
  /// the vote on screen, kept so a vote cast here shows straight away
  private var shownVote: HotelVote?
  /// true after "Start a new vote" on the board, until the picker sends
  private var composing = false

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = UIColor(red: 0.039, green: 0.122, blue: 0.145, alpha: 1)
  }

  // MARK: Messages lifecycle

  override func willBecomeActive(with conversation: MSConversation) {
    super.willBecomeActive(with: conversation)
    composing = false
    picker = PickerModel()
    shownVote = HotelVote(url: conversation.selectedMessage?.url)
    show(conversation)
  }

  override func didTransition(to presentationStyle: MSMessagesAppPresentationStyle) {
    super.didTransition(to: presentationStyle)
    if let c = activeConversation { show(c) }
  }

  override func didSelect(_ message: MSMessage, conversation: MSConversation) {
    super.didSelect(message, conversation: conversation)
    composing = false
    shownVote = HotelVote(url: message.url)
    show(conversation)
  }

  override func didReceive(_ message: MSMessage, conversation: MSConversation) {
    super.didReceive(message, conversation: conversation)
    // someone else voted while the board is open: show their vote if it is this same poll
    if let open = conversation.selectedMessage, open.session == message.session, let v = HotelVote(url: message.url) {
      shownVote = v
      show(conversation)
    }
  }

  // MARK: Screens

  private func show(_ conversation: MSConversation) {
    let root: AnyView
    if let vote = shownVote, !composing, presentationStyle != .compact {
      root = AnyView(VoteBoardView(
        vote: vote,
        me: conversation.localParticipantIdentifier.uuidString,
        onVote: { [weak self] h in self?.cast(h) },
        onOpen: { [weak self] h in self?.open(h) },
        onNew: { [weak self] in self?.startNew() }
      ))
    } else {
      root = AnyView(VotePickerView(
        model: picker,
        expanded: presentationStyle != .compact,
        onExpand: { [weak self] in
          guard let self, self.presentationStyle == .compact else { return }
          self.requestPresentationStyle(.expanded)
        },
        onSend: { [weak self] hs in self?.send(hs) }
      ))
    }
    if let host {
      host.rootView = root
    } else {
      let h = UIHostingController(rootView: root)
      h.view.backgroundColor = .clear
      addChild(h)
      h.view.frame = view.bounds
      h.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
      view.addSubview(h.view)
      h.didMove(toParent: self)
      host = h
    }
  }

  private func startNew() {
    composing = true
    picker = PickerModel()
    if let c = activeConversation { show(c) }
  }

  // MARK: Sending

  /// A new vote: draws the bubble and puts it in the message field, so the sender can add a line and send it.
  private func send(_ hotels: [VoteHotel]) {
    guard let conversation = activeConversation, (2...4).contains(hotels.count) else { return }
    picker.sending = true
    let vote = HotelVote(hotels: hotels, creator: conversation.localParticipantIdentifier.uuidString)
    Task { @MainActor [weak self] in
      guard let self else { return }
      let message = await self.message(for: vote, session: MSSession(), conversation: conversation)
      try? await conversation.insert(message)
      self.picker.sending = false
      self.composing = false
      self.requestPresentationStyle(.compact)
    }
  }

  /// A vote (or a changed vote): a new message in the same session, so Messages replaces the bubble in place.
  private func cast(_ h: VoteHotel) {
    guard let conversation = activeConversation, var vote = shownVote else { return }
    let me = conversation.localParticipantIdentifier.uuidString
    vote.votes[me] = h.id
    vote.lastVoter = me
    shownVote = vote
    show(conversation)
    UINotificationFeedbackGenerator().notificationOccurred(.success)
    let session = conversation.selectedMessage?.session ?? MSSession()
    Task { @MainActor [weak self] in
      guard let self else { return }
      let message = await self.message(for: vote, session: session, conversation: conversation)
      message.summaryText = "$\(me) voted for \(h.shortName)"
      do {
        try await conversation.send(message)
      } catch {
        // sending straight away is refused in some states: fall back to putting it in the message field
        try? await conversation.insert(message)
      }
      self.dismiss()
    }
  }

  private func message(for vote: HotelVote, session: MSSession, conversation: MSConversation) async -> MSMessage {
    await VoteArt.shared.ready(vote.hotels)
    let layout = MSMessageTemplateLayout()
    layout.image = VoteBubbleCard.render(vote, art: VoteArt.shared)
    if let l = vote.leader {
      layout.caption = "\(l.shortName) leads"
      layout.subcaption = vote.total == 1 ? "1 vote so far. Tap to vote" : "\(vote.count(l)) of \(vote.total) votes. Tap to vote"
    } else {
      layout.caption = "Which hotel?"
      layout.subcaption = vote.hotels.map(\.shortName).joined(separator: " · ")
    }
    if let last = vote.lastVoter, let pick = vote.votes[last], let h = vote.hotels.first(where: { $0.id == pick }) {
      layout.trailingSubcaption = "$\(last) picked \(h.shortName)"
    }
    // no "StayOdds" on the right: the icon already says it, and beside a long name it broke as "StayO-dds" (26 Dec 2026)
    let message = MSMessage(session: session)
    message.layout = layout
    message.url = vote.url
    message.summaryText = "Hotel vote: " + vote.hotels.map(\.shortName).joined(separator: ", ")
    message.accessibilityLabel = "StayOdds hotel vote. " + vote.hotels.map { "\($0.shortName), \(vote.count($0)) votes" }.joined(separator: ". ")
    return message
  }

  // MARK: Open in StayOdds

  private func open(_ h: VoteHotel) {
    guard let url = h.appLink else { return }
    extensionContext?.open(url) { [weak self] ok in
      // no StayOdds on this device: the hotel's page on stayodds.com instead
      if !ok, let web = h.webLink {
        DispatchQueue.main.async { self?.extensionContext?.open(web, completionHandler: nil) }
      }
    }
  }
}
