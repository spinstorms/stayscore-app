// The whole flight, from a week before to an hour after, against the one rule every card, box and page uses (FlightFacts in
// targets/widgets/StayOddsSnapshot.swift). Run before every build: bash scripts/flight-stage-test/run.sh
import Foundation

var bad = 0, count = 0
func check<T: Equatable>(_ name: String, _ got: T, _ want: T) {
  count += 1
  if got != want { bad += 1; print("✗ \(name): \(got), wanted \(want)") }
}
func day(_ d: Int, _ h: Int, _ m: Int, _ s: Int = 0) -> Date {
  var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "UTC")!
  return c.date(from: DateComponents(year: 2027, month: 1, day: d, hour: h, minute: m, second: s))!
}
func t(_ h: Int, _ m: Int, _ s: Int = 0) -> Date { day(1, h, m, s) }
func ms(_ d: Date) -> Double { d.timeIntervalSince1970 * 1000 }

// leaves 18:25, lands 20:40
let dep = t(18, 25), arr = t(20, 40)
func f(down: Date? = nil, left: Date? = nil, landed: Date? = nil, plane: Date? = nil, off: Bool = false, div: Bool = false, arrive: Date? = arr) -> FlightFacts {
  FlightFacts(depart: dep, arrive: arrive, cancelled: off, diverted: div, downAt: down, leftAt: left, landedAt: landed, planeAt: plane)
}
func run(_ name: String, _ x: FlightFacts, _ all: [(Date, FlightStage)]) {
  for (at, want) in all { check("\(name) \(at.formatted(.iso8601))", x.stage(at: at), want) }
  // a face made ahead turns exactly where the rule turns
  let from = all.first!.0, turns = x.turns(after: from)
  var was = x.stage(at: from), m = from
  while m < all.last!.0 {
    m = m.addingTimeInterval(30)
    let now = x.stage(at: m)
    if now != was, !turns.contains(where: { $0 > m.addingTimeInterval(-30) && $0 <= m }) { bad += 1; print("✗ \(name): \(was) to \(now) at \(m) with no picture made for it") }
    was = now
  }
}

/// which of these moments stand on a landing nobody heard: then no landed time and no belt
func mark(_ name: String, _ x: FlightFacts, _ all: [(Date, Bool)]) { for (at, want) in all { check("\(name) assumed \(at.formatted(.iso8601))", x.assumed(at: at), want) } }

