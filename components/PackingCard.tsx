import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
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
import { useStayOdds, type TripCollection } from '../lib/store';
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
export function PackingCard({ trips, hotels, dark = false }: { trips: TripCollection[]; hotels: Hotel[]; dark?: boolean }) {
  const [trip, setTrip] = useState<PackTrip | null>(null);
  const [wx, setWx] = useState<WxSummary | null | undefined>(undefined);
  const [ticks, setTicks] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const [hidden, setHidden] = useState(false);
  const { deals } = useStayOdds();
  const dealById = useMemo(() => new Map((deals || []).filter((d) => d?.id && d.url).map((d) => [d.id, d])), [deals]);

  const tripKey = trips.map((tr) => `${tr.id}:${tr.hotelIds.join(',')}`).join('|');
  useEffect(() => {
    let on = true;
    (async () => {
      const p = await packingTrip(trips, hotels);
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
  if (!trip || hidden || !items.length) return null;

  const first = trip.stops[0];
  const more = new Set(trip.stops.map((s) => s.city)).size - 1;
  const photo = resolveHotelPhotoSource(first.hotel.id, first.hotel.thumbnail);
  const done = items.filter((i) => ticks.includes(i.id)).length;
  const shown = all ? items : items.slice(0, FIRST_ROWS);
  const when = trip.demo
    ? t('DEMO TRIP')
    : trip.inDays === 0
      ? t('TODAY')
      : trip.inDays === 1
        ? t('TOMORROW')
        : t('IN {n} DAYS', { n: trip.inDays });

  const ink = dark ? '#FFFFFF' : '#1B1A17';
  const sub = dark ? '#C9BFB3' : '#6B6257';
  const line = dark ? '#3A332D' : '#EFE3D6';

  const toggle = (id: string) => {
    lightImpact();
    const next = ticks.includes(id) ? ticks.filter((x) => x !== id) : [...ticks, id];
    setTicks(next);
    void saveTicks(trip.trip.id, next);
  };

  return (
    <View style={[s.card, { backgroundColor: dark ? '#1E1C1A' : '#FFFFFF', borderColor: dark ? '#332C26' : '#EADCCD' }]}>
      <View style={s.hero}>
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
                {wx.typical ? t('last year on your dates') : t('forecast for your dates')}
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
                <Text style={[s.itemTxt, { color: on ? sub : ink }, on && s.itemDone]} numberOfLines={2}>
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

        <View style={s.footer}>
          {items.length > FIRST_ROWS ? (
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
          {trip.demo ? (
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
  partner: { fontSize: 12, fontWeight: '500', marginTop: 10, opacity: 0.85 },
});
