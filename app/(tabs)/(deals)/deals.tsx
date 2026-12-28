import { LaptopPlace, LaptopTop } from '../../../components/LaptopTop';
import { useLaptop } from '../../../lib/laptop';
import { Ionicons } from '../../../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { DealWall } from '../../../components/DealWall';
import { FullTop, TAB_ORANGE } from '../../../components/FullPage';
import { PressableBounce } from '../../../components/Motion';
import { FullFrame, Heading, SearchField, useRoom, useTeal } from '../../../components/SmallPageParts';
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
 * Deals: the same shelves as uncharteditinerary.com/links, a tab for each, as a wall of photos and colours
 * (components/DealWall.tsx).
 */
type Shelf = { id: string; /** its tab */ short: string; title: string; sub: string; test: (d: AffiliateDeal) => boolean };
const txt = (d: AffiliateDeal) => `${d.category || ''} ${d.title || ''}`;
const SHELVES: Shelf[] = [
  { id: 'trip', short: 'For your trip', title: 'For your trip', sub: "Data, money, transfers and tours once you're there.", test: (d) => d.category !== 'Our sites' && /esim|connect|tour|experience|travel money|transfer/i.test(txt(d)) },
  { id: 'getting', short: 'Getting there', title: 'Getting there: points, cards & booking', sub: 'The cards, points and booking sites that pay for the next stay.', test: (d) => /points|card|hotels? & booking|booking|flight(s)?$|kiwi/i.test(txt(d)) && !/pillow|earplug|comfort/i.test(txt(d)) },
  { id: 'packing', short: 'Packing', title: 'Packing for the trip', sub: 'What goes in the case: chargers, trackers, beach kit and comfort for the flight.', test: (d) => /luggage|packing|beach|resort|gadget|tech|comfort/i.test(d.category || '') },
  { id: 'kit', short: 'Our kit', title: 'Our filming kit', sub: 'The cameras and microphones behind every hotel film.', test: (d) => /camera/i.test(d.category || '') },
  { id: 'other', short: 'Other perks', title: 'Other perks', sub: "Useful offers that aren't about travel.", test: () => true },
];
/** a photo for each shelf, for the top half of a phone folded like a laptop */
const SHELF_PHOTO: Record<string, string> = { trip: 'thailand', getting: 'japan', packing: 'maldives', kit: 'norway', other: 'greece' };
/** the partners' texts use long dashes, which we don't */
const plain = (s: string) => s.replace(/\s*[—–]\s*/g, ', ');
/** Links back to our own site or app aren't deals: people are already here (Oliver, 28 Dec 2026: "redundant"). */
const OWN_SITE = /(^|\/\/)([a-z0-9-]+\.)?(uncharteditinerary\.com|stayodds\.com)(\/|$)/i;
/** "Agoda Hotel Partner (via Travelpayouts)" reads like admin notes: show the plain name. */
const cleanTitle = (t: string) =>
  String(t || '').replace(/\s*\(via Travelpayouts\)/i, '').replace(/\s+Hotel Partner\b/i, '').replace(/\s+Partner Program(me)?\b/i, '').trim();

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
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lap = useLaptop();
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
    const list = deals.filter((d) => d.category !== 'Our sites' && !OWN_SITE.test(d.url || '')).sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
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
  const wall = (items: AffiliateDeal[]) => (inner > 0 ? <DealWall items={items} w={inner} nameOf={(d) => cleanTitle(d.title)} aboutOf={(d) => (d.description ? plain(d.description) : '')} copiedId={copiedId} onCopy={(d) => void copy(d)} /> : null);
  // the other things this page does, as buttons rather than a list to read
  const help = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      <Pill icon="search-outline" title={t('Search all deals')} onPress={() => { setSearching(true); scroll.current?.scrollTo({ y: 0, animated: true }); }} />
      <Pill icon="bed-outline" title={t('Ask us to review a resort')} onPress={() => setRequestOpen(true)} />
      <Pill icon="mail-outline" title={t('Contact us')} onPress={() => openExternalUrl(BRAND.contactUrl)} />
      <Pill icon="chatbubble-outline" title={t('Send feedback')} onPress={() => setFeedbackOpen(true)} />
      <Pill icon="help-circle-outline" title={t('Questions and scoring')} onPress={() => openExternalUrl(BRAND.faqUrl)} />
      <Pill icon="information-circle-outline" title={t('About us')} onPress={() => openExternalUrl(BRAND.aboutUrl)} />
    </View>
  );
  const shown = searching ? found : on;

  return (
    <>
    <ScrollView
      ref={scroll}
      onLayout={onRoom}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      style={[{ flex: 1, backgroundColor: colors.sand }, lap.body]}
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
      ) : null}

      {shown.map((sh) => (
        <View key={sh.id} style={{ gap: 10 }}>
          {searching || shown.length > 1 ? <Heading title={t(sh.title)} /> : null}
          {wall(sh.items)}
        </View>
      ))}
      {searching && !found.length ? <Text style={{ color: colors.inkSecondary, textAlign: 'center', padding: 24, fontSize: 16 }}>{t('Nothing matches that search.')}</Text> : null}
      {searching ? null : help}

      <Text style={{ color: colors.inkSecondary, fontSize: 13, lineHeight: 18 }}>
        {t(
          'Some links here are affiliate or referral links. If you book or buy through them, The Uncharted Itinerary may earn a small commission at no extra cost to you. As an Amazon Associate, we earn from qualifying purchases.'
        )}
      </Text>

      <RequestResortModal visible={requestOpen} onClose={() => setRequestOpen(false)} />
      <QuickFeedbackModal visible={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </ScrollView>
    <LaptopTop lap={lap}><LaptopPlace k={SHELF_PHOTO[searching ? 'other' : (on[0]?.id ?? 'trip')]} title={searching ? t('Deals') : t(on[0]?.short ?? 'Deals')} sub={searching ? undefined : on[0] ? t(on[0].sub) : undefined} /></LaptopTop>
    </>
  );
}

function Pill({ icon, title, onPress }: { icon: string; title: string; onPress: () => void }) {
  const { colors, isDark } = useThemeColors();
  return (
    <PressableBounce scaleTo={0.95} onPress={onPress} accessibilityRole="button" style={{ minHeight: 46, borderRadius: 23, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: isDark ? '#2B2521' : '#FFFFFF' }}>
      <Ionicons name={icon as never} size={18} color={isDark ? '#FF8B5E' : '#E8501A'} />
      <Text style={{ color: colors.inkPrimary, fontSize: 15.5, fontWeight: '700' }} maxFontSizeMultiplier={1.3}>{title}</Text>
    </PressableBounce>
  );
}

export default lazyTab(withSimple('deals', DealsScreen, SimpleDeals, dealsAsked));
