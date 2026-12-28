/**
 * Home: Rate Scout for one hotel, without a tap. Picks the first hotel in the person's own trip, else the last hotel
 * they opened, else a top-scoring hotel we can price, then checks the next few weeks with BOTH price sources (standard
 * live rate + WhataHotel! VIP perks rate) and shows the cheapest stay, with "Book with VIP perks" first when there is one.
 * Gentle on the rate services: 4 stays, once a day per hotel (kept on the phone), only while Home is showing.
 */
import { ScorePlate } from './GapChip';
import { shortDate } from '../lib/dates';
import { fmtNum } from '../lib/format';
import { facePhoto } from '../lib/photoSharp';
import { SmoothShade } from './SmoothShade';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { PressableBounce } from './Motion';
import { openExternalUrl } from '../lib/api';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { useUserCurrency } from '../lib/deviceCurrency';
import { cleanPerks, perksIdFor } from '../lib/perksRates';
import { rateScout, scoutWindows, type ScoutWindow } from '../lib/onDeviceAI';
import { dkTone } from '../lib/appearance';
import { computeStayOdds } from '../lib/scoring';
import { useThemeColors } from '../lib/theme';
import { SHOWCASE_TRIP_ID, type TripCollection } from '../lib/store';
import { Text } from '../lib/TText';
import { TRIP_CURRENCIES } from '../lib/tripExport';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { Image as ExpoImage } from './SafeImage';
import { Private } from './Private';
import { privateText, usePrivacyFold } from '../lib/privacyFold';

const ACCENT = '#E8501A';
const KEY = 'stayodds_scout_home_v1';