// S1 to S17: flight-scenarios-1jan.md
let s1 = f(down: t(18, 20), left: t(18, 31), landed: t(20, 38), plane: t(20, 30))
run("S1 news all the way", s1, [(day(-6, 12, 0), .before), (t(17, 39), .before), (t(17, 40), .boarding), (t(18, 24, 59), .boarding), (t(18, 26), .waiting), (t(18, 31), .air), (t(20, 30), .air), (t(20, 38), .landed), (t(21, 37), .landed), (t(21, 38), .over)])
mark("S1", s1, [(t(20, 38), false), (t(21, 0), false)])
let s2: [(Date, FlightStage)] = [(day(-6, 12, 0), .before), (t(6, 0), .before), (t(17, 40), .boarding), (t(18, 25), .due), (t(19, 30), .due), (t(20, 39, 59), .due), (t(20, 40), .landed), (t(21, 9, 59), .landed), (t(21, 10), .over)]
run("S2 saved, then no internet", f(), s2)
mark("S2", f(), [(t(20, 39), false), (t(20, 40), true), (t(21, 9), true), (t(21, 10), false)])
run("S3 news until boarding", f(down: t(18, 15)), [(t(18, 24), .boarding), (t(18, 26), .waiting), (t(18, 39), .waiting), (t(18, 41), .due), (t(20, 40), .landed), (t(21, 10), .over)])
run("S3 news until 17:00", f(down: t(17, 0)), Array(s2.dropFirst(2)))
run("S4 out in the air", f(left: t(18, 31), plane: t(18, 50)), [(t(18, 26), .waiting), (t(18, 32), .air), (t(20, 38), .air), (t(20, 39), .landingNow), (t(20, 40), .landed), (t(21, 10), .over)])
run("S4 back at 20:50: still up, lands 21:05", f(left: t(18, 31), plane: t(20, 50), arrive: t(21, 5)), [(t(20, 50), .air), (t(21, 4), .landingNow), (t(21, 5), .landed)])
run("S4 back at 20:50: down since 20:35", f(left: t(18, 31), landed: t(20, 35)), [(t(20, 50), .landed), (t(21, 34), .landed), (t(21, 35), .over)])
mark("S4", f(left: t(18, 31), landed: t(20, 35)), [(t(20, 50), false)])
run("S6 online, nobody hears the plane", f(), s2)
run("S6 the airline says it left", f(left: t(18, 48)), [(t(18, 39), .waiting), (t(18, 49), .air), (t(20, 40), .landed)])
run("S7 held on the ground", f(down: t(18, 50)), [(t(18, 50), .waiting), (t(19, 19), .waiting), (t(19, 21), .due), (t(20, 40), .landed)])
// BA 447, 1 Jan 2027: 15 minutes after the gate it still waited for the runway, and three places said three things
run("S7 left the gate, heard still on the ground", f(down: t(18, 55), left: t(18, 48)), [(t(18, 55), .waiting), (t(19, 24), .waiting), (t(19, 25), .air)])
run("S7 heard on the ground at its landing time", f(down: t(20, 35)), [(t(20, 41), .waiting), (t(21, 4), .waiting), (t(21, 6), .landed), (t(21, 10), .over)])
// a word from the ground never beats a plane heard in the air after it
run("S7 up after the last word from the ground", f(down: t(18, 50), plane: t(18, 55)), [(t(18, 56), .air)])
run("S8 early", f(left: t(18, 31), plane: t(19, 50), arrive: t(20, 20)), [(t(20, 18), .air), (t(20, 20), .landed), (t(20, 50), .over)])
run("S8 late", f(left: t(18, 31), plane: t(19, 50), arrive: t(21, 0)), [(t(20, 40), .air), (t(20, 59), .landingNow), (t(21, 0), .landed), (t(21, 30), .over)])
run("S8 landed early", f(left: t(18, 31), landed: t(20, 20), plane: t(20, 10)), [(t(20, 10), .air), (t(20, 21), .landed), (t(21, 19), .landed), (t(21, 20), .over)])
// the one exception: the plane itself heard in the last ten minutes
run("S8 still up at 20:38", f(left: t(18, 31), plane: t(20, 38)), [(t(20, 41), .landingNow), (t(20, 44, 59), .landingNow), (t(20, 45), .landed), (t(21, 10), .over)])
run("S8 last heard at 20:32", f(left: t(18, 31), plane: t(20, 32)), [(t(20, 41), .landingNow), (t(20, 42), .landed), (t(21, 10), .over)])
run("S8 last heard at 20:29", f(left: t(18, 31), plane: t(20, 29)), [(t(20, 40), .landed)])
run("S8 still up at 20:50", f(left: t(18, 31), plane: t(20, 50)), [(t(20, 50), .landingNow), (t(20, 54), .landingNow), (t(20, 56), .landed), (t(21, 20), .over)])
run("S12 cancelled", f(off: true), [(t(12, 0), .cancelled), (t(18, 30), .cancelled), (t(21, 24), .cancelled), (t(21, 25), .over)])
run("S12 cancelled beats the rest", f(down: t(18, 26), off: true), [(t(18, 27), .cancelled)])
run("S13 diverted", f(left: t(18, 31), plane: t(19, 50), div: true), [(t(20, 0), .diverted), (t(21, 9), .diverted), (t(21, 10), .over)])
run("S13 diverted, landed there", f(left: t(18, 31), landed: t(21, 0), div: true), [(t(21, 30), .diverted), (t(22, 0), .over)])
// S16: 23:50 to 02:10, and 14 hours
let night = FlightFacts(depart: t(23, 50), arrive: day(2, 2, 10), leftAt: day(2, 0, 1), planeAt: day(2, 1, 0))
run("S16 over midnight", night, [(t(23, 49), .boarding), (t(23, 55), .waiting), (day(2, 0, 2), .air), (day(2, 2, 9), .landingNow), (day(2, 2, 10), .landed), (day(2, 2, 40), .over)])
run("S16 over midnight, offline", FlightFacts(depart: t(23, 50), arrive: day(2, 2, 10)), [(t(23, 51), .due), (day(2, 2, 9), .due), (day(2, 2, 10), .landed), (day(2, 2, 40), .over)])
run("S16 fourteen hours, offline", f(left: t(18, 31), plane: t(18, 50), arrive: day(2, 8, 25)), [(day(2, 3, 0), .air), (day(2, 8, 25), .landed), (day(2, 8, 55), .over)])
run("left early", f(left: t(18, 20)), [(t(18, 19), .boarding), (t(18, 21), .air)])
run("yesterday's flight of the same number", f(plane: t(8, 0)), [(t(18, 26), .due), (t(20, 40), .landed)])
// no landing time at all: five hours after the last word
run("no landing time, heard", f(left: t(18, 31), plane: t(22, 0), arrive: nil), [(t(18, 32), .air), (day(2, 2, 59), .air), (day(2, 3, 0), .over)])
run("no landing time, silence", f(arrive: nil), [(t(18, 26), .due), (t(23, 24), .due), (t(23, 26), .over)])
// a boat goes by the clock
run("boat", FlightFacts(depart: dep, arrive: arr, isFlight: false), [(t(18, 24), .boarding), (t(18, 26), .air), (t(20, 41), .landed), (t(21, 40), .over)])

