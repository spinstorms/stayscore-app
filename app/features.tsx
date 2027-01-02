import { AIRLINES } from '../lib/airlineRoutes';
import { openMapFrom } from '../lib/openMap';
import { LaptopPhoto, LaptopTop } from '../components/LaptopTop';
import { useLaptop } from '../lib/laptop';
import { Image } from 'expo-image';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { FoldRow, FullTop, LineRow, type PageTab } from '../components/FullPage';
import { FullFrame, GroupColumns, Heading, SearchField, useRoom, useTeal } from '../components/SmallPageParts';
import { SmoothShade } from '../components/SmoothShade';
import { PressableBounce } from '../components/Motion';
import { GLOBE } from '../components/SimpleHome';
import { Choice, GAP, SimplePage, withSimple } from '../components/SimplePages';
import { PushedHead, region } from '../components/SimplePagesMore';
import { openTravelBoards } from '../components/TravelBoardsButton';
import { queueTripsCommand } from '../components/TripsBuilderScreen';
import { MAP_READY, widgetMakerAvailable, WATCH_READY } from '../components/WidgetMakerScreen';
import { lightImpact } from '../lib/haptics';
import { HOME_HOTEL_PHOTOS, HOME_TINY } from '../lib/homePhotos';
import { t } from '../lib/i18n';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { useAdaptiveLayout } from '../lib/layout';
import { postcardAvailable } from '../lib/postcard';
import { Text } from '../lib/TText';

/**
 * Everything StayOdds can do, on one page (Oliver 16 Dec 2026: "any feature that we have, I should be able to access.
 * I think there's lots of features which are hidden"). Every row opens the feature, or, for the ones that live
 * outside the app (widgets, StandBy, Siri, Messages, the Watch), says exactly where to find it. Reached from Settings
 * and the Guide on Home. Add a row here whenever a feature ships.
 */
const IOS = Platform.OS === 'ios';
/** "On your iPhone" is wrong on an iPad, and an iPad has no Dynamic Island */
const IPAD = IOS && (Platform as { isPad?: boolean }).isPad === true;

type Row = { ion: string; md: string; title: string; sub: string; go?: () => void; how?: string; open?: boolean };

const push = (path: string) => () => router.push(path as never);
/** the trip planner listens for these once it's on screen */
const planner = (c: 'import' | 'weather' | 'share') => () => {
  // the planner opens the panel as soon as it's on screen
  queueTripsCommand(c);
  router.push('/my-trips' as never);
};

