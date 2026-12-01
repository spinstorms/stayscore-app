import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { getBestMonths, getMonthShortName, isBestInMonth } from '../lib/insights';
import { useAdaptiveLayout, useRailInsets } from '../lib/layout';
import { computeStayOdds } from '../lib/scoring';
import { shareTripShortlist } from '../lib/shareShortlist';
import { useStayOdds, type TripCollection } from '../lib/store';
import { useThemeColors } from '../lib/theme';
import type { Hotel } from '../lib/types';
import { UnchartedHubBar } from './UnchartedHubBar';

const NIGHTS_STORAGE_KEY = 'stayodds_trip_nights_v1';
const ORDER_STORAGE_KEY = 'stayodds_trip_order_v1';
const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const STARTER_TRIPS: { name: string; month: number; subtitle: string; query: string }[] = [
  { name: 'Maldives Escape', month: 2, subtitle: 'Feb · Overwater villas', query: 'maldives' },
  { name: 'Japan Luxury', month: 10, subtitle: 'Oct · Kyoto & Tokyo', query: 'japan' },
  { name: 'Mediterranean Summer', month: 6, subtitle: 'Jun · Italy & Greece', query: 'italy' },
];

type NightsMap = Record<string, Record<string, number>>;
type OrderMap = Record<string, string[]>;

