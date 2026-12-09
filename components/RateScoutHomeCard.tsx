/**
 * Home: Rate Scout for one hotel, without a tap. Picks the first hotel in the person's own trip, else the last hotel
 * they opened, else a top-scoring hotel we can price, then checks the next few weeks with BOTH price sources (standard
 * live rate + WhataHotel! VIP perks rate) and shows the cheapest stay, with "Book with VIP perks" first when there is one.
 * Gentle on the rate services: 4 stays, once a day per hotel (kept on the phone), only while Home is showing.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { openExternalUrl } from '../lib/api';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { cleanPerks, perksIdFor } from '../lib/perksRates';
import { rateScout, scoutWindows, type ScoutWindow } from '../lib/onDeviceAI';
import { dkTone } from '../lib/appearance';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors } from '../lib/theme';
import { SHOWCASE_TRIP_ID, type TripCollection } from '../lib/store';
import { Text } from '../lib/TText';
import { TRIP_CURRENCIES, type TripCurrencyCode } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { Image as ExpoImage } from './SafeImage';

const ACCENT = '#E8501A';
const KEY = 'stayodds_scout_home_v1';

function deviceCurrency(): TripCurrencyCode {
  try {
    const region = ((Intl.NumberFormat().resolvedOptions().locale || 'en-GB').split('-')[1] || '').toUpperCase();
    const map: Record<string, TripCurrencyCode> = { GB: 'GBP', US: 'USD', AU: 'AUD', CA: 'CAD', CH: 'CHF', JP: 'JPY', SG: 'SGD', AE: 'AED', DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', PT: 'EUR', NL: 'EUR', IE: 'EUR', AT: 'EUR', BE: 'EUR', GR: 'EUR', FI: 'EUR' };
    return map[region] || 'GBP';
  } catch {
    return 'GBP';
  }
}
const sym = (c: string) => TRIP_CURRENCIES.find((x) => x.code === c)?.symbol || `${c} `;
const money = (n: number, c: string) => `${sym(c)}${Math.round(n).toLocaleString('en-GB')}`;
const fmtDate = (s: string) => {
  try {
    return new Date(`${s}T12:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  } catch {
    return s;
  }
};
const priceable = (h?: Hotel) => Boolean(h && (h.nuiteeHotelId || perksIdFor(h.id)));

type Pick = { h: Hotel; why: string };

export function RateScoutHomeCard({
  hotels,
  trips,
  recentIds,
  active,
  onOpenHotel,
}: {
  hotels: Hotel[];
  trips: TripCollection[];
  recentIds: string[];
  /** only scouts while Home is on screen */
  active: boolean;
  onOpenHotel: (h: Hotel) => void;
}) {
  const pick = useMemo<Pick | null>(() => {
    if (!hotels.length) return null;
    const byId = new Map(hotels.map((h) => [h.id, h]));
    for (const tr of trips) {
      if (tr.id === SHOWCASE_TRIP_ID || (tr as any).isExample) continue;
      const h = tr.hotelIds.map((id) => byId.get(id)).find(priceable);
      if (h) return { h, why: t('Your trip') };
    }
    const recent = recentIds.map((id) => byId.get(id)).find(priceable);
    if (recent) return { h: recent, why: t('You looked at this') };
    // a top-scoring hotel that has VIP perks, changing each day
    const top = hotels
      .filter((h) => perksIdFor(h.id) && h.nuiteeHotelId && h.thumbnail)
      .map((h) => ({ h, o: computeStayOdds(h).greatStayOdds ?? 0 }))
      .sort((a, b) => b.o - a.o)
      .slice(0, 20);
    if (!top.length) return null;
    const day = Math.floor(Date.now() / 86400000);
    return { h: top[day % top.length].h, why: t('Top pick') };
  }, [hotels, trips, recentIds]);

  const { isDark } = useThemeColors();
  const dk = isDark
    ? {
        card: { backgroundColor: dkTone('#221E1B'), borderColor: dkTone('#383029') },
        ink: { color: '#F5EDE6' },
        muted: { color: '#B5A89C' },
        perks: { backgroundColor: 'rgba(232,80,26,0.16)' },
        chip: { borderColor: dkTone('#3E322A') },
      }
    : null;
  const [res, setRes] = useState<{ state: 'idle' | 'loading' | 'ok' | 'none'; results?: ScoutWindow[] }>({ state: 'idle' });

  useEffect(() => {
    if (!pick || !active) return;
    let alive = true;
    const day = new Date().toISOString().slice(0, 10);
    const cur = deviceCurrency();
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        const saved = raw ? JSON.parse(raw) : null;
        if (saved && saved.id === pick.h.id && saved.day === day && saved.cur === cur) {
          if (alive) setRes(saved.results?.length ? { state: 'ok', results: saved.results } : { state: 'none' });
          return;
        }
      } catch {}
      if (alive) setRes({ state: 'loading' });
      const start = new Date(Date.now() + 21 * 86400000);
      const r = await rateScout(pick.h, scoutWindows(start, 4, 4), cur, 2).catch(() => ({ results: [] as ScoutWindow[] }));
      if (!alive) return;
      setRes(r.results.length ? { state: 'ok', results: r.results } : { state: 'none' });
      AsyncStorage.setItem(KEY, JSON.stringify({ id: pick.h.id, day, cur, results: r.results })).catch(() => undefined);
    })();
    return () => {
      alive = false;
    };
  }, [pick, active]);

  // nothing to promote when no prices came back: keep Home tidy
  if (!pick || res.state === 'none' || res.state === 'idle') return null;
  const h = pick.h;
  const odds = computeStayOdds(h).greatStayOdds;
  const best = res.results?.[0];
  const pk = best?.perks;
  const diff = pk?.total != null && best?.std != null ? pk.total - best.std : null;
  const what = pk ? cleanPerks(pk.rate.perks) : '';
  const photo = resolveHotelPhotoSource(h.id, h.thumbnail);

  return (
    <View style={[s.card, dk?.card]}>
      <Pressable onPress={() => onOpenHotel(h)} accessibilityRole="button" accessibilityLabel={`${t('Rate Scout')}: ${h.name}`}>
        <View style={s.hero}>
          {photo ? <ExpoImage source={photo as any} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <View style={s.shade} />
          <View style={s.kicker}>
            <Ionicons name="pricetags-outline" size={12} color="#fff" />
            <Text style={s.kickerTxt}>
              {t('Rate Scout')} · {pick.why}
            </Text>
          </View>
          <BrandPlate brand={h.brand} hotelId={h.id} height={16} maxWidth={90} style={s.logo} />
          <Text style={s.name} numberOfLines={2}>
            {h.name}
            {odds != null ? <Text style={s.odds}>{`  ${odds}%`}</Text> : null}
          </Text>
        </View>
      </Pressable>
      <View style={s.body}>
        {res.state === 'loading' || !best ? (
          <View style={s.loading}>
            <ActivityIndicator color={ACCENT} />
            <Text style={[s.muted, dk?.muted]}>{t('Checking live prices and VIP perks for the next few weeks')}</Text>
          </View>
        ) : (
          <>
            <Text style={[s.muted, dk?.muted]}>{t('Cheapest 4 nights in the next few weeks')}</Text>
            <View style={s.row}>
              <Text style={[s.dates, dk?.ink]}>
                {fmtDate(best.checkIn)} – {fmtDate(best.checkOut)}
              </Text>
              <Text style={[s.price, isDark && { color: '#4ADE80' }]}>{money(best.total, best.currency)}</Text>
            </View>
            {pk ? (
              <View style={[s.perks, dk?.perks]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="ribbon-outline" size={15} color="#C2410C" />
                  <Text style={s.perksHead}>
                    {t('VIP perks rate')} · {pk.total != null ? money(pk.total, best.currency) : money(pk.rate.total, pk.rate.currency)}
                  </Text>
                </View>
                <Text style={[s.perksBody, dk?.muted]}>{what ? `${t('Includes')}: ${what}` : t('Perks for this hotel are listed on the WhataHotel! booking page.')}</Text>
                {diff != null ? (
                  <Text style={[s.perksBody, { color: diff <= 0 ? (isDark ? '#4ADE80' : '#0F7A5C') : isDark ? '#B5A89C' : '#6B6058', fontWeight: '600' }]}>
                    {diff < 0
                      ? t('{0} less than the standard rate, and the perks are included.', { 0: money(-diff, best.currency) })
                      : diff === 0
                        ? t('Same price as the standard rate, with the perks included.')
                        : t('{0} more than the standard rate for the perks.', { 0: money(diff, best.currency) })}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {res.results && res.results.length > 1 ? (
              <View style={s.chips}>
                {res.results.slice(1, 4).map((r) => (
                  <View key={r.checkIn} style={[s.chip, dk?.chip]}>
                    <Text style={[s.chipTxt, dk?.ink]}>
                      {fmtDate(r.checkIn)} · {money(r.total, r.currency)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            {pk ? (
              <Pressable
                onPress={() => {
                  lightImpact();
                  openExternalUrl(pk.rate.url);
                }}
                style={s.btn}
                accessibilityRole="link"
              >
                <Text style={s.btnTxt}>{t('Book with VIP perks')} ↗</Text>
              </Pressable>
            ) : null}
            <Pressable onPress={() => onOpenHotel(h)} style={pk ? s.link : s.btn} accessibilityRole="button">
              <Text style={pk ? [s.linkTxt, dk?.muted] : s.btnTxt}>{t('See all dates and prices')}</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#EADCCD', marginTop: 14 },
  hero: { height: 150, justifyContent: 'flex-end', padding: 14, backgroundColor: '#3E6B5A' },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.28)' },
  kicker: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 },
  kickerTxt: { color: '#fff', fontSize: 12, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase' },
  logo: { position: 'absolute', top: 10, right: 12 },
  name: { color: '#fff', fontSize: 20, fontWeight: '800' },
  odds: { color: '#FFB37A', fontSize: 18, fontWeight: '800' },
  body: { padding: 14, gap: 6 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  muted: { fontSize: 14, color: '#8A7D70', flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  dates: { fontSize: 19, fontWeight: '700', color: '#1B1A17' },
  price: { fontSize: 24, fontWeight: '800', color: '#0F7A5C' },
  perks: { borderWidth: 2, borderColor: ACCENT, backgroundColor: '#FFF4EC', borderRadius: 14, padding: 10, gap: 3, marginTop: 4 },
  perksHead: { fontSize: 16, fontWeight: '800', color: '#C2410C', flexShrink: 1 },
  perksBody: { fontSize: 14, lineHeight: 20, color: '#6B6058' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: { borderWidth: 1, borderColor: '#E6D6C5', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  chipTxt: { fontSize: 14, color: '#1B1A17' },
  btn: { backgroundColor: ACCENT, borderRadius: 14, paddingVertical: 12, alignItems: 'center', marginTop: 8 },
  btnTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },
  link: { alignItems: 'center', paddingVertical: 8 },
  linkTxt: { color: '#8A7D70', fontSize: 15, fontWeight: '600' },
});
