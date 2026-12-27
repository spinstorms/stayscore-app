/**
 * Home: Rate Scout for one hotel, without a tap. Picks the first hotel in the person's own trip, else the last hotel
 * they opened, else a top-scoring hotel we can price, then checks the next few weeks with BOTH price sources (standard
 * live rate + WhataHotel! VIP perks rate) and shows the cheapest stay, with "Book with VIP perks" first when there is one.
 * Gentle on the rate services: 4 stays, once a day per hotel (kept on the phone), only while Home is showing.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '../lib/SystemIcon';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { PressableBounce } from './Motion';
import { openExternalUrl } from '../lib/api';
import { resolveHotelPhotoSource } from '../lib/bundledMedia';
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
const moneyRaw = (n: number, c: string) => `${sym(c)}${Math.round(n).toLocaleString('en-GB')}`;
const fmtDate = (s: string) => {
  try {
    return new Date(`${s}T12:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  } catch {
    return s;
  }
};
const priceable = (h?: Hotel) => Boolean(h && (h.nuiteeHotelId || perksIdFor(h.id)));

type Pick = { h: Hotel; why: string };

/** Which hotel to scout on Home, and its cheapest stays (both price sources), once a day. Shared by the card and the tile. */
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
  const photo = resolveHotelPhotoSource(h.id, h.thumbnail);

  const card = (
    <View style={[s.card, dk?.card, side ? s.cardBeside : null]}>
      {/* no prices beside Ask StayOdds: the photo takes the spare height instead of a big empty white box (Oliver 15 Dec, Pixel Fold) */}
      <PressableBounce scaleTo={0.97} wrapStyle={noPrices && side ? { flex: 1 } : undefined} onPress={() => onOpenHotel(h)} accessibilityRole="button" accessibilityLabel={`${t('Rate Scout')}: ${h.name}`} style={noPrices && side ? { flex: 1 } : undefined}>
        <View style={[s.hero, noPrices && side ? { flex: 1, minHeight: 120 } : null]}>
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
                {t('{0} to {1}', { 0: fmtDate(best.checkIn), 1: fmtDate(best.checkOut) })}
              </Text>
              <Private align="right">
                <Text style={[s.price, isDark && { color: '#F5EDE6' }]}>{moneyRaw(best.total, best.currency)}</Text>
              </Private>
            </View>
            {pk ? (
              <View style={[s.perks, dk?.perks]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="ribbon-outline" size={15} color="#C2410C" />
                  <Text style={s.perksHead}>
                    {t('VIP perks rate')} · {pk.total != null ? money(pk.total, best.currency) : t('price on the booking page')}
                  </Text>
                </View>
                <Text style={[s.perksBody, dk?.muted]}>{what ? `${t('Includes')}: ${what}` : t('Perks for this hotel are listed on the WhataHotel! booking page.')}</Text>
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
                      {fmtDate(r.checkIn)} · {money(r.total, r.currency)}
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
            <Text style={[{ fontSize: 12, lineHeight: 16, color: '#8A7D70', textAlign: 'center', marginTop: 2 }, dk?.muted]}>{t('Prices are in your currency at today’s exchange rate, so they’re a close guide, not exact. Tap through to see the exact amount before you book.')}</Text>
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
  card: { backgroundColor: '#fff', borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#EADCCD', marginTop: 14, marginBottom: 4, maxWidth: 720, width: '100%', alignSelf: 'center' },
  hero: { height: 120, justifyContent: 'flex-end', padding: 14, backgroundColor: '#3E6B5A' },
  shade: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.28)' },
  kicker: { position: 'absolute', top: 12, left: 12, flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 12, paddingHorizontal: 9, paddingVertical: 4 },
  kickerTxt: { color: '#fff', fontSize: 12, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase' },
  logo: { position: 'absolute', top: 10, right: 12 },
  name: { color: '#fff', fontSize: 20, fontWeight: '800' },
  odds: { color: '#FFB37A', fontSize: 18, fontWeight: '800' },
  body: { padding: 14, gap: 6 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  muted: { fontSize: 14, color: '#8A7D70', flexShrink: 1 },
  noneHead: { fontSize: 16, fontWeight: '700', color: '#1F1A16', flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  dates: { fontSize: 19, fontWeight: '700', color: '#1B1A17' },
  price: { fontSize: 24, fontWeight: '800', color: '#1B1A17' },
  perks: { borderWidth: 1, borderColor: '#F2B89F', backgroundColor: '#FFF4EC', borderRadius: 14, padding: 10, gap: 3, marginTop: 4 },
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

/**
 * Home (phones): Rate Scout as a half tile beside Score of the Day, the same size and style (Oliver, 9 Dec 2026:
 * the scores stay at the top; Rate Scout sits next to them, not across the screen). Tap the tile for every date on the
 * hotel page; the small pill books the VIP perks rate.
 */
export function RateScoutTile({
  hotels,
  trips,
  recentIds,
  active,
  onOpenHotel,
  height = 210,
}: {
  hotels: Hotel[];
  trips: TripCollection[];
  recentIds: string[];
  active: boolean;
  onOpenHotel: (h: Hotel) => void;
  height?: number;
}) {
  const { pick, res } = useHomeScout(hotels, trips, recentIds, active);
  const { hidden } = usePrivacyFold();
  const money = (n: number, c: string) => privateText(moneyRaw(n, c), hidden);
  // keeps its place beside Score of the Day once it has a hotel (it vanished when no prices came back and the row
  // jumped, QA 12 Dec 2026); with no prices it offers the hotel's live prices instead
  if (!pick) return null;
  const noPrices = res.state === 'none';
  const h = pick.h;
  const best = res.results?.[0];
  const pk = best?.perks;
  const diff = pk?.total != null && best?.std != null ? pk.total - best.std : null;
  const photo = resolveHotelPhotoSource(h.id, h.thumbnail);
  const perksLine = !pk
    ? ''
    : diff == null
      ? t('VIP perks rate')
      : diff < 0
        ? t('VIP perks, {0} less', { 0: money(-diff, best!.currency) })
        : diff === 0
          ? t('VIP perks, same price')
          : t('VIP perks, {0} more', { 0: money(diff, best!.currency) });
  return (
    <PressableBounce scaleTo={0.97} wrapStyle={{ flex: 1 }}
      onPress={() => {
        lightImpact();
        onOpenHotel(h);
      }}
      accessibilityRole="button"
      accessibilityLabel={best ? `${t('Rate Scout')}: ${h.name}, ${fmtDate(best.checkIn)}, ${money(best.total, best.currency)}` : `${t('Rate Scout')}: ${h.name}`}
      style={{ flex: 1, height, borderRadius: Platform.OS === 'android' ? 28 : 24, overflow: 'hidden', backgroundColor: '#1D1916' }}
    >
      {photo ? <ExpoImage source={photo as any} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(12,9,7,0.42)' }]} />
      <View style={{ position: 'absolute', left: 12, right: 12, top: 12 }}>
        <Text style={tl.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
          {t('RATE SCOUT')} · {pick.why.toUpperCase()}
        </Text>
        {best ? (
          <>
            <Private onDark style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
              <Text style={tl.price} numberOfLines={1} adjustsFontSizeToFit>
                {moneyRaw(best.total, best.currency)}
              </Text>
            </Private>
            <Text style={tl.dates} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {t('{0} to {1}', { 0: fmtDate(best.checkIn), 1: fmtDate(best.checkOut) })} · {t('{0} nights', { 0: 4 })}
            </Text>
          </>
        ) : noPrices ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <Ionicons name="calendar-outline" size={16} color="#FFB38F" />
            <Text style={[tl.dates, { flexShrink: 1 }]}>{t('Tap for live prices')}</Text>
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
            <ActivityIndicator color="#FFB38F" />
            <Text style={[tl.dates, { flexShrink: 1 }]}>{t('Checking prices')}</Text>
          </View>
        )}
      </View>
      <View style={{ position: 'absolute', left: 12, right: 12, bottom: 12, gap: 6 }}>
        <BrandPlate brand={h.brand} hotelId={h.id} height={12} maxWidth={90} />
        {/* long names smaller over three lines, not 'The Sira, a Luxury Collection Resort…' (QA 12 Dec 2026) */}
        <Text style={[tl.name, h.name.length > 34 && { fontSize: (tl.name.fontSize ?? 18) - 1.5 }]} numberOfLines={3}>
          {h.name}
        </Text>
        {pk ? (
          <Pressable
            onPress={() => {
              lightImpact();
              openExternalUrl(pk.rate.url);
            }}
            accessibilityRole="link"
            accessibilityLabel={t('Book with VIP perks')}
            hitSlop={6}
            style={tl.pill}
          >
            <Ionicons name="ribbon-outline" size={12} color="#fff" />
            <Text style={tl.pillTxt} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {perksLine}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </PressableBounce>
  );
}

const tl = StyleSheet.create({
  label: { color: '#FFB38F', fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  price: { color: '#7EE2A8', fontSize: 34, fontWeight: '900', letterSpacing: -1, marginTop: 2 },
  dates: { color: '#F4EDE3', fontSize: 12.5, fontWeight: '800' },
  name: { color: '#FFFFFF', fontSize: 15.5, fontWeight: '900' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', maxWidth: '100%', backgroundColor: ACCENT, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5 },
  pillTxt: { color: '#fff', fontSize: 12, fontWeight: '800', flexShrink: 1 },
});
