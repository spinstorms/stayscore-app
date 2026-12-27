import { Ionicons } from '../../../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useRef, useState } from 'react';
import { Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { FullTop, Group, LineRow, TAB_ORANGE } from '../../../components/FullPage';
import { PressableBounce } from '../../../components/Motion';
import { FullFrame, Heading, SearchField, useDeepOrange, useRoom, useTeal } from '../../../components/SmallPageParts';
import { Text } from '../../../lib/TText';
import { useLocalSearchParams } from 'expo-router';
import { withSimple } from '../../../components/SimplePages';
import { SimpleDeals } from '../../../components/SimplePagesMore';
import { lazyTab } from '../../../components/LazyTab';
import { QuickFeedbackModal, RequestResortModal } from '../../../components/SupportModals';
import { openExternalUrl } from '../../../lib/api';
import { BRAND } from '../../../lib/brand';
import { t } from '../../../lib/i18n';
import { useAdaptiveLayout } from '../../../lib/layout';
import { useStayOdds } from '../../../lib/store';
import { useThemeColors } from '../../../lib/theme';
import type { AffiliateDeal } from '../../../lib/types';

/**
 * Deals: the same shelves as uncharteditinerary.com/links, a tab for each. The first code on a shelf is big, with one tap
 * to copy it, and everything else is a line.
 */
type Shelf = { id: string; /** its tab */ short: string; title: string; sub: string; test: (d: AffiliateDeal) => boolean };
const txt = (d: AffiliateDeal) => `${d.category || ''} ${d.title || ''}`;
const SHELVES: Shelf[] = [
  { id: 'trip', short: 'For your trip', title: 'For your trip', sub: "Data, money, transfers and tours once you're there.", test: (d) => d.category !== 'Our sites' && /esim|connect|tour|experience|travel money|transfer/i.test(txt(d)) },
  { id: 'getting', short: 'Getting there', title: 'Getting there: points, cards & booking', sub: 'The cards, points and booking sites that pay for the next stay.', test: (d) => /points|card|hotels? & booking|booking|flight(s)?$|kiwi/i.test(txt(d)) && !/pillow|earplug|comfort/i.test(txt(d)) },
  { id: 'packing', short: 'Packing', title: 'Packing for the trip', sub: 'What goes in the case: chargers, trackers, beach kit and comfort for the flight.', test: (d) => /luggage|packing|beach|resort|gadget|tech|comfort/i.test(d.category || '') },
  { id: 'kit', short: 'Our kit', title: 'Our filming kit', sub: 'The cameras and microphones behind every hotel film.', test: (d) => /camera/i.test(d.category || '') },
  { id: 'us', short: 'From us', title: 'From us', sub: 'Our free hotel tools and guides.', test: (d) => d.category === 'Our sites' },
  { id: 'other', short: 'Other perks', title: 'Other perks', sub: "Useful offers that aren't about travel.", test: () => true },
];
/** the partners' texts use long dashes, which we don't */
const plain = (s: string) => s.replace(/\s*[—–]\s*/g, ', ');
/** Old video descriptions linked to our own sites; those aren't deals. */
const OWN_SITE = /(^|\/\/)([a-z0-9-]+\.)?(uncharteditinerary\.com|stayodds\.com)(\/|$)/i;
/** "Agoda Hotel Partner (via Travelpayouts)" reads like admin notes: show the plain name. */
const cleanTitle = (t: string) =>
  String(t || '').replace(/\s*\(via Travelpayouts\)/i, '').replace(/\s+Hotel Partner\b/i, '').replace(/\s+Partner Program(me)?\b/i, '').trim();
const MONO = ['#E8501A', '#1F3A5F', '#0F766E', '#7C3AED', '#B45309', '#BE185D', '#334155'];

function monogram(title: string) {
  const s = String(title || '?').replace(/^the\s+/i, '');
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { letter: (s.match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase(), colour: MONO[h % MONO.length] };
}

function shelfOf(d: AffiliateDeal): string {
  for (const sh of SHELVES) if (sh.test(d)) return sh.id;
  return 'other';
}

/** what a link to the full page wants (withSimple) */
export const dealsAsked = (p: Record<string, string | undefined>) => [p.shelf, p.find].filter(Boolean).join('|');

export function DealsScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { deals, refreshing, refresh } = useStayOdds();
  const { horizontalPadding } = useAdaptiveLayout();
  const { colors } = useThemeColors();
  const teal = useTeal();
  const [room, onRoom] = useRoom();
  const inner = Math.min(room, 1100) - horizontalPadding * 2;
  const wide = inner >= 680;
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  // from the simple page: one or two shelves (shelf=kit,packing), or a word to look for (find=esim)
  const params = useLocalSearchParams<{ shelf?: string; find?: string }>();
  const [query, setQuery] = useState(params.find ?? '');
  const [searching, setSearching] = useState(Boolean(params.find));
  const [active, setActive] = useState<string | null>(params.shelf || null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  // a second link while the page is already open
  const now = dealsAsked(params);
  const [seen, setSeen] = useState(now);
  if (now !== seen) {
    setSeen(now);
    if (now) {
      setQuery(params.find ?? '');
      setSearching(Boolean(params.find));
      setActive(params.shelf || null);
    }
  }

  const shelves = useMemo(() => {
    const list = deals.filter((d) => d.category === 'Our sites' || !OWN_SITE.test(d.url || '')).sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
    return SHELVES.map((sh) => ({ ...sh, items: list.filter((d) => shelfOf(d) === sh.id) })).filter((sh) => sh.items.length);
  }, [deals]);
  const asked = active?.split(',') ?? [];
  const open = shelves.filter((sh) => asked.includes(sh.id));
  const on = open.length ? open : shelves.slice(0, 1);
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return shelves;
    return shelves
      .map((sh) => ({ ...sh, items: sh.items.filter((d) => [d.title, d.category, d.badge, d.description, d.promoCode].filter(Boolean).join(' ').toLowerCase().includes(q)) }))
      .filter((sh) => sh.items.length);
  }, [shelves, query]);

  const copy = async (d: AffiliateDeal) => {
    if (!d.promoCode) return;
    await Clipboard.setStringAsync(d.promoCode);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopiedId(d.id);
    setTimeout(() => setCopiedId((p) => (p === d.id ? null : p)), 1800);
  };
  const row = (d: AffiliateDeal) => <DealRow key={d.id} d={d} copied={copiedId === d.id} onCopy={() => void copy(d)} />;

  const help = (
    <Group key="help">
      <LineRow icon="search-outline" title={t('Search all deals')} onPress={() => { setSearching(true); scroll.current?.scrollTo({ y: 0, animated: true }); }} />
      <LineRow icon="bed-outline" title={t('Ask us to review a resort')} onPress={() => setRequestOpen(true)} />
      <LineRow icon="mail-outline" title={t('Contact us')} onPress={() => openExternalUrl(BRAND.contactUrl)} />
      <LineRow icon="chatbubble-outline" title={t('Send feedback')} onPress={() => setFeedbackOpen(true)} />
      <LineRow icon="help-circle-outline" title={t('Questions and scoring')} onPress={() => openExternalUrl(BRAND.faqUrl)} />
      <LineRow icon="information-circle-outline" title={t('About us')} onPress={() => openExternalUrl(BRAND.aboutUrl)} />
    </Group>
  );

  let left: React.ReactNode;
  let right: React.ReactNode;
  if (searching) {
    left = found.length ? (
      found.map((sh) => <View key={sh.id} style={{ gap: 10 }}><Heading title={t(sh.title)} /><Group>{sh.items.map(row)}</Group></View>)
    ) : (
      <Text style={{ color: colors.inkSecondary, textAlign: 'center', padding: 24, fontSize: 16 }}>{t('Nothing matches that search.')}</Text>
    );
    right = null;
  } else if (on.length > 1) {
    left = on.map((sh) => <View key={sh.id} style={{ gap: 10 }}><Heading title={t(sh.title)} sub={t(sh.sub)} /><Group>{sh.items.map(row)}</Group></View>);
    right = help;
  } else if (on.length) {
    const first = on[0].items.find((d) => d.promoCode);
    const others = on[0].items.filter((d) => d !== first);
    const card = first ? <BigDeal key="big" d={first} copied={copiedId === first.id} onCopy={() => void copy(first)} /> : null;
    const list = others.length ? <Group key="list">{others.map(row)}</Group> : null;
    const both = Boolean(wide && card && list);
    left = both ? list : <>{card}{list}</>;
    right = both ? <>{card}{help}</> : help;
  } else {
    left = help;
    right = null;
  }

  return (
    <ScrollView
      ref={scroll}
      onLayout={onRoom}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      style={{ flex: 1, backgroundColor: colors.sand }}
      contentContainerStyle={{ paddingHorizontal: horizontalPadding, paddingTop: 8, paddingBottom: 48, gap: 16, width: '100%', maxWidth: 1100, alignSelf: 'center' }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={TAB_ORANGE} />}
    >
      {embedded ? <FullFrame /> : null}
      <FullTop
        page="deals"
        title="Deals"
        tab={!embedded}
        edge={horizontalPadding}
        tabs={shelves.map((sh) => ({ k: sh.id, n: sh.short }))}
        value={searching ? '' : (on[0]?.id ?? '')}
        onChange={(k) => { setActive(k); setSearching(false); setQuery(''); }}
        style={{ paddingBottom: 0 }}
      />
      {searching ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}><SearchField value={query} onChange={setQuery} autoFocus={!params.find} placeholder={t('Search Holafly, Amex, Insta360…')} /></View>
          <PressableBounce onPress={() => { setSearching(false); setQuery(''); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: teal, fontSize: 16, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{t('Done')}</Text>
          </PressableBounce>
        </View>
      ) : on.length === 1 ? (
        <Text style={{ fontSize: 15.5, lineHeight: 21, color: colors.inkSecondary }}>{t(on[0].sub)}</Text>
      ) : null}

      <View style={wide && right ? { flexDirection: 'row', gap: 16, alignItems: 'flex-start' } : { gap: 16 }}>
        {wide && right ? (
          <>
            <View style={{ flex: 1.2, minWidth: 0, gap: 16 }}>{left}</View>
            <View style={{ flex: 1, minWidth: 0, gap: 16 }}>{right}</View>
          </>
        ) : (
          <>{left}{right}</>
        )}
      </View>

      <Text style={{ color: colors.inkSecondary, fontSize: 13, lineHeight: 18 }}>
        {t(
          'Some links here are affiliate or referral links. If you book or buy through them, The Uncharted Itinerary may earn a small commission at no extra cost to you. As an Amazon Associate, we earn from qualifying purchases.'
        )}
      </Text>

      <RequestResortModal visible={requestOpen} onClose={() => setRequestOpen(false)} />
      <QuickFeedbackModal visible={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </ScrollView>
  );
}

function Mono({ title, size }: { title: string; size: number }) {
  const m = monogram(title);
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: m.colour, alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: size * 0.42 }} maxFontSizeMultiplier={1}>{m.letter}</Text>
    </View>
  );
}

