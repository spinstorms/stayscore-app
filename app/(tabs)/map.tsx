import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeHotelMap } from '../../components/NativeHotelMap';
import type {
  MapCameraRegion,
  MapStyleMode,
  NativeHotelMapRef,
} from '../../components/NativeHotelMap.types';
import { AWARD_LISTS, matchesAwardList, type AwardListId } from '../../lib/awards';
import { useAdaptiveLayout } from '../../lib/layout';
import { computeStayOdds, getTonePalette, isVisitedProperty } from '../../lib/scoring';
import { useStayOdds } from '../../lib/store';
import { Colors } from '../../lib/theme';
import type { Hotel } from '../../lib/types';

type MapScope = 'all' | 'visited' | 'saved' | AwardListId;
const AWARD_SCOPES = AWARD_LISTS.map((l) => l.id) as string[];

interface RegionViewport {
  id: string;
  label: string;
  regionFilter: string | null;
  countryFilter?: string[];
  camera: MapCameraRegion;
}

const REGION_VIEWPORTS: RegionViewport[] = [
  {
    id: 'world',
    label: 'World',
    regionFilter: null,
    camera: { latitude: 24, longitude: 18, latitudeDelta: 115, longitudeDelta: 130 },
  },
  {
    id: 'europe',
    label: 'Europe',
    regionFilter: 'Europe',
    camera: { latitude: 48.5, longitude: 10.5, latitudeDelta: 28, longitudeDelta: 38 },
  },
  {
    id: 'asia',
    label: 'Asia',
    regionFilter: 'Asia',
    camera: { latitude: 21.0, longitude: 108.0, latitudeDelta: 48, longitudeDelta: 56 },
  },
  {
    id: 'maldives-io',
    label: 'Maldives & Indian Ocean',
    regionFilter: 'Maldives & Indian Ocean',
    camera: { latitude: 1.5, longitude: 69.0, latitudeDelta: 22, longitudeDelta: 24 },
  },
  {
    id: 'australia-pacific',
    label: 'Australia & Pacific',
    regionFilter: 'Australia & Pacific',
    camera: { latitude: -26.0, longitude: 145.0, latitudeDelta: 38, longitudeDelta: 52 },
  },
  {
    id: 'americas',
    label: 'Americas',
    regionFilter: 'Americas',
    camera: { latitude: 14.0, longitude: -92.0, latitudeDelta: 78, longitudeDelta: 78 },
  },
  {
    id: 'caribbean-mexico',
    label: 'Caribbean & Mexico',
    regionFilter: 'Caribbean & Mexico',
    camera: { latitude: 21.0, longitude: -84.0, latitudeDelta: 20, longitudeDelta: 32 },
  },
  {
    id: 'middle-east',
    label: 'Middle East',
    regionFilter: 'Middle East',
    camera: { latitude: 25.0, longitude: 48.0, latitudeDelta: 14, longitudeDelta: 22 },
  },
  {
    id: 'africa',
    label: 'Africa',
    regionFilter: 'Africa',
    camera: { latitude: 2.0, longitude: 18.0, latitudeDelta: 62, longitudeDelta: 55 },
  },
  {
    id: 'japan',
    label: 'Japan',
    regionFilter: null,
    countryFilter: ['Japan'],
    camera: { latitude: 35.8, longitude: 137.5, latitudeDelta: 14, longitudeDelta: 14 },
  },
  {
    id: 'maldives',
    label: 'Maldives',
    regionFilter: null,
    countryFilter: ['Maldives'],
    camera: { latitude: 3.6, longitude: 73.2, latitudeDelta: 6.5, longitudeDelta: 5.5 },
  },
  {
    id: 'mexico',
    label: 'Mexico',
    regionFilter: null,
    countryFilter: ['Mexico'],
    camera: { latitude: 21.5, longitude: -99.5, latitudeDelta: 12, longitudeDelta: 18 },
  },
  {
    id: 'bali',
    label: 'Indonesia',
    regionFilter: null,
    countryFilter: ['Indonesia'],
    camera: { latitude: -8.5, longitude: 116.5, latitudeDelta: 5.5, longitudeDelta: 9.5 },
  },
  {
    id: 'thailand',
    label: 'Thailand',
    regionFilter: null,
    countryFilter: ['Thailand'],
    camera: { latitude: 13.0, longitude: 100.8, latitudeDelta: 12, longitudeDelta: 8 },
  },
  {
    id: 'greece',
    label: 'Greece',
    regionFilter: null,
    countryFilter: ['Greece'],
    camera: { latitude: 37.8, longitude: 24.0, latitudeDelta: 6.5, longitudeDelta: 8.5 },
  },
  {
    id: 'turkey',
    label: 'Turkey',
    regionFilter: null,
    countryFilter: ['Turkey'],
    camera: { latitude: 39.0, longitude: 31.5, latitudeDelta: 7, longitudeDelta: 11 },
  },
  {
    id: 'egypt',
    label: 'Egypt',
    regionFilter: null,
    countryFilter: ['Egypt'],
    camera: { latitude: 27.2, longitude: 32.2, latitudeDelta: 8.5, longitudeDelta: 8 },
  },
];

