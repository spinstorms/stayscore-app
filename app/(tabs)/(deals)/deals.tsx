import { Ionicons } from '../../../lib/SystemIcon';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { PressableBounce } from '../../../components/Motion';
import { Text, TextInput } from '../../../lib/TText';
import { useLocalSearchParams } from 'expo-router';
import { FullPageBar } from '../../../components/SimplePageBar';
import { withSimple } from '../../../components/SimplePages';
import { SimpleDeals } from '../../../components/SimplePagesMore';
import { lazyTab } from '../../../components/LazyTab';
import { QuickFeedbackModal, RequestResortModal } from '../../../components/SupportModals';
import { UnchartedHubBar } from '../../../components/UnchartedHubBar';
import { openExternalUrl } from '../../../lib/api';
import { BRAND } from '../../../lib/brand';
import { t } from '../../../lib/i18n';
import { useAdaptiveLayout } from '../../../lib/layout';
import { useStayOdds } from '../../../lib/store';
import { useThemeColors } from '../../../lib/theme';
import type { AffiliateDeal } from '../../../lib/types';
import { dkTone } from '../../../lib/appearance';

/**
 * Deals: the same design as uncharteditinerary.com/links: five shelves grouped by what each offer is for,
 * with any discount code shown on its own row (copy, then tap through).
 */