// which flight: a connection at 22:10
func next(_ h: Int, _ m: Int, flight: Bool = true) -> FlightFacts { FlightFacts(depart: t(h, m), arrive: t(h, m).addingTimeInterval(7200), isFlight: flight) }
let down = f(left: t(18, 31), landed: t(20, 38), plane: t(20, 30)), two = next(22, 10)
check("first flight still up", FlightFacts.shown([down, two], at: t(20, 30)), 0)
check("S14 connection as soon as it is down", FlightFacts.shown([down, two], at: t(20, 38)), 1)
check("S14 connection, nobody heard the landing", FlightFacts.shown([f(), two], at: t(20, 40)), 1)
check("S14 connection, not before it is due", FlightFacts.shown([f(), two], at: t(20, 30)), 0)
check("a picture is made for it", FlightFacts.changes([down, two], after: t(20, 0)).first, t(20, 38))
check("the boat waits for the belt", FlightFacts.shown([down, next(22, 10, flight: false)], at: t(21, 0)), 0)
check("the boat 15 minutes before", FlightFacts.shown([down, next(21, 30, flight: false)], at: t(21, 15)), 1)
let home = FlightFacts(depart: day(8, 12, 0), arrive: day(8, 15, 0))
check("the belt before next week's flight", FlightFacts.shown([down, home], at: t(21, 30)), 0)
check("then next week's flight", FlightFacts.shown([down, home], at: t(21, 38)), 1)
check("S17 nothing left", FlightFacts.shown([down], at: t(21, 38)), nil)
check("a cancelled flight makes way after its time", FlightFacts.shown([f(off: true), two], at: t(18, 26)), 1)
check("a cancelled flight shows before its time", FlightFacts.shown([f(off: true), two], at: t(18, 0)), 0)

