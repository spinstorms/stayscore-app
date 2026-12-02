import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import Animated, { FadeIn, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import {
  LayoutChangeEvent,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { QuickFeedbackModal, RequestResortModal } from '../../../components/SupportModals';
import { openExternalUrl } from '../../../lib/api';
import { BRAND } from '../../../lib/brand';
import { useAdaptiveLayout } from '../../../lib/layout';
import { useStayOdds } from '../../../lib/store';
import { useThemeColors } from '../../../lib/theme';
import type { AffiliateDeal } from '../../../lib/types';
import { lazyTab } from '../../../components/LazyTab';
import { UnchartedHubBar } from '../../../components/UnchartedHubBar';
import { t } from '../../../lib/i18n';
import { selectionTick } from '../../../lib/haptics';

type DealSection = 'all' | 'travel' | 'promos' | 'gear';

function isTravelBenefit(d: AffiliateDeal): boolean {
  const hay = `${d.title} ${d.category || ''} ${d.description || ''}`.toLowerCase();
  return /esim|airalo|holafly|wise|revolut|amex|points|card|lounge|priority|vpn|insurance|flight|transfer|booking|hotel|marriott|hilton|hyatt/.test(hay);
}

export function DealsScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { deals, refreshing, refresh } = useStayOdds();
  const { isSplitScreen, gridColumns, horizontalPadding } = useAdaptiveLayout();
  const { isDark } = useThemeColors();

  const dc = {
    pageBg: isDark ? '#12100E' : '#FAF6F0',
    cardBg: isDark ? '#1D1A17' : '#FFFFFF',
    surface: isDark ? '#191614' : '#F3ECE2',
    border: isDark ? '#2E2823' : '#E7DDD0',
    ink: isDark ? '#F5F2EC' : '#1B1A17',
    sub: isDark ? '#C8BFB5' : '#4A443C',
    muted: isDark ? '#9E948A' : '#6B6257',
    deep: isDark ? '#FF8A5C' : '#C2410C',
    copiedBg: isDark ? '#132A1C' : '#ECFDF5',
    ctaDark: isDark ? '#F5F2EC' : '#1B1A17',
  };

  const [section, setSection] = useState<DealSection>('all');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const travelCount = useMemo(() => deals.filter(isTravelBenefit).length, [deals]);
  const promoCount = useMemo(() => deals.filter((d) => Boolean(d.promoCode) || d.section === 'Promotions & Codes').length, [deals]);
  const gearCount = useMemo(() => deals.filter((d) => !isTravelBenefit(d) && d.section !== 'Promotions & Codes').length, [deals]);

  const filteredDeals = useMemo(() => {
    const q = query.trim().toLowerCase();
    return deals.filter((d) => {
      if (section === 'travel' && !isTravelBenefit(d)) return false;
      if (section === 'promos' && !d.promoCode && d.section !== 'Promotions & Codes') return false;
      if (section === 'gear' && (isTravelBenefit(d) || d.section === 'Promotions & Codes')) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.category || '').toLowerCase().includes(q) ||
        (d.description || '').toLowerCase().includes(q) ||
        (d.promoCode || '').toLowerCase().includes(q)
      );
    });
  }, [deals, section, query]);

  const handleCopyCode = async (deal: AffiliateDeal) => {
    if (!deal.promoCode) return;
    await Clipboard.setStringAsync(deal.promoCode);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopiedId(deal.id);
    setTimeout(() => {
      setCopiedId((prev) => (prev === deal.id ? null : prev));
    }, 2200);
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: dc.pageBg }]}
      contentContainerStyle={{ paddingBottom: 48 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={dc.deep} />}
    >
      {!embedded ? (
        <View style={{ paddingHorizontal: horizontalPadding }}>
          <UnchartedHubBar active="deals" />
        </View>
      ) : null}

      {/* Header: search + sliding section switcher (same sand / coral look as the rest of the app) */}
      <View style={{ marginHorizontal: horizontalPadding, marginTop: embedded ? 6 : 8, gap: 12 }}>
        <View style={{ gap: 3 }}>
          <Text style={{ fontSize: 24, fontWeight: '900', color: dc.ink, letterSpacing: -0.4 }}>{t('Deals & Codes')}</Text>
          <Text style={{ fontSize: 13, color: dc.sub, lineHeight: 18 }}>
            {t('Travel perks, eSIMs and the gear we film with. Tap a code to copy it.')}
          </Text>
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            backgroundColor: dc.cardBg,
            borderColor: dc.border,
            borderWidth: 1,
            borderRadius: 14,
            paddingHorizontal: 12,
            height: 44,
          }}
        >
          <Ionicons name="search" size={16} color={dc.muted} />
          <TextInput
            style={{ flex: 1, color: dc.ink, fontSize: 14, fontWeight: '600' }}
            value={query}
            onChangeText={setQuery}
            placeholder={t('Search eSIMs, cards, luggage, cameras…')}
            placeholderTextColor={dc.muted}
          />
          {query ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={dc.muted} />
            </Pressable>
          ) : null}
        </View>

        <SectionSwitcher
          value={section}
          onChange={(k) => {
            if (k !== section) selectionTick();
            setSection(k);
          }}
          items={[
            { key: 'all', label: t('All'), count: deals.length },
            { key: 'travel', label: t('Travel'), count: travelCount },
            { key: 'promos', label: t('Codes'), count: promoCount },
            { key: 'gear', label: t('Gear'), count: gearCount },
          ]}
          colors={{ track: dc.surface, border: dc.border, pill: isDark ? '#F5F2EC' : '#1D1916', on: isDark ? '#1D1916' : '#FFFFFF', off: dc.sub, count: dc.muted }}
        />
      </View>

      {/* Redesigned VIP Voucher & Gear Cards */}
      <Animated.View
        key={section}
        entering={FadeIn.duration(220)}
        style={[
          styles.dealsGrid,
          isSplitScreen && styles.dealsGridWide,
          { paddingHorizontal: horizontalPadding, marginTop: 4 },
        ]}
      >
        {filteredDeals.length === 0 ? (
          <Text style={{ color: dc.muted, fontSize: 13.5, paddingVertical: 24, textAlign: 'center' }}>
            {t('Nothing matches that search.')}
          </Text>
        ) : null}
        {filteredDeals.map((deal) => {
          const isPromo = deal.section === 'Promotions & Codes';
          const isCopied = copiedId === deal.id;
          return (
            <View
              key={deal.id}
              style={[
                {
                  backgroundColor: isDark ? '#1D1916' : '#FFFFFF',
                  borderColor: dc.border,
                  borderWidth: 1,
                  borderRadius: 22,
                  padding: 16,
                  gap: 10,
                  shadowColor: '#1B1A17',
                  shadowOpacity: 0.06,
                  shadowRadius: 10,
                  shadowOffset: { width: 0, height: 4 },
                  elevation: 1,
                },
                isSplitScreen && {
                  width: gridColumns >= 3 ? '31.8%' : '48.6%',
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 11,
                      backgroundColor: isTravelBenefit(deal)
                        ? isDark ? '#2A1A12' : '#FDEBE1'
                        : isDark ? '#25211D' : '#F3ECE2',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons
                      name={isTravelBenefit(deal) ? 'wifi' : isPromo ? 'pricetag' : 'bag-handle'}
                      size={16}
                      color={isTravelBenefit(deal) ? dc.deep : dc.ink}
                    />
                  </View>
                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: dc.deep, textTransform: 'uppercase', letterSpacing: 0.7 }}>
                    {deal.category || (isTravelBenefit(deal) ? 'Travel Benefit' : 'Shopping & Gear')}
                  </Text>
                </View>
                {deal.badge ? (
                  <View style={{ backgroundColor: '#E8501A', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 10.5, fontWeight: '800' }}>{deal.badge}</Text>
                  </View>
                ) : null}
              </View>

              <View style={{ gap: 4 }}>
                <Text style={{ fontSize: 17, fontWeight: '900', color: dc.ink, letterSpacing: -0.3 }} numberOfLines={2}>
                  {deal.title}
                </Text>
                {deal.description ? (
                  <Text style={{ fontSize: 13, color: dc.sub, lineHeight: 18.5 }} numberOfLines={3}>
                    {deal.description}
                  </Text>
                ) : null}
              </View>

              {deal.promoCode ? (
                <Pressable
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderWidth: 1.5,
                    borderStyle: 'dashed',
                    borderColor: isCopied ? '#16A34A' : dc.deep,
                    backgroundColor: isCopied ? (isDark ? '#132A1C' : '#F0FDF4') : isDark ? '#221812' : '#FFF6F0',
                    borderRadius: 14,
                    paddingHorizontal: 12,
                    paddingVertical: 10,
                  }}
                  onPress={() => handleCopyCode(deal)}
                >
                  <View>
                    <Text style={{ fontSize: 9.5, fontWeight: '800', letterSpacing: 1, color: dc.muted }}>
                      {t('TAP TO COPY CODE')}
                    </Text>
                    <Text style={{ fontSize: 16, fontWeight: '900', color: dc.ink, letterSpacing: 1.2, marginTop: 1 }}>
                      {deal.promoCode}
                    </Text>
                  </View>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      backgroundColor: isCopied ? '#16A34A' : '#1D1916',
                      borderRadius: 999,
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                    }}
                  >
                    <Ionicons name={isCopied ? 'checkmark' : 'copy-outline'} size={13} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
                      {isCopied ? 'Copied' : 'Copy'}
                    </Text>
                  </View>
                </Pressable>
              ) : null}

              <Pressable
                style={{
                  marginTop: 'auto',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  backgroundColor: isPromo ? '#E8501A' : '#1D1916',
                  borderRadius: 999,
                  paddingVertical: 12,
                  paddingHorizontal: 16,
                }}
                onPress={() => openExternalUrl(deal.url)}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' }}>
                  {deal.buttonLabel || (isPromo ? 'Claim Offer' : 'View Gear')}
                </Text>
                <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
              </Pressable>
            </View>
          );
        })}
      </Animated.View>

      {/* StayOdds Hub, Feedback & Resort Request */}
      <View
        style={{
          marginHorizontal: horizontalPadding,
          marginTop: 18,
          backgroundColor: dc.cardBg,
          borderWidth: 1,
          borderColor: dc.border,
          borderRadius: 22,
          padding: 16,
          gap: 10,
        }}
      >
        <Text style={{ color: dc.ink, fontSize: 15.5, fontWeight: '800' }}>
          StayOdds. Community &amp; Support
        </Text>
        <Text style={{ color: dc.sub, fontSize: 12.5, lineHeight: 18 }}>
          Missing a resort, spotted a renovation, or want to read how our scoring works?
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Pressable
            onPress={() => setRequestOpen(true)}
            style={{
              backgroundColor: '#E8501A',
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 999,
            }}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' }}>+ Request a Resort</Text>
          </Pressable>
          <Pressable
            onPress={() => setFeedbackOpen(true)}
            style={{
              backgroundColor: dc.surface,
              borderWidth: 1,
              borderColor: dc.border,
              paddingHorizontal: 14,
              paddingVertical: 10,
              borderRadius: 999,
            }}
          >
            <Text style={{ color: dc.ink, fontSize: 12.5, fontWeight: '700' }}>{t('Send Feedback')}</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 }}>
          <Pressable onPress={() => openExternalUrl(BRAND.aboutUrl)}>
            <Text style={{ color: dc.deep, fontSize: 12.5, fontWeight: '700' }}>About Us ↗</Text>
          </Pressable>
          <Pressable onPress={() => openExternalUrl(BRAND.faqUrl)}>
            <Text style={{ color: dc.deep, fontSize: 12.5, fontWeight: '700' }}>FAQ &amp; Scoring ↗</Text>
          </Pressable>
          <Pressable onPress={() => openExternalUrl(BRAND.contactUrl)}>
            <Text style={{ color: dc.deep, fontSize: 12.5, fontWeight: '700' }}>Contact ↗</Text>
          </Pressable>
        </View>
      </View>

      {/* Affiliate Disclosure */}
      <View
        style={[
          styles.disclosure,
          { marginHorizontal: horizontalPadding, backgroundColor: dc.surface, borderColor: dc.border },
        ]}
      >
        <Ionicons name="information-circle-outline" size={16} color={dc.muted} />
        <Text style={[styles.disclosureText, { color: dc.muted }]}>
          Disclosure: Links on this screen may be affiliate or referral links. If you book or purchase through them, The Uncharted Itinerary earns a small commission at no extra cost to you. As an Amazon Associate, we earn from qualifying purchases.
        </Text>
      </View>

      <RequestResortModal visible={requestOpen} onClose={() => setRequestOpen(false)} />
      <QuickFeedbackModal visible={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </ScrollView>
  );
}