type Shelf = { id: string; title: string; sub: string; test: (d: AffiliateDeal) => boolean };
const txt = (d: AffiliateDeal) => `${d.category || ''} ${d.title || ''}`;
const SHELVES: Shelf[] = [
  { id: 'trip', title: 'For your trip', sub: "Data, money, transfers and tours once you're there.", test: (d) => d.category !== 'Our sites' && /esim|connect|tour|experience|travel money|transfer/i.test(txt(d)) },
  { id: 'getting', title: 'Getting there: points, cards & booking', sub: 'The cards, points and booking sites that pay for the next stay.', test: (d) => /points|card|hotels? & booking|booking|flight(s)?$|kiwi/i.test(txt(d)) && !/pillow|earplug|comfort/i.test(txt(d)) },
  { id: 'packing', title: 'Packing for the trip', sub: 'What goes in the case: chargers, trackers, beach kit and comfort for the flight.', test: (d) => /luggage|packing|beach|resort|gadget|tech|comfort/i.test(d.category || '') },
  { id: 'kit', title: 'Our filming kit', sub: 'The cameras and microphones behind every hotel film.', test: (d) => /camera/i.test(d.category || '') },
  { id: 'us', title: 'From us', sub: 'Our free hotel tools and guides.', test: (d) => d.category === 'Our sites' },
  { id: 'other', title: 'Other perks', sub: "Useful offers that aren't about travel.", test: () => true },
];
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
  const { isDark } = useThemeColors();
  const c = {
    page: isDark ? dkTone('#17120F') : '#FBF7F2',
    card: isDark ? dkTone('#1E1915') : '#FFFFFF',
    line: isDark ? dkTone('#3A302A') : '#EADFD3',
    ink: isDark ? '#F5EEE8' : '#1F1A16',
    sub: isDark ? '#C9BBAF' : '#6B6158',
    soft: isDark ? dkTone('#2A211B') : '#FFF1E8',
    coral: '#E8501A',
  };
  // from the simple page: one or two shelves (shelf=kit,packing), or a word to look for (find=esim)
  const params = useLocalSearchParams<{ shelf?: string; find?: string }>();
  const [query, setQuery] = useState(params.find ?? '');
  const [active, setActive] = useState<string | null>(params.shelf || null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return deals
      .filter((d) => (d.category === 'Our sites' || !OWN_SITE.test(d.url || '')))
      .filter((d) => !q || [d.title, d.category, d.badge, d.description, d.promoCode].filter(Boolean).join(' ').toLowerCase().includes(q))
      .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  }, [deals, query]);

  const shelves = useMemo(
    () =>
      SHELVES.map((sh) => ({
        ...sh,
        items: filtered.filter((d) => shelfOf(d) === sh.id),
      })).filter((sh) => sh.items.length && (!active || active.split(',').includes(sh.id))),
    [filtered, active]
  );

  const copy = async (d: AffiliateDeal) => {
    if (!d.promoCode) return;
    await Clipboard.setStringAsync(d.promoCode);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopiedId(d.id);
    setTimeout(() => setCopiedId((p) => (p === d.id ? null : p)), 1800);
  };

  const Mono = ({ title, size = 44 }: { title: string; size?: number }) => {
    const m = monogram(title);
    return (
      <View style={[s.mono, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: m.colour }]} accessibilityElementsHidden>
        <Text style={[s.monoText, { fontSize: size * 0.4 }]}>{m.letter}</Text>
      </View>
    );
  };

  return (
    <ScrollView keyboardDismissMode="on-drag"
      style={{ flex: 1, backgroundColor: c.page }}
      contentContainerStyle={{ paddingBottom: 48 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={c.coral} />}
    >
      {!embedded ? (
        <View style={{ paddingHorizontal: horizontalPadding }}>
          <UnchartedHubBar active="deals" />
        </View>
      ) : null}

      <View style={{ paddingHorizontal: horizontalPadding, paddingTop: 10, gap: 6 }}>
        <FullPageBar page="deals" noWatch style={{ marginBottom: 6 }} />
        <Text style={[s.kicker, { color: c.coral }]}>{t('DEALS')}</Text>
        <Text style={[s.h1, { color: c.ink }]} accessibilityRole="header">
          {t('The travel perks and kit we actually use')}
        </Text>
        <Text style={[s.lead, { color: c.sub }]}>
          {t('Discount codes, points cards and the cameras behind our hotel films. Only things we use ourselves.')}
        </Text>
      </View>

      {/* shelf chips + search */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.chips, { paddingHorizontal: horizontalPadding }]}>
        <PressableBounce scaleTo={0.94} accessibilityRole="button" onPress={() => setActive(null)} style={[s.chip, { borderColor: c.line, backgroundColor: !active ? c.ink : c.card }]}>
          <Text style={[s.chipText, { color: !active ? c.page : c.ink }]}>{t('All')}</Text>
        </PressableBounce>
        {SHELVES.filter((sh) => deals.some((d) => (d.category === 'Our sites' || !OWN_SITE.test(d.url || '')) && shelfOf(d) === sh.id)).map((sh) => {
          const on = !!active?.split(',').includes(sh.id);
          return (
            <PressableBounce scaleTo={0.94} accessibilityRole="button"
              key={sh.id}
              onPress={() => setActive(on && active === sh.id ? null : sh.id)}
              style={[s.chip, { borderColor: c.line, backgroundColor: on ? c.ink : c.card }]}
              accessibilityState={{ selected: on }}
            >
              <Text style={[s.chipText, { color: on ? c.page : c.ink }]}>{t(sh.title)}</Text>
            </PressableBounce>
          );
        })}
      </ScrollView>
      <View style={[s.search, { marginHorizontal: horizontalPadding, borderColor: c.line, backgroundColor: c.card }]}>
        <Ionicons name="search" size={16} color={c.sub} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('Search Holafly, Amex, Insta360…')}
          placeholderTextColor={c.sub}
          style={{ flex: 1, color: c.ink, fontSize: 14.5, fontWeight: '600' }}
        />
        {query ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('Clear search')} onPress={() => setQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={c.sub} />
          </Pressable>
        ) : null}
      </View>

      {!shelves.length ? (
        <Text style={{ color: c.sub, textAlign: 'center', padding: 28 }}>{t('Nothing matches that search.')}</Text>
      ) : null}

      {shelves.map((sh) => (
        <View key={sh.id} style={{ marginTop: 22 }}>
          <View style={{ paddingHorizontal: horizontalPadding, marginBottom: 10 }}>
            <Text style={[s.h2, { color: c.ink }]} accessibilityRole="header">
              {t(sh.title)}
            </Text>
            <Text style={{ color: c.sub, fontSize: 13.5, marginTop: 2 }}>{t(sh.sub)}</Text>
          </View>

          {(
            <View style={[s.list, { marginHorizontal: horizontalPadding, backgroundColor: c.card, borderColor: c.line }]}>
              {sh.items.map((d, i) => (
                <Pressable
                  key={d.id}
                  onPress={() => openExternalUrl(d.url)}
                  style={[s.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }]}
                  accessibilityRole="link"
                >
                  <Mono title={d.title} size={40} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15 }} numberOfLines={2}>
                      {cleanTitle(d.title)}
                    </Text>
                    {d.description ? (
                      <Text style={{ color: c.sub, fontSize: 13, lineHeight: 18, marginTop: 2 }} numberOfLines={2}>
                        {d.description}
                      </Text>
                    ) : null}
                    {d.badge ? (
                      <Text style={[s.badge, { color: c.coral, backgroundColor: c.soft }]}>{d.badge}</Text>
                    ) : null}
                    {d.promoCode ? (
                      <PressableBounce scaleTo={0.94} wrapStyle={{ marginTop: 8, alignSelf: 'flex-start' }} accessibilityRole="button" onPress={() => void copy(d)} style={[s.code, { backgroundColor: c.soft, gap: 10 }]} accessibilityLabel={`${t('Copy code')} ${d.promoCode}`}>
                        <Text style={[s.codeText, { color: c.ink, fontSize: 14 }]}>{d.promoCode}</Text>
                        <View style={[s.copyBtn, { paddingVertical: 5, backgroundColor: copiedId === d.id ? '#16A34A' : c.ink }]}>
                          <Text style={{ color: copiedId === d.id ? '#FFFFFF' : c.page, fontWeight: '800', fontSize: 12 }}>
                            {copiedId === d.id ? t('Copied ✓') : t('Copy')}
                          </Text>
                        </View>
                      </PressableBounce>
                    ) : null}
                  </View>
                  <View style={[s.get, { borderColor: c.ink }]}>
                    <Text style={{ color: c.ink, fontWeight: '800', fontSize: 13 }}>
                      {d.section === 'Shopping & Gear' ? t('See it') : t('Get')} ↗
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ))}

      {/* footer */}
      <View style={{ paddingHorizontal: horizontalPadding, marginTop: 28, gap: 12 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <PressableBounce scaleTo={0.94} accessibilityRole="button" onPress={() => setRequestOpen(true)} style={[s.footBtn, { backgroundColor: c.coral, borderColor: c.coral }]}>
            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>+ {t('Request a Resort')}</Text>
          </PressableBounce>
          <PressableBounce scaleTo={0.94} accessibilityRole="button" onPress={() => setFeedbackOpen(true)} style={[s.footBtn, { backgroundColor: c.card, borderColor: c.line }]}>
            <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13 }}>{t('Send Feedback')}</Text>
          </PressableBounce>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          <Pressable accessibilityRole="button" onPress={() => openExternalUrl(BRAND.aboutUrl)}>
            <Text style={{ color: c.sub, fontSize: 13, fontWeight: '700' }}>{t('About us')} ↗</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => openExternalUrl(BRAND.faqUrl)}>
            <Text style={{ color: c.sub, fontSize: 13, fontWeight: '700' }}>{t('FAQ & scoring')} ↗</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => openExternalUrl(BRAND.contactUrl)}>
            <Text style={{ color: c.sub, fontSize: 13, fontWeight: '700' }}>{t('Contact')} ↗</Text>
          </Pressable>
        </View>
        <Text style={{ color: c.sub, fontSize: 12, lineHeight: 17 }}>
          {t(
            'Some links here are affiliate or referral links. If you book or buy through them, The Uncharted Itinerary may earn a small commission at no extra cost to you. As an Amazon Associate, we earn from qualifying purchases.'
          )}
        </Text>
      </View>

      <RequestResortModal visible={requestOpen} onClose={() => setRequestOpen(false)} />
      <QuickFeedbackModal visible={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  kicker: { fontSize: 12, fontWeight: '900', letterSpacing: 1.4 },
  h1: { fontSize: 28, fontWeight: '900', letterSpacing: -0.5, lineHeight: 32 },
  lead: { fontSize: 15, lineHeight: 21 },
  chips: { gap: 8, paddingVertical: 14 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipText: { fontWeight: '800', fontSize: 13.5 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, height: 44 },
  h2: { fontSize: 21, fontWeight: '900', letterSpacing: -0.3 },
  ticket: { width: 280, borderWidth: 1, borderRadius: 20, padding: 14, gap: 10 },
  benefit: { fontSize: 19, fontWeight: '900', letterSpacing: -0.3 },
  dash: { borderTopWidth: 2, borderStyle: 'dashed' },
  code: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, paddingLeft: 12, paddingRight: 6, paddingVertical: 6 },
  codeText: { fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontWeight: '900', fontSize: 16, letterSpacing: 1 },
  copyBtn: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  list: { borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 13 },
  mono: { alignItems: 'center', justifyContent: 'center' },
  monoText: { color: '#FFFFFF', fontWeight: '900' },
  badge: { alignSelf: 'flex-start', fontSize: 11.5, fontWeight: '800', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginTop: 6, overflow: 'hidden' },
  get: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  footBtn: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 10 },
});

export default lazyTab(withSimple('deals', DealsScreen, SimpleDeals, dealsAsked));