// the saved news over the plan, as the phone, the card and the watch write it
var leg = WidgetFlightSnapshot(id: "1", flightCode: "BA 447", route: "AMS → LHR", duration: nil, starlinkStatus: "", starlinkBadge: nil)
leg.fromCode = "AMS"; leg.toCode = "LHR"; leg.departureEpochMs = ms(dep); leg.arrivalEpochMs = ms(arr); leg.departTime = "18:25"; leg.arriveLocal = "20:40"; leg.mode = "flight"
var board = WidgetFlightBoard(leg: leg, depart: ms(dep)); board.gate = "D14"
var plan = StayOddsWidgetSnapshot.placeholder
plan.legs = [leg]; plan.flights = [leg]; plan.flightBoard = board
let wrote = plan.updatedAt
func news(_ saved: Double, _ more: [String: Any]) -> StayOddsWidgetSnapshot {
  SnapshotStore.lay(["flightCode": "BA447", "fromCode": "AMS", "toCode": "LHR", "departAt": ms(dep), "savedAt": saved].merging(more) { $1 }, over: plan)
}
var s = news(wrote + 1, ["departAt": ms(t(18, 38)), "departNew": "18:38", "delayMinutes": 13, "gate": "D16"])
check("delay on the leg", s.legs?.first?.departTime, "18:38")
check("gate on the board", s.flightBoard?.gate, "D16")
check("the old gate", s.flightBoard?.gateWas, "D14")
s = news(wrote - 1, ["departAt": ms(t(18, 38)), "departNew": "18:38", "gate": "D16", "landedAt": ms(t(20, 30)), "leftAt": ms(t(18, 40))])
check("older news leaves the times", s.legs?.first?.departTime, "18:25")
check("older news leaves the gate", s.flightBoard?.gate, "D14")
check("a landing always counts, leg", s.legs?.first?.facts?.stage(at: t(20, 35)), .landed)
check("a landing always counts, board", s.flightBoard?.moment(at: t(20, 35)), .landed)
s = news(wrote + 1, ["cancelled": true])
check("cancelled on the leg", s.nextLeg(at: t(19, 0))?.cancelled, true)
check("cancelled on the board", s.board(at: t(18, 0))?.moment(at: t(18, 0)), .cancelled)
s = news(0, ["diverted": true, "divertedTo": "MAN", "leftAt": ms(t(18, 31))])
check("diverted", s.board(at: t(20, 0))?.divertedTo, "MAN")
check("another number is another flight", SnapshotStore.about(["flightCode": "BA 433", "fromCode": "AMS", "toCode": "LHR", "departAt": ms(dep)], "AMS", "LHR", "BA 447", ms(dep)), false)
check("tomorrow's is another flight", SnapshotStore.about(["fromCode": "AMS", "toCode": "LHR", "departAt": ms(dep) + 86_400_000], "AMS", "LHR", "BA 447", ms(dep)), false)

