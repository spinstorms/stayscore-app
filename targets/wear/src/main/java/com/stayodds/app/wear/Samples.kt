package com.stayodds.app.wear

import org.json.JSONObject
import java.time.LocalDate

/**
 * Sample data for complication and tile previews in the face editor and tile picker only (the Apple Watch's
 * watchSample): never shown once the phone has synced. Photos are the destinations' bundled pictures.
 */
object Samples {
    fun snapshot(now: Long): Snapshot {
        val today = LocalDate.now()
        val dep = now + 2 * 3_600_000L + 15 * 60_000L
        val json = """
        {
          "updatedAt": $now,
          "upcomingTrip": {"id":"sample","name":"Thailand","daysUntil":5,"isUrgent":true,"stopCount":2,"deepLink":"stayodds://trips","tripScore":95,"regionKey":"thailand",
            "stops":[
              {"id":"capella-bangkok","name":"Capella Bangkok","location":"Bangkok","country":"Thailand","stayOdds":97,"nights":3,"checkInLabel":"${today.plusDays(5).dayOfMonth} ${today.plusDays(5).month.name.take(3).lowercase().replaceFirstChar { it.uppercase() }}","checkInISO":"${today.plusDays(5)}","regionKey":"thailand","logoKey":"logo_capella"},
              {"id":"four-seasons-koh-samui","name":"Four Seasons Resort Koh Samui","location":"Koh Samui","country":"Thailand","stayOdds":94,"nights":4,"checkInISO":"${today.plusDays(8)}","regionKey":"thailand","logoKey":"logo_four_seasons"}
            ]},
          "shortlist":[
            {"id":"capella-bangkok","name":"Capella Bangkok","location":"Bangkok","country":"Thailand","stayOdds":97,"guestScore":98,"criticScore":95,"gapLabel":"Guests +3","awardLabel":"3 MICHELIN Keys","deepLink":"stayodds://hotel/capella-bangkok","regionKey":"thailand","logoKey":"logo_capella"},
            {"id":"the-sira-lombok","name":"The Sira","location":"Lombok","country":"Indonesia","stayOdds":96,"guestScore":96,"criticScore":95,"deepLink":"stayodds://hotel/the-sira-lombok","regionKey":"indonesia","logoKey":"logo_the_luxury_collection"}
          ],
          "nearby":[{"id":"capella-bangkok","name":"Capella Bangkok","location":"Bangkok","country":"Thailand","stayOdds":97,"guestScore":98,"criticScore":95,"deepLink":"stayodds://hotel/capella-bangkok","regionKey":"thailand","logoKey":"logo_capella"}],
          "legs":[{"id":"l1","flightCode":"TG 917","route":"LHR → BKK","duration":"11h 25m","departureEpochMs":$dep,"arrivalEpochMs":${dep + 41_100_000L},"mode":"flight","departTime":"21:35","dateLabel":"Today","seat":"2A","terminal":"2","arriveLocal":"15:00 +1d","arrivePlace":"Bangkok","fromCode":"LHR","toCode":"BKK","airlineLogoKey":"airline_tg"}],
          "flightBoard":{"id":"sample","flightCode":"BA 800","airlineLogoKey":"airline_ba","fromCode":"LHR","toCode":"KEF","fromCity":"London","toCity":"Reykjavik","departTime":"08:15","arriveTime":"11:20",
            "departEpochMs":${now - 62 * 60_000L},"arriveEpochMs":${now - 62 * 60_000L + 185 * 60_000L},"terminal":"5","gate":"A10","seat":"3A","hotelName":"The Reykjavik EDITION","hotelLogoKey":"logo_edition","stayOdds":93,"regionKey":"iceland",
            "leftAt":${now - 62 * 60_000L},"plane":{"at":${now - 60_000L},"iso":"GB","altM":11300,"kmh":840}},
          "compare":{"a":{"id":"the-ungasan-bali","name":"The Ungasan Clifftop Resort","location":"Uluwatu, Bali","country":"Indonesia","stayOdds":93,"deepLink":"x","regionKey":"bali","logoKey":"logo_h_the_ungasan_bali","lat":-8.8462653,"lng":115.1495677},
                     "b":{"id":"bulgari-resort-bali","name":"Bulgari Resort Bali","location":"Uluwatu, Bali","country":"Indonesia","stayOdds":93,"deepLink":"x","regionKey":"bali","logoKey":"logo_bulgari_hotels","lat":-8.8428662,"lng":115.1219814},
                     "closest":{"id":"the-ungasan-bali","label":"Closest to the airport","detail":"6.9 mi"}},
          "tripWeather":{"tripName":"Thailand","stops":[{"id":"capella-bangkok","place":"Bangkok","hotel":"Capella Bangkok","regionKey":"thailand","dates":"Thu 17 to Sun 20 Dec","checkIn":"${today}","checkOut":"${today.plusDays(3)}",
            "days":[{"date":"${today}","hi":33,"lo":26,"code":1,"rain":10},{"date":"${today.plusDays(1)}","hi":34,"lo":27,"code":2,"rain":40},{"date":"${today.plusDays(2)}","hi":32,"lo":26,"code":61,"rain":70}]}]},
          "windowSeat":{"flight":"JL 114","title":"${t(R.string.sit_left)}","short":"${t(R.string.side_left)}","see":[{"kind":"sight","name":"Mount Fuji","time":"15:52 HND"}],"arrMs":${now + 3L * 86_400_000L}},
          "passport":{"year":${today.year},"flights":14,"flown":11,"miles":41260,"hours":92,"airports":9,"laps":1.7,"route":["LHR","BKK","DPS","SIN","MLE","LHR"]},
          "priceWatch":{"hotelId":"four-seasons-koh-samui","hotelName":"Four Seasons Resort Koh Samui","checkIn":"2027-01-20","checkOut":"2027-01-24","symbol":"£","total":7349,"startTotal":7713,"dropFrom":7713,"booked":false},
          "packing":{"tripId":"sample","tripName":"Thailand","done":9,"total":16,"inDays":3,"start":"${today.plusDays(3)}"},
          "customWidgets":[{"id":"sample","name":"Thailand","title":"Thailand","look":"photo","regionKey":"thailand","deepLink":"stayodds://trips",
            "hero":{"label":"${t(R.string.next_trip)}","value":"","symbol":"airplane.departure","countdownMs":${now + 14L * 86_400_000L}},"tiles":[{"label":"${t(R.string.mode_flight)}","value":"TG917 · 21:25","symbol":"airplane.departure","airlineLogoKey":"airline_tg"},{"label":"Bangkok","value":"33° ${t(R.string.wx_sunny)}","symbol":"sun.max.fill"}]}],
          "watchExtras":{"currentId":"capella-bangkok","stays":[{"hotelId":"capella-bangkok","lang":"th","localName":"คาเพลลา กรุงเทพฯ","localAddress":"300/2 ถนนเจริญกรุง แขวงยานนาวา เขตสาทร กรุงเทพฯ","head":"กรุณาไปส่งที่","translated":false,"timeZone":"Asia/Bangkok"}]}
        }
        """.trimIndent()
        return Snapshot.parse(JSONObject(json))
    }
}
