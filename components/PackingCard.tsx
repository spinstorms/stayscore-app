import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { affiliateUrl } from '../lib/affiliate';
import { inTime } from '../lib/countdown';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { otherPhoto } from '../lib/otherPhotos';
import {
  buildPackingList,
  loadTicks,
  packingTrip,
  saveTicks,
  showTemp,
  stopWeather,
  summarise,
  type PackTrip,
  type WxSummary,
} from '../lib/packing';
import { facePhoto } from '../lib/photoSharp';
import { SHOWCASE_TRIP_ID, useStayOdds, type TripCollection } from '../lib/store';
import { Ionicons } from '../lib/SystemIcon';
import { formatShortDateIso } from '../lib/tripExport';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { HomePhotoCard } from './HomePhotoCard';
import { PressableBounce } from './Motion';
import { Image } from './SafeImage';
import { SmoothShade } from './SmoothShade';
import { PackingSheet } from './trips/PackingSheet';

const ACCENT = '#E8501A';

/** The trip to pack for, the weather for its dates (free Open-Meteo forecast, or last years' weather when the stay is too
 *  far off), the list from the simple rules in lib/packing.ts, and what is ticked. Ticks are kept on the phone per trip. */
function usePacking(trips: TripCollection[], hotels: Hotel[], onlyTrip?: string) {
  const [trip, setTrip] = useState<PackTrip | null>(null);
  const [wx, setWx] = useState<WxSummary | null | undefined>(undefined);
  const [ticks, setTicks] = useState<string[]>([]);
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
  const done = items.filter((i) => ticks.includes(i.id)).length;
  return { trip, wx, ticks, setTicks, items, done };
}

/** Home: "Pack for Bangkok" when a trip starts within a week: a photo, how many things are left and the weather. The list is one tap away. */
export function PackingCard({ trips, hotels, grow }: { trips: TripCollection[]; hotels: Hotel[]; /** as tall as the room beside it */ grow?: boolean }) {
  const { trip, wx, items, done, setTicks } = usePacking(trips, hotels);
  const [open, setOpen] = useState(false);
  const first = trip?.stops[0];
  const hotel = first?.hotel;
  const photo = useMemo(() => (hotel ? otherPhoto(hotel, 1) : null), [hotel]);
  if (!trip || !first || !photo || !items.length) return null;
  const left = items.length - done;
  const title = t('Pack for {city}', { city: first.city });
  return (
    <>
      <HomePhotoCard
        hotel={first.hotel}
        photo={photo}
        icon="bag-handle"
        label={`${t('Packing')} · ${inTime(trip.inDays)}`}
        title={title}
        line={wx ? wx.line : `${formatShortDateIso(trip.start)} ${t('to')} ${formatShortDateIso(trip.end)}`}
        lineIcon={wx ? wx.icon : undefined}
        big={left ? String(left) : undefined}
        bigNote={left ? t('left to pack') : undefined}
        bigIcon={left ? undefined : 'checkmark-done-circle'}
        button={left ? t('Packing list') : t('All packed')}
        onPress={() => setOpen(true)}
        grow={grow}
        a11y={[title, wx?.line, left ? `${left} ${t('left to pack')}` : t('All packed')].filter(Boolean).join(', ')}
      />
      <PackingSheet
        visible={open}
        trip={trip.trip}
        hotels={hotels}
        onClose={() => {
          setOpen(false);
          void loadTicks(trip.trip.id).then(setTicks);
        }}
      />
    </>
  );
}

