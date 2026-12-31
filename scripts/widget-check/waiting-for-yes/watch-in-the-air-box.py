def r1(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a[:70]); s=s.replace(a,b)
r1("""        bigTimer(at, arrive, size).foregroundStyle(tint)
      } side: { _ in
        Text(lands.isEmpty ? "Lands in" : "Lands \\(lands)")
        if let h = home?.split(separator: " ").first { Text("\\(String(h)) at home") }""","""        // the words over the counter, or 19:54 reads as a time of day (Oliver, 31 Dec 2026)
        VStack(alignment: .leading, spacing: -1) {
          Text("Lands in").font(.system(size: 11, weight: .bold)).lineLimit(1).fixedSize()
          bigTimer(at, arrive, arrive.timeIntervalSince(at) >= 3600 ? size * 0.62 : size).foregroundStyle(tint)
        }
      } side: { size in
        Group {
          if !lands.isEmpty { Text(toCode.count == 3 ? "\\(lands) \\(toCode)" : lands) }
          if let h = home?.split(separator: " ").first { Text("\\(String(h)) at home") }
        }.font(.system(size: size - 0.5, weight: .bold))""")
r1("""frame(width: size * 2.9, alignment: .trailing)""","""minimumScaleFactor(0.7).frame(width: size * 3.3, alignment: .trailing)""")
r1("""          HStack(spacing: 0) { words; Spacer(minLength: 5); HomeClockNow(tz: tz, name: home, size: 13) }
""","""          HStack(spacing: 0) { words; Spacer(minLength: 5); HomeClockNow(tz: tz, name: home, size: 13) }
          HStack(spacing: 0) { FitLine(text: l, size: 11, weight: .bold, trimLast: trimLast); Spacer(minLength: 4); HomeClockNow(tz: tz, name: home, size: 11.5) }
""")