function sections(isSplitScreen: boolean, toMap: () => void): { id: string; title: string; rows: Row[] }[] {
  return [
    {
      id: 'hotels',
      title: t('Find a hotel'),
      rows: [
        { ion: 'search-outline', md: 'search', title: t('Explore'), sub: t('Every hotel with its StayOdds score, sorted and filtered'), go: push('/explore') },
        {
          ion: 'sparkles-outline',
          md: 'auto-awesome',
          title: t('Ask StayOdds'),
          sub: t('Describe a stay and on-device AI picks real hotels'),
          go: push('/explore'),
          how: t('In Explore, type a sentence in the search box, like "quiet beach hotel for two in May", then tap Ask StayOdds.'),
        },
        { ion: 'map-outline', md: 'map', title: t('Map'), sub: t('Hotels around you and anywhere in the world'), go: toMap },
        { ion: 'git-compare-outline', md: 'compare-arrows', title: t('Compare'), sub: t('Side by side, and on a map with the distances'), go: push('/compare') },
        ...(isSplitScreen ? [{ ion: 'copy-outline', md: 'compare', title: t('Quick compare beside the list'), sub: t('Open a hotel in Explore, tap Split Compare, then tap a second hotel'), go: push('/explore') }] : []),
        { ion: 'thermometer-outline', md: 'thermostat', title: t('Compare the weather'), sub: t('In Compare: slide a month and see it at every hotel'), go: push('/compare') },
        { ion: 'locate-outline', md: 'near-me', title: t('Compare neighbours'), sub: t('In Compare: pairs of hotels close to each other, ready to compare'), go: push('/compare') },
        { ion: 'reader-outline', md: 'reviews', title: t('Reviews and awards'), sub: t('On a hotel’s page: our stay, guests, critics and awards'), go: push('/explore') },
        { ion: 'compass-outline', md: 'explore', title: t('Around the hotel'), sub: t('On a hotel’s page: beaches, sights and food nearby'), go: push('/explore') },
        { ion: 'hand-left-outline', md: 'touch-app', title: t('Press and hold a hotel'), sub: t('In Explore: compare, save, map, video and share in one place'), go: push('/explore') },
        { ion: 'walk-outline', md: 'streetview', title: t('Look around'), sub: t('See the street outside, near the top of a hotel’s page'), go: push('/explore') },
        { ion: 'albums-outline', md: 'collections-bookmark', title: t('Collections'), sub: t('Hand-picked lists, from honeymoons to the Northern Lights'), go: push('/collections') },
        { ion: 'ribbon-outline', md: 'emoji-events', title: t('Award lists'), sub: t('MICHELIN, 50 Best, StayOdds Gold and more'), go: push('/awards') },
        { ion: 'pricetags-outline', md: 'sell', title: t('Luxury Brands'), sub: t('Every hotel from each brand'), go: push('/brands') },
        { ion: 'partly-sunny-outline', md: 'wb-sunny', title: t('Weather'), sub: t('Where it is warm and dry in any month'), go: push('/guest-insights?tab=weather') },
        { ion: 'chatbubbles-outline', md: 'forum', title: t('Guest insights'), sub: t('What guests praise and complain about'), go: push('/guest-insights') },
        { ion: 'trophy-outline', md: 'military-tech', title: t('Score of the Day'), sub: t('One hotel a day on Home, and why it scores'), go: () => router.navigate('/' as never) },
      ],
    },
    {
      id: 'prices',
      title: t('Prices'),
      rows: [
        {
          ion: 'pulse-outline',
          md: 'query-stats',
          title: t('Rate Scout'),
          sub: t('The cheapest dates at a hotel over the next six weeks'),
          go: push('/explore'),
          how: t('Open any hotel and scroll to Rate Scout. Pick the next six weeks or the season, and it lists the cheapest stays first. It shows on hotels with live prices.'),
        },
        { ion: 'pricetag-outline', md: 'payments', title: t('Prices for your dates'), sub: t('Live prices a night on the map and in Explore'), go: toMap, how: t('On the Map tab, tap Prices for your dates and pick your nights.') },
        { ion: 'flash-outline', md: 'local-offer', title: t('Deals'), sub: t('Offers and perks for your trip'), go: push('/offers') },
        { ion: 'calendar-outline', md: 'event', title: t('Holiday dates'), sub: t('School and bank holidays, when prices jump'), go: push('/holiday-dates') },
        { ion: 'bar-chart-outline', md: 'bar-chart', title: t('A year of prices'), sub: t('The cheapest and most expensive weeks, on a hotel’s page and in Compare'), go: push('/explore') },
        { ion: 'key-outline', md: 'vpn-key', title: t('VIP perks rate or standard rate'), sub: t('On a hotel’s page: the months when the rate with perks costs less'), go: push('/explore') },
        { ion: 'leaf-outline', md: 'savings', title: t('Where is cheap'), sub: t('The cheapest places to go, month by month'), go: push('/where-cheap') },
        { ion: 'cash-outline', md: 'price-check', title: t('What each brand costs'), sub: t('Usual prices, brand by brand'), go: push('/brand-prices') },
        { ion: 'notifications-outline', md: 'notifications-none', title: t('Price drop alerts'), sub: t('Pick your dates on a hotel’s page, then turn the alert on'), go: push('/explore') },
        { ion: 'receipt-outline', md: 'receipt-long', title: t('What I paid'), sub: t('In My trips, add your price to a stop. We tell you if it gets cheaper'), go: push('/my-trips') },
      ],
    },
    {
      id: 'flights',
      title: t('Flights'),
      rows: [
        { ion: 'earth-outline', md: 'public', title: t('Airline routes'), sub: t('{n} airlines on a globe', { n: AIRLINES.length }), go: push('/airports') },
        { ion: 'airplane-outline', md: 'flight-takeoff', title: t('Live flights'), sub: t('Live times, gate and a countdown for your flights'), go: push('/flights') },
        { ion: 'share-social-outline', md: 'share', title: t('Share live tracking'), sub: t('Open a flight and send a link. Friends follow it live on a map'), go: push('/flights') },
        { ion: 'cloud-offline-outline', md: 'cloud-off', title: t('With no internet'), sub: t('On the plane: the route map, Higher or Lower, hotel scores and your trip'), go: push('/flights') },
        { ion: 'wifi-outline', md: 'wifi', title: t('Flight updates on free messaging Wi-Fi'), sub: t('Delays, gate and landing time reach the live card without paid Wi-Fi'), go: push('/flights') },
        { ion: 'barcode-outline', md: 'qr-code-scanner', title: t('Scan a boarding pass'), sub: t('In Flights, tap Add a flight'), go: push('/flights') },
        { ion: 'sunny-outline', md: 'airline-seat-recline-normal', title: t('Which side to sit'), sub: t('Open a flight to see the side out of the sun'), go: push('/flights') },
        { ion: 'shield-checkmark-outline', md: 'gavel', title: t('Money for a late flight'), sub: t('Open a late or cancelled flight to see what you may be owed'), go: push('/flights') },
        { ion: 'cafe-outline', md: 'local-cafe', title: t('Lounges, coffee and shops'), sub: t('Open a flight to see what is inside each airport'), go: push('/flights') },
        { ion: 'people-circle-outline', md: 'group', title: t('Family flights'), sub: t('Follow a flight for family or friends'), go: push('/flights'), how: t('In Flights, tap Family, then Follow someone\'s flight. Add their name, flight number and date.') },
        { ion: 'earth-outline', md: 'public', title: t('Passport'), sub: t('Leaf through your countries, hotels and flights, a page for each'), go: push('/flights?tab=passport'), how: t('In Flights, tap Passport at the top.') },
        { ion: 'bed-outline', md: 'hotel', title: t('Hotel passport'), sub: t('Every hotel you have stayed in, on one card'), go: push('/flights?tab=passport&hotels=1') },
        { ion: 'time-outline', md: 'history', title: t('Bring your past flights'), sub: t('From Flighty, myFlightradar24, OpenFlights or your photos. Tap Passport in Flights'), go: push('/flights') },
      ],
    },
    {
      id: 'trips',
      title: t('Trips'),
      rows: [
        { ion: 'briefcase-outline', md: 'work', title: t('My trips'), sub: t('Plan stops, dates and hotels'), go: push('/my-trips') },
        { ion: 'image-outline', md: 'image', title: t("Choose your trip's photo"), sub: t('Its country, one of its hotels or your own picture'), go: push('/my-trips'), how: t('Open a trip and tap Change photo. Pick the country, one of your hotels or a photo of your own.') },
        { ion: 'download-outline', md: 'download', title: t('Import a booking'), sub: t('Paste a confirmation email or a screenshot'), go: planner('import') },
        { ion: 'partly-sunny-outline', md: 'wb-sunny', title: t('Trip weather'), sub: t('The forecast for every stop'), go: planner('weather') },
        { ion: 'people-outline', md: 'group', title: t('Share a trip'), sub: t('Plan together with friends and family'), go: planner('share') },
        { ion: 'book-outline', md: 'menu-book', title: t('Trip journal and recap'), sub: t('In My trips, tap the three dots on a trip'), go: push('/my-trips') },
        { ion: 'checkbox-outline', md: 'checklist', title: t('Packing list'), sub: t('On Home in the week before a trip, matched to the weather'), go: () => router.navigate('/' as never) },
        { ion: 'wallet-outline', md: 'wallet', title: t('Wallet passes'), sub: t('Flights and stays in your phone’s wallet, from My trips'), go: push('/my-trips') },
        { ion: 'medal-outline', md: 'workspace-premium', title: t('Hotel and airline loyalty'), sub: t('Your status and numbers, on your Wallet passes'), go: push('/settings-more?p=loyalty') },
        { ion: 'briefcase-outline', md: 'luggage', title: t('Your bags'), sub: t('Your bags and their trackers, with a reminder when you land'), go: push('/trip-bags') },
        { ion: 'phone-portrait-outline', md: 'smartphone', title: IPAD ? t('Lock Screen') : IOS ? t('Lock Screen and Dynamic Island') : t('Trip countdown'), sub: t('Flight and check-in countdowns'), go: push('/settings-more?p=trips') },
        { ion: 'navigate-outline', md: 'route', title: t('Plan it like Uncharted Itinerary'), sub: t('A route from hotels we stayed in and filmed'), go: push('/plan-like-oliver') },
        { ion: 'car-outline', md: 'directions-car', title: t('Road trip'), sub: t('Hotels along a drive'), go: push('/road-trip') },
        { ion: 'images-outline', md: 'photo-library', title: t('Travel boards'), sub: t('Flight board, taxi card, local phrases and a bedside clock'), go: () => { router.navigate('/' as never); setTimeout(openTravelBoards, 400); } },
      ],
    },
    {
      id: 'phone',
      title: IPAD ? t('On your iPad') : IOS ? t('On your iPhone') : t('On your phone'),
      rows: [
        { ion: 'color-palette-outline', md: 'palette', title: t('App icon'), sub: t('Pick the StayOdds icon you like best'), go: push('/settings-more?p=icon') },
        { ion: 'color-fill-outline', md: 'format-color-fill', title: t('Our logos and colours'), sub: t('Gold, orange and what they mean'), go: push('/settings-more?p=colours') },
        ...(widgetMakerAvailable() ? [{ ion: 'color-wand-outline', md: 'widgets', title: t('Make a widget'), sub: t(WATCH_READY ? 'For your Home Screen and Apple Watch' : 'Say what you want on your Home Screen'), go: push('/widget-maker') }] : []),
        {
          ion: 'apps-outline',
          md: 'widgets',
          title: t('Home Screen widgets'),
          sub: t('Your trip, flight and shortlist at a glance'),
          how: IOS
            ? t('Touch and hold an empty part of the Home Screen, tap Edit, then Add Widget, and choose StayOdds. The Lock Screen has StayOdds widgets too.')
            : t('Touch and hold an empty part of the Home Screen, tap Widgets, then find StayOdds.'),
        },
        ...(MAP_READY ? [{ ion: 'git-compare-outline', md: 'compare-arrows', title: t('Comparison map widget'), sub: t('Your two hotels on a map, on your Home Screen'), how: t('Add a StayOdds widget and choose Comparison map. Press and hold it to pick the two hotels.') }] : []),
        ...(IOS
          ? [
              // StandBy, the Watch and the Camera Control belong to an iPhone
              ...(IPAD ? [] : [{ ion: 'moon-outline', md: 'bedtime', title: t('StandBy'), sub: t('Your trip on the bedside clock'), how: t('Add a StayOdds widget, then charge your iPhone on its side with the screen locked. Swipe up on a widget in StandBy to pick StayOdds.') }]),
              {
                ion: 'mic-outline',
                md: 'mic',
                title: t('Voice and Shortcuts'),
                sub: t('Ask for a hotel’s score, your next trip or directions'),
                how: t('Say things like "What\'s the StayOdds score for Capella Bangkok?", "Check my next StayOdds trip" or "Drive to my StayOdds hotel". They are in the Shortcuts app and the Action button too.'),
              },
              { ion: 'chatbubble-ellipses-outline', md: 'chat', title: t('Hotel vote in Messages'), sub: t('Let friends vote on which hotel to book'), how: t('In a Messages chat, tap +, choose StayOdds, then pick the hotels to vote on.') },
              ...(IPAD ? [] : [{ ion: 'watch-outline', md: 'watch', title: t('Apple Watch'), sub: t('Your trip and flight timer on your wrist'), how: t('Open the Watch app on your iPhone and install StayOdds under Available Apps. Add the StayOdds complication to a watch face.') },
              { ion: 'camera-outline', md: 'photo-camera', title: t('Visual Intelligence'), sub: t('Point your camera at a hotel to see its score'), how: t('Press and hold the Camera Control (or use the Visual Intelligence button), point at a hotel or its sign, then tap Search and choose StayOdds.') }]),
            ]
          : [{ ion: 'watch-outline', md: 'watch', title: t('Wear OS watch'), sub: t('Your trip and flight timer on your wrist'), how: t('Open the Play Store on your watch, search for StayOdds and tap Install. Open StayOdds on your phone once so your trip reaches the watch.') }]),
        ...(postcardAvailable()
          ? [{ ion: 'brush-outline', md: 'brush', title: t('Make a postcard'), sub: t('Image Playground draws a postcard of a hotel'), go: push('/explore'), how: t('Open any hotel, tap More at the bottom of its page, then Make a postcard.') }]
          : []),
      ],
    },
    {
      id: 'ai',
      title: t('AI'),
      rows: [
        { ion: 'hardware-chip-outline', md: 'memory', title: IPAD ? t('AI on this iPad') : t('AI on this phone'), sub: IOS ? t('Apple Intelligence: free and private') : t('Gemini Nano: free and private'), go: push('/settings-more?p=ai') },
        { ion: 'chatbubble-outline', md: 'chat-bubble-outline', title: t('Is it right for me?'), sub: t('Ask about a hotel on its page, on phones with built-in AI'), go: push('/explore') },
        { ion: 'sparkles-outline', md: 'auto-awesome', title: t('Connect your AI'), sub: t('ChatGPT, Claude, Gemini and more'), go: push('/connect-ai') },
      ],
    },
    {
      id: 'play',
      title: t('Watch and play'),
      rows: [
        { ion: 'play-circle-outline', md: 'play-circle-outline', title: t('Uncharted Itinerary videos'), sub: t('Our hotel stays, filmed and scored'), go: push('/videos') },
        { ion: 'game-controller-outline', md: 'sports-esports', title: t('Higher or Lower'), sub: t('Guess which hotel scores higher'), go: push('/higher-lower') },
        { ion: 'flask-outline', md: 'science', title: t('Demo and try-outs'), sub: t('See the newest features with a sample trip'), go: push('/settings-more?p=demo') },
      ],
    },
  ];
}