export function TripsBuilderScreen({ embedded }: { embedded?: boolean } = {}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isSplitScreen, horizontalPadding } = useAdaptiveLayout();
  const rail = useRailInsets();
  const iosLeft = process.env.EXPO_OS === 'ios' ? rail.left : 0;
  const iosRight = process.env.EXPO_OS === 'ios' ? rail.right : 0;
  const { isDark } = useThemeColors();

  const {
    hotels,
    shortlist,
    tripCollections,
    createTripCollection,
    deleteTripCollection,
    setTripCollectionMonth,
    toggleHotelInCollection,
    setCompareA,
    setCompareB,
    setCompareC,
  } = useStayOdds();

  const [selectedTripId, setSelectedTripId] = useState<string | null>(tripCollections[0]?.id ?? null);
  const [nightsMap, setNightsMap] = useState<NightsMap>({});
  const [orderMap, setOrderMap] = useState<OrderMap>({});

  // Create trip modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newTripName, setNewTripName] = useState('');
  const [newTripMonth, setNewTripMonth] = useState<number | undefined>(undefined);

  // Hotel picker modal state
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [shareToast, setShareToast] = useState<string | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(NIGHTS_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') setNightsMap(parsed);
      })
      .catch(() => {});
    AsyncStorage.getItem(ORDER_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') setOrderMap(parsed);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!tripCollections.length) {
      if (selectedTripId !== null) setSelectedTripId(null);
      return;
    }
    if (!selectedTripId || !tripCollections.some((c) => c.id === selectedTripId)) {
      setSelectedTripId(tripCollections[0].id);
    }
  }, [tripCollections, selectedTripId]);

  const hotelById = useMemo(() => {
    const m = new Map<string, Hotel>();
    for (const h of hotels) m.set(h.id, h);
    return m;
  }, [hotels]);

  const activeTrip: TripCollection | null = useMemo(
    () => tripCollections.find((c) => c.id === selectedTripId) ?? tripCollections[0] ?? null,
    [tripCollections, selectedTripId]
  );

  const orderedStopHotels: Hotel[] = useMemo(() => {
    if (!activeTrip) return [];
    const customOrder = orderMap[activeTrip.id] || [];
    const idSet = new Set(activeTrip.hotelIds);
    const orderedIds = [
      ...customOrder.filter((id) => idSet.has(id)),
      ...activeTrip.hotelIds.filter((id) => !customOrder.includes(id)),
    ];
    return orderedIds.map((id) => hotelById.get(id)).filter((h): h is Hotel => Boolean(h));
  }, [activeTrip, orderMap, hotelById]);

  const pickerResults: Hotel[] = useMemo(() => {
    if (!pickerOpen) return [];
    const q = pickerSearch.trim().toLowerCase();
    const list = q
      ? hotels.filter((h) => {
          const hay = `${h.name} ${h.location} ${h.country} ${h.region || ''} ${h.brand || ''}`.toLowerCase();
          return hay.includes(q);
        })
      : [...hotels].sort(
          (a, b) =>
            (computeStayOdds(b).greatStayOdds ?? 0) - (computeStayOdds(a).greatStayOdds ?? 0)
        );
    return list.slice(0, 60);
  }, [pickerOpen, pickerSearch, hotels]);

  const sc = {
    pageBg: isDark ? '#141210' : '#FAF6F0',
    cardBg: isDark ? '#1F1B18' : '#FFEFE4',
    cardBorder: isDark ? '#342B24' : '#F2D7C3',
    pillBg: isDark ? '#2B2521' : '#FFFFFF',
    ink: isDark ? '#F5F2EC' : '#1B1A17',
    sub: isDark ? '#C2B9AD' : '#4A443C',
    muted: isDark ? '#948B80' : '#6B6257',
    orange: '#E8501A',
    deep: isDark ? '#FF7A47' : '#C2410C',
    okBg: isDark ? '#173123' : '#DCFCE7',
    okText: isDark ? '#86EFAC' : '#166534',
    warnBg: isDark ? '#3B2314' : '#FEF3C7',
    warnText: isDark ? '#FCD34D' : '#92400E',
  };

  const getNights = (tripId: string, hotelId: string) => nightsMap[tripId]?.[hotelId] ?? 3;

  const setNights = (tripId: string, hotelId: string, delta: number) => {
    lightImpact();
    setNightsMap((prev) => {
      const cur = prev[tripId]?.[hotelId] ?? 3;
      const next = Math.max(1, Math.min(21, cur + delta));
      const updated: NightsMap = { ...prev, [tripId]: { ...(prev[tripId] || {}), [hotelId]: next } };
      AsyncStorage.setItem(NIGHTS_STORAGE_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  };

  const moveStop = (tripId: string, hotelId: string, dir: -1 | 1) => {
    const ids = orderedStopHotels.map((h) => h.id);
    const idx = ids.indexOf(hotelId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= ids.length) return;
    lightImpact();
    const copy = [...ids];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setOrderMap((prev) => {
      const updated = { ...prev, [tripId]: copy };
      AsyncStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(updated)).catch(() => {});
      return updated;
    });
  };

  const handleCreateTrip = () => {
    const name = newTripName.trim();
    if (!name) return;
    const created = createTripCollection(name, undefined, newTripMonth);
    if (created) {
      setSelectedTripId(created.id);
      setNewTripName('');
      setNewTripMonth(undefined);
      setCreateOpen(false);
      setPickerOpen(true);
    }
  };

  const handleStarterTrip = (tpl: (typeof STARTER_TRIPS)[number]) => {
    lightImpact();
    const matches = hotels
      .filter((h) => `${h.location} ${h.country} ${h.region || ''}`.toLowerCase().includes(tpl.query))
      .sort((a, b) => (computeStayOdds(b).greatStayOdds ?? 0) - (computeStayOdds(a).greatStayOdds ?? 0))
      .slice(0, 3);
    const created = createTripCollection(tpl.name, matches[0]?.id, tpl.month);
    if (created) {
      for (const extra of matches.slice(1)) {
        toggleHotelInCollection(created.id, extra.id);
      }
      setSelectedTripId(created.id);
    }
  };

  const handleImportShortlist = () => {
    if (!shortlist.length) return;
    lightImpact();
    const created = createTripCollection('My Saved Trip', shortlist[0]);
    if (created) {
      for (const id of shortlist.slice(1, 8)) {
        toggleHotelInCollection(created.id, id);
      }
      setSelectedTripId(created.id);
    }
  };

  const handleCompareTrip = () => {
    if (orderedStopHotels.length < 2) {
      Alert.alert('Add 2+ hotels', 'Add at least two hotels to your trip to compare them side by side.');
      return;
    }
    lightImpact();
    setCompareA(orderedStopHotels[0].id);
    setCompareB(orderedStopHotels[1].id);
    setCompareC(orderedStopHotels[2]?.id ?? null);
    router.push('/compare' as never);
  };

  const handleShareTrip = async () => {
    if (!activeTrip || !orderedStopHotels.length) return;
    const url = await shareTripShortlist({
      tripName: activeTrip.name,
      hotels: orderedStopHotels,
      targetMonth: activeTrip.targetMonth,
    });
    if (url) {
      setShareToast('Trip comparison link copied');
      setTimeout(() => setShareToast(null), 2200);
    }
  };

  const handleDeleteTrip = (trip: TripCollection) => {
    Alert.alert('Delete trip?', `Remove "${trip.name}" from your trips?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          lightImpact();
          deleteTripCollection(trip.id);
        },
      },
    ]);
  };

  const totalNights = activeTrip
    ? orderedStopHotels.reduce((sum, h) => sum + getNights(activeTrip.id, h.id), 0)
    : 0;

  const avgOdds = useMemo(() => {
    const vals = orderedStopHotels
      .map((h) => computeStayOdds(h).greatStayOdds)
      .filter((v): v is number => typeof v === 'number');
    if (!vals.length) return null;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [orderedStopHotels]);

  return (
    <View style={[styles.root, { backgroundColor: sc.pageBg }]}>
      <ScrollView
        style={[styles.screen, { backgroundColor: sc.pageBg }]}
        contentContainerStyle={[
          styles.content,
          {
            paddingLeft: horizontalPadding + (embedded ? 0 : iosLeft),
            paddingRight: horizontalPadding + (embedded ? 0 : iosRight),
            paddingBottom: insets.bottom + 56,
          },
        ]}
        contentInsetAdjustmentBehavior={embedded ? 'never' : 'automatic'}
      >
        {!embedded ? <UnchartedHubBar active="trips" /> : null}

        <View style={styles.headerBlock}>
          <Text style={[styles.eyebrow, { color: sc.deep }]}>{t('Trip Builder')}</Text>
          <Text style={[styles.h1, { color: sc.ink }]}>{t('Build Your Luxury Trip')}</Text>
          <Text style={[styles.sub, { color: sc.sub }]}>
            Pick hotels across all {hotels.length.toLocaleString()} stays, check weather for your travel month, set nights per stop, and compare them side by side.
          </Text>
        </View>

        {/* Trip selector pills + New Trip CTA */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tripTabs}>
          {tripCollections.map((trip) => {
            const on = activeTrip?.id === trip.id;
            return (
              <Pressable
                key={trip.id}
                onPress={() => {
                  lightImpact();
                  setSelectedTripId(trip.id);
                }}
                style={[
                  styles.tripPill,
                  { backgroundColor: on ? sc.orange : sc.cardBg, borderColor: on ? sc.orange : sc.cardBorder },
                ]}
              >
                <Ionicons name="briefcase-outline" size={14} color={on ? '#FFFFFF' : sc.deep} />
                <Text style={[styles.tripPillText, { color: on ? '#FFFFFF' : sc.ink }]} numberOfLines={1}>
                  {trip.name}
                </Text>
                <View style={[styles.tripCountBadge, { backgroundColor: on ? 'rgba(255,255,255,0.22)' : sc.pillBg }]}>
                  <Text style={[styles.tripCountText, { color: on ? '#FFFFFF' : sc.deep }]}>{trip.hotelIds.length}</Text>
                </View>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => {
              lightImpact();
              setCreateOpen(true);
            }}
            style={[styles.newTripBtn, { backgroundColor: sc.pillBg, borderColor: sc.orange }]}
          >
            <Ionicons name="add" size={16} color={sc.orange} />
            <Text style={[styles.newTripBtnText, { color: sc.orange }]}>{t('New Trip')}</Text>
          </Pressable>
        </ScrollView>

        {!activeTrip ? (
          <View style={[styles.emptyCard, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder }]}>
            <View style={[styles.emptyIconWrap, { backgroundColor: sc.pillBg }]}>
              <Ionicons name="airplane-outline" size={28} color={sc.orange} />
            </View>
            <Text style={[styles.emptyTitle, { color: sc.ink }]}>Start your first itinerary</Text>
            <Text style={[styles.emptySub, { color: sc.sub }]}>
              Create a custom trip from scratch, import your saved shortlist, or tap a curated starter route below.
            </Text>

            <View style={styles.emptyActions}>
              <Pressable
                onPress={() => {
                  lightImpact();
                  setCreateOpen(true);
                }}
                style={[styles.primaryCta, { backgroundColor: sc.orange }]}
              >
                <Ionicons name="add-circle-outline" size={17} color="#FFFFFF" />
                <Text style={styles.primaryCtaText}>Create Custom Trip</Text>
              </Pressable>

              {shortlist.length > 0 ? (
                <Pressable
                  onPress={handleImportShortlist}
                  style={[styles.secondaryCta, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
                >
                  <Ionicons name="heart-outline" size={16} color={sc.deep} />
                  <Text style={[styles.secondaryCtaText, { color: sc.ink }]}>
                    Import Saved ({shortlist.length})
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <Text style={[styles.starterHeading, { color: sc.deep }]}>OR START WITH A CURATED ROUTE</Text>
            <View style={isSplitScreen ? styles.starterGridWide : styles.starterStack}>
              {STARTER_TRIPS.map((tpl) => (
                <Pressable
                  key={tpl.name}
                  onPress={() => handleStarterTrip(tpl)}
                  style={[
                    styles.starterCard,
                    { backgroundColor: sc.pillBg, borderColor: sc.cardBorder },
                    isSplitScreen && { flex: 1 },
                  ]}
                >
                  <Text style={[styles.starterTitle, { color: sc.ink }]}>{tpl.name}</Text>
                  <Text style={[styles.starterSub, { color: sc.sub }]}>{tpl.subtitle}</Text>
                  <Text style={[styles.starterTap, { color: sc.orange }]}>Create 3-stop trip →</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <>
            {/* Active Trip ShareCardV2 Summary Panel */}
            <View style={[styles.summaryCard, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder }]}>
              <View style={styles.summaryTopRow}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.summaryEyebrow, { color: sc.deep }]}>ACTIVE ITINERARY</Text>
                  <Text style={[styles.summaryTitle, { color: sc.ink }]} numberOfLines={2}>
                    {activeTrip.name}
                  </Text>
                </View>

                {avgOdds != null ? (
                  <View style={styles.avgOddsBox}>
                    <Text style={[styles.avgOddsNum, { color: sc.orange }]}>{avgOdds}%</Text>
                    <Text style={[styles.avgOddsLbl, { color: sc.deep }]}>AVG STAYODDS</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.statsRow}>
                <View style={[styles.statPill, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}>
                  <Ionicons name="bed-outline" size={14} color={sc.orange} />
                  <Text style={[styles.statPillText, { color: sc.ink }]}>
                    {orderedStopHotels.length} {orderedStopHotels.length === 1 ? 'hotel' : 'hotels'}
                  </Text>
                </View>
                <View style={[styles.statPill, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}>
                  <Ionicons name="moon-outline" size={14} color={sc.orange} />
                  <Text style={[styles.statPillText, { color: sc.ink }]}>
                    {totalNights} {totalNights === 1 ? 'night' : 'nights'}
                  </Text>
                </View>
                {activeTrip.targetMonth ? (
                  <View style={[styles.statPill, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}>
                    <Ionicons name="calendar-outline" size={14} color={sc.orange} />
                    <Text style={[styles.statPillText, { color: sc.ink }]}>
                      {getMonthShortName(activeTrip.targetMonth)}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Month Picker Strip for Seasonality Validation */}
              <View style={{ gap: 6 }}>
                <Text style={[styles.monthLabel, { color: sc.sub }]}>
                  Travel month (checks weather odds for every stop):
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.monthStrip}>
                  <Pressable
                    onPress={() => {
                      lightImpact();
                      setTripCollectionMonth(activeTrip.id, undefined);
                    }}
                    style={[
                      styles.monthChip,
                      {
                        backgroundColor: !activeTrip.targetMonth ? sc.orange : sc.pillBg,
                        borderColor: !activeTrip.targetMonth ? sc.orange : sc.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.monthChipText, { color: !activeTrip.targetMonth ? '#FFFFFF' : sc.ink }]}>
                      Any
                    </Text>
                  </Pressable>
                  {MONTHS.map((m) => {
                    const on = activeTrip.targetMonth === m;
                    return (
                      <Pressable
                        key={m}
                        onPress={() => {
                          lightImpact();
                          setTripCollectionMonth(activeTrip.id, m);
                        }}
                        style={[
                          styles.monthChip,
                          {
                            backgroundColor: on ? sc.orange : sc.pillBg,
                            borderColor: on ? sc.orange : sc.cardBorder,
                          },
                        ]}
                      >
                        <Text style={[styles.monthChipText, { color: on ? '#FFFFFF' : sc.ink }]}>
                          {getMonthShortName(m)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Action Buttons */}
              <View style={styles.actionRow}>
                <Pressable
                  onPress={() => {
                    lightImpact();
                    setPickerSearch('');
                    setPickerOpen(true);
                  }}
                  style={[styles.primaryCta, { backgroundColor: sc.orange, flex: 1 }]}
                >
                  <Ionicons name="add" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryCtaText}>Add Hotels</Text>
                </Pressable>

                <Pressable
                  onPress={handleCompareTrip}
                  style={[
                    styles.secondaryCta,
                    {
                      backgroundColor: sc.pillBg,
                      borderColor: sc.cardBorder,
                      opacity: orderedStopHotels.length >= 2 ? 1 : 0.55,
                    },
                  ]}
                >
                  <Ionicons name="git-compare-outline" size={16} color={sc.orange} />
                  <Text style={[styles.secondaryCtaText, { color: sc.ink }]}>Compare</Text>
                </Pressable>

                <Pressable
                  onPress={handleShareTrip}
                  style={[
                    styles.iconActionBtn,
                    {
                      backgroundColor: sc.pillBg,
                      borderColor: sc.cardBorder,
                      opacity: orderedStopHotels.length > 0 ? 1 : 0.5,
                    },
                  ]}
                  accessibilityLabel="Share trip"
                >
                  <Ionicons name="share-outline" size={17} color={sc.ink} />
                </Pressable>

                <Pressable
                  onPress={() => handleDeleteTrip(activeTrip)}
                  style={[styles.iconActionBtn, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
                  accessibilityLabel="Delete trip"
                >
                  <Ionicons name="trash-outline" size={16} color={sc.muted} />
                </Pressable>
              </View>

              {shareToast ? (
                <Text style={[styles.toastText, { color: sc.deep }]}>✓ {shareToast}</Text>
              ) : null}
            </View>

            {/* Stops List */}
            {orderedStopHotels.length === 0 ? (
              <View style={[styles.emptyStops, { backgroundColor: sc.cardBg, borderColor: sc.cardBorder }]}>
                <Text style={[styles.emptyStopsTitle, { color: sc.ink }]}>No hotels added yet</Text>
                <Text style={[styles.emptyStopsSub, { color: sc.sub }]}>
                  Tap "Add Hotels" above to pick luxury stays from all {hotels.length.toLocaleString()} properties.
                </Text>
              </View>
            ) : (
              <View style={isSplitScreen ? styles.stopsGrid : styles.stopsStack}>
                {orderedStopHotels.map((h, idx) => {
                  const odds = computeStayOdds(h).greatStayOdds;
                  const nights = getNights(activeTrip.id, h.id);
                  const bestMonths = getBestMonths(h);
                  const bestSeason = activeTrip.targetMonth ? isBestInMonth(h, activeTrip.targetMonth) : null;

                  return (
                    <View
                      key={h.id}
                      style={[
                        styles.stopCard,
                        { backgroundColor: sc.cardBg, borderColor: sc.cardBorder },
                        isSplitScreen && styles.stopCardWide,
                      ]}
                    >
                      <View style={styles.stopTopRow}>
                        <View style={[styles.stopBadge, { backgroundColor: sc.orange }]}>
                          <Text style={styles.stopBadgeText}>STOP {idx + 1}</Text>
                        </View>

                        {bestSeason !== null ? (
                          <View
                            style={[
                              styles.seasonBadge,
                              { backgroundColor: bestSeason ? sc.okBg : sc.warnBg },
                            ]}
                          >
                            <Text style={[styles.seasonBadgeText, { color: bestSeason ? sc.okText : sc.warnText }]}>
                              {bestSeason
                                ? `✓ Best Season (${getMonthShortName(activeTrip.targetMonth!)})`
                                : `⚠ Off-Peak · Best: ${bestMonths.shortLabel}`}
                            </Text>
                          </View>
                        ) : (
                          <Text style={[styles.bestMonthsHint, { color: sc.sub }]} numberOfLines={1}>
                            Best: {bestMonths.shortLabel}
                          </Text>
                        )}
                      </View>

                      <Pressable
                        onPress={() => {
                          lightImpact();
                          router.push({ pathname: '/hotel/[id]', params: { id: h.id } });
                        }}
                        style={styles.stopMain}
                      >
                        {h.thumbnail ? (
                          <Image source={{ uri: h.thumbnail }} style={styles.stopThumb} />
                        ) : (
                          <View style={[styles.stopThumb, { backgroundColor: sc.pillBg }]} />
                        )}
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text style={[styles.stopName, { color: sc.ink }]} numberOfLines={2}>
                            {h.name}
                          </Text>
                          <Text style={[styles.stopMeta, { color: sc.sub }]} numberOfLines={1}>
                            {h.location}, {h.country}
                          </Text>
                          {h.priceRange ? (
                            <Text style={[styles.stopPrice, { color: sc.muted }]}>{h.priceRange}</Text>
                          ) : null}
                        </View>
                        <View style={styles.stopOddsBox}>
                          <Text style={[styles.stopOddsNum, { color: sc.orange }]}>
                            {odds != null ? `${odds}%` : '—'}
                          </Text>
                          <Text style={[styles.stopOddsLbl, { color: sc.deep }]}>STAYODDS</Text>
                        </View>
                      </Pressable>

                      {/* Bottom Controls: Nights Stepper + Reorder + Remove */}
                      <View style={[styles.stopControls, { borderTopColor: sc.cardBorder }]}>
                        <View style={[styles.stepper, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}>
                          <Pressable
                            onPress={() => setNights(activeTrip.id, h.id, -1)}
                            style={styles.stepperBtn}
                            hitSlop={6}
                          >
                            <Ionicons name="remove" size={15} color={sc.ink} />
                          </Pressable>
                          <Text style={[styles.stepperText, { color: sc.ink }]}>
                            {nights} {nights === 1 ? 'night' : 'nights'}
                          </Text>
                          <Pressable
                            onPress={() => setNights(activeTrip.id, h.id, 1)}
                            style={styles.stepperBtn}
                            hitSlop={6}
                          >
                            <Ionicons name="add" size={15} color={sc.ink} />
                          </Pressable>
                        </View>

                        <View style={styles.reorderGroup}>
                          <Pressable
                            onPress={() => moveStop(activeTrip.id, h.id, -1)}
                            disabled={idx === 0}
                            style={[
                              styles.miniBtn,
                              { backgroundColor: sc.pillBg, borderColor: sc.cardBorder, opacity: idx === 0 ? 0.35 : 1 },
                            ]}
                            accessibilityLabel="Move stop up"
                          >
                            <Ionicons name="chevron-up" size={15} color={sc.ink} />
                          </Pressable>
                          <Pressable
                            onPress={() => moveStop(activeTrip.id, h.id, 1)}
                            disabled={idx === orderedStopHotels.length - 1}
                            style={[
                              styles.miniBtn,
                              {
                                backgroundColor: sc.pillBg,
                                borderColor: sc.cardBorder,
                                opacity: idx === orderedStopHotels.length - 1 ? 0.35 : 1,
                              },
                            ]}
                            accessibilityLabel="Move stop down"
                          >
                            <Ionicons name="chevron-down" size={15} color={sc.ink} />
                          </Pressable>
                          <Pressable
                            onPress={() => {
                              lightImpact();
                              toggleHotelInCollection(activeTrip.id, h.id);
                            }}
                            style={[styles.miniBtn, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}
                            accessibilityLabel="Remove hotel from trip"
                          >
                            <Ionicons name="close" size={15} color={sc.muted} />
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* Create New Trip Modal */}
      <Modal
        visible={createOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setCreateOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setCreateOpen(false)} />
          <View style={[styles.modalCard, { backgroundColor: sc.pageBg, borderColor: sc.cardBorder }]}>
            <View style={styles.modalHead}>
              <Text style={[styles.modalTitle, { color: sc.ink }]}>New Trip</Text>
              <Pressable onPress={() => setCreateOpen(false)} hitSlop={10}>
                <Ionicons name="close" size={22} color={sc.ink} />
              </Pressable>
            </View>

            <TextInput
              value={newTripName}
              onChangeText={setNewTripName}
              placeholder="e.g. Honeymoon in Maldives & Dubai"
              placeholderTextColor={sc.muted}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleCreateTrip}
              style={[
                styles.input,
                { backgroundColor: sc.pillBg, borderColor: sc.cardBorder, color: sc.ink },
              ]}
            />

            <Text style={[styles.monthLabel, { color: sc.sub }]}>Target travel month (optional):</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.monthStrip}>
              {MONTHS.map((m) => {
                const on = newTripMonth === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => setNewTripMonth(on ? undefined : m)}
                    style={[
                      styles.monthChip,
                      {
                        backgroundColor: on ? sc.orange : sc.cardBg,
                        borderColor: on ? sc.orange : sc.cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.monthChipText, { color: on ? '#FFFFFF' : sc.ink }]}>
                      {getMonthShortName(m)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Pressable
              onPress={handleCreateTrip}
              disabled={!newTripName.trim()}
              style={[
                styles.primaryCta,
                { backgroundColor: sc.orange, opacity: newTripName.trim() ? 1 : 0.45, marginTop: 4 },
              ]}
            >
              <Text style={styles.primaryCtaText}>Create & Pick Hotels →</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Hotel Picker Modal */}
      <Modal
        visible={pickerOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setPickerOpen(false)}
      >
        <View
          style={[
            styles.pickerRoot,
            { backgroundColor: sc.pageBg, paddingTop: Math.max(insets.top, 16), paddingBottom: insets.bottom + 12 },
          ]}
        >
          <View style={styles.pickerHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: sc.deep }]}>ADD TO {activeTrip?.name.toUpperCase() || 'TRIP'}</Text>
              <Text style={[styles.modalTitle, { color: sc.ink }]}>Pick Hotels</Text>
            </View>
            <Pressable
              onPress={() => setPickerOpen(false)}
              style={[styles.doneBtn, { backgroundColor: sc.orange }]}
            >
              <Text style={styles.doneBtnText}>Done</Text>
            </Pressable>
          </View>

          <View style={[styles.searchBox, { backgroundColor: sc.pillBg, borderColor: sc.cardBorder }]}>
            <Ionicons name="search" size={17} color={sc.muted} />
            <TextInput
              value={pickerSearch}
              onChangeText={setPickerSearch}
              placeholder="Search 3,971 luxury hotels, cities, brands..."
              placeholderTextColor={sc.muted}
              style={[styles.searchInput, { color: sc.ink }]}
              clearButtonMode="while-editing"
            />
          </View>

          <FlatList
            data={pickerResults}
            keyExtractor={(item) => item.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.pickerList}
            renderItem={({ item: h }) => {
              const inTrip = Boolean(activeTrip?.hotelIds.includes(h.id));
              const odds = computeStayOdds(h).greatStayOdds;
              const bestSeason = activeTrip?.targetMonth ? isBestInMonth(h, activeTrip.targetMonth) : null;
              return (
                <Pressable
                  onPress={() => {
                    if (!activeTrip) return;
                    lightImpact();
                    toggleHotelInCollection(activeTrip.id, h.id);
                  }}
                  style={[
                    styles.pickerRow,
                    {
                      backgroundColor: inTrip ? sc.cardBg : sc.pillBg,
                      borderColor: inTrip ? sc.orange : sc.cardBorder,
                    },
                  ]}
                >
                  {h.thumbnail ? (
                    <Image source={{ uri: h.thumbnail }} style={styles.pickerThumb} />
                  ) : (
                    <View style={[styles.pickerThumb, { backgroundColor: sc.cardBg }]} />
                  )}
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text style={[styles.pickerName, { color: sc.ink }]} numberOfLines={1}>
                      {h.name}
                    </Text>
                    <Text style={[styles.pickerMeta, { color: sc.sub }]} numberOfLines={1}>
                      {h.location}, {h.country}
                      {odds != null ? ` · ${odds}% StayOdds` : ''}
                    </Text>
                    {bestSeason !== null ? (
                      <Text style={{ fontSize: 11, fontWeight: '700', color: bestSeason ? sc.okText : sc.warnText }}>
                        {bestSeason ? '✓ Best season for trip month' : '⚠ Off-peak for trip month'}
                      </Text>
                    ) : null}
                  </View>
                  <View
                    style={[
                      styles.pickerToggle,
                      { backgroundColor: inTrip ? sc.orange : sc.cardBg, borderColor: inTrip ? sc.orange : sc.cardBorder },
                    ]}
                  >
                    <Ionicons name={inTrip ? 'checkmark' : 'add'} size={16} color={inTrip ? '#FFFFFF' : sc.deep} />
                    <Text style={[styles.pickerToggleText, { color: inTrip ? '#FFFFFF' : sc.deep }]}>
                      {inTrip ? 'Added' : 'Add'}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  screen: { flex: 1 },
  content: { paddingTop: 14, gap: 14, maxWidth: 1100, width: '100%', alignSelf: 'center' },
  headerBlock: { gap: 4 },
  eyebrow: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase' },
  h1: { fontSize: 28, fontWeight: '900', letterSpacing: -0.6, lineHeight: 33 },
  sub: { fontSize: 14, lineHeight: 20 },
  tripTabs: { gap: 8, paddingVertical: 2 },
  tripPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 220,
  },
  tripPillText: { fontSize: 13.5, fontWeight: '800', flexShrink: 1 },
  tripCountBadge: { paddingHorizontal: 7, paddingVertical: 1.5, borderRadius: 999 },
  tripCountText: { fontSize: 11.5, fontWeight: '800' },
  newTripBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  newTripBtnText: { fontSize: 13.5, fontWeight: '800' },
  emptyCard: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 14, alignItems: 'center' },
  emptyIconWrap: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 20, fontWeight: '900', letterSpacing: -0.3, textAlign: 'center' },
  emptySub: { fontSize: 14, lineHeight: 20, textAlign: 'center', maxWidth: 420 },
  emptyActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  starterHeading: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.2, marginTop: 6 },
  starterStack: { width: '100%', gap: 10 },
  starterGridWide: { width: '100%', flexDirection: 'row', gap: 10 },
  starterCard: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  starterTitle: { fontSize: 15, fontWeight: '800' },
  starterSub: { fontSize: 12.5 },
  starterTap: { fontSize: 12.5, fontWeight: '800', marginTop: 4 },
  summaryCard: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 12 },
  summaryTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  summaryEyebrow: { fontSize: 10.5, fontWeight: '800', letterSpacing: 1.1 },
  summaryTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.4, marginTop: 2 },
  avgOddsBox: { alignItems: 'flex-end' },
  avgOddsNum: { fontSize: 32, fontWeight: '900', letterSpacing: -1, lineHeight: 34 },
  avgOddsLbl: { fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  statPillText: { fontSize: 12.5, fontWeight: '700' },
  monthLabel: { fontSize: 12.5, fontWeight: '600' },
  monthStrip: { gap: 6, paddingVertical: 2 },
  monthChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  monthChipText: { fontSize: 12.5, fontWeight: '800' },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 14,
  },
  primaryCtaText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  secondaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  secondaryCtaText: { fontSize: 13.5, fontWeight: '800' },
  iconActionBtn: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  toastText: { fontSize: 12.5, fontWeight: '800' },
  emptyStops: { borderRadius: 20, borderWidth: 1, padding: 20, alignItems: 'center', gap: 6 },
  emptyStopsTitle: { fontSize: 16, fontWeight: '800' },
  emptyStopsSub: { fontSize: 13.5, textAlign: 'center', lineHeight: 19 },
  stopsStack: { gap: 12 },
  stopsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  stopCard: { borderRadius: 22, borderWidth: 1, padding: 14, gap: 12 },
  stopCardWide: { width: '48.5%', flexGrow: 1 },
  stopTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  stopBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  stopBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  seasonBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  seasonBadgeText: { fontSize: 11, fontWeight: '800' },
  bestMonthsHint: { fontSize: 11.5, fontWeight: '700' },
  stopMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stopThumb: { width: 76, height: 64, borderRadius: 12 },
  stopName: { fontSize: 16, fontWeight: '800', letterSpacing: -0.2 },
  stopMeta: { fontSize: 12.5 },
  stopPrice: { fontSize: 11.5, fontWeight: '700', marginTop: 2 },
  stopOddsBox: { alignItems: 'flex-end', minWidth: 64 },
  stopOddsNum: { fontSize: 26, fontWeight: '900', letterSpacing: -0.8, lineHeight: 28 },
  stopOddsLbl: { fontSize: 8.5, fontWeight: '800', letterSpacing: 0.7 },
  stopControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 999, borderWidth: 1, paddingHorizontal: 4, paddingVertical: 3, gap: 8 },
  stepperBtn: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  stepperText: { fontSize: 13, fontWeight: '800', minWidth: 60, textAlign: 'center' },
  reorderGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniBtn: { width: 32, height: 32, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(12,10,8,0.55)', justifyContent: 'center', padding: 20 },
  modalCard: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 14, maxWidth: 440, width: '100%', alignSelf: 'center' },
  modalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontSize: 21, fontWeight: '900', letterSpacing: -0.4 },
  input: { borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, fontWeight: '600' },
  pickerRoot: { flex: 1, paddingHorizontal: 16, gap: 12 },
  pickerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  doneBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
  doneBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  searchInput: { flex: 1, fontSize: 15, fontWeight: '600', padding: 0 },
  pickerList: { gap: 8, paddingBottom: 24 },
  pickerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1, padding: 10 },
  pickerThumb: { width: 56, height: 48, borderRadius: 10 },
  pickerName: { fontSize: 14.5, fontWeight: '800' },
  pickerMeta: { fontSize: 12 },
  pickerToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  pickerToggleText: { fontSize: 12, fontWeight: '800' },
});
