import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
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

/**
 * Deals: the same design as uncharteditinerary.com/links — "Codes to copy" tickets first, then a few clear
 * shelves of tidy rows (no wall of identical orange cards).
 */
type Shelf = { id: string; title: string; sub: string; test: (d: AffiliateDeal) => boolean };
const SHELVES: Shelf[] = [
  { id: 'codes', title: 'Codes to copy', sub: 'Copy the code, then tap through.', test: (d) => Boolean(d.promoCode) },
  { id: 'money', title: 'Money, points & hotels', sub: 'The cards and booking perks that pay for the next stay.', test: (d) => /points|card|money|booking/i.test(d.category || '') },
  { id: 'connected', title: 'Stay connected', sub: 'Data from the moment the plane lands.', test: (d) => /esim|connect/i.test(d.category || '') },
  { id: 'trip', title: 'On the trip', sub: 'Transfers, tours and the little things.', test: (d) => /tour|experience|flight|comfort|perk|creator/i.test(d.category || '') },
  { id: 'kit', title: 'Our filming kit', sub: 'The cameras and tech behind every hotel film.', test: (d) => /camera|tech|gadget/i.test(d.category || '') },
  { id: 'packing', title: 'Packing & beach', sub: 'What goes in the case for a resort week.', test: (d) => /luggage|packing|beach|resort/i.test(d.category || '') },
];
const MONO = ['#E8501A', '#1F3A5F', '#0F766E', '#7C3AED', '#B45309', '#BE185D', '#334155'];

function monogram(title: string) {
  const s = String(title || '?').replace(/^the\s+/i, '');
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { letter: (s.match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase(), colour: MONO[h % MONO.length] };
}

function shelfOf(d: AffiliateDeal): string {
  for (const sh of SHELVES.slice(1)) if (sh.test(d)) return sh.id;
  return d.section === 'Shopping & Gear' ? 'kit' : 'trip';
}

export function DealsScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { deals, refreshing, refresh } = useStayOdds();
  const { horizontalPadding } = useAdaptiveLayout();
  const { isDark } = useThemeColors();
  const c = {
    page: isDark ? '#14110F' : '#FBF7F2',
    card: isDark ? '#1E1915' : '#FFFFFF',
    line: isDark ? '#3A302A' : '#EADFD3',
    ink: isDark ? '#F5EEE8' : '#1F1A16',
    sub: isDark ? '#C9BBAF' : '#6B6158',
    soft: isDark ? '#2A211B' : '#FFF1E8',
    coral: '#E8501A',
  };
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return deals
      .filter((d) => !q || [d.title, d.category, d.badge, d.description, d.promoCode].filter(Boolean).join(' ').toLowerCase().includes(q))
      .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  }, [deals, query]);

  const shelves = useMemo(
    () =>
      SHELVES.map((sh) => ({
        ...sh,
        items: sh.id === 'codes' ? filtered.filter(sh.test) : filtered.filter((d) => !d.promoCode && shelfOf(d) === sh.id),
      })).filter((sh) => sh.items.length && (!active || active === sh.id)),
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
    <ScrollView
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
        <Text style={[s.kicker, { color: c.coral }]}>{t('DEALS')}</Text>
        <Text style={[s.h1, { color: c.ink }]} accessibilityRole="header">
          {t('The codes and kit we actually use')}
        </Text>
        <Text style={[s.lead, { color: c.sub }]}>
          {t('Discount codes, points cards and the cameras behind our hotel films. Only things we use ourselves.')}
        </Text>
      </View>

      {/* shelf chips + search */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[s.chips, { paddingHorizontal: horizontalPadding }]}>
        <Pressable onPress={() => setActive(null)} style={[s.chip, { borderColor: c.line, backgroundColor: !active ? c.ink : c.card }]}>
          <Text style={[s.chipText, { color: !active ? c.page : c.ink }]}>{t('All')}</Text>
        </Pressable>
        {SHELVES.filter((sh) => (sh.id === 'codes' ? deals.some(sh.test) : deals.some((d) => !d.promoCode && shelfOf(d) === sh.id))).map((sh) => {
          const on = active === sh.id;
          return (
            <Pressable
              key={sh.id}
              onPress={() => setActive(on ? null : sh.id)}
              style={[s.chip, { borderColor: c.line, backgroundColor: on ? c.ink : c.card }]}
              accessibilityState={{ selected: on }}
            >
              <Text style={[s.chipText, { color: on ? c.page : c.ink }]}>{t(sh.title)}</Text>
            </Pressable>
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
          <Pressable onPress={() => setQuery('')} hitSlop={8}>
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

          {sh.id === 'codes' ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: horizontalPadding, gap: 12 }}>
              {sh.items.map((d) => (
                <View key={d.id} style={[s.ticket, { backgroundColor: c.card, borderColor: c.line }]}>
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                    <Mono title={d.title} size={42} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[s.benefit, { color: c.coral }]} numberOfLines={2}>
                        {d.badge || t('Offer code')}
                      </Text>
                      <Text style={{ color: c.ink, fontWeight: '800', fontSize: 14 }} numberOfLines={2}>
                        {d.title}
                      </Text>
                    </View>
                  </View>
                  <View style={[s.dash, { borderColor: c.line }]} />
                  <Pressable onPress={() => void copy(d)} style={[s.code, { backgroundColor: c.soft }]} accessibilityLabel={`${t('Copy code')} ${d.promoCode}`}>
                    <Text style={[s.codeText, { color: c.ink }]}>{d.promoCode}</Text>
                    <View style={[s.copyBtn, { backgroundColor: copiedId === d.id ? '#16A34A' : c.ink }]}>
                      <Text style={{ color: copiedId === d.id ? '#FFFFFF' : c.page, fontWeight: '800', fontSize: 12.5 }}>
                        {copiedId === d.id ? t('Copied ✓') : t('Copy')}
                      </Text>
                    </View>
                  </Pressable>
                  <Pressable onPress={() => openExternalUrl(d.url)} accessibilityRole="link">
                    <Text style={{ color: c.ink, fontWeight: '800', fontSize: 14 }}>{d.buttonLabel || t('Use code')} ↗</Text>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          ) : (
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
                      {d.title}
                    </Text>
                    {d.description ? (
                      <Text style={{ color: c.sub, fontSize: 13, lineHeight: 18, marginTop: 2 }} numberOfLines={2}>
                        {d.description}
                      </Text>
                    ) : null}
                    {d.badge ? (
                      <Text style={[s.badge, { color: c.coral, backgroundColor: c.soft }]}>{d.badge}</Text>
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
          <Pressable onPress={() => setRequestOpen(true)} style={[s.footBtn, { backgroundColor: c.coral, borderColor: c.coral }]}>
            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>+ {t('Request a Resort')}</Text>
          </Pressable>
          <Pressable onPress={() => setFeedbackOpen(true)} style={[s.footBtn, { backgroundColor: c.card, borderColor: c.line }]}>
            <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13 }}>{t('Send Feedback')}</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          <Pressable onPress={() => openExternalUrl(BRAND.aboutUrl)}>
            <Text style={{ color: c.sub, fontSize: 13, fontWeight: '700' }}>{t('About us')} ↗</Text>
          </Pressable>
          <Pressable onPress={() => openExternalUrl(BRAND.faqUrl)}>
            <Text style={{ color: c.sub, fontSize: 13, fontWeight: '700' }}>{t('FAQ & scoring')} ↗</Text>
          </Pressable>
          <Pressable onPress={() => openExternalUrl(BRAND.contactUrl)}>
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

export default lazyTab(DealsScreen);