const run = (r: Row) => () => {
  lightImpact();
  if (r.how && r.go) {
    Alert.alert(r.title, r.how, [
      { text: t('Cancel'), style: 'cancel' },
      { text: t('Open'), onPress: r.go },
    ]);
  } else if (r.how) {
    Alert.alert(r.title, r.how);
  } else {
    r.go?.();
  }
};

/**
 * The simple one (Oliver, 27 Dec 2026: "a simpler everything StayOdds can do page ... grouping features for flights,
 * hotels, trips etc and highlighting innovation"): the clever things first, then a photo for each group. A group opens
 * as a page of its own over this one, so Back works by itself.
 */
// what people do not expect from a hotel app, by icon name so a new title cannot break it
const CLEVER = ['wifi', 'airline-seat-recline-normal', 'gavel', 'cloud-off', 'hotel', 'query-stats', 'vpn-key', 'chat', 'photo-camera', 'share', 'auto-awesome', 'near-me'];

/** each group's photo */
const FACES: Record<string, { photo: React.ComponentProps<typeof Choice>['photo']; tiny?: React.ComponentProps<typeof Choice>['tiny'] }> = {
  clever: region('iceland'),
  hotels: { photo: HOME_HOTEL_PHOTOS['soneva-jani'], tiny: HOME_TINY['soneva-jani'] },
  flights: { photo: GLOBE, tiny: HOME_TINY.globe },
  trips: region('italy'),
  prices: region('thailand'),
  phone: region('japan'),
  ai: region('singapore'),
};