const sym = (c: string) => TRIP_CURRENCIES.find((x) => x.code === c)?.symbol || `${c} `;
const moneyRaw = (n: number, c: string) => `${sym(c)}${fmtNum(Math.round(n))}`;
const fmtDate = (s: string) => {
  try {
    return new Date(`${s}T12:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  } catch {
    return s;
  }
};
const priceable = (h?: Hotel) => Boolean(h && (h.nuiteeHotelId || perksIdFor(h.id)));

type Pick = { h: Hotel; why: string };

/** Which hotel to scout on Home, and its cheapest stays (both price sources), once a day. Shared by the card and Home's line. */
export function useHomeScout(hotels: Hotel[], trips: TripCollection[], recentIds: string[], active: boolean) {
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

  const [res, setRes] = useState<{ state: 'idle' | 'loading' | 'ok' | 'none'; results?: ScoutWindow[] }>({ state: 'idle' });

  // the trip's currency (the one picked in Trips), else the phone's region; a new pick asks again
  const cur = useUserCurrency();
  useEffect(() => {
    if (!pick || !active) return;
    let alive = true;
    const day = new Date().toISOString().slice(0, 10);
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
  }, [pick, active, cur]);

  return { pick, res };
}

export function RateScoutHomeCard({
  hotels,
  trips,
  recentIds,
  active,
  onOpenHotel,
  side,
}: {
  hotels: Hotel[];
  trips: TripCollection[];
  recentIds: string[];
  /** only scouts while Home is on screen */
  active: boolean;
  onOpenHotel: (h: Hotel) => void;
  /** iPad: a card shown beside Rate Scout (Oliver 9 Dec: alone it sat in the middle with empty sides); shown alone when there are no prices */
  side?: React.ReactNode;
}) {
  const { pick, res } = useHomeScout(hotels, trips, recentIds, active);
  const { isDark } = useThemeColors();
  // privacy fold: amounts masked while a foldable is partly closed
  const { hidden } = usePrivacyFold();
  const money = (n: number, c: string) => privateText(moneyRaw(n, c), hidden);
  const dk = isDark
    ? {
        card: { backgroundColor: dkTone('#221E1B'), borderColor: dkTone('#383029') },
        ink: { color: '#F5EDE6' },
        muted: { color: '#B5A89C' },
        perks: { backgroundColor: 'rgba(232,80,26,0.16)' },
        chip: { borderColor: dkTone('#3E322A') },
      }
    : null;
  // the card keeps its place once it has a hotel: it showed 'Checking prices' and then vanished when none came back,
  // so Home jumped (QA 12 Dec 2026). With no prices it offers the hotel's live prices instead.
  if (!pick) return side ? <View style={s.sideRow}>{side}</View> : null;
  const noPrices = res.state === 'none';
  const h = pick.h;
  const odds = computeStayOdds(h).greatStayOdds;
  const best = res.results?.[0];
  const pk = best?.perks;
  const diff = pk?.total != null && best?.std != null ? pk.total - best.std : null;
  const what = pk ? cleanPerks(pk.rate.perks) : '';
  const sharp = facePhoto(h);
  const photo = sharp.source;

  const card = (
    <View style={[s.card, dk?.card, side ? s.cardBeside : null]}>
      {/* no prices beside Ask StayOdds: the photo takes the spare height instead of a big empty white box (Oliver 15 Dec, Pixel Fold) */}
      <PressableBounce scaleTo={0.97} wrapStyle={side ? { flexGrow: 1 } : undefined} onPress={() => onOpenHotel(h)} accessibilityRole="button" accessibilityLabel={`${t('Rate Scout')}: ${h.name}`} style={side ? { flexGrow: 1 } : undefined}>
        <View style={[s.hero, side ? { flexGrow: 1 } : null]}>
          {photo ? <ExpoImage source={photo as any} placeholder={sharp.placeholder as any} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
          <SmoothShade stops={[[0, 0.3], [0.35, 0], [0.5, 0.1], [1, 0.95]]} />
          <View style={s.kicker}>
            <Ionicons name="pricetag" size={14} color="#fff" />
            <Text style={s.kickerTxt}>
              {t('Rate Scout')} · {pick.why}
            </Text>
          </View>
          <BrandPlate brand={h.brand} hotelId={h.id} height={16} maxWidth={90} style={s.logo} />
          <Text style={s.name} numberOfLines={2}>
            {h.name}
          </Text>
          {odds != null ? <View style={{ alignSelf: 'flex-end', marginBottom: 2 }}><ScorePlate value={odds} size={23} logoFor={h} /></View> : null}
        </View>
      </PressableBounce>
      <View style={s.body}>
        {noPrices ? (
          <>
            <View style={s.loading}>
              <Ionicons name="calendar-clear-outline" size={20} color={ACCENT} />
              <Text style={[s.noneHead, dk?.ink]}>{t('No live prices in the next few weeks')}</Text>
            </View>
            <Text style={[s.muted, dk?.muted]}>{t('Nothing bookable came back for a 4-night stay. Try other dates, more nights or the whole season.')}</Text>
            <PressableBounce wrapStyle={{ marginTop: 8 }}
              onPress={() => {
                lightImpact();
                onOpenHotel(h);
              }}
              style={[s.btn, { marginTop: 0 }]}
              accessibilityRole="button"
            >
              <Text style={s.btnTxt}>{t('Try other dates')}</Text>
            </PressableBounce>
          </>
        ) : res.state !== 'ok' || !best ? (
          <View style={s.loading}>
            <ActivityIndicator color={ACCENT} />
            <Text style={[s.muted, dk?.muted]}>{t('Checking live prices and VIP perks for the next few weeks')}</Text>
          </View>
        ) : (
          <>
            <Text style={[s.muted, dk?.muted]}>{t('Cheapest 4 nights in the next few weeks')}</Text>
            <View style={s.row}>
              <Text style={[s.dates, dk?.ink]}>
                {t('{0} to {1}', { 0: shortDate(best.checkIn), 1: shortDate(best.checkOut) })}
              </Text>
              <Private align="right">
                <Text style={[s.price, isDark && { color: '#F5EDE6' }]}>{moneyRaw(best.total, best.currency)}</Text>
              </Private>
            </View>
            {pk && (what || diff != null) ? (
              <View style={[s.perks, dk?.perks]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="ribbon-outline" size={15} color="#C2410C" />
                  <Text style={s.perksHead}>
                    {t('VIP perks rate')} · {pk.total != null ? money(pk.total, best.currency) : t('price on the booking page')}
                  </Text>
                </View>
                {what ? <Text style={[s.perksBody, dk?.muted]}>{`${t('Includes')}: ${what}`}</Text> : null}
                {diff != null ? (
                  <Text style={[s.perksBody, { color: diff <= 0 ? (isDark ? '#FF9A6B' : '#C2410C') : isDark ? '#B5A89C' : '#6B6058', fontWeight: '600' }]}>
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
                      {shortDate(r.checkIn)} · {money(r.total, r.currency)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            {pk ? (
              <PressableBounce wrapStyle={{ marginTop: 8 }}
                onPress={() => {
                  lightImpact();
                  openExternalUrl(pk.rate.url);
                }}
                style={[s.btn, { marginTop: 0 }]}
                accessibilityRole="link"
              >
                <Text style={s.btnTxt}>{t('Book with VIP perks')} ↗</Text>
              </PressableBounce>
            ) : null}
            <Pressable onPress={() => onOpenHotel(h)} style={pk ? s.link : s.btn} accessibilityRole="button">
              <Text style={pk ? [s.linkTxt, dk?.muted] : s.btnTxt}>{t('See all dates and prices')}</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
  if (!side) return card;
  return (
    <View style={s.sideRow}>
      {/* flexBasis 0: with the default basis a column took its content's width and pushed past the screen edge (open Duo, 12 Dec) */}
      <View style={{ flexGrow: 1.35, flexShrink: 1, flexBasis: 0, minWidth: 0 }}>{card}</View>
      {side}
    </View>
  );
}

const s = StyleSheet.create({
  cardBeside: { marginTop: 0, marginBottom: 0, maxWidth: '100%', flex: 1 },
  sideRow: { flexDirection: 'row', alignItems: 'stretch', gap: 16, marginTop: 14, marginBottom: 4 },
  card: { backgroundColor: '#fff', borderRadius: 26, overflow: 'hidden', borderWidth: 0, borderColor: '#EADCCD', marginTop: 14, marginBottom: 4, maxWidth: 720, width: '100%', alignSelf: 'center' },
  hero: { minHeight: 220, flexGrow: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 12, padding: 16, backgroundColor: '#3E6B5A' },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.28)' },
  kicker: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  kickerTxt: { color: '#fff', fontSize: 14, fontWeight: '800' },
  logo: { position: 'absolute', top: 14, right: 14 },
  name: { flex: 1, color: '#fff', fontSize: 25, lineHeight: 30, fontWeight: '800', letterSpacing: -0.5 },
  odds: { color: '#FFFFFF', fontSize: 28, lineHeight: 33, fontWeight: '900', letterSpacing: -0.7 },
  body: { padding: 18, gap: 8 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  muted: { fontSize: 15, color: '#4A443C', flexShrink: 1 },
  noneHead: { fontSize: 16, fontWeight: '700', color: '#1F1A16', flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  dates: { fontSize: 19, fontWeight: '700', color: '#1B1A17' },
  price: { fontSize: 36, lineHeight: 41, letterSpacing: -1, fontWeight: '900', color: '#0F2B33' },
  perks: { borderWidth: 1, borderColor: '#F2B89F', backgroundColor: '#FFF4EC', borderRadius: 14, padding: 10, gap: 3, marginTop: 4 },
  perksHead: { fontSize: 16, fontWeight: '800', color: '#C2410C', flexShrink: 1 },
  perksBody: { fontSize: 14, lineHeight: 20, color: '#6B6058' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  chip: { borderWidth: 1, borderColor: '#E6D6C5', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  chipTxt: { fontSize: 14, color: '#1B1A17' },
  btn: { backgroundColor: ACCENT, borderRadius: 999, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  btnTxt: { color: '#fff', fontSize: 16, fontWeight: '800' },
  link: { alignItems: 'center', paddingVertical: 8 },
  linkTxt: { color: '#4A443C', fontSize: 16, fontWeight: '600' },
});
