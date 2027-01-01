/**
 * What lies over the Map (Oliver, 27 Dec 2026: "the map gets the room back"): one slim bar, a short column of round
 * buttons, one hotel card, and two sheets, "On this map" with every choice and the hotels as a list.
 */
import { SuggestMissing } from '../SuggestMissing';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, useWindowDimensions, View, type ViewProps } from 'react-native';
import { resolveHotelPhotoSource } from '../../lib/bundledMedia';
import { AWARD_FILTERS, AWARD_LISTS, type AwardFilterId, type DiningMap } from '../../lib/awards';
import { clearDatePrices, datesShort, priceSteps, setMaxPerNight, shortMoney, useDatePrices } from '../../lib/datePrices';
import { fmtNum } from '../../lib/format';
import { lightImpact, selectionTick } from '../../lib/haptics';
import { t } from '../../lib/i18n';
import { distanceKm, formatDistance } from '../../lib/nearby';
import { useSafeAreaInsets } from '../../lib/safeArea';
import { suggestSearches } from '../../lib/searchSuggest';
import { Ionicons } from '../../lib/SystemIcon';
import { useThemeColors, floatLight } from '../../lib/theme';
import { Text, TextInput } from '../../lib/TText';
import type { Hotel, OfficialAward } from '../../lib/types';
import { useSheetTop } from '../../lib/useSheetTop';
import { ChoiceRow, FilterSheet, SHEET_GONE_MS, SwitchRow } from '../FilterSheet';
import { AwardMark } from '../AwardMark';
import { Group, LineRow } from '../FullPage';
import { PressableBounce } from '../Motion';
import { Image } from '../SafeImage';
import { Modal } from '../SheetModal';
import type { MapStyleMode } from './types';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
const ORANGE = '#E8501A';
/** Android's own shrink-to-fit never grows back: after the map was used the words stood small and to the left (open fold,
 *  29 Dec 2026), so there the size is worked out here */
const DROID = Platform.OS === 'android';

/** cream by day, near-black at night, the same for everything over the map */
function usePanel() {
  const { isDark } = useThemeColors();
  return isDark
    ? { bg: 'rgba(24,20,17,0.95)', line: 'rgba(255,255,255,0.16)', ink: '#F5F2EC', soft: '#C2B9AD', orange: '#FF8B5E', tile: '#2B2521' }
    : { bg: floatLight(0.97), line: 'rgba(120,68,42,0.16)', ink: '#1B1A17', soft: '#5E554B', orange: '#C2410C', tile: '#EFE0D0' };
}