function SimpleFeatures() {
  const { group } = useLocalSearchParams<{ group?: string }>();
  const { isSplitScreen } = useAdaptiveLayout();
  const { colors, isDark } = useThemeColors();
  const navigation = useNavigation();
  const all = sections(isSplitScreen, () => openMapFrom(navigation, {}, '/features'));
  const rowsOf = (...ids: string[]) => ids.flatMap((id) => all.find((s) => s.id === id)?.rows ?? []);
  const every = all.flatMap((s) => s.rows);
  const groups: Record<string, { title: string; rows: Row[] }> = {
    clever: { title: t('The clever bits'), rows: CLEVER.map((md) => every.find((r) => r.md === md)).filter((r): r is Row => !!r) },
    hotels: { title: t('Hotels'), rows: rowsOf('hotels') },
    flights: { title: t('Flights'), rows: rowsOf('flights') },
    trips: { title: t('Trips'), rows: rowsOf('trips') },
    prices: { title: t('Prices'), rows: rowsOf('prices') },
    phone: { title: IPAD ? t('On your iPad') : IOS ? t('On your iPhone') : t('On your phone'), rows: rowsOf('phone') },
    ai: { title: t('AI and fun'), rows: rowsOf('ai', 'play') },
  };
  const g = group ? groups[group] : undefined;
  if (g) {
    const tint = isDark ? '#FF8B5E' : '#D9480F';
    return (
      <>
        <PushedHead />
        <SimplePage page="features" pushed noWatch question={g.title} hero={<LaptopPhoto {...FACES[group as string]} />}>
          {({ w }) => {
            const cols = w >= 600 ? 2 : 1;
            const lines = Array.from({ length: Math.ceil(g.rows.length / cols) }, (_, i) => g.rows.slice(i * cols, i * cols + cols));
            return (
              <View style={{ gap: 10 }}>
                {lines.map((line) => (
                  <View key={line[0].title} style={{ flexDirection: 'row', gap: 10 }}>
                    {line.map((r) => (
                      <PressableBounce key={r.title} scaleTo={0.98} wrapStyle={{ flex: 1 }} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 22, padding: 15, backgroundColor: isDark ? '#1F1B18' : '#FFFFFF' }} onPress={run(r)} accessibilityRole="button">
                        <View style={{ width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: isDark ? '#3A2318' : '#FFE8DC' }}>
                          <Ionicons name={r.ion.replace(/-outline$/, '') as never} size={24} color={tint} />
                        </View>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text style={{ fontSize: 18, lineHeight: 23, fontWeight: '800', color: colors.inkPrimary }} maxFontSizeMultiplier={1.4}>{r.title}</Text>
                          <Text style={{ fontSize: 15.5, lineHeight: 21, fontWeight: '500', color: colors.inkSecondary }} maxFontSizeMultiplier={1.4}>{r.sub}</Text>
                        </View>
                      </PressableBounce>
                    ))}
                    {line.length < cols ? <View style={{ flex: 1 }} /> : null}
                  </View>
                ))}
              </View>
            );
          }}
        </SimplePage>
      </>
    );
  }
  const open = (k: string) => router.push({ pathname: '/features', params: { group: k } } as never);
  const clever = <Choice big title={groups.clever.title} sub={t('Things you may not expect from a hotel app')} {...FACES.clever} onPress={() => open('clever')} />;
  const card = (k: string, sub: string, face: { photo: React.ComponentProps<typeof Choice>['photo']; tiny?: React.ComponentProps<typeof Choice>['tiny'] }, big?: boolean) => (
    <Choice key={k} big={big} title={groups[k].title} sub={sub} {...face} onPress={() => open(k)} />
  );
  return (
    <>
      <PushedHead />
      <SimplePage page="features" pushed noWatch question={t('What StayOdds can do')} hero={clever}>
        {({ w, room, lap }) => {
          const rest = [
            card('hotels', t('Scores, maps and awards'), FACES.hotels),
            card('flights', t('Live times and your passport'), FACES.flights),
            card('trips', t('Plan, share and pack'), FACES.trips),
            card('prices', t('The cheapest weeks to go'), FACES.prices),
            card('phone', IPAD ? t('Widgets') : t('Widgets, watch and voice'), FACES.phone),
            card('ai', t('Ask, watch and play'), FACES.ai),
          ];
          const row = (a: number, b: number) => <View key={a} style={{ flex: 1, flexDirection: 'row', gap: GAP }}>{rest.slice(a, b)}</View>;
          if (lap) return <View style={{ height: Math.max(300, room), gap: GAP }}>{row(0, 3)}{row(3, 6)}</View>;
          if (w >= 600 && w > room * 1.1) {
            return (
              // the big one across the top: down the side it was a tall slice of its photo
              <View style={{ height: Math.max(400, room), gap: GAP }}>
                <View style={{ flex: 1.1 }}>{clever}</View>{row(0, 3)}{row(3, 6)}
              </View>
            );
          }
          return <View style={{ height: Math.max(620, room), gap: GAP }}><View style={{ flex: 1 }}>{clever}</View>{row(0, 2)}{row(2, 4)}{row(4, 6)}</View>;
        }}
      </SimplePage>
    </>
  );
}

