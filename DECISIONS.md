# What Oliver decided, and where it is true

Read this BEFORE drawing a mock-up, sending a picture or making a build, and hold the picture against it. Add a row the moment Oliver
decides something, in Oliver's own words, and fill in every device. `scripts/verify-next-build.py` stops a build while a cell says NOT YET.

- **yes** = seen running on that device or its simulator, with the version it was seen in
- **code** = written, not seen running yet
- **NOT YET** = still to do, stops the build
- **ask** = waits for Oliver's yes, never built before it
- **-** = does not apply there

## Flights on cards, widgets and watches

| Decided | Oliver's words | iPhone, Duo, iPad | Apple Watch | Android phone, fold | Android watch |
|---|---|---|---|---|---|
| 11 Dec and 1 Jan, 23:50. One flight colour: green under 15 minutes late, amber 15+, red 45+. Before take-off by how late it leaves; once up, and when Landed, by how late it LANDS. Never "On time" after a late landing | "So how can you miss the colors?" "So just do it." | yes (1.9.5, FR 9887 on iPhone 17 and folded Duo) | yes (1.9.5; on time, 19, 50, landed late) | yes (1.9.5, pictures on phone and open fold) | code (1.9.5; 26 tests) |
| 2 Jan, 00:50. With no internet the Lock Screen card still follows the flight: at take-off it changes by itself to the flight under way (moving line, "Due to land 20:40"), never a countdown standing at 0. "Landed" by itself only if the phone heard anything after take-off | "if you don't have internet, it doesn't track the flight at all" "on a flight is the one time you're probably likely to lose internet connection" | yes (1.9.6 simulator, whole flight with the app closed) | - | - | - |
| 2 Jan, 01:47. Nobody has heard the plane: the app says "Due to land 20:40" and the time left, never "In the air" or "Took off" by the clock alone. Every screen and card shows the same landing time | "no internet, no news, the phone card and watch. Work on those" | yes (Duo simulator: Quick view, flight page, plus 15 minutes, Lock Screen card) | yes (1.9.4) | ask | code |
| 1 Jan, 23:55. The plane line on the Lock Screen card always runs from airport to airport, also with the home clock under it. No covering tricks on that card | "The line has disappeared on the lock screen." "That was working before. How did you break that?" | yes (1.9.5, iPhone 17 and folded Duo, dimmed) | - | - | - |
| 1 Jan 2027, 15:52. Time left in words, no seconds, never a clock to 0 | "Having a countdown which goes to 0 looks bad if we haven't actually taken off" | yes (1.9.4, build 130, iPhone and open Duo) | yes (1.9.4; stays "1 minute", then "Landed") | yes (1.9.5, 164 stage checks) | yes (emulator; "2h 30m" on a face, words on the tile) |
| 1 Jan, 02:56. Photo of where you leave, the sky, where you land | "Okay, I like version 3... and then sky when you're flying... and it's got the icons" | ask (mock-up sent 21:45) | yes (1.9.0) | ask | code (tile, app and photo box; the wide text box on a face takes no photo: a Wear OS limit) |
| 1 Jan, 02:56. Take-off, plane and landing sign on a straight line | the same | ask | yes (1.9.0) | ask | code (tile and app; the wide text box shows a small icon, not the line: a Wear OS limit) |
| 1 Jan, 15:17. The widget says Boarding too, not only the card | "it seems like they shouldn't say different things" | yes (1.9.4) | yes (1.9.4) | code | code |
| 1 Jan, 15:54. Where the plane is, how high and how fast | "So it says where it is and the height and the speed if it fits" | yes | yes (1.9.2) | yes | yes (1.9.4, on the face, emulator) |
| 1 Jan, 16:20. 13 and 21 hours fit | "it's still going to fit on the screen" | code | code (12 hours 59 minutes fits) | code | code |
| 1 Jan, 19:14. "Landing now", never "0 minutes" | the watch picture | yes | yes | code | code |
| 1 Jan, 19:31. The belt only when it is known | "What if there's no belt information?" | yes | yes | code | code |
| 1 Jan, 20:14. No internet: "Landed" at the last known time, then it goes | "if it says it's in the air, that's bad. It'd be better that the card cleared than stayed" | code (widgets yes; Apple does not let the live card remove itself offline) | yes (1.9.4, untouched watch: Landed, then gone 30 minutes later) | code | yes (1.9.4, untouched watch: Landed, then gone 30 minutes later) |
| 1 Jan, 20:14. Scan, paste, plus and minus work with no internet | "There should be an answer for every one of those questions" | code | code | code | code |
| 1 Jan, 20:25. Nothing changes when you are not on a flight | "if you're not on a flight, it does work" | yes (550 pictures) | yes | code (train, car and boat being put back) | yes (24 pictures each of 4 cases, emulator) |
| 1 Jan, 01:20. No night photos | "We weren't going to use any night shots" | yes | yes | yes | code |
| Home time on arrival when it differs | "non-negotiable" | yes | yes | code | code |
| Flight delay colours: green under 15 minutes late, amber 15 or more, red 45 or more or cancelled | | yes | yes | yes | code |
| New flight shows on the watch by itself, untouched | "immediately updated on the watch" | - | yes (1.9.0) | - | code |