// ---- your own word against the airline's: the newer wins (S5, S8 to S11), set on the iPhone or on the Watch with the phone out of reach
var timed = plan; timed.legs?[0].heardAt = ms(t(17, 0)); timed.flights = timed.legs; timed.flightBoard?.heardAt = ms(t(17, 0))
timed.flightBoard?.arriveTime = "20:40"; timed.flightBoard?.departTime = "18:25"
func over(_ cards: [[String: Any]], _ p: StayOddsWidgetSnapshot? = nil) -> StayOddsWidgetSnapshot { SnapshotStore.inOrder(cards).reduce(p ?? timed) { SnapshotStore.lay($1, over: $0) } }
func airline(_ at: Date, _ more: [String: Any]) -> [String: Any] { ["flightCode": "BA 447", "fromCode": "AMS", "toCode": "LHR", "departAt": ms(dep), "savedAt": ms(at)].merging(more) { $1 } }
/// the leg, the board and the clock on it all say the same
func says(_ name: String, _ p: StayOddsWidgetSnapshot, leaves: String, lands: String, late: Int, _ stages: [(Date, FlightStage)]) {
  let l = p.legs?.first, b = p.flightBoard
  check("\(name) leg leaves", l?.departTime, leaves); check("\(name) board leaves", b?.departTime, leaves)
  check("\(name) leg lands", l?.arriveLocal, lands); check("\(name) board lands", b?.arriveTime, lands)
  check("\(name) leg late", l?.delayMinutes ?? 0, late); check("\(name) board late", b?.delayMinutes ?? 0, late)
  for (at, want) in stages {
    check("\(name) leg \(at.formatted(.iso8601))", l?.facts?.stage(at: at), want)
    check("\(name) board \(at.formatted(.iso8601))", b?.moment(at: at), want)
  }
}
func set(_ late: Int?, _ at: Date, _ p: StayOddsWidgetSnapshot, had: [String: Any]? = nil, news: [String: Any]? = nil) -> (card: [String: Any]?, minutes: Int, departAt: Double) {
  SnapshotStore.mine(late, p.legs![0], p.flightBoard, had: had, news: news, at: at)!
}
says("S5 a push in the air", over([airline(t(19, 0), ["arriveAt": ms(t(20, 55)), "arriveNew": "20:55", "delayMinutes": 15])]), leaves: "18:25", lands: "20:55", late: 15, [(t(20, 54), .due), (t(20, 55), .landed)])
// S10 Running late? before leaving: the whole flight
let early = set(30, t(17, 30), timed)
says("S10 before leaving", over([early.card!]), leaves: "18:55", lands: "21:10", late: 30, [(t(18, 30), .boarding), (t(18, 56), .due), (t(21, 9), .due), (t(21, 10), .landed), (t(21, 40), .over)])
check("S10 before leaving, told to the iPhone", early.minutes, 30)
let more = set(60, t(17, 40), over([early.card!]), had: early.card)
says("S10 more on top", over([more.card!]), leaves: "19:25", lands: "21:40", late: 60, [(t(21, 39), .due), (t(21, 40), .landed)])
let none = set(nil, t(17, 50), over([more.card!]), had: more.card)
says("S10 taken back", over([none.card!]), leaves: "18:25", lands: "20:40", late: 0, [(t(20, 40), .landed)])
check("S10 taken back, told to the iPhone", none.minutes, 0)
// in the air: the landing only
let up = set(30, t(19, 30), timed)
says("S10 in the air", over([up.card!]), leaves: "18:25", lands: "21:10", late: 30, [(t(20, 41), .due), (t(21, 10), .landed)])
check("S10 in the air, told to the iPhone", up.minutes, 30)
// heard waiting on the ground after its time: not in the air yet, so the whole flight
let held = over([airline(t(18, 30), ["downAt": ms(t(18, 30))])])
says("S10 still waiting to take off", over([set(30, t(18, 35), held).card!], held), leaves: "18:55", lands: "21:10", late: 30, [(t(21, 10), .landed)])
// its landing time has come and it is still up: that corrects it at once
says("S10 after an assumed landing", over([set(15, t(20, 42), timed).card!]), leaves: "18:25", lands: "20:55", late: 15, [(t(20, 43), .due), (t(20, 55), .landed)])
// S4, S8: the newer word wins, both ways round
let word = ["departAt": ms(t(18, 40)), "departNew": "18:40", "arriveAt": ms(t(20, 50)), "arriveNew": "20:50", "delayMinutes": 15] as [String: Any]
says("S4 older airline news under yours", over([early.card!, airline(t(17, 20), word)]), leaves: "18:55", lands: "21:10", late: 30, [(t(21, 10), .landed)])
says("S8 newer airline news over yours", over([early.card!, airline(t(17, 45), word)]), leaves: "18:40", lands: "20:50", late: 15, [(t(20, 50), .landed)])
says("S10 yours over older airline news", over([up.card!, airline(t(19, 10), word)]), leaves: "18:25", lands: "21:10", late: 30, [(t(21, 10), .landed)])
// S9: the seat screen read on the iPhone comes to the Watch as its plan
var seat = timed; seat.legs?[0].arrivalEpochMs = ms(t(20, 20)); seat.legs?[0].arriveLocal = "20:20"; seat.legs?[0].heardAt = ms(t(19, 20))
seat.flightBoard?.arriveEpochMs = ms(t(20, 20)); seat.flightBoard?.arriveTime = "20:20"; seat.flightBoard?.heardAt = ms(t(19, 20))
says("S9 the seat screen", over([airline(t(19, 0), ["arriveAt": ms(t(20, 50)), "arriveNew": "20:50"])], seat), leaves: "18:25", lands: "20:20", late: 0, [(t(20, 19), .due), (t(20, 20), .landed), (t(20, 50), .over)])
// S11: a late belt shows only on a landing that was heard
var belt = timed; belt.flightBoard?.baggage = "7"
check("S11 no belt on an assumed landing", belt.flightBoard?.said(at: t(20, 45)).baggage, nil)
check("S11 no landed time on it either", belt.flightBoard?.said(at: t(20, 45)).arriveTime, nil)
belt.flightBoard?.landedAt = ms(t(20, 38))
check("S11 the belt on a heard one", belt.flightBoard?.said(at: t(20, 45)).baggage, "7")
// S15: the pictures a face makes ahead hold the landing and the clearing, so they change with everything else off
let ahead = timed.flightTurns(after: t(12, 0))
for at in [t(17, 40), t(18, 25), t(20, 40), t(21, 10)] { check("S15 a picture at \(at.formatted(.iso8601))", ahead.contains(at), true) }

