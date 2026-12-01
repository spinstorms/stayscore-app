#if canImport(ActivityKit)
import ActivityKit
import Foundation

@available(iOS 16.2, *)
public struct StayOddsTripAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    public var subtitle: String
    public var targetDate: Date
    public var stayOdds: Int?
    public var hasStarlink: Bool
    public var statusLabel: String

    public init(
      subtitle: String,
      targetDate: Date,
      stayOdds: Int? = nil,
      hasStarlink: Bool = false,
      statusLabel: String = "ON TIME"
    ) {
      self.subtitle = subtitle
      self.targetDate = targetDate
      self.stayOdds = stayOdds
      self.hasStarlink = hasStarlink
      self.statusLabel = statusLabel
    }
  }

  public var tripName: String
  public var title: String
  public var flightCode: String?
  public var mode: String // "flight" | "checkin"
  public var deepLink: String

  public init(
    tripName: String,
    title: String,
    flightCode: String? = nil,
    mode: String = "flight",
    deepLink: String = "stayodds://trips"
  ) {
    self.tripName = tripName
    self.title = title
    self.flightCode = flightCode
    self.mode = mode
    self.deepLink = deepLink
  }
}
#endif