const getWord = (d: AffiliateDeal) => (d.section === 'Shopping & Gear' ? t('See it') : t('Get'));

/** The shelf's first code: everything it says, the code, and one orange button to copy it. */
function BigDeal({ d, copied, onCopy }: { d: AffiliateDeal; copied: boolean; onCopy: () => void }) {
  const { colors, isDark } = useThemeColors();
  const teal = useTeal();
  return (
    <View style={[s.big, { backgroundColor: isDark ? '#1F1B18' : '#FFFFFF', borderColor: isDark ? '#3A322B' : '#EADDCD' }]}>
      <PressableBounce scaleTo={0.98} onPress={() => openExternalUrl(d.url)} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 13 }}>
        <Mono title={d.title} size={46} />
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={{ color: colors.inkPrimary, fontSize: 21, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3 }}>{cleanTitle(d.title)}</Text>
          {d.description ? <Text style={{ color: colors.inkSecondary, fontSize: 15.5, lineHeight: 21 }}>{plain(d.description)}</Text> : null}
        </View>
      </PressableBounce>
      <View style={[s.codeBox, { backgroundColor: isDark ? '#33231A' : '#FFEFE7' }]}>
        <Text selectable style={[s.code, { color: colors.inkPrimary, fontSize: 20, flexGrow: 1, flexShrink: 1 }]} maxFontSizeMultiplier={1.4}>{d.promoCode}</Text>
        <PressableBounce scaleTo={0.95} onPress={onCopy} accessibilityRole="button" accessibilityLabel={`${t('Copy code')} ${d.promoCode}`} style={[s.copy, { backgroundColor: copied ? '#15803D' : '#D9480F' }]}>
          <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }} maxFontSizeMultiplier={1.4}>{copied ? t('Copied ✓') : t('Copy code')}</Text>
        </PressableBounce>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 }}>
        {d.badge ? <Text style={{ flexShrink: 1, color: colors.inkSecondary, fontSize: 14.5, fontWeight: '600' }}>{d.badge}</Text> : <View />}
        <PressableBounce scaleTo={0.96} onPress={() => openExternalUrl(d.url)} accessibilityRole="link" accessibilityLabel={`${getWord(d)} ${cleanTitle(d.title)}`} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Text style={{ color: teal, fontSize: 16.5, fontWeight: '800' }}>{getWord(d)}</Text>
          <Ionicons name="open-outline" size={17} color={teal} />
        </PressableBounce>
      </View>
    </View>
  );
}