/** How many hotels, your dates, and the one button that holds every choice. */
export function MapBar({ label, listLabel, on, onList, onDates, onFilters }: { label: string; /** what a tap on the count does, for screen readers */ listLabel: string; /** how many choices are on */ on: number; onList: () => void; onDates: () => void; onFilters: () => void }) {
  const c = usePanel();
  const dp = useDatePrices();
  const dates = datesShort(dp.dates);
  const [w, setW] = useState(0);
  // the closed Duo has the clock beside it: the dates are in the sheet there
  const roomy = w === 0 || w >= 270;
  // the count and the dates share what the icons and padding (121) leave: about 0.53 of the size a letter in bold, 0.48 not
  const big = Math.min(useWindowDimensions().fontScale, 1.2);
  const bold = label.length * 0.53 * big;
  const when = roomy ? (dates || t('Add dates')).length * 0.48 * big : 0;
  const room = w - (roomy ? 121 : 97);
  const dateSize = DROID && w ? Math.max(12, Math.min(15, room / (bold + when))) : 15;
  const size = DROID && w ? Math.max(12, Math.min(17, (room - when * dateSize) / bold)) : 17;
  return (
    <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={[st.bar, st.lift, { backgroundColor: c.bg, borderColor: c.line }]}>
      <Pressable onPress={() => { lightImpact(); onList(); }} accessibilityRole="button" accessibilityLabel={`${label}. ${listLabel}`} style={({ pressed }) => [st.barMain, { opacity: pressed ? 0.6 : 1 }]}>
        <Ionicons name="search" size={19} color={c.soft} />
        <Text style={{ flex: 1, fontSize: size, fontWeight: '700', color: c.ink }} numberOfLines={1} adjustsFontSizeToFit={!DROID} minimumFontScale={0.75} maxFontSizeMultiplier={1.25}>{label}</Text>
      </Pressable>
      {roomy ? (
        <Pressable onPress={() => { lightImpact(); onDates(); }} accessibilityRole="button" accessibilityLabel={dates ? `${t('Change dates')}, ${dates}` : t('Prices for your dates')} style={({ pressed }) => [st.barDates, { opacity: pressed ? 0.6 : 1 }]}>
          {dp.loading ? <ActivityIndicator size="small" color={c.orange} /> : null}
          <Text style={{ fontSize: dateSize, fontWeight: '600', color: dates ? c.soft : c.orange }} numberOfLines={1} maxFontSizeMultiplier={1.2}>{dates || t('Add dates')}</Text>
        </Pressable>
      ) : null}
      <View style={{ width: StyleSheet.hairlineWidth, height: 26, backgroundColor: c.soft, opacity: 0.5 }} />
      <Pressable onPress={() => { lightImpact(); onFilters(); }} accessibilityRole="button" accessibilityLabel={on ? `${t('Filters')}, ${on}` : t('Filters')} style={({ pressed }) => [st.barFilter, { opacity: pressed ? 0.6 : 1 }]}>
        <Ionicons name="options-outline" size={21} color={on ? c.orange : c.ink} />
        {on ? <Text style={{ fontSize: 15, fontWeight: '800', color: c.orange }} maxFontSizeMultiplier={1.2}>{on}</Text> : null}
      </Pressable>
    </View>
  );
}

export type ColumnButton = { /** the short name on the button in the card */ short?: string; icon: Icon; label: string; onPress: () => void; busy?: boolean; on?: boolean };
/** The same buttons in one line under the search box (Oliver, 28 Dec 2026: beside the menu they made "too much on the right-hand side"). */
export function MapTools({ buttons }: { buttons: ColumnButton[] }) {
  const c = usePanel();
  // one size for the whole row, worked out from its width (see DROID)
  const [w, setW] = useState(0);
  const big = Math.min(useWindowDimensions().fontScale, 1.1);
  const words = buttons.reduce((n, b) => n + (b.short ?? b.label).length, 0) * 7.7 * big;
  const room = w - buttons.length * 18 - (buttons.length - 1) * 8 - (buttons.length > 3 ? 0 : buttons.length * 23);
  const size = DROID && w ? 14.5 * Math.max(0.8, Math.min(1, room / words)) : 14.5;
  return (
    <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
      {buttons.map((b) => (
        <PressableBounce key={b.icon} scaleTo={0.95} wrapStyle={{ flexGrow: 1, flexShrink: 1 }} onPress={b.onPress} accessibilityRole="button" accessibilityLabel={b.label} style={{ height: 44, borderRadius: 22, paddingHorizontal: 8, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: b.on ? ORANGE : c.bg, borderWidth: 1, borderColor: b.on ? ORANGE : c.line }}>
          {b.busy ? <ActivityIndicator size="small" color={c.ink} /> : buttons.length > 3 ? null : <Ionicons name={b.icon} size={18} color={b.on ? '#FFFFFF' : c.ink} />}
          <Text style={{ flexShrink: 1, fontSize: size, fontWeight: '700', color: b.on ? '#FFFFFF' : c.ink }} numberOfLines={1} adjustsFontSizeToFit={!DROID} minimumFontScale={0.8} maxFontSizeMultiplier={1.1}>{b.short ?? b.label}</Text>
        </PressableBounce>
      ))}
    </View>
  );
}

/** The phone's card at the top of the map: the search box with the buttons under it, as on the open screens. */
export function MapTopCard({ on, onHeight, children }: { on: boolean; onHeight: (h: number) => void; children: React.ReactNode }) {
  const c = usePanel();
  return (
    <View onLayout={(e) => onHeight(Math.round(e.nativeEvent.layout.height))} style={on ? [st.lift, { padding: 8, borderRadius: 34, borderWidth: StyleSheet.hairlineWidth, backgroundColor: c.bg, borderColor: c.line }] : undefined}>
      {children}
    </View>
  );
}

