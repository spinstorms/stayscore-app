/**
 * Home: Rate Scout for one hotel, without a tap. Picks the first hotel in the person's own trip, else the last hotel
 * they opened, else a top-scoring hotel we can price, then checks the next few weeks with BOTH price sources (standard
 * live rate + WhataHotel! VIP perks rate) and shows the cheapest stay, with "Book with VIP perks" first when there is one.
 * Gentle on the rate services: 4 stays, once a day per hotel (kept on the phone), only while Home is showing.
 * The card is a photo with the price; every date, the perks and booking are in the sheet it opens (28 Dec 2026).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { openExternalUrl } from '../lib/api';
import { shortDate } from '../lib/dates';
import { useUserCurrency } from '../lib/deviceCurrency';
import { fmtNum } from '../lib/format';
import { lightImpact, selectionTick } from '../lib/haptics';
import { t } from '../lib/i18n';
import { rateScout, scoutWindows, type ScoutWindow } from '../lib/onDeviceAI';
import { otherPhoto } from '../lib/otherPhotos';
import { shade } from '../lib/palette';
import { cleanPerks, perksIdFor } from '../lib/perksRates';
import { facePhoto } from '../lib/photoSharp';
import { privateText, usePrivacyFold } from '../lib/privacyFold';
import { useSafeAreaInsets } from '../lib/safeArea';
import { computeStayOdds } from '../lib/scoring';
import { SHOWCASE_TRIP_ID, type TripCollection } from '../lib/store';
import { Ionicons } from '../lib/SystemIcon';
import { useThemeColors } from '../lib/theme';
import { TRIP_CURRENCIES } from '../lib/tripExport';
import { Text } from '../lib/TText';
import type { Hotel } from '../lib/types';
import { BrandPlate } from './BrandPlate';
import { ScorePlate } from './GapChip';
import { HomePhotoCard } from './HomePhotoCard';
import { PressableBounce } from './Motion';
import { Private } from './Private';
import { Image } from './SafeImage';
import { Modal } from './SheetModal';
import { SmoothShade } from './SmoothShade';

const KEY = 'stayodds_scout_home_v1';

const sym = (c: string) => TRIP_CURRENCIES.find((x) => x.code === c)?.symbol || `${c} `;
const moneyRaw = (n: number, c: string) => `${sym(c)}${fmtNum(Math.round(n))}`;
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
    // eslint-disable-next-line react-hooks/purity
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

type Scout = ReturnType<typeof useHomeScout>;

export function RateScoutHomeCard({ scout, onOpenHotel, grow, seen }: { /** hotels whose own photo is on the page already */ seen?: string[]; scout: Scout; onOpenHotel: (h: Hotel) => void; /** as tall as the room beside it */ grow?: boolean }) {
  const { pick, res } = scout;
  const [open, setOpen] = useState(false);
  if (!pick) return null;
  const h = pick.h;
  const best = res.state === 'ok' ? res.results?.[0] : undefined;
  const none = res.state === 'none';
  const price = best ? moneyRaw(best.total, best.currency) : undefined;
  const dates = best ? t('{0} to {1}', { 0: shortDate(best.checkIn), 1: shortDate(best.checkOut) }) : '';
  // the card keeps its place once it has a hotel, so Home never jumps (QA 12 Dec 2026): without prices it offers other dates
  const line = none ? t('No live prices in the next few weeks') : best ? [dates, best.perks ? t('VIP perks') : null].filter(Boolean).join(' · ') : t('Checking prices');
  return (
    <>
      <HomePhotoCard
        hotel={h}
        photo={seen?.includes(h.id) ? otherPhoto(h) : facePhoto(h)}
        icon="pricetag"
        label={`${t('Rate Scout')} · ${pick.why}`}
        score={computeStayOdds(h).greatStayOdds}
        title={h.name}
        line={line}
        big={price}
        secret
        busy={!best && !none}
        button={none ? t('Try other dates') : t('See all dates and prices')}
        onPress={() => (best ? setOpen(true) : onOpenHotel(h))}
        grow={grow}
        a11y={[t('Rate Scout'), h.name, line, price].filter(Boolean).join(', ')}
      />
      {best ? <ScoutSheet visible={open} onClose={() => setOpen(false)} h={h} results={res.results ?? []} onOpenHotel={onOpenHotel} /> : null}
    </>
  );
}