function DealRow({ d, copied, onCopy }: { d: AffiliateDeal; copied: boolean; onCopy: () => void }) {
  const { colors, isDark } = useThemeColors();
  const teal = useTeal();
  const orange = useDeepOrange();
  return (
    <PressableBounce scaleTo={0.98} onPress={() => openExternalUrl(d.url)} style={s.row} accessibilityRole="link">
      <Mono title={d.title} size={42} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ color: colors.inkPrimary, fontWeight: '700', fontSize: 16.5, lineHeight: 21 }}>{cleanTitle(d.title)}</Text>
        {d.description ? <Text style={{ color: colors.inkSecondary, fontSize: 14.5, lineHeight: 19 }} numberOfLines={3}>{plain(d.description)}</Text> : null}
        {d.badge ? <Text style={{ color: orange, fontSize: 13.5, fontWeight: '700', marginTop: 1 }}>{d.badge}</Text> : null}
        {d.promoCode ? (
          <PressableBounce scaleTo={0.95} wrapStyle={{ marginTop: 6, alignSelf: 'flex-start' }} accessibilityRole="button" onPress={onCopy} style={[s.small, { backgroundColor: isDark ? '#33231A' : '#FFEFE7' }]} accessibilityLabel={`${t('Copy code')} ${d.promoCode}`}>
            <Text style={[s.code, { color: colors.inkPrimary, fontSize: 15, flexShrink: 1 }]}>{d.promoCode}</Text>
            <Text style={{ color: copied ? (isDark ? '#4ADE80' : '#15803D') : orange, fontWeight: '800', fontSize: 14.5 }}>{copied ? t('Copied ✓') : t('Copy')}</Text>
          </PressableBounce>
        ) : null}
      </View>
      <Text style={{ color: teal, fontWeight: '800', fontSize: 16 }} maxFontSizeMultiplier={1.4}>{getWord(d)}</Text>
    </PressableBounce>
  );
}

const s = StyleSheet.create({
  big: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 16, paddingBottom: 6, gap: 14 },
  codeBox: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, borderRadius: 16, paddingLeft: 16, paddingRight: 8, paddingVertical: 8 },
  code: { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontWeight: '900', letterSpacing: 1 },
  copy: { minHeight: 44, borderRadius: 13, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 66, paddingHorizontal: 14, paddingVertical: 12 },
  small: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 44, borderRadius: 12, paddingHorizontal: 13 },
});

export default lazyTab(withSimple('deals', DealsScreen, SimpleDeals, dealsAsked));
