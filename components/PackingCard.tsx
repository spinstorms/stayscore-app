import { inTime, upper } from '../lib/countdown';
import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { PressableBounce } from './Motion';
import { affiliateUrl } from '../lib/affiliate';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import {
  buildPackingList,
  hideDemoPacking,
  loadTicks,
  packingTrip,
  saveTicks,
  showTemp,
  stopWeather,
  summarise,
  type PackTrip,
  type WxSummary,
} from '../lib/packing';
import { SHOWCASE_TRIP_ID, useStayOdds, type TripCollection } from '../lib/store';
import { formatShortDateIso } from '../lib/tripExport';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { Image } from './SafeImage';

const ACCENT = '#E8501A';
const FIRST_ROWS = 6;

/**
 * Home: "Pack for Bangkok" when a trip starts within a week (or the example trip, so it can be tried). The first
 * hotel's photo and logo, the weather for the dates (free Open-Meteo forecast, or last year's weather when the stay
 * is too far off), and a tick list built from simple rules in lib/packing.ts. Ticks are kept on the phone per trip.
 */
export function PackingCard({
  trips,
  hotels,
  dark = false,
  side,
  fallback,
  gap = 16,
  wide = false,
  onlyTrip,
}: {
  /** this trip's list, however far off it is (Trips, Tools) */
  onlyTrip?: string;
  /** big screens (iPad): the full width like the sections around it, not a 720 pt column */
  wide?: boolean;
  trips: TripCollection[];
  hotels: Hotel[];
  dark?: boolean;
  /**
   * Open Duo / book foldables: the card keeps to one pane (Oliver 11 Dec: "I don't want it to take both sides") and
   * this sits in the other pane, `gap` apart so nothing straddles the hinge.
   */
  side?: React.ReactNode;
  /** shown instead when there's no packing list (e.g. the side cards in their usual full-width row) */
  fallback?: React.ReactNode;
  gap?: number;
}) {
  const [trip, setTrip] = useState<PackTrip | null>(null);
  const [wx, setWx] = useState<WxSummary | null | undefined>(undefined);
  const [ticks, setTicks] = useState<string[]>([]);
  const [all, setAll] = useState(Boolean(onlyTrip));
  const [hidden, setHidden] = useState(false);
  const [cardW, setCardW] = useState(0);
  const [paneW, setPaneW] = useState(0);
  const { deals } = useStayOdds();
  const dealById = useMemo(() => new Map((deals || []).filter((d) => d?.id && d.url).map((d) => [d.id, d])), [deals]);

  const tripKey = trips.map((tr) => `${tr.id}:${tr.hotelIds.join(',')}`).join('|');
  useEffect(() => {
    let on = true;
    (async () => {
      const p = await packingTrip(trips, hotels, onlyTrip === SHOWCASE_TRIP_ID, onlyTrip);
      if (!on) return;
      setTrip(p);
      if (!p) return;
      setTicks(await loadTicks(p.trip.id));
      // the first four stops at most: enough for a fair picture, and each answer is kept for hours
      const stops = p.stops.slice(0, 4);
      const wxs = await Promise.all(stops.map((s) => stopWeather(s.hotel.lat, s.hotel.lng, s.checkIn, s.checkOut)));
      if (on) setWx(summarise(wxs[0], wxs));
    })().catch(() => undefined);
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripKey, hotels.length]);

  const items = useMemo(() => (trip ? buildPackingList(trip, wx ?? null) : []), [trip, wx]);
  if (!trip || hidden || !items.length) return fallback ? <>{fallback}</> : null;

  const first = trip.stops[0];
  const more = new Set(trip.stops.map((s) => s.city)).size - 1;
  const photo = resolveHotelPhotoSource(first.hotel.id, first.hotel.thumbnail);
  const done = items.filter((i) => ticks.includes(i.id)).length;
  // a grid in a Duo pane (two columns) or an iPad-wide card (three): every item, grouped; phones keep the list
  const cols = cardW >= 1000 ? 4 : cardW >= 600 ? 3 : side && cardW >= 300 ? 2 : 1;
  const grid = cols > 1;
  // wide screens used to show every item at once, a wall of 16 tiles on Home (Oliver 14 Dec: Home too busy): now the
  // weather and progress, and the list one tap away
  const shown = all ? items : grid ? [] : items.slice(0, FIRST_ROWS);
  // the card's 1 pt borders and the body's 14 pt padding come off first, and a point of slack, or the last cell wraps
  // (QA 12 Dec, iPad: three-column cells laid out two to a row with an empty right third)
  const cellW = grid ? Math.floor((cardW - 2 - 28 - (cols - 1) * 8 - 1) / cols) : 0;
  const groups = grid ? groupItems(shown) : [];
  const when = trip.demo
    ? t('DEMO TRIP')
    : upper(inTime(trip.inDays));

  const ink = dark ? '#FFFFFF' : '#1B1A17';
  const sub = dark ? '#C9BFB3' : '#6B6257';
  const line = dark ? '#3A332D' : '#EFE3D6';

  const toggle = (id: string) => {
    lightImpact();
    const next = ticks.includes(id) ? ticks.filter((x) => x !== id) : [...ticks, id];
    setTicks(next);
    void saveTicks(trip.trip.id, next);
  };

  const card = (
    <View
      onLayout={(e) => setCardW(Math.round(e.nativeEvent.layout.width))}
      style={[s.card, side ? s.cardPane : wide ? { maxWidth: '100%' } : null, { backgroundColor: dark ? '#1E1C1A' : '#FFFFFF', borderColor: dark ? '#332C26' : '#EADCCD' }]}
    >
      <View style={[s.hero, grid && { height: 132 }]}>
        {photo ? <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" transition={150} /> : null}
        <View style={s.shadeTop} />
        <View style={s.shadeBottom} />
        <View style={s.kicker}>
          <Ionicons name="bag-handle" size={13} color="#FFB38F" />
          <Text style={s.kickerTxt}>
            {t('PACKING')} · {when}
          </Text>
        </View>
        <BrandPlate brand={first.hotel.brand} hotelId={first.hotel.id} height={24} maxWidth={110} style={s.logo} />
        <View>
          <Text style={s.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
            {t('Pack for {city}', { city: first.city })}
          </Text>
          <Text style={s.heroSub} numberOfLines={1}>
            {more > 0 ? (more === 1 ? t('and 1 more stop') : t('and {n} more stops', { n: more })) + ' · ' : `${first.hotel.name} · `}
            {formatShortDateIso(trip.start)} {t('to')} {formatShortDateIso(trip.end)}
          </Text>
        </View>
      </View>

      <View style={s.body}>
        {wx ? (
          <View style={[s.wxRow, { borderColor: line }]}>
            <View style={[s.wxIcon, { backgroundColor: dark ? '#2C2520' : '#FFF4EC' }]}>
              <Ionicons name={wx.icon} size={26} color={ACCENT} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[s.wxLine, { color: ink }]} numberOfLines={2}>
                {wx.line}
              </Text>
              <Text style={[s.wxSub, { color: sub }]} numberOfLines={2}>
                {t('Lows of {lo}', { lo: showTemp(wx.coldest) })}
                {wx.uvMax >= 3 ? ` · ${t('UV up to {n}', { n: Math.round(wx.uvMax) })}` : ''}
                {' · '}
                {wx.typical ? t('usual for your dates (10-year average)') : t('forecast for your dates')}
              </Text>
            </View>
          </View>
        ) : wx === undefined ? (
          <View style={[s.wxRow, { borderColor: line }]}>
            <View style={[s.wxIcon, { backgroundColor: dark ? '#2C2520' : '#FFF4EC' }]}>
              <Ionicons name="partly-sunny-outline" size={26} color={ACCENT} />
            </View>
            <Text style={[s.wxSub, { color: sub, flex: 1 }]}>{t('Checking the weather for your dates…')}</Text>
          </View>
        ) : null}

        <View style={s.progressRow}>
          <Text style={[s.progressTxt, { color: ink }]}>{t('{n} of {m} packed', { n: done, m: items.length })}</Text>
          {done === items.length ? <Ionicons name="checkmark-done-circle" size={20} color="#0F7A5C" /> : null}
        </View>
        <View style={[s.bar, { backgroundColor: line }]}>
          <View style={[s.barFill, { width: `${Math.round((done / items.length) * 100)}%` }]} />
        </View>

        {grid ? (
          groups.map((g) => (
            <View key={g.key} style={{ marginTop: 10 }}>
              <Text style={[s.groupTxt, { color: sub }]}>{t(g.label).toUpperCase()}</Text>
              <View style={s.gridWrap}>
                {g.items.map((it) => {
                  const on = ticks.includes(it.id);
                  const deal = it.deal ? dealById.get(it.deal) : undefined;
                  return (
                    <PressableBounce scaleTo={0.97}
                      key={it.id}
                      onPress={() => toggle(it.id)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={it.why ? `${it.label}, ${it.why}` : it.label}
                      style={[s.cell, { width: cellW, backgroundColor: on ? (dark ? '#1F2A24' : '#EEF6F1') : dark ? '#26221F' : '#FBF6F0', borderColor: on ? (dark ? '#2F4A3D' : '#CFE5D8') : line }]}
                    >
                      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? '#0F7A5C' : dark ? '#7C7067' : '#C9B8A6'} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        {/* narrow tiles (Duo tent, small phones): the label wraps to three lines instead of cutting off
                            mid-word ("Data: get an eSIM before yo…", QA 12 Dec 2026) */}
                        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 5 }}>
                          <Ionicons name={`${it.icon}-outline` as keyof typeof Ionicons.glyphMap} size={14} color={on ? sub : ACCENT} style={{ marginTop: 3 }} />
                          <Text style={[s.cellTxt, { color: on ? sub : ink }, on && s.itemDone]} numberOfLines={3}>
                            {it.label}
                          </Text>
                        </View>
                        {it.why ? (
                          <Text style={[s.cellWhy, { color: sub }]} numberOfLines={2}>
                            {it.why}
                          </Text>
                        ) : null}
                        {deal ? (
                          <Pressable
                            onPress={() => {
                              lightImpact();
                              void Linking.openURL(affiliateUrl(deal.url)).catch(() => undefined);
                            }}
                            accessibilityRole="link"
                            accessibilityLabel={`${t('Get one')}: ${deal.title}`}
                            hitSlop={6}
                            style={s.getOne}
                          >
                            <Text style={[s.getOneTxt, { fontSize: 12.5 }]}>
                              {t('Get one')}
                              {it.deal === 'sheet-1' ? ` · ${t('code {c}', { c: deal.promoCode || 'TRIPREADY' })}` : ''}
                            </Text>
                            <Ionicons name="open-outline" size={12} color={ACCENT} />
                          </Pressable>
                        ) : null}
                      </View>
                    </PressableBounce>
                  );
                })}
              </View>
            </View>
          ))
        ) : (
          <>
          {shown.map((it) => {
            const on = ticks.includes(it.id);
            return (
              <Pressable
                key={it.id}
                onPress={() => toggle(it.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={it.why ? `${it.label}, ${it.why}` : it.label}
                style={[s.item, { borderColor: line }]}
              >
                <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={on ? '#0F7A5C' : dark ? '#7C7067' : '#C9B8A6'} />
                <Ionicons name={`${it.icon}-outline` as keyof typeof Ionicons.glyphMap} size={19} color={on ? sub : ACCENT} style={{ width: 22 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[s.itemTxt, { color: on ? sub : ink }, on && s.itemDone]} numberOfLines={3}>
                    {it.label}
                  </Text>
                  {it.why ? (
                    <Text style={[s.why, { color: sub }]} numberOfLines={2}>
                      {it.why}
                    </Text>
                  ) : null}
                  {it.deal && dealById.get(it.deal) ? (
                    <Pressable
                      onPress={() => {
                        lightImpact();
                        void Linking.openURL(affiliateUrl(dealById.get(it.deal!)!.url)).catch(() => undefined);
                      }}
                      accessibilityRole="link"
                      accessibilityLabel={`${t('Get one')}: ${dealById.get(it.deal)!.title}`}
                      hitSlop={8}
                      style={s.getOne}
                    >
                      <Text style={s.getOneTxt}>
                        {t('Get one')}
                        {it.deal === 'sheet-1' ? ` · ${t('code {c}', { c: dealById.get(it.deal)!.promoCode || 'TRIPREADY' })}` : ''}
                      </Text>
                      <Ionicons name="open-outline" size={13} color={ACCENT} />
                    </Pressable>
                  ) : null}
                </View>
              </Pressable>
            );
          })}
          </>
        )}

        <View style={s.footer}>
          {grid || items.length > FIRST_ROWS ? (
            <Pressable
              onPress={() => {
                lightImpact();
                setAll((v) => !v);
              }}
              accessibilityRole="button"
              hitSlop={8}
              style={s.more}
            >
              <Text style={s.moreTxt}>{all ? t('Show less') : t('Show all {n}', { n: items.length })}</Text>
              <Ionicons name={all ? 'chevron-up' : 'chevron-down'} size={16} color={ACCENT} />
            </Pressable>
          ) : (
            <View />
          )}
          {trip.demo && !onlyTrip ? (
            <Pressable
              onPress={() => {
                lightImpact();
                setHidden(true);
                void hideDemoPacking();
              }}
              accessibilityRole="button"
              hitSlop={8}
            >
              <Text style={[s.hideTxt, { color: sub }]}>{t('Hide the demo')}</Text>
            </Pressable>
          ) : null}
        </View>
        {items.some((it) => it.deal && dealById.has(it.deal)) ? (
          <Text style={[s.partner, { color: sub }]}>{t('Some links are partner links that help fund StayOdds.')}</Text>
        ) : null}
      </View>
    </View>
  );
  if (!side) return card;
  // explicit half widths from the row's own width: with flex alone, the side's cards (width '100%', max 720) were
  // measured against the whole row and squeezed the packing list to ~90 pt (Oliver's Duo, 12 Dec)
  const half = paneW > 0 ? Math.floor((paneW - (gap ?? 16)) / 2) : undefined;
  return (
    <View style={[s.paneRow, { gap }]} onLayout={(e) => setPaneW(Math.round(e.nativeEvent.layout.width))}>
      {/* two equal halves whatever is inside (flexBasis 0): Rate Scout's width once squeezed the packing list to ~90 pt,
          breaking every word, and ran the right half under the Duo's rail (Oliver's Duo, 12 Dec) */}
      <View style={half ? { width: half } : { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 }}>{card}</View>
      <View style={half ? { width: half } : { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 }}>{side}</View>
    </View>
  );
}

/** Packing groups for the grid (by item id, see lib/packing.ts buildPackingList). */
const GROUPS: { key: string; label: string; re: RegExp }[] = [
  { key: 'docs', label: 'Documents and money', re: /^(passport|cards|money_card)$/ },
  { key: 'tech', label: 'Tech and power', re: /^(esim|chargers|adapter_.*)$/ },
  { key: 'flight', label: 'For the flight', re: /^(flight|sleep)$/ },
  { key: 'clothes', label: 'Clothes and weather', re: /^(clothes_.*|evening_layer|snow_boots|rain.*|swim|sandals|hat)$/ },
  { key: 'health', label: 'Health and sun', re: /^(meds|bugs|suncream)$/ },
];

function groupItems<T extends { id: string }>(items: T[]): { key: string; label: string; items: T[] }[] {
  const out = GROUPS.map((g) => ({ key: g.key, label: g.label, items: items.filter((it) => g.re.test(it.id)) }));
  const rest = items.filter((it) => !GROUPS.some((g) => g.re.test(it.id)));
  if (rest.length) out.push({ key: 'other', label: 'Other', items: rest });
  return out.filter((g) => g.items.length);
}

const s = StyleSheet.create({
  card: { borderRadius: 22, overflow: 'hidden', borderWidth: 1, marginTop: 4, marginBottom: 16, maxWidth: 720, width: '100%', alignSelf: 'center' },
  hero: { height: 156, justifyContent: 'flex-end', padding: 14, backgroundColor: '#3E6B5A' },
  shadeTop: { position: 'absolute', top: 0, left: 0, right: 0, height: '45%', backgroundColor: 'rgba(0,0,0,0.18)' },
  shadeBottom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '62%', backgroundColor: 'rgba(11,10,9,0.45)' },
  kicker: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 },
  kickerTxt: { color: '#fff', fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
  logo: { position: 'absolute', top: 10, right: 12 },
  title: { color: '#fff', fontSize: 26, fontWeight: '900' },
  heroSub: { color: '#F4EDE3', fontSize: 14, fontWeight: '700', marginTop: 2 },
  body: { padding: 14, paddingTop: 12 },
  wxRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 12, marginBottom: 10, borderBottomWidth: 1 },
  wxIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  wxLine: { fontSize: 19, fontWeight: '900' },
  wxSub: { fontSize: 13.5, fontWeight: '600', marginTop: 2 },
  progressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  progressTxt: { fontSize: 15, fontWeight: '800' },
  bar: { height: 6, borderRadius: 3, overflow: 'hidden', marginBottom: 4 },
  barFill: { height: 6, borderRadius: 3, backgroundColor: '#0F7A5C' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  itemTxt: { fontSize: 16, fontWeight: '700' },
  itemDone: { textDecorationLine: 'line-through' },
  why: { fontSize: 13, fontWeight: '600', marginTop: 1 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  moreTxt: { color: ACCENT, fontSize: 15, fontWeight: '800' },
  hideTxt: { fontSize: 14, fontWeight: '600' },
  getOne: { flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: 'flex-start', marginTop: 3 },
  getOneTxt: { color: ACCENT, fontSize: 13.5, fontWeight: '800' },
  cardPane: { maxWidth: '100%', marginTop: 14, marginBottom: 4 },
  paneRow: { flexDirection: 'row', alignItems: 'stretch', marginBottom: 12 },
  groupTxt: { fontSize: 11.5, fontWeight: '900', letterSpacing: 0.8, marginBottom: 6 },
  gridWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingHorizontal: 9, paddingVertical: 8, borderRadius: 14, borderWidth: 1 },
  cellTxt: { fontSize: 14.5, fontWeight: '800', flex: 1, minWidth: 0 },
  cellWhy: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  partner: { fontSize: 12, fontWeight: '500', marginTop: 10, opacity: 0.85 },
});