## The app itself

| Decided | Oliver's words | iPhone, Duo, iPad | Apple Watch | Android phone, fold | Android watch |
|---|---|---|---|---|---|
| 1 Jan, 22:12. The first start asks: flights, hotels or both. Flights opens the app on Flights, with no hotel on the opening screen | "Ask them what they want and make that change too" | yes | - | yes (emulator) | - |
| 1 Jan, 22:12. A button that deletes your copy from our server, in Settings, Sync my devices | "Good idea... make that change too" | yes (server copy checked empty) | - | yes (emulator) | - |
| 1 Jan, 23:33. Add a flight: the number shows what the flight is AND where the plane is now, then the button "Pick the day you fly", and the search is for that day | "it says what the flight is, where it is, what's going on with it, is that the right one, what day. I like that" | yes (simulator; SQ 317 on 21 Jan) | - | code | - |
| 2 Jan, 01:35. New flight on Trips opens Add a flight itself, every time | "it should just open up a new flight, not the flights page" | yes (three presses in a row) | - | code | - |
| 2 Jan, 02:05. Flights chosen: Home is your flight, Add a flight, Airport boards, Passport and Trips, with the hotels last. Full Home adds the next flights and your numbers (flights, miles, time in the air, airports; yours only, never family's). No flight yet: one big Add a flight, then Family's flights and Airport boards | "if you click on flights, now maybe the hotel information gets pushed down and maybe more flight information appears" | yes (iPhone 17, Duo folded, open and laptop, iPad) | - | being tested | - |
| 2 Jan, 02:19. New Passport pages, picked from the drawings on 1 Jan: laps of the world, this year and last, your home airport, longest and shortest, your best hotels | "there was some new designs ... from Flighty. So were you going to add those into that?" | yes (Duo folded) | - | being tested | - |
| 2 Jan, 02:13. Novi keeps getting every TestFlight version; testers stay as they are | "She can survive. Leave it." | - | - | - | - |
| 2 Jan, 02:20. A small "Airlines and planes" part for people with no flight: the biggest airlines, their planes, routes, what is on order. Inside the app, not on the website | "within reason, this isn't meant to be a plane website" | in the map page (row below) | - | same | - |
| 2 Jan, 02:28 to 02:53. One globe with every big airline's routes, the three alliances, the busiest airports, live boards and airport maps. White plates with flag and code. Opens on another airline each time. Own colour per airline alone; spread colours inside an alliance | "tap on British Airways and it shows all of the British Airways route", "I want all of the big airlines", "different color lines", "choosing one randomly", "Put as many roots in as you can" | yes (iPhone 17, Duo, iPad simulators), 69 airlines | - | yes (emulator: phone and open fold) | - |
| 2 Jan, 04:00. Android draws its own turning globe (NASA's picture of the Earth, components/flights/globePage.ts) instead of Google's flat map, which could not show both ends of a long route and kept old lines on screen. Google's map only if a phone cannot draw ours | "one design on every device" | Apple's globe, unchanged. It shows one end only of a route over the pole (Singapore to New York) | - | yes (emulator), not yet on a real phone | - |
| 2 Jan, 02:53. Insights for airlines, airports and boards as photo tiles; a tap shows it on the map | "make some insights for these airlines ... insights about the airports and everything, and the boards" | yes (simulators) | - | yes (emulator, also largest text) | - |
| 2 Jan. oneworld has 15 members; Hawaiian is shown as part of Alaska, as on oneworld's own page. Asiana left Star Alliance on 17 Dec 2026, ITA joined 1 Apr 2026 | "Just make sure all of the alliances are correct" | done | - | done | - |
| 2 Jan, 04:20. Flights and boards show the city you fly to where the country's photo is of another city (Bangkok, Edinburgh, Lyon, Geneva, Hamburg, Tel Aviv, Perth, Melbourne, Nice, Manchester, Glasgow, Rome, Barcelona, Madrid, Istanbul, Tokyo, Los Angeles, Miami, Munich and 46 more on 2 Jan, 07:38; Mumbai and Johannesburg keep the country photo), and so does a trip with only a flight; a trip with hotels keeps the country's photo, as Oliver chose on 28 Dec; one list in lib/countryPhotos.ts | found in a check: Big Ben over a flight to Edinburgh | yes (simulators) | - | yes (emulator) | - |
| 2 Jan, 06:40. A restart also looks for newer hotel photos, pins and scores (it waited up to 12 hours; only coming back to the app looked) | found in a check: corrected hotels kept the old photo | done | - | done | - |
| 2 Jan, 04:20. "Welcome to Edinburgh", never "Welcome to UK"; the first minute after landing is "1m ago", never "0m ago"; folded like a laptop the lower half says "Your flights" or "Your trips" | found in a check | yes (simulators) | - | yes (emulator) | - |
| 2 Jan, 04:20. Android with large text: the flight's status has its own line in the list and the weather wraps, never shrinks to a speck; the three photo buttons under Your next flight grow with the text; list dates are in the app's language ("Sa. 2. Jan.") | found in a check | not needed | - | yes (emulator, German, largest text) | - |
| 2 Jan, 04:45. Weather: days the 16-day forecast leaves empty (its last two) show the usual weather for the date, never "0°/0°, dry"; also in widgets and on the weather page | found in a check: Edinburgh on 16 Jan | yes (simulator) | - | yes (same code) | 3 days only, never had it |
| 2 Jan, 07:02. Airline routes and the globe are findable by name for everybody: Flights (quick and full), the four-squares menu, the Trips menu, More on Android, the guide. Flights chosen: the live globe stands right under your flight on Home | "Flights mode it should be the highlight. And even in all modes it should be able to be found" | yes (iPhone, folded and open Duo, iPad, all set-ups) | - | yes (emulator, also largest text) | - |
| 2 Jan, 07:07. The globe page: the globe whole above a sheet from edge to edge on a phone, beside the sheet on a folded Duo and any wide screen, above a card on an iPad. Thinner lines and even dots. Apple's mark always in sight | "You need to fix this and think about how everyone is set up for flights" | yes | - | yes | - |
| 2 Jan, 07:20. The app clears "how much of the map is covered" at every start: closed on a map, the next globe faced the wrong side of the world | found in a check | yes (iPad) | - | not needed | - |
| 2 Jan, 08:15. The globe opens on "Near you": every route from the busiest airport around the phone (London: Heathrow), on the page and on the Home card; it never asks for the place, without it the time zone says. Airlines opens the one with most routes there, no longer a random one. Routes are light (no white dots with lines on iPhone: together they kept Apple's map painting for ever; 600 lines at most, every place keeps one). One route alone is always seen whole, both ends. Every plane row has a photo and opens a page: photo, seats, range, year, speed, length, who flies it | "The map struggles to load ... it zooms onto another part of the world ... no missing airplane type photos ... click on the airplane type ... based on location of the phone" | yes (simulators) | yes (simulators) | yes (emulator) | - |
| 2 Jan, 09:45. The globe flies to the next place, out a little and in again, never a jump; it sets off as soon as you tap. On iPhone each picture is placed by us (setCameraPosition restarts Apple's own movement and the globe stood still). One airport tapped: near enough to see its routes, not closer | "it literally just jumps the globe to them. It doesn't smoothly zoom" | yes (iPhone and iPad, filmed) | - | yes (its own globe turns already) | - |
| 2 Jan, 10:30 | **The new flight pages, as drawn, in the palette, day and night** (Flights, One flight, Live board, Airline, Airport, Plane), with the busiest airports as a ranking. Oliver: "Yes, build it with a color palette. Make sure there's a night mode and the right colors for night mode too." An airline page wears that airline's own colour (`lib/airlineBrand.ts`) | all |
| 2 Jan, 10:38 | **Every place you can tap has its own page** (`/place?code=SCL`): weather now and through the year, language, money, plugs, sights, our hotels there. Facts are in the app, weather and sights are asked by the phone itself, nothing from our server. Never another place's photo over a name | all |
| 2 Jan, 10:42 | **Routes on the globe are bold**: full colour with a white outline up to 320 routes; with more, no outline. **The globe keeps at least half of every screen**, and beside the globe (open Duo, iPad on its side) the page fills its column from top to bottom. Speed comes first: measure memory and processor before sending | all |
| 2 Jan, 10:45 | **"Airlines" stands in the row at the top of Flights**, for everyone, whatever they picked at the start | all |
| 2 Jan, 11:20. The globe opens near (1.5 times whole, and as tall as its half on an open fold), running off the edges, with "Drag to turn" for four seconds the first three times. One route alone still shows both ends. On Android it goes up behind the back arrow, no black bar | "the globe is way too zoomed out as well, trying to show all of the routes ... I think we just need to show that it's scrollable" | every phone, fold, tablet, iPhone and Android |
| 2 Jan, 11:20. An airport's, a plane's, an airline's and a route's page scroll as one piece, photo and name with the rest. Only the cross stays | "The airport cards scroll underneath the name of the airport, which doesn't look good" | every device |
| 2 Jan, 11:20. **Flight prices** on a route and on a place: the lowest return fare, the one without stopping, twelve months to tap. Free prices people found lately (Aviasales, through our account), all asked again every morning, never older than four days. A month with no price says "No price yet". Never a guess | "make those add the flight information with prices" | every phone, fold, tablet, iPhone and Android |
| 2 Jan, 11:20. **"Worth it?" on Compare**: the real price of a night with breakfast for two, your status and your points counted. Only what a programme promises is counted; "if available" is listed, never priced. Breakfast and the points gift are one choice, never both. What you paid stays on the phone. Sources: docs/status-benefits.json | "the comparison with what you get for your status" | every phone, fold, tablet, iPhone and Android |
| 2 Jan, 11:45. **Home, Trips and Flights become one set**, each opening with a photo from edge to edge, in the palette, and our logo stays at the top of the photo. How it was: tag `before-one-set-2jan2027` and the pictures in docs/before-one-set | "I still think the Stay Odds logo should stay at the top ... the new colors and everything, let's try them and see. We can always revert, make a note of everything how it is now" | every phone, fold, tablet, iPhone and Android |
| 2 Jan, 11:46. **The airport board stays in mind**: the black card with flip numbers that Home shows from the day before a flight | "I actually like the flights board ... It looks like the airport old-fashioned boards ... mock it up with and without that" | being chosen |
| 2 Jan, 11:53. **The flap board is chosen** for every flight: Home, Flights and Trips, from days before until it has landed, with a photo of the place above the flaps | "Yes, keep the flight board with the flippy downy design, but then make all the other changes. I'm happy to have the images on it" | all |
| 2 Jan, 12:30. **The flap board is on the live flight card too**, under the time left on teal; the time left is in words ("39 minutes", "3 hr 44 min"). When the plane is not known the card shows the city you leave from, as the page's top already shows where you land | follows from "keep the flight board" and "never the same photo twice" | all but the website |
| 2 Jan, 12:05. **The top photo sits in a box**, our logo above it on the page's own colour, on Home, Trips and Flights. Hotels or both: the score of the day (only hotels with a photo 1,400 px or wider). Flights page, and Home for people who came for flights: the next flight's city, never a hotel. No flight: a city and "Where next?". No photo at all: the same box in our orange | "would look better inside the box like the rest of them do, and that would allow the logos and everything to sit in their own space"; "I just want consistency" | all |
| 2 Jan, 11:51. **Cards over the globe pull up** and down again; the globe does not move | "I want to be able to drag up the card to see the information" | phones, iPad upright |
| 2 Jan, 06:58. Next version 1.9.7: once a flight is up, the line on the iPhone Lock Screen and the watch card moves by itself and the plane stands at the far end, so it is never left behind with no internet (20 Dec: "an icon at the end"); "Be at the airport" in words in made widgets; heights and speeds in your language's numbers; Android's largest text shows the landing time first; boats and trains say Arrived once | "I told you to fix those issues. And do new test flight builds" | being tested | being tested | being tested | being tested |

## Every widget change

- A picture of old beside new first, iPhone and Android, then Oliver's yes. What is asked for iPhone goes to Android as well.
- The same words on the face, the card and the app at the same moment.
- Trains, cars, boats and hotels are not flights: their widgets stay as they are unless Oliver says otherwise.
- Weigh the watch's saved pictures after any change to a watch box: "So we can't have that happening."

## Waiting for Oliver

| Since | What |
|---|---|
| 1 Jan, 21:45 | Photos and signs on the iPhone and Android phone widgets |
| 1 Jan, 19:38 | Award logos on hotel photos |
| 1 Jan, 23:10 | Store banner D with a real cloudy sky ("I want to see the sky, not just a plain blank blue background"): sent, a yes before it goes to a store |
| 1 Jan, 23:04 | Loved it / Liked it / Let down bar on hotel pages, from a Reddit question: picture sent |

## Asked for, not finished

- One question at a time on every menu: the last ones are in the menu audit of 1 Jan.
- New app videos that start with flights, no music.
- Prices, scores, awards and reviews for the 95 new hotels.
- Passport: six new pages. iPhone seen; Android and translations to do.