// a picture saved by an older app (none of the new fields), and one with the new fields empty or in another shape: both still read
if let data = try? JSONEncoder().encode(timed), var root = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] {
  let fields = ["downAt", "leftAt", "landedAt", "diverted", "divertedTo", "heardAt", "cancelled", "fromAt", "toAt"]
  for (name, value) in [("missing", nil), ("null", NSNull()), ("text", "1"), ("empty text", ""), ("number", 5), ("list", ["x"]), ("object", ["a": 1])] as [(String, Any?)] {
    func bend(_ o: [String: Any]) -> [String: Any] { var o = o; for f in fields { o[f] = value }; return o }
    for k in ["legs", "flights"] { root[k] = (root[k] as? [[String: Any]])?.map(bend) }
    root["flightBoard"] = (root["flightBoard"] as? [String: Any]).map(bend)
    let back = (try? JSONSerialization.data(withJSONObject: root)).flatMap { try? JSONDecoder().decode(StayOddsWidgetSnapshot.self, from: $0) }
    check("new fields \(name): still reads", back?.legs?.first?.departTime, "18:25")
    check("new fields \(name): the board too", back?.flightBoard?.departTime, "18:25")
    check("new fields \(name): trips too", back?.allTrips.count, timed.allTrips.count)
  }
} else { bad += 1; print("✗ the saved picture did not write") }

// BA 447, 1 Jan 2027: 13 minutes late, looked up by the Watch every four minutes, ten times and more in a row. The leaving time and its
// clock stay as they are, whether or not the news names the clock, so the plane on its line only moves on
for named in [false, true] {
  var looks = timed, line: [Double] = []
  for i in 0..<30 {
    let at = t(18, 42).addingTimeInterval(Double(i) * 240), b = looks.flightBoard!
    // as WatchNews.ask works it out: from the clock on the board to the clock in the news
    let move = Double(SnapshotStore.clockMinutes("18:38")! - SnapshotStore.clockMinutes(b.departTime!)!)
    var d: [String: Any] = ["departAt": b.departEpochMs + move * 60_000, "delayMinutes": 13, "leftAt": ms(t(18, 41)), "arriveAt": ms(t(20, 40))]
    if named || move != 0 { d["departNew"] = "18:38" }
    looks = over([airline(at, d)])
    check("ten looks in a row, \(named) \(i): leaves", looks.flightBoard?.departEpochMs, ms(t(18, 38))); check("ten looks in a row, \(named) \(i): clock", looks.flightBoard?.departTime, "18:38")
    check("ten looks in a row, \(named) \(i): leg", looks.legs?.first?.departTime, "18:38"); check("ten looks in a row, \(named) \(i): leg leaves", looks.legs?.first?.departureEpochMs, ms(t(18, 38)))
    line.append(looks.flightBoard!.progress(at: at))
  }
  check("the plane only moves on", zip(line, line.dropFirst()).allSatisfy { $0 < $1 }, true)
  check("17 minutes out", line[29] > 0.85, true)
  check("at the end once landed", looks.flightBoard!.progress(at: t(20, 40)), 1)
}

// the next flight's turn, with only the first on the saved board
var on = WidgetFlightSnapshot(id: "2", flightCode: "BA 117", route: "LHR → JFK", duration: nil, starlinkStatus: "", starlinkBadge: nil)
on.fromCode = "LHR"; on.toCode = "JFK"; on.departureEpochMs = ms(t(22, 10)); on.arrivalEpochMs = ms(day(2, 5, 0)); on.departTime = "22:10"; on.mode = "flight"
plan.legs = [leg, on]; plan.flightBoard?.landedAt = ms(t(20, 38)); plan.legs?[0].landedAt = ms(t(20, 38))
check("leg before", plan.nextLeg(at: t(20, 0))?.flightCode, "BA 447")
check("leg after", plan.nextLeg(at: t(20, 39))?.flightCode, "BA 117")
check("board after", plan.board(at: t(20, 39))?.flightCode, "BA 117")
check("offline picture", plan.flightTurns(after: t(20, 0)).contains(t(20, 38)), true)