type Tab = 'hotels' | 'trips' | 'flights' | 'phone' | 'ai';
const TABS: PageTab<Tab>[] = [
  { k: 'hotels', n: 'Hotels' },
  { k: 'trips', n: 'Trips' },
  { k: 'flights', n: 'Flights' },
  { k: 'phone', n: IPAD ? 'On your iPad' : IOS ? 'On your iPhone' : 'On your phone' },
  { k: 'ai', n: 'AI' },
];
const IN_TAB: Record<Tab, string[]> = { hotels: ['hotels', 'prices'], trips: ['trips'], flights: ['flights'], phone: ['phone'], ai: ['ai', 'play'] };
/** a link's own word for a group: "prices" and "clever" have no tab of their own */
const tabFor = (g?: string): Tab => (g && g in IN_TAB ? (g as Tab) : 'hotels');

/** One feature. One that needs a word on where to find it opens to say so. */
function Feature({ r }: { r: Row }) {
  const { colors } = useThemeColors();
  const teal = useTeal();
  const icon = r.ion as never;
  if (!r.how) return <LineRow icon={icon} title={r.title} sub={r.sub} onPress={run(r)} />;
  return (
    <FoldRow icon={icon} title={r.title} sub={r.sub}>
      <View style={{ paddingLeft: 63, paddingRight: 16, paddingBottom: r.go ? 4 : 14 }}>
        <Text style={{ fontSize: 15.5, lineHeight: 22, color: colors.inkPrimary }}>{r.how}</Text>
        {r.go ? (
          <PressableBounce scaleTo={0.95} wrapStyle={{ alignSelf: 'flex-start' }} onPress={() => { lightImpact(); r.go?.(); }} accessibilityRole="button" accessibilityLabel={`${t('Open')} ${r.title}`} style={{ minHeight: 44, paddingRight: 20, justifyContent: 'center' }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: teal }}>{t('Open')}</Text>
          </PressableBounce>
        ) : null}
      </View>
    </FoldRow>
  );
}