/** "London, 1.0 mi away": how far only while we know where you are, and only when it is near enough to matter. */
function placeLine(h: Hotel, me: { lat: number; lng: number } | null) {
  const place = [h.location, h.country].filter(Boolean).join(', ');
  const km = me && h.lat && h.lng ? distanceKm(me, { lat: h.lat, lng: h.lng }) : null;
  return km != null && km < 400 ? `${h.location || h.country}, ${t('{0} away', { 0: formatDistance(km) })}` : place;
}

/** The one hotel card: its photo, name, place and %, then directions, compare and save. A tap opens the hotel. */
export function MapHotelCard({ h, pct, width, active, saved, me, onPress, onDirections, onCompare, onSave }: { h: Hotel; pct: number | null; width?: number; active: boolean; saved: boolean; me: { lat: number; lng: number } | null; onPress: () => void; onDirections: () => void; onCompare: () => void; onSave: () => void }) {
  const c = usePanel();
  const dp = useDatePrices();
  // the closed Duo leaves about 190 points: the % moves down beside the buttons
  const slim = width != null && width < 280;
  const rate = dp.dates ? dp.prices[h.id] : undefined;
  const score = <Text style={{ fontSize: slim ? 21 : 28, lineHeight: slim ? 26 : 34, fontWeight: '800', letterSpacing: -1, color: c.orange }} maxFontSizeMultiplier={1.2}>{pct != null ? `${pct}%` : '★'}</Text>;
  const act = (icon: Icon, label: string, onPress2: () => void, color = c.ink) => (
    <Pressable key={label} onPress={(e) => { e.stopPropagation?.(); onPress2(); }} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [st.act, slim ? { width: 40 } : null, { opacity: pressed ? 0.5 : 1 }]}>
      <Ionicons name={icon} size={23} color={color} />
    </Pressable>
  );
  return (
    <PressableBounce scaleTo={0.98} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${active ? t('Open hotel') : t('Show on map')}: ${h.name}${pct != null ? `, ${pct}%` : ''}`} style={[st.card, { backgroundColor: c.bg, borderColor: c.line }, width ? { width } : null]}>
      <Image source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={{ width: slim ? 58 : 96, alignSelf: 'stretch', minHeight: slim ? 58 : 98, borderRadius: 16, backgroundColor: c.tile }} contentFit="cover" cachePolicy="memory-disk" recyclingKey={h.id} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
          <Text style={{ flex: 1, paddingTop: 3, fontSize: slim ? 16 : 18, lineHeight: slim ? 20 : 22, fontWeight: '800', letterSpacing: -0.2, color: c.ink }} numberOfLines={3} maxFontSizeMultiplier={1.35}>{h.name}</Text>
          {slim ? null : score}
        </View>
        <Text style={{ fontSize: 15, lineHeight: 20, color: c.soft, marginTop: 1 }} numberOfLines={2} maxFontSizeMultiplier={1.35}>{placeLine(h, me)}</Text>
        {rate ? (
          <Text style={{ fontSize: 15, lineHeight: 20, color: c.soft }} maxFontSizeMultiplier={1.35}>
            <Text style={{ fontWeight: '800', color: c.orange }}>{shortMoney(rate.perNight, dp.currency)}</Text>
            {` ${t('a night')} · ${t('{0} total', { 0: shortMoney(rate.total, dp.currency) })}`}
          </Text>
        ) : rate === null ? (
          <Text style={{ fontSize: 15, lineHeight: 20, color: c.soft }} maxFontSizeMultiplier={1.35}>{t('No rooms {0}', { 0: datesShort(dp.dates) })}</Text>
        ) : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginLeft: slim ? -8 : -10, marginBottom: -8 }}>
          {act('navigate-outline', t('Directions'), onDirections)}
          {act('git-compare-outline', t('Compare'), onCompare)}
          {act(saved ? 'heart' : 'heart-outline', t(saved ? 'Manage saved trips' : 'Save hotel'), onSave, saved ? '#E11D48' : c.ink)}
          {slim ? <View style={{ marginLeft: 8 }}>{score}</View> : null}
        </View>
      </View>
    </PressableBounce>
  );
}

/** A hotel in the list: photo, name, place, price and %. */
const MapRow = React.memo(function MapRow({ h, pct, active, price, sub, onPick }: { h: Hotel; pct: number | null; active: boolean; price: string; sub: string; onPick: (h: Hotel) => void }) {
  const c = usePanel();
  return (
    <PressableBounce scaleTo={0.98} onPress={() => onPick(h)} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={`${h.name}, ${sub}${pct != null ? `, ${pct}%` : ''}`} style={[st.row, active ? { backgroundColor: 'rgba(232,80,26,0.13)' } : null]}>
      <Image source={resolveHotelPhotoSource(h.id, h.thumbnail)} style={{ width: 66, height: 58, borderRadius: 13, backgroundColor: c.tile }} contentFit="cover" cachePolicy="memory-disk" recyclingKey={h.id} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontSize: 16, lineHeight: 20, fontWeight: '700', color: c.ink }} numberOfLines={3}>{h.name}</Text>
        <Text style={{ fontSize: 14, lineHeight: 19, color: c.soft }} numberOfLines={2}>{sub}</Text>
        {price ? <Text style={{ fontSize: 14, lineHeight: 19, fontWeight: '800', color: c.orange }}>{price}</Text> : null}
      </View>
      <Text style={{ fontSize: 19, fontWeight: '800', letterSpacing: -0.4, color: c.orange }} maxFontSizeMultiplier={1.3}>{pct != null ? `${pct}%` : '★'}</Text>
    </PressableBounce>
  );
});

/** The hotels as a list, in the side panel and in the sheet. */
export function MapRows({ hotels, scoreFor, selectedId, me, onPick, header, padX = 0, padBottom = 14 }: { hotels: Hotel[]; scoreFor: (h: Hotel) => number | null; selectedId?: string; me: { lat: number; lng: number } | null; onPick: (h: Hotel) => void; header?: React.JSX.Element; padX?: number; padBottom?: number }) {
  const c = usePanel();
  const dp = useDatePrices();
  return (
    <FlatList
      style={{ flex: 1 }}
      data={hotels}
      keyExtractor={(h) => h.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: padX, paddingBottom: padBottom }}
      initialNumToRender={9}
      maxToRenderPerBatch={8}
      windowSize={7}
      extraData={[selectedId, dp, me]}
      ListHeaderComponent={header}
      ListEmptyComponent={
        // zoomed into a patch with no hotels the panel was a big empty black box (Oliver's Fold video, 21 Dec)
        <View style={{ alignItems: 'center', paddingVertical: 28, paddingHorizontal: 16, gap: 8 }}>
          <Ionicons name="bed-outline" size={26} color={c.soft} />
          <Text style={{ color: c.ink, fontSize: 17, fontWeight: '700', textAlign: 'center' }}>{t('No hotels just here')}</Text>
          <Text style={{ color: c.soft, fontSize: 15, textAlign: 'center', lineHeight: 20 }}>{t('Zoom out, or choose fewer filters.')}</Text>
        </View>
      }
      renderItem={({ item: h }) => {
        const r = dp.dates ? dp.prices[h.id] : undefined;
        return <MapRow h={h} pct={scoreFor(h)} active={h.id === selectedId} price={r ? `${shortMoney(r.perNight, dp.currency)} ${t('a night')}` : ''} sub={placeLine(h, me)} onPick={onPick} />;
      }}
    />
  );
}

/** Find a hotel or a place, or pick from the ones on the map. */
export function MapListSheet({ visible, title, onClose, all, hotels, scoreFor, selectedId, me, onPick, onPlace }: { visible: boolean; title: string; onClose: () => void; /** every hotel, for the search */ all: Hotel[]; hotels: Hotel[]; scoreFor: (h: Hotel) => number | null; selectedId?: string; me: { lat: number; lng: number } | null; onPick: (h: Hotel) => void; onPlace: (label: string) => void }) {
  const { colors, isDark } = useThemeColors();
  const insets = useSafeAreaInsets();
  const sheetTop = useSheetTop();
  const [q, setQ] = useState('');
  // a brand is not a place to fly to
  const found = useMemo(() => (visible && q.trim().length > 1 ? suggestSearches(all, q, 12, true).filter((s) => s.kind !== 'brand') : []), [visible, all, q]);
  const byId = useMemo(() => (found.length ? new Map(all.map((h) => [h.id, h])) : null), [found.length, all]);
  const left = 16 + (insets.left > 40 ? insets.left : 0);
  const right = 16 + (insets.right > 40 ? insets.right : 0);
  const done = (fn: () => void) => {
    setQ('');
    onClose();
    setTimeout(fn, SHEET_GONE_MS);
  };
  const pick = (h: Hotel) => done(() => onPick(h));
  const searching = q.trim().length > 1;
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.sand, paddingTop: Platform.OS === 'android' ? sheetTop + 10 : 18, paddingLeft: left, paddingRight: right }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 10 }}>
          <Text accessibilityRole="header" style={{ flex: 1, fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5, color: colors.inkPrimary }} maxFontSizeMultiplier={1.3}>{title}</Text>
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Close')} style={({ pressed }) => [st.close, { backgroundColor: isDark ? '#2B2521' : '#EFE3D4', opacity: pressed ? 0.6 : 1 }]}>
            <Ionicons name="close" size={22} color={colors.inkPrimary} />
          </Pressable>
        </View>
        <View style={[st.search, { backgroundColor: isDark ? '#26211D' : '#FFFFFF', borderColor: isDark ? '#4A4038' : '#E6D6C5' }]}>
          <Ionicons name="search" size={20} color={colors.inkSecondary} />
          <TextInput value={q} onChangeText={setQ} placeholder={t('Hotel or place')} placeholderTextColor={isDark ? '#A79C8D' : '#6B6257'} returnKeyType="search" autoCorrect={false} style={{ flex: 1, minWidth: 0, fontSize: 17, paddingVertical: 12, color: colors.inkPrimary }} />
          {q ? (
            <Pressable onPress={() => setQ('')} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Clear search')}>
              <Ionicons name="close-circle" size={20} color={colors.inkSecondary} />
            </Pressable>
          ) : null}
        </View>
        {searching ? (
          <FlatList
            style={{ flex: 1 }}
            data={found}
            keyExtractor={(s, i) => `${s.kind}-${s.id ?? s.label}-${i}`}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 16 }}
            ListEmptyComponent={<View style={{ paddingTop: 10 }}><SuggestMissing name={q} close={onClose} /></View>}
            renderItem={({ item: s }) => {
              const h = s.kind === 'hotel' && s.id ? byId?.get(s.id) : undefined;
              if (h) return <MapRow h={h} pct={scoreFor(h)} active={false} price="" sub={placeLine(h, me)} onPick={pick} />;
              return (
                <PressableBounce scaleTo={0.98} onPress={() => done(() => onPlace(s.label))} accessibilityRole="button" style={st.row}>
                  <Image source={s.id ? resolveHotelPhotoSource(s.id, s.photo ?? undefined) : undefined} style={{ width: 66, height: 58, borderRadius: 13, backgroundColor: isDark ? '#2B2521' : '#EFE0D0' }} contentFit="cover" cachePolicy="memory-disk" />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 16, lineHeight: 20, fontWeight: '700', color: colors.inkPrimary }}>{s.label}</Text>
                    <Text style={{ fontSize: 14, lineHeight: 19, color: colors.inkSecondary }}>{[s.where, t('{0} hotels', { 0: fmtNum(s.count) })].filter(Boolean).join(' · ')}</Text>
                  </View>
                  <Ionicons name="map-outline" size={20} color={colors.inkSecondary} />
                </PressableBounce>
              );
            }}
          />
        ) : (
          <MapRows hotels={hotels} scoreFor={scoreFor} selectedId={selectedId} me={me} onPick={pick} padBottom={insets.bottom + 16} header={<View style={{ height: 8 }} />} />
        )}
      </View>
    </Modal>
  );
}

export type MapHotelsScope = 'all' | 'visited' | 'saved';
const awardListName = (id: string) => (id === 'w50' ? "World's 50 Best" : id === 'tl100' ? "T+L World's Best 100" : id === 'laliste' ? 'LA LISTE Top 1000' : `MICHELIN ${AWARD_LISTS.find((l) => l.id === id)?.short ?? ''}`.trim());
export const mapPictureName = (m: MapStyleMode) => t(m === 'hybrid' ? '3D Hybrid' : m === 'satellite' ? 'Satellite' : 'Map');

/** "On this map": every choice the map has, in one place. */
/** each award list by its own logo, as on the Awards page; the words only add what the logo doesn't say */
const FILTER_MARK: Record<AwardFilterId, { award: OfficialAward; words?: string }> = {
  keys: { award: { awardBody: 'MICHELIN Guide', label: '1 MICHELIN Key' } as OfficialAward, words: 'MICHELIN Keys' },
  stars: { award: { awardBody: 'MICHELIN Guide', label: 'Star' } as OfficialAward, words: 'Starred restaurant on site' },
  w50: { award: { awardBody: "The World's 50 Best Hotels", label: 'No. 1' } as OfficialAward, words: "World's 50 Best" },
  tl100: { award: { awardBody: 'Travel + Leisure', label: 'No. 1' } as OfficialAward },
  laliste: { award: { awardBody: 'LaListe', label: 'LaListe' } as OfficialAward },
  forbes5: { award: { awardBody: 'Forbes Travel Guide', label: 'Forbes Five-Star' } as OfficialAward, words: 'Five-Star' },
};
function AwardChoice({ id, label, n, on }: { id: AwardFilterId; label: string; n: number; on: boolean }) {
  const { colors } = useThemeColors();
  const m = FILTER_MARK[id];
  const words = { fontSize: 15, lineHeight: 20, fontWeight: on ? '800' as const : '600' as const, color: on ? '#FFFFFF' : colors.inkPrimary, flexShrink: 1 };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
      <AwardMark award={m.award} height={28} words={m.words ? null : <Text style={words} maxFontSizeMultiplier={1.5}>{t(label)}</Text>} />
      <Text style={words} maxFontSizeMultiplier={1.5}>{m.words ? `${t(m.words)} (${fmtNum(n)})` : fmtNum(n)}</Text>
    </View>
  );
}

export function MapChoices({ visible, startAt, onClose, onClear, count, scope, setScope, scopeBase, dining, awards, toggleAward, match, setMatch, regions, region, setRegion, picture, setPicture, tripName, clearTrip, cardOn, setCard, onDates, onPrices, priced, free, more, onList, canPick, children }: {
  visible: boolean;
  /** the line that is open when the sheet comes up (the trophy opens Awards) */
  startAt: string;
  onClose: () => void;
  onClear?: () => void;
  count: number;
  /** one of the three, or an award list a link opened the map on */
  scope: string;
  setScope: (s: MapHotelsScope) => void;
  /** the hotels the awards are counted in */
  scopeBase: Hotel[];
  dining: DiningMap;
  awards: AwardFilterId[];
  toggleAward: (id: AwardFilterId) => void;
  match: 'all' | 'any';
  setMatch: (m: 'all' | 'any') => void;
  regions: { id: string; label: string }[];
  region: string;
  setRegion: (id: string) => void;
  picture: MapStyleMode;
  setPicture: (m: MapStyleMode) => void;
  tripName?: string;
  clearTrip: () => void;
  cardOn: boolean;
  setCard?: (on: boolean) => void;
  onDates: () => void;
  onPrices: () => void;
  /** of the hotels on screen: priced, with rooms, not priced yet */
  priced: number;
  free: number;
  more: number;
  onList: () => void;
  /** Apple's or Google's map is there, so its picture can change */
  canPick: boolean;
  children?: React.ReactNode;
}) {
  const { colors } = useThemeColors();
  const dp = useDatePrices();
  const [open, setOpen] = useState(startAt);
  const [was, setWas] = useState(visible);
  if (was !== visible) {
    setWas(visible);
    if (visible) setOpen(startAt);
  }
  const row = (k: string) => ({ open: open === k, onToggle: () => setOpen((o) => (o === k ? '' : k)) });
  const dates = datesShort(dp.dates);
  const steps = priceSteps(dp);
  const anyPriced = Object.keys(dp.prices).length > 0;
  const listScope = AWARD_LISTS.some((l) => l.id === scope) ? scope : null;
  const awardCounts = useMemo(() => (visible && open === 'awards' ? new Map(AWARD_FILTERS.map((f) => [f.id, scopeBase.filter((h) => f.test(h, dining)).length])) : null), [visible, open, scopeBase, dining]);
  const names = [...(listScope ? [awardListName(listScope)] : []), ...awards.map((a) => AWARD_FILTERS.find((f) => f.id === a)?.label ?? '')];
  const scopes: Record<MapHotelsScope, string> = { all: t('Ours and all others'), visited: t('Verified by us'), saved: t('Shortlist') };
  const dot = (color: string, name: string) => (
    <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color }} />
      <Text style={{ fontSize: 14, color: colors.inkSecondary }}>{name}</Text>
    </View>
  );
  const then = (fn: () => void) => () => {
    onClose();
    setTimeout(fn, SHEET_GONE_MS);
  };
  return (
    <FilterSheet
      visible={visible}
      title={t('On this map')}
      onClose={onClose}
      onClear={onClear}
      done={count === 0 ? t('No hotels match') : count === 1 ? t('Show 1 hotel') : t('Show {0} hotels', { 0: count >= 4000 ? `${fmtNum(4000)}+` : fmtNum(count) })}
      first={() => (
        <Group>
          {tripName ? <LineRow icon="briefcase-outline" title={t('Trip')} value={tripName} selected end={<Pressable onPress={() => { selectionTick(); clearTrip(); }} hitSlop={12} accessibilityRole="button" accessibilityLabel={`${t('Clear')}: ${tripName}`}><Ionicons name="close-circle" size={22} color={colors.inkSecondary} /></Pressable>} /> : null}
          <LineRow icon="calendar-outline" title={t('Dates')} value={dates || t('Add dates')} selected={Boolean(dates)} onPress={() => { lightImpact(); onDates(); }} />
          {steps.length || dp.maxPerNight != null ? (
            <ChoiceRow
              icon="pricetag-outline"
              title={t('Price a night')}
              value={dp.maxPerNight == null ? t('Any') : t('Under {0}', { 0: shortMoney(dp.maxPerNight, dp.currency) })}
              chosen={dp.maxPerNight != null}
              {...row('price')}
              choices={[null, ...steps].map((s) => ({ k: String(s), label: s == null ? t('Any price') : t('Under {0}', { 0: shortMoney(s, dp.currency) }), on: dp.maxPerNight === s, onPress: () => setMaxPerNight(s) }))}
            />
          ) : (
            <LineRow icon="pricetag-outline" title={t('Price a night')} sub={t('Turn on live prices first')} value={t('Any')} onPress={() => { lightImpact(); onDates(); }} />
          )}
          <ChoiceRow
            icon="trophy-outline"
            title={t('Awards')}
            many
            value={names.length ? names.join(', ') : t('Any')}
            chosen={names.length > 0}
            {...row('awards')}
            choices={[
              ...(listScope ? [{ k: listScope, label: awardListName(listScope), on: true, onPress: () => setScope('all') }] : []),
              ...AWARD_FILTERS.filter((f) => awards.includes(f.id) || awardCounts?.get(f.id)).map((f) => ({ k: f.id, label: `${t(f.label)} (${fmtNum(awardCounts?.get(f.id) ?? 0)})`, face: <AwardChoice id={f.id} label={f.label} n={awardCounts?.get(f.id) ?? 0} on={awards.includes(f.id)} />, on: awards.includes(f.id), onPress: () => toggleAward(f.id) })),
            ]}
          >
            {awards.length > 1 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ fontSize: 15, color: colors.inkSecondary }}>{t('Show hotels with')}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {(['all', 'any'] as const).map((m) => (
                    <Pressable key={m} onPress={() => { selectionTick(); setMatch(m); }} accessibilityRole="radio" accessibilityState={{ selected: match === m }} style={[st.match, { borderColor: match === m ? ORANGE : colors.border }]}>
                      <Text style={{ fontSize: 15, fontWeight: match === m ? '800' : '600', color: colors.inkPrimary }}>{t(m === 'all' ? 'all of these' : 'any of these')}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
          </ChoiceRow>
          <ChoiceRow
            icon="business-outline"
            title={t('Hotels')}
            value={listScope ? t('All') : scopes[scope as MapHotelsScope]}
            chosen={scope === 'visited' || scope === 'saved'}
            {...row('hotels')}
            choices={(['all', 'visited', 'saved'] as const).map((s) => ({ k: s, label: scopes[s], on: scope === s, onPress: () => setScope(s) }))}
          >
            {/* what the pins' colours mean */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6 }}>
              {dot('#EA580C', t('Verified'))}
              {dot('#9A3412', t('Global'))}
              {dot('#E11D48', t('Saved'))}
            </View>
          </ChoiceRow>
        </Group>
      )}
      second={() => (
        <>
          <Group>
            <ChoiceRow icon="location-outline" title={t('Where')} value={t(regions.find((r) => r.id === region)?.label ?? 'World')} chosen={region !== 'world'} {...row('where')} choices={regions.map((r) => ({ k: r.id, label: t(r.label), on: r.id === region, onPress: () => setRegion(r.id) }))} />
            {canPick ? <ChoiceRow icon="layers-outline" title={t('Map picture')} value={mapPictureName(picture)} {...row('picture')} choices={(['hybrid', 'satellite', 'standard'] as const).map((m) => ({ k: m, label: mapPictureName(m), on: m === picture, onPress: () => setPicture(m) }))} /> : null}
            <LineRow icon="list-outline" title={t('See them as a list')} onPress={then(onList)} />
          </Group>
          <Group>
            <SwitchRow
              icon="cash-outline"
              title={t('Show live prices')}
              sub={dp.loading ? t('Checking prices…') : dp.busy ? t('Live prices are busy right now. Try again later.') : priced ? t('{0} · {1} of {2} free', { 0: dates, 1: free, 2: priced }) : undefined}
              on={anyPriced || dp.loading}
              onChange={(v) => {
                if (!v) clearDatePrices();
                else if (dp.dates) onPrices();
                else onDates();
              }}
            />
            {anyPriced && more > 0 && !dp.loading ? <LineRow icon="refresh" title={t('Price {0} more here', { 0: more })} chevron={false} onPress={() => { lightImpact(); onPrices(); }} /> : null}
            {setCard ? <SwitchRow icon="card-outline" title={t('Show the hotel card')} on={cardOn} onChange={setCard} /> : null}
          </Group>
        </>
      )}
    >
      {children}
    </FilterSheet>
  );
}

const st = StyleSheet.create({
  // Android: not `elevation`, whose shadow stayed behind as a grey box while the next page faded in over the map (30 Dec 2026)
  lift: process.env.EXPO_OS === 'android' ? { boxShadow: '0 3px 10px rgba(0, 0, 0, 0.22)' } : { shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  bar: { flexDirection: 'row', alignItems: 'center', minHeight: 50, borderRadius: 25, borderWidth: StyleSheet.hairlineWidth },
  barMain: { flex: 1, minWidth: 0, minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 16 },
  barDates: { minHeight: 50, flexShrink: 0, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12 },
  barFilter: { minHeight: 50, minWidth: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 12 },
  card: { flexDirection: 'row', gap: 13, padding: 11, borderRadius: 24, borderWidth: StyleSheet.hairlineWidth },
  act: { width: 46, height: 44, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 8, borderRadius: 18, minHeight: 74 },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: 26, borderWidth: 1, paddingHorizontal: 16 },
  match: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 22, borderWidth: 1.5 },
});