/** The whole list for one trip, however far off it is (components/trips/PackingSheet). */
export function PackingList({ trip: only, hotels, dark = false, fallback }: { trip: TripCollection; hotels: Hotel[]; dark?: boolean; /** shown when there is nothing to pack for yet */ fallback?: React.ReactNode }) {
  const list = useMemo(() => [only], [only]);
  const { trip, wx, ticks, setTicks, items, done } = usePacking(list, hotels, only.id);
  const [cardW, setCardW] = useState(0);
  const { deals } = useStayOdds();
  const dealById = useMemo(() => new Map((deals || []).filter((d) => d?.id && d.url).map((d) => [d.id, d])), [deals]);
  if (!trip || !items.length) return fallback ? <>{fallback}</> : null;

  const first = trip.stops[0];
  const more = new Set(trip.stops.map((s) => s.city)).size - 1;
  const photo = facePhoto(first.hotel);
  const left = items.length - done;
  const cols = cardW >= 1000 ? 4 : cardW >= 600 ? 3 : 1;
  const grid = cols > 1;
  // a point of slack, or the last cell of a row wraps (QA 12 Dec, iPad)
  const cellW = grid ? Math.floor((cardW - 28 - (cols - 1) * 8 - 1) / cols) : undefined;

  const ink = dark ? '#F5F2EC' : '#0F2B33';
  const sub = dark ? '#C4B9AD' : '#4A443C';
  const line = dark ? '#3A332D' : '#EFE3D6';
  const tap = dark ? '#FF8B5E' : '#C2410C';

  const toggle = (id: string) => {
    lightImpact();
    const next = ticks.includes(id) ? ticks.filter((x) => x !== id) : [...ticks, id];
    setTicks(next);
    void saveTicks(trip.trip.id, next);
  };

  return (
    <View style={{ gap: 14 }} onLayout={(e) => setCardW(Math.round(e.nativeEvent.layout.width))}>
      <View style={s.hero}>
        {photo.source ? <Image source={photo.source} placeholder={photo.placeholder} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
        <SmoothShade stops={[[0, 0.35], [0.3, 0], [0.32, 0], [1, 1]]} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <BrandPlate brand={first.hotel.brand} hotelId={first.hotel.id} height={22} maxWidth={120} />
          <View style={s.pill}><Text style={s.pillText} maxFontSizeMultiplier={1.3}>{trip.demo ? t('Demo trip') : inTime(trip.inDays)}</Text></View>
        </View>
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', columnGap: 14, rowGap: 6 }}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 170, gap: 3 }}>
              <Text style={s.title} maxFontSizeMultiplier={1.3}>{t('Pack for {city}', { city: first.city })}</Text>
              <Text style={s.heroSub} maxFontSizeMultiplier={1.3}>
                {more > 0 ? (more === 1 ? t('and 1 more stop') : t('and {n} more stops', { n: more })) + ' · ' : ''}
                {formatShortDateIso(trip.start)} {t('to')} {formatShortDateIso(trip.end)}
              </Text>
            </View>
            {left ? (
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={s.big} maxFontSizeMultiplier={1.2}>{left}</Text>
                <Text style={s.heroSub} maxFontSizeMultiplier={1.3}>{t('left to pack')}</Text>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="checkmark-done-circle" size={28} color="#FFFFFF" />
                <Text style={[s.heroSub, { fontSize: 18 }]} maxFontSizeMultiplier={1.3}>{t('All packed')}</Text>
              </View>
            )}
          </View>
          <View style={s.bar} accessible accessibilityLabel={t('{n} of {m} packed', { n: done, m: items.length })}>
            <View style={[s.barFill, { width: `${Math.round((done / items.length) * 100)}%` }]} />
          </View>
        </View>
      </View>

      {wx === null ? null : (
        <View style={[s.box, s.wxRow, { backgroundColor: dark ? '#26211D' : '#FFFFFF' }]}>
          <Ionicons name={wx ? wx.icon : 'partly-sunny-outline'} size={34} color={ink} />
          <View style={{ flex: 1 }}>
            {wx ? (
              <>
                <Text style={[s.wxLine, { color: ink }]}>{wx.line}</Text>
                <Text style={[s.wxSub, { color: sub }]}>
                  {t('Lows of {lo}', { lo: showTemp(wx.coldest) })}
                  {wx.uvMax >= 3 ? ` · ${t('UV up to {n}', { n: Math.round(wx.uvMax) })}` : ''}
                  {' · '}
                  {wx.typical ? t('usual for your dates (10-year average)') : t('forecast for your dates')}
                </Text>
              </>
            ) : <Text style={[s.wxSub, { color: sub }]}>{t('Checking the weather for your dates…')}</Text>}
          </View>
        </View>
      )}

      {groupItems(items).map((g) => (
        <View key={g.key} style={[s.box, { backgroundColor: dark ? '#26211D' : '#FFFFFF' }]}>
          <Text style={[s.groupTxt, { color: ink }]} accessibilityRole="header">{t(g.label)}</Text>
          <View key={cols} style={grid ? s.gridWrap : null}>
            {g.items.map((it, i) => {
              const on = ticks.includes(it.id);
              const deal = it.deal ? dealById.get(it.deal) : undefined;
              return (
                <PressableBounce
                  scaleTo={0.98}
                  key={it.id}
                  onPress={() => toggle(it.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={it.why ? `${it.label}, ${it.why}` : it.label}
                  style={[s.item, grid ? { width: cellW } : i ? { borderTopWidth: StyleSheet.hairlineWidth, borderColor: line } : null]}
                >
                  <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={on ? (dark ? '#4CC79E' : '#0F7A5C') : dark ? '#8A7F75' : '#B9A794'} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.itemTxt, { color: on ? sub : ink }, on && s.itemDone]}>{it.label}</Text>
                    {it.why ? <Text style={[s.why, { color: sub }]}>{it.why}</Text> : null}
                    {deal ? (
                      <Pressable
                        onPress={() => {
                          lightImpact();
                          void Linking.openURL(affiliateUrl(deal.url)).catch(() => undefined);
                        }}
                        accessibilityRole="link"
                        accessibilityLabel={`${t('Get one')}: ${deal.title}`}
                        hitSlop={8}
                        style={s.getOne}
                      >
                        <Text style={[s.getOneTxt, { color: tap }]}>
                          {t('Get one')}
                          {it.deal === 'sheet-1' ? ` · ${t('code {c}', { c: deal.promoCode || 'TRIPREADY' })}` : ''}
                        </Text>
                        <Ionicons name="open-outline" size={14} color={tap} />
                      </Pressable>
                    ) : null}
                  </View>
                  <Ionicons name={`${it.icon}-outline` as keyof typeof Ionicons.glyphMap} size={20} color={sub} />
                </PressableBounce>
              );
            })}
          </View>
        </View>
      ))}
      {items.some((it) => it.deal && dealById.has(it.deal)) ? (
        <Text style={[s.partner, { color: sub }]}>{t('Some links are partner links that help fund StayOdds.')}</Text>
      ) : null}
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
  hero: { minHeight: 220, borderRadius: 24, overflow: 'hidden', justifyContent: 'space-between', gap: 40, padding: 16, backgroundColor: '#1D1916' },
  pill: { backgroundColor: 'rgba(20,17,15,0.68)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  pillText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  title: { color: '#FFFFFF', fontSize: 27, lineHeight: 32, fontWeight: '900', letterSpacing: -0.5 },
  heroSub: { color: '#FFFFFF', fontSize: 15.5, lineHeight: 21, fontWeight: '700' },
  big: { color: '#FFFFFF', fontSize: 40, lineHeight: 45, fontWeight: '900', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  bar: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.35)' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: '#4CC79E' },
  box: { borderRadius: 24, paddingHorizontal: 14, paddingVertical: 12 },
  wxRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18 },
  wxLine: { fontSize: 19, lineHeight: 24, fontWeight: '900' },
  wxSub: { fontSize: 14.5, lineHeight: 19, fontWeight: '600', marginTop: 1 },
  groupTxt: { fontSize: 18, lineHeight: 23, fontWeight: '800', paddingHorizontal: 4, paddingBottom: 4 },
  gridWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: 48, paddingHorizontal: 4, paddingVertical: 10 },
  itemTxt: { fontSize: 16.5, lineHeight: 22, fontWeight: '700' },
  itemDone: { textDecorationLine: 'line-through' },
  why: { fontSize: 14, lineHeight: 19, fontWeight: '600', marginTop: 1 },
  getOne: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', marginTop: 5 },
  getOneTxt: { fontSize: 15, fontWeight: '800' },
  partner: { fontSize: 13, lineHeight: 18, fontWeight: '500', textAlign: 'center' },
});