function FeaturesScreen() {
  const { group } = useLocalSearchParams<{ group?: string }>();
  const { colors, isDark } = useThemeColors();
  const { isSplitScreen, horizontalPadding } = useAdaptiveLayout();
  const [room, onRoom] = useRoom();
  const inner = Math.min(room, 1100) - horizontalPadding * 2;
  const cols = inner >= 680 ? 2 : 1;
  const lap = useLaptop();
  const [tab, setTab] = useState<Tab>(() => tabFor(group));
  const [query, setQuery] = useState('');
  // a second link while the page is already open
  const [seen, setSeen] = useState(group);
  if (group !== seen) {
    setSeen(group);
    if (group) setTab(tabFor(group));
  }
  const navigation = useNavigation();
  const all = sections(isSplitScreen, () => openMapFrom(navigation, {}, '/features'));
  const q = query.trim().toLowerCase();
  const found = q ? all.flatMap((s) => s.rows).filter((r) => `${r.title} ${r.sub} ${r.how ?? ''}`.toLowerCase().includes(q)) : [];
  const shown = IN_TAB[tab].map((id) => all.find((s) => s.id === id)).filter((s) => !!s);
  const italy = region('italy');

  // a picture first, where there is one to show
  const picture =
    tab === 'hotels' ? (
      <PressableBounce scaleTo={0.98} onPress={() => { lightImpact(); router.push('/compare' as never); }} accessibilityRole="button" accessibilityLabel={t('See two hotels on one map')} style={{ borderRadius: 22, overflow: 'hidden', backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', flexDirection: cols > 1 ? 'row' : 'column', alignItems: cols > 1 ? 'center' : 'stretch' }}>
        <Image source={require('../assets/images/feature-compare-map.webp')} style={[{ aspectRatio: IOS ? 2480 / 1266 : 1744 / 1030 }, cols > 1 ? { width: '50%' } : null]} contentFit="cover" />
        <View style={{ flexShrink: 1, padding: 16, gap: 3 }}>
          <Text style={{ fontSize: 20, lineHeight: 25, fontWeight: '800', color: colors.inkPrimary }}>{t('See two hotels on one map')}</Text>
          <Text style={{ fontSize: 15.5, lineHeight: 21, color: colors.inkSecondary }}>{t('How far apart they are, and which is closer to the airport, the beach and town')}</Text>
        </View>
      </PressableBounce>
    ) : tab === 'trips' ? (
      <PressableBounce scaleTo={0.98} onPress={() => { lightImpact(); router.push('/settings-more?p=demo' as never); }} accessibilityRole="button" style={{ minHeight: 176, borderRadius: 22, overflow: 'hidden', backgroundColor: '#2A2622', justifyContent: 'flex-end', padding: 16, gap: 2 }}>
        <Image source={italy.photo} placeholder={italy.tiny} style={StyleSheet.absoluteFill} contentFit="cover" />
        <SmoothShade stops={[[0, 0], [0.35, 0], [1, 1]]} />
        <Text style={{ fontSize: 22, lineHeight: 27, fontWeight: '800', color: '#FFFFFF' }}>{t('Try it with a sample trip')}</Text>
        <Text style={{ fontSize: 15.5, lineHeight: 21, fontWeight: '600', color: '#FFFFFF' }}>{t('See the newest features with a sample trip, without changing your own.')}</Text>
      </PressableBounce>
    ) : null;

  return (
    <>
    <ScrollView
      onLayout={onRoom}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      style={[{ flex: 1, backgroundColor: colors.sand }, lap.body]}
      contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingTop: 8, paddingBottom: 44, gap: 16, width: '100%', maxWidth: 1100, alignSelf: 'center' }}
    >
      <FullFrame />
      <FullTop page="features" title="Everything" tabs={TABS} value={tab} onChange={(k) => { setTab(k); setQuery(''); }} edge={horizontalPadding} style={{ paddingBottom: 0 }} />
      <SearchField value={query} onChange={setQuery} placeholder={t('What do you want to do?')} />
      {q ? (
        found.length ? <GroupColumns cols={cols}>{found.map((r) => <Feature key={r.title} r={r} />)}</GroupColumns> : <Text style={{ textAlign: 'center', padding: 24, fontSize: 16, color: colors.inkSecondary }}>{t('Nothing matches that search.')}</Text>
      ) : (
        <>
          {lap.on && tab === 'trips' ? null : picture}
          {shown.map((s) => (
            <View key={s.id} style={{ gap: 10 }}>
              {shown.length > 1 ? <Heading title={s.title} /> : null}
              <GroupColumns cols={cols}>{s.rows.map((r) => <Feature key={r.title} r={r} />)}</GroupColumns>
            </View>
          ))}
        </>
      )}
    </ScrollView>
    <LaptopTop lap={lap}>
      {tab === 'trips' ? <LaptopPhoto key={tab} title={t('Try it with a sample trip')} sub={t('See the newest features with a sample trip, without changing your own.')} {...FACES.trips} onPress={() => router.push('/settings-more?p=demo' as never)} />
        : <LaptopPhoto key={tab} title={t(TABS.find((x) => x.k === tab)?.n ?? 'Everything')} {...FACES[tab]} />}
    </LaptopTop>
    </>
  );
}

export default withSimple('features', FeaturesScreen, SimpleFeatures, undefined, true);