// the trip box counts by the day, not by the iPhone's last word
func iso(_ d: Int) -> String { String(format: "2027-01-%02d", d) }
let local = Calendar.current.date(from: DateComponents(year: 2027, month: 1, day: 1, hour: 12))!
let json = #"{"id":"t","name":"Trip","targetMonth":null,"daysUntil":9,"isUrgent":false,"stopCount":1,"deepLink":"","startLabel":"10 Jan 2027","stops":[{"id":"h","name":"Hotel","location":"","country":"","nights":2,"checkInISO":"2027-01-10"}]}"#
if let trip = try? JSONDecoder().decode(WidgetTripSnapshot.self, from: Data(json.utf8)) {
  func at(_ n: Int) -> Date { local.addingTimeInterval(Double(n - 1) * 86_400) }
  check("9 days", trip.days(at: at(1)), 9)
  check("tomorrow", trip.days(at: at(9)), 1)
  check("there", trip.days(at: at(11)), 0)
  check("over", trip.days(at: at(13)), nil)
  check("the hotel you go to", trip.stay(at: at(11))?.id, "h")
  check("not the one you left", trip.stay(at: at(12))?.id, nil)
} else { bad += 1; print("✗ the trip did not read") }

// the app's page (the next flight), Next leg (the next leg) and the Flight board, minute by minute from a day before to after the connection:
// the same flight and the same stage everywhere. With news, with none, offline from 17:00, left the gate only, diverted, cancelled; and no trip at all
func sweep(_ name: String, _ change: (inout StayOddsWidgetSnapshot) -> Void, _ d: [String: Any]?) {
  var p = StayOddsWidgetSnapshot.placeholder
  p.legs = [leg, on]; p.flights = [leg, on]; p.flightBoard = board; change(&p)
  if let d { p = SnapshotStore.lay(["flightCode": "BA 447", "fromCode": "AMS", "toCode": "LHR", "departAt": ms(dep), "savedAt": p.updatedAt + 1].merging(d) { $1 }, over: p) }
  var at = t(0, 0), seen: [FlightStage] = []
  while at < day(2, 7, 0) {
    let app = p.nextLeg(at: at, flightsOnly: true).flatMap { p.board(for: $0) }, next = p.nextLeg(at: at).flatMap { p.board(for: $0) }, face = p.board(at: at)
    count += 1
    let a = "\(app?.flightCode ?? "-") \(app?.moment(at: at).rawValue ?? "-")", n = "\(next?.flightCode ?? "-") \(next?.moment(at: at).rawValue ?? "-")", b = "\(face?.flightCode ?? "-") \(face?.moment(at: at).rawValue ?? "-")"
    if a != n || a != b { bad += 1; print("✗ \(name) \(at.formatted(.iso8601)): app \(a), Next leg \(n), Flight board \(b)") }
    if let m = face?.moment(at: at), seen.last != m { seen.append(m) }
    // never claimed without a word of it; a landing by the clock carries its mark
    if d == nil, let face, [.air, .landingNow, .waiting].contains(face.moment(at: at)) || (face.moment(at: at) == .landed && !face.assumed(at: at)) {
      bad += 1; print("✗ \(name): says \(face.moment(at: at)) and nobody heard it") }
    at = at.addingTimeInterval(60)
  }
  print("  \(name): \(seen.map(\.rawValue).joined(separator: " > "))")
}
sweep("with news", { _ in }, ["downAt": ms(t(18, 27)), "leftAt": ms(t(18, 31)), "landedAt": ms(t(20, 38)), "plane": #"{"at":\#(ms(t(20, 30))),"over":"Kent"}"#])
sweep("no news", { _ in }, nil)
sweep("offline from 17:00", { _ in }, ["downAt": ms(t(17, 0)), "gate": "D16"])
sweep("left the gate, then silence", { _ in }, ["downAt": ms(t(18, 40)), "leftAt": ms(t(18, 48))])
sweep("diverted", { _ in }, ["leftAt": ms(t(18, 31)), "diverted": true, "divertedTo": "MAN"])
sweep("cancelled", { _ in }, ["cancelled": true])
sweep("no trip", { $0.legs = []; $0.flights = []; $0.flightBoard = nil }, nil)
sweep("only the board", { $0.legs = nil; $0.flights = [leg] }, nil)

print(bad == 0 ? "✓ flight stages: all \(count) right" : "✗ flight stages: \(bad) wrong of \(count)")
exit(bad == 0 ? 0 : 1)