const MAP_STYLE_CYCLE: MapStyleMode[] = ['hybrid', 'satellite', 'standard'];

function mapStyleLabel(mode: MapStyleMode): string {
  if (mode === 'hybrid') return '3D Hybrid';
  if (mode === 'satellite') return 'Satellite';
  return 'Standard';
}

export default function WorldMapScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isSplitScreen } = useAdaptiveLayout();
  const { hotels, shortlist, isShortlisted, toggleShortlist, pushToCompare, loading } = useStayOdds();

  const mapRef = useRef<NativeHotelMapRef | null>(null);
  const params = useLocalSearchParams<{ scope?: string }>();

  const [viewportId, setViewportId] = useState<string>('world');
  const [scope, setScope] = useState<MapScope>('all');
  const [selectedId, setSelectedId] = useState<string>('taaktana-labuan-bajo');
  const [mapStyle, setMapStyle] = useState<MapStyleMode>('hybrid');
  const [sheetExpanded, setSheetExpanded] = useState<boolean>(false);
  const [sheetVisible, setSheetVisible] = useState<boolean>(true);
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);

  React.useEffect(() => {
    if (params.scope && AWARD_SCOPES.includes(String(params.scope))) {
      setScope(params.scope as MapScope);
    }
  }, [params.scope]);

  const shortlistSet = useMemo(() => new Set(shortlist), [shortlist]);

  const viewport = useMemo(
    () => REGION_VIEWPORTS.find((v) => v.id === viewportId) || REGION_VIEWPORTS[0],
    [viewportId]
  );

  const visibleHotels = useMemo(() => {
    return hotels.filter((h) => {
      if (typeof h.lat !== 'number' || typeof h.lng !== 'number') return false;
      if (scope === 'visited' && !isVisitedProperty(h)) return false;
      if (scope === 'saved' && !shortlistSet.has(h.id)) return false;
      if (AWARD_SCOPES.includes(scope) && !matchesAwardList(h, scope as AwardListId)) return false;
      if (viewport.countryFilter && !viewport.countryFilter.includes(h.country)) return false;
      if (viewport.regionFilter && h.region !== viewport.regionFilter) return false;
      return true;
    });
  }, [hotels, scope, shortlistSet, viewport]);

  const selectedHotel: Hotel | null = useMemo(() => {
    return (
      visibleHotels.find((h) => h.id === selectedId) ||
      visibleHotels[0] ||
      hotels.find((h) => h.id === selectedId) ||
      null
    );
  }, [visibleHotels, hotels, selectedId]);

  const selectedOdds = useMemo(
    () => (selectedHotel ? computeStayOdds(selectedHotel) : null),
    [selectedHotel]
  );

  const triggerHaptic = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  }, []);

  const handleSelectHotel = useCallback(
    (hotel: Hotel, shouldFly = true) => {
      triggerHaptic();
      setSelectedId(hotel.id);
      setSheetVisible(true);
      if (shouldFly) {
        mapRef.current?.flyToHotel(hotel, 850);
      }
    },
    [triggerHaptic]
  );

  const handleSelectRegion = useCallback(
    (rv: RegionViewport) => {
      triggerHaptic();
      setViewportId(rv.id);
      mapRef.current?.flyToRegion(rv.camera, 750);
    },
    [triggerHaptic]
  );

  const handleCycleMapStyle = useCallback(() => {
    triggerHaptic();
    setMapStyle((prev) => {
      const idx = MAP_STYLE_CYCLE.indexOf(prev);
      return MAP_STYLE_CYCLE[(idx + 1) % MAP_STYLE_CYCLE.length];
    });
  }, [triggerHaptic]);

  const handleFlyToGlobe = useCallback(() => {
    triggerHaptic();
    mapRef.current?.flyToRegion(viewport.camera, 800);
  }, [triggerHaptic, viewport.camera]);

  const handleFlyToSelected = useCallback(() => {
    if (!selectedHotel) return;
    triggerHaptic();
    mapRef.current?.flyToHotel(selectedHotel, 850);
  }, [selectedHotel, triggerHaptic]);

  if (loading && !hotels.length) {
    return (
      <View style={styles.center}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color="#C084FC" />
        <Text style={styles.loadingText}>Loading 3D hotel globe…</Text>
      </View>
    );
  }

  const topOffset = Math.max(insets.top, 14) + 8;

  const renderFilterStrips = () => (
    <View style={styles.filterBlock}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillRow}
      >
        {(
          [
            ['all', `All (${hotels.length})`],
            ['visited', 'Verified'],
            ['saved', `♥ ${shortlist.length}`],
          ] as const
        ).map(([k, lbl]) => {
          const active = scope === k;
          return (
            <Pressable
              key={k}
              onPress={() => {
                triggerHaptic();
                setScope(k);
              }}
              style={[styles.glassPill, active && styles.glassPillActive]}
            >
              <Text style={[styles.glassPillText, active && styles.glassPillTextActive]}>
                {lbl}
              </Text>
            </Pressable>
          );
        })}

        {AWARD_LISTS.map((l) => {
          const active = scope === l.id;
          return (
            <Pressable
              key={l.id}
              onPress={() => {
                triggerHaptic();
                setScope(active ? 'all' : l.id);
              }}
              style={[styles.glassPill, active && styles.glassPillAwardActive]}
            >
              <Text style={[styles.glassPillText, active && styles.glassPillTextActive]}>
                {l.id === 'w50' ? "World's 50 Best" : `MICHELIN ${l.short}`}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillRow}
      >
        {REGION_VIEWPORTS.map((rv) => {
          const active = rv.id === viewportId;
          return (
            <Pressable
              key={rv.id}
              onPress={() => handleSelectRegion(rv)}
              style={[styles.regionChip, active && styles.regionChipActive]}
            >
              <Text style={[styles.regionChipText, active && styles.regionChipTextActive]}>
                {rv.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );

  const renderSelectedCard = () => {
    if (!selectedHotel || !selectedOdds) {
      return (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>
            {scope === 'saved'
              ? 'No saved hotels in this region yet'
              : 'No stays match this filter'}
          </Text>
          <Text style={styles.emptySub}>
            Switch to World or All to explore {hotels.length} properties.
          </Text>
        </View>
      );
    }

    const saved = isShortlisted(selectedHotel.id);
    const toneRing = getTonePalette(selectedOdds.statusTone).ring;

    return (
      <View style={styles.selectedCard}>
        <Pressable
          style={styles.selectedTop}
          onPress={handleFlyToSelected}
          accessibilityLabel={`Zoom to ${selectedHotel.name}`}
        >
          <Image source={{ uri: selectedHotel.thumbnail }} style={styles.selectedThumb} />
          <View style={{ flex: 1 }}>
            <View style={styles.selectedMetaRow}>
              <View style={styles.bedBadgeRow}>
                <View style={styles.bedMiniIcon}>
                  <Ionicons name="bed" size={11} color="#FFFFFF" />
                </View>
                <Text
                  style={[
                    styles.selectedTier,
                    { color: selectedOdds.firstHand ? '#FBBF24' : '#2DD4BF' },
                  ]}
                  numberOfLines={1}
                >
                  {selectedOdds.tierLabel}
                </Text>
              </View>
            </View>

            <Text style={styles.selectedTitle} numberOfLines={1}>
              {selectedHotel.name}
            </Text>
            <Text style={styles.selectedLoc} numberOfLines={1}>
              {selectedHotel.location}, {selectedHotel.country}
            </Text>
          </View>

          <View style={[styles.oddsRing, { borderColor: toneRing }]}>
            <Text style={styles.oddsRingNum}>
              {selectedOdds.greatStayOdds != null ? `${selectedOdds.greatStayOdds}%` : '—'}
            </Text>
            <Text style={styles.oddsRingLbl}>ODDS</Text>
          </View>
        </Pressable>

        <View style={styles.actionRow}>
          <Pressable
            style={[styles.primaryBtn, { flex: 1 }]}
            onPress={() =>
              router.push({ pathname: '/hotel/[id]', params: { id: selectedHotel.id } })
            }
          >
            <Text style={styles.primaryBtnText}>Full Breakdown →</Text>
          </Pressable>

          <Pressable
            style={styles.secondaryBtn}
            onPress={() => {
              pushToCompare(selectedHotel.id);
              router.push('/(tabs)/compare');
            }}
          >
            <Ionicons name="git-compare-outline" size={15} color="#E2E8F0" />
            <Text style={styles.secondaryBtnText}>VS</Text>
          </Pressable>

          <Pressable
            style={[styles.secondaryBtn, saved && styles.savedBtnActive]}
            onPress={() => {
              triggerHaptic();
              toggleShortlist(selectedHotel.id);
            }}
          >
            <Ionicons
              name={saved ? 'heart' : 'heart-outline'}
              size={16}
              color={saved ? '#FB7185' : '#E2E8F0'}
            />
          </Pressable>
        </View>
      </View>
    );
  };

  const renderStaysList = (maxHeight?: number) => (
    <ScrollView
      style={maxHeight ? { maxHeight } : { flex: 1 }}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.staysListContent}
    >
      {visibleHotels.slice(0, 60).map((hotel) => {
        const active = selectedHotel?.id === hotel.id;
        const visited = isVisitedProperty(hotel);
        const saved = shortlistSet.has(hotel.id);
        const iconBg = active
          ? '#9333EA'
          : saved
            ? '#F43F5E'
            : visited
              ? Colors.accent
              : '#14B8A6';

        return (
          <Pressable
            key={hotel.id}
            onPress={() => {
              handleSelectHotel(hotel, true);
              if (!isSplitScreen) setSheetExpanded(false);
            }}
            style={[styles.stayRow, active && styles.stayRowActive]}
          >
            <View style={[styles.stayRowIcon, { backgroundColor: iconBg }]}>
              <Ionicons name="bed" size={14} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stayRowTitle} numberOfLines={1}>
                {hotel.name}
              </Text>
              <Text style={styles.stayRowSub} numberOfLines={1}>
                {hotel.location}, {hotel.country}
                {hotel.brand ? ` • ${hotel.brand}` : ''}
              </Text>
            </View>
            <Ionicons
              name="navigate-outline"
              size={15}
              color={active ? '#C084FC' : 'rgba(255,255,255,0.45)'}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Full-bleed Native 3D Apple Maps (iOS) / Google Maps (Android) */}
      <NativeHotelMap
        ref={mapRef}
        hotels={visibleHotels}
        selectedHotelId={selectedHotel?.id ?? null}
        shortlistSet={shortlistSet}
        mapStyle={mapStyle}
        initialRegion={REGION_VIEWPORTS[0].camera}
        onSelectHotel={(hotel) => handleSelectHotel(hotel, true)}
      />

      {/* Top-Right Floating Glass Map Controls (matches iOS Maps / Tripsy style) */}
      <View style={[styles.rightControlsWrap, { top: topOffset }]} pointerEvents="box-none">
        <BlurView intensity={75} tint="dark" style={styles.rightControlsGlass}>
          <Pressable
            style={styles.controlBtn}
            onPress={handleCycleMapStyle}
            accessibilityLabel={`Switch map style, currently ${mapStyleLabel(mapStyle)}`}
          >
            <Ionicons
              name={
                mapStyle === 'standard'
                  ? 'map-outline'
                  : mapStyle === 'satellite'
                    ? 'layers-outline'
                    : 'earth-outline'
              }
              size={19}
              color="#FFFFFF"
            />
          </Pressable>

          <View style={styles.controlDivider} />

          <Pressable
            style={styles.controlBtn}
            onPress={handleFlyToSelected}
            accessibilityLabel="Zoom to selected hotel"
          >
            <Ionicons name="navigate" size={17} color="#C084FC" />
          </Pressable>

          <View style={styles.controlDivider} />

          <Pressable
            style={styles.controlBtn}
            onPress={handleFlyToGlobe}
            accessibilityLabel="Zoom out to region globe"
          >
            <Ionicons name="globe-outline" size={19} color="#FFFFFF" />
          </Pressable>
        </BlurView>

        <BlurView intensity={65} tint="dark" style={styles.styleBadge}>
          <Text style={styles.styleBadgeText}>{mapStyleLabel(mapStyle)}</Text>
        </BlurView>
      </View>

      {/* Split-Screen / iPad / Landscape Floating Left Glass Sheet */}
      {isSplitScreen ? (
        sheetVisible ? (
          <View
            style={[
              styles.sideSheetOuter,
              { top: topOffset, bottom: Math.max(insets.bottom, 14) + 8 },
            ]}
          >
            <BlurView intensity={80} tint="dark" style={styles.sideSheetGlass}>
              <View style={styles.sheetHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sheetKicker}>Stays • {visibleHotels.length}</Text>
                  <Text style={styles.sheetTitle} numberOfLines={1}>
                    {viewport.label}
                  </Text>
                </View>

                <Pressable
                  style={styles.circleIconBtn}
                  onPress={() => {
                    triggerHaptic();
                    setFiltersOpen((v) => !v);
                  }}
                >
                  <Ionicons
                    name={filtersOpen ? 'options' : 'options-outline'}
                    size={17}
                    color={filtersOpen ? '#C084FC' : '#FFFFFF'}
                  />
                </Pressable>

                <Pressable
                  style={styles.circleIconBtn}
                  onPress={() => {
                    triggerHaptic();
                    setSheetVisible(false);
                  }}
                >
                  <Ionicons name="close" size={18} color="#FFFFFF" />
                </Pressable>
              </View>

              {renderFilterStrips()}
              {renderSelectedCard()}
              <View style={styles.listHeaderRow}>
                <Text style={styles.listHeaderLabel}>STAYS IN VIEW</Text>
                <Text style={styles.listHeaderHint}>Tap to fly 3D</Text>
              </View>
              {renderStaysList()}
            </BlurView>
          </View>
        ) : (
          <Pressable
            style={[styles.reopenPillOuter, { top: topOffset, left: 16 }]}
            onPress={() => {
              triggerHaptic();
              setSheetVisible(true);
            }}
          >
            <BlurView intensity={80} tint="dark" style={styles.reopenPillGlass}>
              <Ionicons name="bed" size={15} color="#C084FC" />
              <Text style={styles.reopenPillText}>
                {viewport.label} • {visibleHotels.length} stays
              </Text>
            </BlurView>
          </Pressable>
        )
      ) : (
        /* iPhone Portrait: Top Floating Filter Pill + Bottom Frosted Sheet */
        <>
          <View style={[styles.mobileTopWrap, { top: topOffset }]} pointerEvents="box-none">
            <BlurView intensity={75} tint="dark" style={styles.mobileHeaderGlass}>
              <Pressable
                style={styles.mobileHeaderMain}
                onPress={() => {
                  triggerHaptic();
                  setFiltersOpen((v) => !v);
                }}
              >
                <View style={styles.mobileBedDot}>
                  <Ionicons name="bed" size={12} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.mobileHeaderTitle} numberOfLines={1}>
                    {viewport.label}
                  </Text>
                  <Text style={styles.mobileHeaderSub} numberOfLines={1}>
                    {visibleHotels.length} {visibleHotels.length === 1 ? 'stay' : 'stays'}
                    {scope !== 'all' ? ` • ${scope}` : ''}
                  </Text>
                </View>
                <Ionicons
                  name={filtersOpen ? 'chevron-up' : 'options-outline'}
                  size={17}
                  color="#E2E8F0"
                />
              </Pressable>

              {filtersOpen ? <View style={styles.mobileFiltersInner}>{renderFilterStrips()}</View> : null}
            </BlurView>
          </View>

          {sheetVisible ? (
            <View style={[styles.bottomSheetOuter, { bottom: 12 }]}>
              <BlurView intensity={85} tint="dark" style={styles.bottomSheetGlass}>
                {/* Drag / Expand Handle */}
                <View style={styles.sheetTopBar}>
                  <Pressable
                    style={styles.handleHitArea}
                    onPress={() => {
                      triggerHaptic();
                      setSheetExpanded((v) => !v);
                    }}
                  >
                    <View style={styles.grabHandle} />
                  </Pressable>

                  <View style={styles.bottomHeaderRow}>
                    <Pressable
                      style={styles.listToggleBtn}
                      onPress={() => {
                        triggerHaptic();
                        setSheetExpanded((v) => !v);
                      }}
                    >
                      <Ionicons
                        name={sheetExpanded ? 'chevron-down' : 'list-outline'}
                        size={14}
                        color="#E2E8F0"
                      />
                      <Text style={styles.listToggleText}>
                        {sheetExpanded ? 'Compact' : `All ${visibleHotels.length} Stays`}
                      </Text>
                    </Pressable>

                    <Pressable
                      style={styles.smallCloseBtn}
                      onPress={() => {
                        triggerHaptic();
                        setSheetVisible(false);
                      }}
                      accessibilityLabel="Hide stays panel"
                    >
                      <Ionicons name="close" size={15} color="#CBD5E1" />
                    </Pressable>
                  </View>
                </View>

                {renderSelectedCard()}

                {sheetExpanded ? (
                  renderStaysList(230)
                ) : visibleHotels.length > 1 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.quickChipsRow}
                  >
                    {visibleHotels.slice(0, 20).map((hotel) => {
                      const active = selectedHotel?.id === hotel.id;
                      return (
                        <Pressable
                          key={hotel.id}
                          onPress={() => handleSelectHotel(hotel, true)}
                          style={[styles.quickChip, active && styles.quickChipActive]}
                        >
                          <Text
                            style={[styles.quickChipText, active && styles.quickChipTextActive]}
                            numberOfLines={1}
                          >
                            {hotel.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : null}
              </BlurView>
            </View>
          ) : (
            <Pressable
              style={[styles.reopenBottomOuter, { bottom: 16 }]}
              onPress={() => {
                triggerHaptic();
                setSheetVisible(true);
              }}
            >
              <BlurView intensity={80} tint="dark" style={styles.reopenPillGlass}>
                <Ionicons name="bed" size={15} color="#C084FC" />
                <Text style={styles.reopenPillText}>
                  Show {visibleHotels.length} Stays
                </Text>
              </BlurView>
            </Pressable>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#050A14',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: '#050A14',
  },
  loadingText: {
    color: '#CBD5E1',
    fontSize: 14,
    fontWeight: '600',
  },

  /* Right-side Floating Map Controls */
  rightControlsWrap: {
    position: 'absolute',
    right: 14,
    alignItems: 'flex-end',
    gap: 8,
    zIndex: 30,
  },
  rightControlsGlass: {
    width: 44,
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: 'rgba(18, 22, 32, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    paddingVertical: 4,
  },
  controlBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlDivider: {
    width: 24,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  styleBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: 'rgba(18, 22, 32, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  styleBadgeText: {
    color: '#E2E8F0',
    fontSize: 10.5,
    fontWeight: '700',
  },

  /* Split-Screen / iPad Left Floating Sheet */
  sideSheetOuter: {
    position: 'absolute',
    left: 16,
    width: 344,
    zIndex: 25,
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  sideSheetGlass: {
    flex: 1,
    backgroundColor: 'rgba(18, 22, 30, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 28,
    padding: 14,
    gap: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetKicker: {
    color: 'rgba(226, 232, 240, 0.65)',
    fontSize: 11.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sheetTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  circleIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Mobile Portrait Top Bar */
  mobileTopWrap: {
    position: 'absolute',
    left: 14,
    right: 68,
    zIndex: 25,
  },
  mobileHeaderGlass: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: 'rgba(18, 22, 30, 0.76)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  mobileHeaderMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  mobileBedDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#9333EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  mobileHeaderSub: {
    color: 'rgba(203, 213, 225, 0.78)',
    fontSize: 11,
    fontWeight: '600',
  },
  mobileFiltersInner: {
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
    paddingTop: 8,
  },

  /* Filter Pills */
  filterBlock: {
    gap: 8,
  },
  pillRow: {
    gap: 6,
    paddingRight: 8,
  },
  glassPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  glassPillActive: {
    backgroundColor: '#9333EA',
    borderColor: '#C084FC',
  },
  glassPillAwardActive: {
    backgroundColor: Colors.accent,
    borderColor: '#FDE047',
  },
  glassPillText: {
    color: 'rgba(241, 245, 249, 0.85)',
    fontSize: 11.5,
    fontWeight: '700',
  },
  glassPillTextActive: {
    color: '#FFFFFF',
  },
  regionChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  regionChipActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  regionChipText: {
    color: 'rgba(226, 232, 240, 0.85)',
    fontSize: 11.5,
    fontWeight: '600',
  },
  regionChipTextActive: {
    color: '#0F172A',
    fontWeight: '800',
  },

  /* Mobile Portrait Bottom Frosted Sheet */
  bottomSheetOuter: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 25,
    borderRadius: 26,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  bottomSheetGlass: {
    backgroundColor: 'rgba(18, 22, 30, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 26,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 12,
    gap: 10,
  },
  sheetTopBar: {
    gap: 4,
  },
  handleHitArea: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  grabHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  bottomHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
  },
  listToggleText: {
    color: '#E2E8F0',
    fontSize: 11.5,
    fontWeight: '700',
  },
  smallCloseBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Selected Hotel Dark Card */
  selectedCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 18,
    padding: 11,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    gap: 10,
  },
  selectedTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  selectedThumb: {
    width: 56,
    height: 56,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  selectedMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bedBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  bedMiniIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#9333EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedTier: {
    fontSize: 10.5,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  selectedTitle: {
    color: '#FFFFFF',
    fontSize: 15.5,
    fontWeight: '800',
    marginTop: 2,
  },
  selectedLoc: {
    color: 'rgba(203, 213, 225, 0.8)',
    fontSize: 12,
    marginTop: 1,
  },
  oddsRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2.5,
    backgroundColor: 'rgba(10, 14, 22, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  oddsRingNum: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  oddsRingLbl: {
    color: 'rgba(203, 213, 225, 0.7)',
    fontSize: 8,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtn: {
    backgroundColor: '#9333EA',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  savedBtnActive: {
    backgroundColor: 'rgba(244, 63, 94, 0.2)',
    borderColor: 'rgba(251, 113, 133, 0.55)',
  },
  secondaryBtnText: {
    color: '#F1F5F9',
    fontSize: 12.5,
    fontWeight: '800',
  },

  /* Stays List */
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  listHeaderLabel: {
    color: 'rgba(148, 163, 184, 0.85)',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  listHeaderHint: {
    color: '#C084FC',
    fontSize: 11,
    fontWeight: '600',
  },
  staysListContent: {
    gap: 6,
    paddingBottom: 6,
  },
  stayRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  stayRowActive: {
    backgroundColor: 'rgba(147, 51, 234, 0.22)',
    borderColor: 'rgba(192, 132, 252, 0.5)',
  },
  stayRowIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stayRowTitle: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  stayRowSub: {
    color: 'rgba(203, 213, 225, 0.72)',
    fontSize: 11.5,
    marginTop: 1,
  },

  /* Quick Horizontal Switcher */
  quickChipsRow: {
    gap: 7,
    paddingRight: 8,
  },
  quickChip: {
    maxWidth: 175,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  quickChipActive: {
    backgroundColor: '#9333EA',
    borderColor: '#C084FC',
  },
  quickChipText: {
    color: '#E2E8F0',
    fontSize: 11.5,
    fontWeight: '600',
  },
  quickChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },

  /* Reopen Pill */
  reopenPillOuter: {
    position: 'absolute',
    zIndex: 25,
    borderRadius: 999,
    overflow: 'hidden',
  },
  reopenBottomOuter: {
    position: 'absolute',
    alignSelf: 'center',
    zIndex: 25,
    borderRadius: 999,
    overflow: 'hidden',
  },
  reopenPillGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: 'rgba(18, 22, 30, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
  },
  reopenPillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  /* Empty State */
  emptyCard: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    gap: 4,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  emptySub: {
    color: 'rgba(203, 213, 225, 0.75)',
    fontSize: 12,
    textAlign: 'center',
  },
});