/** Every stay the scout found, cheapest first: tap one for its perks, then book it or go on to the hotel's own prices. */
function ScoutSheet({ visible, onClose, h, results, onOpenHotel }: { visible: boolean; onClose: () => void; h: Hotel; results: ScoutWindow[]; onOpenHotel: (h: Hotel) => void }) {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  // privacy fold: amounts masked while a foldable is partly closed
  const { hidden } = usePrivacyFold();
  const money = (n: number, c: string) => privateText(moneyRaw(n, c), hidden);
  const [at, setAt] = useState(0);
  const now = results[at] ?? results[0];
  const pk = now?.perks;
  const diff = pk?.total != null && now?.std != null ? pk.total - now.std : null;
  const what = pk ? cleanPerks(pk.rate.perks) : '';
  const odds = computeStayOdds(h).greatStayOdds;
  const face = facePhoto(h);
  const box = shade('plain', isDark);
  const tap = isDark ? '#FF8B5E' : '#C2410C';
  const good = shade('guests', isDark);
  if (!now) return null;
  return (
    <Modal visible={visible} animationType="slide" presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'} onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.sand }}>
        <ScrollView contentContainerStyle={{ gap: 14, paddingTop: Platform.OS === 'ios' ? 16 : insets.top + 8, paddingBottom: insets.bottom + 24, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }}>
          <View style={s.hero}>
            {face.source ? <Image source={face.source} placeholder={face.placeholder} placeholderContentFit="cover" style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
            <SmoothShade stops={[[0, 0.4], [0.35, 0], [0.4, 0], [1, 0.95]]} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <BrandPlate brand={h.brand} hotelId={h.id} height={22} maxWidth={120} />
              <View style={{ flex: 1 }} />
              <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Close')} style={s.close}>
                <Ionicons name="close" size={22} color="#1B1A17" />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
              <Text accessibilityRole="header" style={s.name} maxFontSizeMultiplier={1.3}>{h.name}</Text>
              {odds != null ? <ScorePlate value={odds} size={24} logoFor={h} /> : null}
            </View>
          </View>

          <Text style={{ fontSize: 17, lineHeight: 23, fontWeight: '700', color: colors.inkPrimary }}>{t('Cheapest 4 nights in the next few weeks')}</Text>
          <View style={{ gap: 10 }}>
            {results.map((r, i) => {
              const on = r === now;
              return (
                <PressableBounce key={r.checkIn} scaleTo={0.98} onPress={() => { selectionTick(); setAt(i); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${shortDate(r.checkIn)}, ${money(r.total, r.currency)}`} style={[s.stay, { backgroundColor: box.bg, borderColor: on ? '#E8501A' : box.bg }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 18, lineHeight: 23, fontWeight: '800', color: colors.inkPrimary }}>{t('{0} to {1}', { 0: shortDate(r.checkIn), 1: shortDate(r.checkOut) })}</Text>
                    {r.perks ? <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '700', color: colors.inkSecondary }}>{t('VIP perks')}</Text> : null}
                  </View>
                  <Private align="right"><Text style={{ fontSize: i ? 22 : 28, fontWeight: '900', letterSpacing: -0.6, color: colors.inkPrimary, fontVariant: ['tabular-nums'] }}>{moneyRaw(r.total, r.currency)}</Text></Private>
                </PressableBounce>
              );
            })}
          </View>

          {pk && (what || diff != null) ? (
            <View style={[s.perks, diff != null && diff < 0 ? { backgroundColor: good.bg } : { backgroundColor: box.bg }]}>
              {(() => {
                const ink = diff != null && diff < 0 ? good.ink : box.ink;
                return (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Ionicons name="ribbon" size={20} color={ink} />
                      <Text style={{ flex: 1, fontSize: 18, lineHeight: 23, fontWeight: '800', color: ink }}>{t('VIP perks rate')} · {pk.total != null ? money(pk.total, now.currency) : t('price on the booking page')}</Text>
                    </View>
                    {what ? <Text style={{ fontSize: 16, lineHeight: 22, color: ink }}>{`${t('Includes')}: ${what}`}</Text> : null}
                    {diff != null ? (
                      <Text style={{ fontSize: 16, lineHeight: 22, fontWeight: '700', color: ink }}>
                        {diff < 0
                          ? t('{0} less than the standard rate, and the perks are included.', { 0: money(-diff, now.currency) })
                          : diff === 0
                            ? t('Same price as the standard rate, with the perks included.')
                            : t('{0} more than the standard rate for the perks.', { 0: money(diff, now.currency) })}
                      </Text>
                    ) : null}
                  </>
                );
              })()}
            </View>
          ) : null}

          {pk ? (
            <PressableBounce scaleTo={0.97} onPress={() => { lightImpact(); openExternalUrl(pk.rate.url); }} accessibilityRole="link" style={[s.btn, { backgroundColor: '#E8501A', borderColor: '#E8501A' }]}>
              <Text style={[s.btnText, { color: '#FFFFFF' }]}>{t('Book with VIP perks')} ↗</Text>
            </PressableBounce>
          ) : null}
          <PressableBounce
            scaleTo={0.97}
            onPress={() => {
              lightImpact();
              onClose();
              // once the sheet is out of the way: iOS drops a page opened under a closing one
              setTimeout(() => onOpenHotel(h), 350);
            }}
            accessibilityRole="button"
            style={[s.btn, pk ? { borderColor: tap } : { backgroundColor: '#E8501A', borderColor: '#E8501A' }]}
          >
            <Text style={[s.btnText, { color: pk ? tap : '#FFFFFF' }]}>{t('Try other dates')}</Text>
          </PressableBounce>
          {pk ? <Text style={{ fontSize: 13, lineHeight: 18, textAlign: 'center', color: colors.inkSecondary }}>{t('Some links are partner links that help fund StayOdds.')}</Text> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  hero: { minHeight: 240, borderRadius: 24, overflow: 'hidden', justifyContent: 'space-between', gap: 30, padding: 16, backgroundColor: '#1D1916' },
  close: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.96)' },
  name: { flex: 1, color: '#FFFFFF', fontSize: 27, lineHeight: 32, fontWeight: '900', letterSpacing: -0.5 },
  stay: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, borderRadius: 20, borderWidth: 2, paddingHorizontal: 16, paddingVertical: 10 },
  perks: { borderRadius: 24, padding: 16, gap: 6 },
  btn: { minHeight: 52, borderRadius: 26, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 10 },
  btnText: { fontSize: 17, lineHeight: 22, fontWeight: '800', textAlign: 'center' },
});