type SwitcherItem = { key: DealSection; label: string; count: number };

/** Four equal segments with one pill that springs to the chosen section. */
function SectionSwitcher({
  value,
  onChange,
  items,
  colors,
}: {
  value: DealSection;
  onChange: (k: DealSection) => void;
  items: SwitcherItem[];
  colors: { track: string; border: string; pill: string; on: string; off: string; count: string };
}) {
  const [w, setW] = useState(0);
  const PAD = 4;
  const segW = w > 0 ? (w - PAD * 2) / items.length : 0;
  const idx = Math.max(0, items.findIndex((i) => i.key === value));
  const x = useSharedValue(0);

  useEffect(() => {
    if (segW > 0) x.value = withSpring(idx * segW, { damping: 22, stiffness: 260, mass: 0.7 });
  }, [idx, segW, x]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const onLayout = (e: LayoutChangeEvent) => {
    const nw = Math.round(e.nativeEvent.layout.width);
    if (nw > 0 && nw !== w) {
      setW(nw);
      x.value = idx * ((nw - PAD * 2) / items.length);
    }
  };

  return (
    <View
      onLayout={onLayout}
      style={{ flexDirection: 'row', backgroundColor: colors.track, borderColor: colors.border, borderWidth: 1, borderRadius: 999, padding: PAD }}
    >
      {segW > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', top: PAD, bottom: PAD, left: PAD, width: segW, borderRadius: 999, backgroundColor: colors.pill }, pillStyle]}
        />
      ) : null}
      {items.map((it) => {
        const on = it.key === value;
        return (
          <Pressable
            key={it.key}
            onPress={() => onChange(it.key)}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, flexDirection: 'row', gap: 5 }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
          >
            <Text style={{ fontSize: 13, fontWeight: '800', color: on ? colors.on : colors.off }} numberOfLines={1}>
              {it.label}
            </Text>
            <Text style={{ fontSize: 11, fontWeight: '700', color: on ? colors.on : colors.count, opacity: on ? 0.75 : 1 }}>{it.count}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FAF6F0' },
  banner: {
    backgroundColor: '#FFEFE4',
    borderWidth: 1,
    borderColor: '#F2D7C3',
    borderRadius: 22,
    padding: 16,
    marginTop: 8,
  },
  bannerEyebrow: { fontSize: 10, fontWeight: '800', color: '#C2410C', letterSpacing: 0.9 },
  bannerTitle: { fontSize: 20, fontWeight: '800', color: '#1B1A17', marginTop: 2 },
  bannerSub: { fontSize: 12.5, color: '#4A443C', marginTop: 4, lineHeight: 18 },

  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F2D7C3',
    borderRadius: 999,
    padding: 4,
    marginTop: 14,
    gap: 4,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
  segBtnActive: { backgroundColor: '#E8501A' },
  segText: { fontSize: 11.5, fontWeight: '700', color: '#4A443C' },
  segTextActive: { color: '#FFFFFF', fontWeight: '800' },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F2D7C3',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#1B1A17' },

  dealsGrid: { paddingTop: 14, gap: 12 },
  dealsGridWide: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },

  dealCard: {
    backgroundColor: '#FFEFE4',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#F2D7C3',
    padding: 15,
    justifyContent: 'space-between',
  },
  dealCardFeatured: {
    borderColor: '#E8501A',
    borderWidth: 1.5,
  },
  dealTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  catChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#FFFFFF' },
  catChipText: { fontSize: 10.5, fontWeight: '800', color: '#C2410C' },
  badgePill: {
    backgroundColor: '#E8501A',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { fontSize: 10, fontWeight: '800', color: '#FFFFFF' },

  dealTitle: { fontSize: 16.5, fontWeight: '800', color: '#1B1A17' },
  dealDesc: { fontSize: 13, color: '#4A443C', marginTop: 5, lineHeight: 19 },

  codeRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#E8501A',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  codeRowCopied: { borderColor: '#16A34A', backgroundColor: '#F0FDF4' },
  codeLabel: { fontSize: 9.5, fontWeight: '800', color: '#6B6257', letterSpacing: 0.6 },
  codeValue: { fontSize: 14.5, fontWeight: '900', color: '#1B1A17', marginTop: 1 },
  copyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#E8501A',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  copyPillCopied: { backgroundColor: '#16A34A' },
  copyPillText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },

  ctaBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#E8501A',
    paddingVertical: 11,
    borderRadius: 999,
  },
  ctaBtnDark: { backgroundColor: '#1B1A17' },
  ctaBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },

  disclosure: {
    marginTop: 22,
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F2D7C3',
  },
  disclosureText: { flex: 1, fontSize: 11.5, color: '#6B6257', lineHeight: 17 },
});

export default lazyTab(DealsScreen);
