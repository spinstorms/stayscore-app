import { Ionicons } from '@expo/vector-icons';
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
import { lazyTab } from '../../../components/LazyTab';
import { DotMap } from '../../../components/map/DotMap';
import { NativeHotelMap, nativeMapAvailable } from '../../../components/map/NativeHotelMap';
import type { MapStyleMode, NativeHotelMapHandle } from '../../../components/map/types';
import { withRailShortcuts } from '../../../components/RailShortcuts';
import { openExternalUrl } from '../../../lib/api';
import {
  applyAwardFilters,
  AWARD_FILTERS,
  AWARD_LISTS,
  matchesAwardList,
  type AwardFilterId,
  type AwardListId,
  type DiningMap,
} from '../../../lib/awards';
import { t } from '../../../lib/i18n';
import { useAdaptiveLayout, useAndroidBarSpace, useRailInsets } from '../../../lib/layout';
import { openInMaps } from '../../../lib/openInMaps';
import { loadGuestRanks } from '../../../lib/ranks';
import { computeStayOdds, getTonePalette, isVisitedProperty } from '../../../lib/scoring';
import { useStayOdds } from '../../../lib/store';
import { Colors } from '../../../lib/theme';
import type { Hotel } from '../../../lib/types';

type MapScope = 'all' | 'visited' | 'saved' | AwardListId;
const AWARD_SCOPES = AWARD_LISTS.map((l) => l.id) as string[];

interface RegionViewport {
  id: string;
  label: string;
  regionFilter: string | null;
  countryFilter?: string[];
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

const REGION_VIEWPORTS: RegionViewport[] = [
  { id: 'world', label: 'World', regionFilter: null, minLat: -55, maxLat: 66, minLng: -162, maxLng: 179.5 },
  { id: 'europe', label: 'Europe', regionFilter: 'Europe', minLat: 35.0, maxLat: 65.5, minLng: -25.0, maxLng: 36.0 },
  { id: 'asia', label: 'Asia', regionFilter: 'Asia', minLat: -11.5, maxLat: 46.0, minLng: 70.0, maxLng: 146.5 },
  { id: 'maldives-io', label: 'Maldives & Indian Ocean', regionFilter: 'Maldives & Indian Ocean', minLat: -22.5, maxLat: 8.5, minLng: 51.0, maxLng: 76.0 },
  { id: 'australia-pacific', label: 'Australia & Pacific', regionFilter: 'Australia & Pacific', minLat: -47.5, maxLat: -10.0, minLng: 112.0, maxLng: 179.5 },
  { id: 'americas', label: 'Americas', regionFilter: 'Americas', minLat: -54.0, maxLat: 54.0, minLng: -162.0, maxLng: -34.0 },
  { id: 'caribbean-mexico', label: 'Caribbean & Mexico', regionFilter: 'Caribbean & Mexico', minLat: 10.5, maxLat: 33.0, minLng: -112.0, maxLng: -58.5 },
  { id: 'middle-east', label: 'Middle East', regionFilter: 'Middle East', minLat: 19.0, maxLat: 31.5, minLng: 29.0, maxLng: 60.0 },
  { id: 'africa', label: 'Africa', regionFilter: 'Africa', minLat: -36.0, maxLat: 36.0, minLng: -18.0, maxLng: 45.0 },
  { id: 'japan', label: 'Japan', regionFilter: null, countryFilter: ['Japan'], minLat: 24.0, maxLat: 45.8, minLng: 123.5, maxLng: 146.0 },
  { id: 'maldives', label: 'Maldives', regionFilter: null, countryFilter: ['Maldives'], minLat: -1.2, maxLat: 7.4, minLng: 71.8, maxLng: 74.6 },
  { id: 'mexico', label: 'Mexico', regionFilter: null, countryFilter: ['Mexico'], minLat: 16.5, maxLat: 26.0, minLng: -112.0, maxLng: -85.5 },
  { id: 'bali', label: 'Indonesia', regionFilter: null, countryFilter: ['Indonesia'], minLat: -10.8, maxLat: -6.5, minLng: 109.5, maxLng: 121.0 },
  { id: 'thailand', label: 'Thailand', regionFilter: null, countryFilter: ['Thailand'], minLat: 6.5, maxLat: 20.5, minLng: 97.5, maxLng: 103.5 },
  { id: 'greece', label: 'Greece', regionFilter: null, countryFilter: ['Greece'], minLat: 34.8, maxLat: 41.2, minLng: 19.5, maxLng: 28.5 },
  { id: 'turkey', label: 'Turkey', regionFilter: null, countryFilter: ['Turkey'], minLat: 36.2, maxLat: 42.0, minLng: 26.2, maxLng: 36.5 },
  { id: 'egypt', label: 'Egypt', regionFilter: null, countryFilter: ['Egypt'], minLat: 23.5, maxLat: 31.5, minLng: 29.0, maxLng: 35.5 },
];

const MAP_STYLES: MapStyleMode[] = ['hybrid', 'satellite', 'standard'];

function mapStyleLabel(mode: MapStyleMode): string {
  if (mode === 'hybrid') return '3D Hybrid';
  if (mode === 'satellite') return t('Satellite');
  return t('Map');
}

export function WorldMapScreen() {
  const router = useRouter();
  const { hotels, shortlist, isShortlisted, toggleShortlist, pushToCompare, loading } = useStayOdds();

  const mapRef = useRef<NativeHotelMapHandle | null>(null);
  const insets = useSafeAreaInsets();
  const railInsets = useRailInsets();
  const androidBarSpace = useAndroidBarSpace();
  const { isSplitScreen, width: winW, height: winH } = useAdaptiveLayout();
  // wide but short window (iPhone Duo half-open "attach" position, landscape phones): the panels
  // dock to the left at a fixed width so most of the globe stays visible
  const shortLandscape = !isSplitScreen && winW > winH && winW >= 560;
  const DOCK_W = 360;

  const [viewportId, setViewportId] = useState<string>('world');
  const params = useLocalSearchParams<{ scope?: string; awards?: string; match?: string }>();
  const [scope, setScope] = useState<MapScope>('all');
  // Multi-select award filters, as on stayodds.com/hotels/: pick one or more, match all or any.
  const [awards, setAwards] = useState<AwardFilterId[]>([]);
  const [awardMatch, setAwardMatch] = useState<'all' | 'any'>('all');
  const [dining, setDining] = useState<DiningMap>({});

  React.useEffect(() => {
    const sc = params.scope ? String(params.scope) : '';
    if (sc === 'w50' || sc === 'tl100' || sc === 'laliste') {
      // single-award scope -> award filter (the website migrates it the same way)
      setScope('all');
      setAwards((a) => (a.includes(sc) ? a : [...a, sc]));
    } else if (sc && AWARD_SCOPES.includes(sc)) {
      setScope(sc as MapScope);
    }
    if (params.awards) {
      const ids = String(params.awards)
        .split(',')
        .filter((a): a is AwardFilterId => AWARD_FILTERS.some((f) => f.id === a));
      setAwards(ids);
    }
    if (params.match === 'any') setAwardMatch('any');
  }, [params.scope, params.awards, params.match]);

  React.useEffect(() => {
    let active = true;
    loadGuestRanks().then((d) => {
      if (!active || !d?.extras) return;
      const m: DiningMap = {};
      for (const [id, x] of Object.entries(d.extras)) if (x.dining?.length) m[id] = x.dining;
      setDining(m);
    });
    return () => {
      active = false;
    };
  }, []);

  const [selectedId, setSelectedIdRaw] = useState<string>('taaktana-labuan-bajo');
  const [sheetVisible, setSheetVisible] = useState<boolean>(true);
  const [sheetExpanded, setSheetExpanded] = useState<boolean>(false);
  const [filtersOpen, setFiltersOpen] = useState<boolean>(false);
  const [awardsOpen, setAwardsOpen] = useState<boolean>(false);
  const [mapStyle, setMapStyle] = useState<MapStyleMode>('hybrid');

  const triggerHaptic = useCallback(() => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  }, []);

  const toggleAward = (id: AwardFilterId) => {
    triggerHaptic();
    setAwards((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  };

  const viewport = useMemo(
    () => REGION_VIEWPORTS.find((v) => v.id === viewportId) || REGION_VIEWPORTS[0],
    [viewportId]
  );

  const shortlistSet = useMemo(() => new Set(shortlist), [shortlist]);

  // Hotels in the chosen scope, before award filters (award chip counts are taken from this, as on the website)
  const scopeBase = useMemo(() => {
    return hotels.filter((h) => {
      if (typeof h.lat !== 'number' || typeof h.lng !== 'number') return false;
      // a few directory hotels have no real location yet (0, 0 sits in the sea off Africa)
      if (Math.abs(h.lat) < 0.01 && Math.abs(h.lng) < 0.01) return false;
      if (scope === 'visited' && !isVisitedProperty(h)) return false;
      if (scope === 'saved' && !shortlistSet.has(h.id)) return false;
      if (AWARD_SCOPES.includes(scope) && !matchesAwardList(h, scope as AwardListId)) return false;
      return true;
    });
  }, [hotels, scope, shortlistSet]);

  const awardMatched = useMemo(
    () => applyAwardFilters(scopeBase, awards, awardMatch, dining),
    [scopeBase, awards, awardMatch, dining]
  );

  const visibleHotels = useMemo(
    () =>
      awardMatched.filter((h) => {
        if (viewport.countryFilter && !viewport.countryFilter.includes(h.country)) return false;
        if (viewport.regionFilter && h.region !== viewport.regionFilter) return false;
        return true;
      }),
    [awardMatched, viewport]
  );

  const savedKey = shortlist.join(',');
  const colorFor = useCallback(
    // our filmed stays in The Uncharted Itinerary's orange, other hotels in lagoon teal
    (h: Hotel) =>
      shortlistSet.has(h.id) ? '#F43F5E' : isVisitedProperty(h) ? Colors.uncharted : Colors.accent,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [savedKey]
  );

  const pinKind = useCallback(
    (h: Hotel) =>
      (shortlistSet.has(h.id) ? 'saved' : isVisitedProperty(h) ? 'ours' : 'global') as
        | 'saved'
        | 'ours'
        | 'global',
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [savedKey]
  );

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

  const handleSelectById = useCallback(
    (id: string, fly = false) => {
      triggerHaptic();
      setSelectedIdRaw(id);
      setSheetVisible(true);
      if (fly) {
        const target =
          visibleHotels.find((h) => h.id === id) || hotels.find((h) => h.id === id);
        if (target) mapRef.current?.flyToHotel(target, 15.5);
      }
    },
    [hotels, triggerHaptic, visibleHotels]
  );

  const handleSelectRegion = useCallback(
    (rv: RegionViewport) => {
      triggerHaptic();
      setViewportId(rv.id);
      mapRef.current?.flyToBounds(rv);
    },
    [triggerHaptic]
  );

  const handleCycleStyle = useCallback(() => {
    triggerHaptic();
    setMapStyle((prev) => MAP_STYLES[(MAP_STYLES.indexOf(prev) + 1) % MAP_STYLES.length]);
  }, [triggerHaptic]);

  const handleFlyToSelected = useCallback(() => {
    if (!selectedHotel) return;
    triggerHaptic();
    mapRef.current?.flyToHotel(selectedHotel, 15.8);
  }, [selectedHotel, triggerHaptic]);

  const handleFlyToRegion = useCallback(() => {
    triggerHaptic();
    mapRef.current?.flyToBounds(viewport);
  }, [triggerHaptic, viewport]);

  const openWebMap = () => {
    const q = viewport.regionFilter ? `?region=${encodeURIComponent(viewport.regionFilter)}` : '';
    openExternalUrl(`https://stayodds.com/hotels/${q}`);
  };

  if (loading && !hotels.length) {
    return (
      <View style={styles.center}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color={Colors.uncharted} />
        <Text style={styles.loadingText}>{t('Plotting luxury stays worldwide…')}</Text>
      </View>
    );
  }

  // Keep floating surfaces cleanly clear of status bars, Duo rails, and Android floating bars
  const topOffset = Math.max(insets.top, 20) + 10;
  const rightControlsTop = Math.max(insets.top, 28) + 14;
  const leftInset = railInsets.left + 12;
  const rightInset = railInsets.right + 12;
  const railOnSide = insets.left > 40 || insets.right > 40;
  const mobileBottomOffset =
    process.env.EXPO_OS === 'ios'
      ? insets.bottom + (railOnSide ? 12 : 60)
      : androidBarSpace > 0
        ? androidBarSpace + 4
        : Math.max(insets.bottom, 12) + 8;

  const renderAwardsPanel = () => (
    <View style={styles.awardsBox}>
      <View style={styles.awardsHeaderRow}>
        <Text style={styles.awardRowLabel}>{t('Awards (pick one or more)')}</Text>
        {awards.length > 0 ? (
          <Pressable onPress={() => setAwards([])} hitSlop={8}>
            <Text style={styles.awardClearText}>{t('Clear')}</Text>
          </Pressable>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
        {AWARD_SCOPES.includes(scope)
          ? AWARD_LISTS.filter((l) => l.id === scope).map((l) => (
              <Pressable
                key={l.id}
                onPress={() => setScope('all')}
                style={[styles.glassPill, styles.glassPillActive]}
              >
                <Text style={[styles.glassPillText, styles.glassPillTextActive]}>
                  {l.id === 'w50' ? "World's 50 Best" : l.id === 'tl100' ? "T+L World's Best 100" : l.id === 'laliste' ? 'LA LISTE Top 1000' : `MICHELIN ${l.short}`} ✕
                </Text>
              </Pressable>
            ))
          : null}

        {AWARD_FILTERS.map((f) => {
          const on = awards.includes(f.id);
          const cnt = scopeBase.filter((h) => f.test(h, dining)).length;
          if (!cnt && !on) return null;
          return (
            <Pressable
              key={f.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => toggleAward(f.id)}
              style={[styles.glassPill, on && styles.glassPillTealActive]}
            >
              <Text style={[styles.glassPillText, on && styles.glassPillTextActive]}>
                {on ? '✓ ' : ''}
                {f.label} ({cnt})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {awards.length > 1 ? (
        <View style={styles.matchRow}>
          <Text style={styles.matchText}>{t('Show hotels with')}</Text>
          {(['all', 'any'] as const).map((m) => (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityState={{ selected: awardMatch === m }}
              onPress={() => setAwardMatch(m)}
              style={[styles.matchBtn, awardMatch === m && styles.matchBtnActive]}
            >
              <Text style={[styles.matchBtnText, awardMatch === m && styles.matchBtnTextActive]}>
                {m === 'all' ? 'all of these' : 'any of these'}
              </Text>
            </Pressable>
          ))}
          <Text style={styles.matchText}>
            · {awardMatched.length} hotel{awardMatched.length === 1 ? '' : 's'}
          </Text>
        </View>
      ) : null}

      <Pressable onPress={openWebMap} hitSlop={6}>
        <Text style={styles.webLinkText}>{t('Open the full map on stayodds.com ↗')}</Text>
      </Pressable>
    </View>
  );

  const renderFiltersBlock = () => (
    <View style={styles.filterBlock}>
      {/* Scope + Awards Toggle */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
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
              <Text style={[styles.glassPillText, active && styles.glassPillTextActive]}>{lbl}</Text>
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => {
            triggerHaptic();
            setAwardsOpen((v) => !v);
          }}
          style={[styles.glassPill, (awardsOpen || awards.length > 0) && styles.glassPillTealActive]}
        >
          <View style={styles.inlineIconRow}>
            <Ionicons name="trophy-outline" size={12} color="#FFFFFF" />
            <Text style={[styles.glassPillText, styles.glassPillTextActive]}>
              Awards{awards.length ? ` (${awards.length})` : ''}
            </Text>
          </View>
        </Pressable>
      </ScrollView>

      {awardsOpen ? renderAwardsPanel() : null}

      {/* Regions */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
        {REGION_VIEWPORTS.map((rv) => {
          const active = rv.id === viewportId;
          return (
            <Pressable
              key={rv.id}
              onPress={() => handleSelectRegion(rv)}
              style={[styles.regionChip, active && styles.regionChipActive]}
            >
              <Text style={[styles.regionChipText, active && styles.regionChipTextActive]}>
                {t(rv.label)}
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
              : 'No hotels matched this map filter'}
          </Text>
          <Text style={styles.emptySub}>
            Switch to World or All to see all {hotels.length} plotted luxury properties.
          </Text>
        </View>
      );
    }

    const saved = isShortlisted(selectedHotel.id);
    const toneRing = getTonePalette(selectedOdds.statusTone).ring;
    const isOurs = isVisitedProperty(selectedHotel);

    return (
      <View style={styles.selectedCard}>
        <Pressable
          style={styles.selectedTop}
          onPress={handleFlyToSelected}
          accessibilityLabel={`Fly to ${selectedHotel.name}`}
        >
          <Image source={{ uri: selectedHotel.thumbnail }} style={styles.selectedThumb} />
          <View style={{ flex: 1 }}>
            <View style={styles.bedBadgeRow}>
              <View
                style={[
                  styles.bedMiniIcon,
                  { backgroundColor: saved ? '#F43F5E' : isOurs ? Colors.uncharted : Colors.accent },
                ]}
              >
                <Ionicons name="bed" size={11} color="#FFFFFF" />
              </View>
              <Text
                style={[
                  styles.selectedTier,
                  { color: isOurs ? '#FF8B5E' : '#4FD1C5' },
                ]}
                numberOfLines={1}
              >
                {selectedOdds.tierLabel}
              </Text>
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
            <Text style={styles.primaryBtnText}>{t('Full Breakdown →')}</Text>
          </Pressable>

          <Pressable
            style={styles.secondaryBtn}
            accessibilityLabel={
              process.env.EXPO_OS === 'ios' ? 'Open in Apple Maps' : 'Open in Google Maps'
            }
            onPress={() => openInMaps(selectedHotel)}
          >
            <Ionicons name="navigate-outline" size={14} color="#E2E8F0" />
            <Text style={styles.secondaryBtnText}>{t('Maps')}</Text>
          </Pressable>

          <Pressable
            style={styles.secondaryBtn}
            onPress={() => {
              pushToCompare(selectedHotel.id);
              router.push('/compare');
            }}
          >
            <Ionicons name="git-compare-outline" size={14} color="#E2E8F0" />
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
              size={15}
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
        const saved = shortlistSet.has(hotel.id);
        const isOurs = isVisitedProperty(hotel);
        const iconBg = saved ? '#F43F5E' : isOurs ? Colors.uncharted : Colors.accent;

        return (
          <Pressable
            key={hotel.id}
            onPress={() => {
              handleSelectById(hotel.id, true);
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
              color={active ? '#FF8B5E' : 'rgba(255,255,255,0.45)'}
            />
          </Pressable>
        );
      })}
    </ScrollView>
  );

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Full-bleed Native Map (Apple Maps 3D Globe on iOS, Google Maps Satellite on Android) */}
      <View style={StyleSheet.absoluteFill}>
        {nativeMapAvailable ? (
          <NativeHotelMap
            ref={mapRef}
            hotels={visibleHotels}
            selectedId={selectedHotel?.id ?? null}
            onSelect={(id) => handleSelectById(id, true)}
            colorFor={colorFor}
            bounds={viewport}
            mapStyle={mapStyle}
            pinKind={pinKind}
          />
        ) : (
          <DotMap
            hotels={visibleHotels}
            selectedId={selectedHotel?.id ?? null}
            onSelect={(id) => handleSelectById(id, false)}
            colorFor={colorFor}
            bounds={viewport}
          />
        )}
      </View>

      {/* Top-Right Floating Map Control Stack (clear of status bar clock/Wi-Fi) */}
      {nativeMapAvailable ? (
        <View
          style={[styles.rightControlsWrap, { top: rightControlsTop, right: rightInset }]}
          pointerEvents="box-none"
        >
          <View style={styles.rightControlsGlass}>
            <Pressable
              style={styles.controlBtn}
              onPress={handleCycleStyle}
              accessibilityRole="button"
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
              accessibilityRole="button"
              accessibilityLabel="Zoom to selected hotel"
            >
              <Ionicons name="navigate" size={17} color="#FF8B5E" />
            </Pressable>

            <View style={styles.controlDivider} />

            <Pressable
              style={styles.controlBtn}
              onPress={handleFlyToRegion}
              accessibilityRole="button"
              accessibilityLabel="Zoom out to region globe"
            >
              <Ionicons name="globe-outline" size={19} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.styleBadge}>
            <Text style={styles.styleBadgeText}>{mapStyleLabel(mapStyle)}</Text>
          </View>
        </View>
      ) : null}

      {/* Unfolded Pixel / Tablet / Landscape: Floating Left Dark Translucent Sheet */}
      {isSplitScreen ? (
        sheetVisible ? (
          <View
            style={[
              styles.sideSheetGlass,
              {
                top: topOffset,
                left: leftInset,
                bottom: Math.max(insets.bottom, 14) + 8,
              },
            ]}
          >
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.sheetKicker}>
                  STAYS • {visibleHotels.length}
                </Text>
                <Text style={styles.sheetTitle} numberOfLines={1}>
                  {t(viewport.label)}
                </Text>
              </View>

              <Pressable
                style={styles.circleIconBtn}
                onPress={() => {
                  triggerHaptic();
                  setAwardsOpen((v) => !v);
                }}
                accessibilityRole="button"
                accessibilityLabel="Filter by awards"
              >
                <Ionicons
                  name={awardsOpen || awards.length > 0 ? 'options' : 'options-outline'}
                  size={17}
                  color={awardsOpen || awards.length > 0 ? '#FF8B5E' : '#FFFFFF'}
                />
              </Pressable>

              <Pressable
                style={styles.circleIconBtn}
                onPress={() => {
                  triggerHaptic();
                  setSheetVisible(false);
                }}
                accessibilityRole="button"
                accessibilityLabel="Hide stays panel"
              >
                <Ionicons name="close" size={18} color="#FFFFFF" />
              </Pressable>
            </View>

            {renderFiltersBlock()}
            {renderSelectedCard()}

            <View style={styles.listHeaderRow}>
              <Text style={styles.listHeaderLabel}>STAYS IN VIEW</Text>
              <Text style={styles.listHeaderHint}>Tap to fly</Text>
            </View>
            {renderStaysList()}
          </View>
        ) : (
          <Pressable
            style={[styles.reopenPillGlass, { top: topOffset, left: leftInset }]}
            onPress={() => {
              triggerHaptic();
              setSheetVisible(true);
            }}
          >
            <Ionicons name="bed" size={15} color={Colors.uncharted} />
            <Text style={styles.reopenPillText}>
              {t(viewport.label)} • {visibleHotels.length}
            </Text>
          </Pressable>
        )
      ) : (
        /* Folded Pixel / iPhone Portrait: Top Filter Pill + Bottom Floating Sheet */
        <>
          <View
            style={[
              styles.mobileTopWrap,
              shortLandscape
                ? { top: topOffset, left: leftInset, width: DOCK_W }
                : { top: topOffset, left: leftInset, right: rightInset + 54 },
            ]}
            pointerEvents="box-none"
          >
            <View style={styles.mobileHeaderGlass}>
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
                    {t(viewport.label)}
                  </Text>
                  <Text style={styles.mobileHeaderSub} numberOfLines={1}>
                    {visibleHotels.length} {visibleHotels.length === 1 ? 'stay' : 'stays'}
                    {awards.length ? ` • ${awards.length} awards` : ''}
                  </Text>
                </View>
                <Ionicons
                  name={filtersOpen ? 'chevron-up' : 'options-outline'}
                  size={17}
                  color="#E2E8F0"
                />
              </Pressable>

              {filtersOpen ? (
                <View style={styles.mobileFiltersInner}>{renderFiltersBlock()}</View>
              ) : null}
            </View>
          </View>

          {sheetVisible ? (
            <View
              style={[
                styles.bottomSheetGlass,
                shortLandscape
                  ? { bottom: Math.max(insets.bottom, 10) + 6, left: leftInset, width: DOCK_W }
                  : { bottom: mobileBottomOffset, left: leftInset, right: rightInset },
              ]}
            >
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

                  <View style={[styles.miniLegendRow, shortLandscape && { display: 'none' }]}>
                    <View style={[styles.legendDot, { backgroundColor: Colors.uncharted }]} />
                    <Text style={styles.miniLegendText}>{t('Our stays')}</Text>
                    <View style={[styles.legendDot, { backgroundColor: Colors.accent }]} />
                    <Text style={styles.miniLegendText}>{t('Other hotels')}</Text>
                  </View>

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
                renderStaysList(shortLandscape ? Math.max(120, winH - 330) : 220)
              ) : visibleHotels.length > 1 && !shortLandscape ? (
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
                        onPress={() => handleSelectById(hotel.id, true)}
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
            </View>
          ) : (
            <Pressable
              style={[
                styles.reopenPillGlass,
                styles.reopenBottomPos,
                { bottom: mobileBottomOffset + 4 },
              ]}
              onPress={() => {
                triggerHaptic();
                setSheetVisible(true);
              }}
            >
              <Ionicons name="bed" size={15} color={Colors.uncharted} />
              <Text style={styles.reopenPillText}>
                Show {visibleHotels.length} Stays
              </Text>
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
    backgroundColor: '#07131A',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: '#07131A',
  },
  loadingText: {
    color: '#CBD5E1',
    fontSize: 14,
    fontWeight: '600',
  },

  /* Right-side Floating Map Controls */
  rightControlsWrap: {
    position: 'absolute',
    alignItems: 'flex-end',
    gap: 7,
    zIndex: 30,
  },
  rightControlsGlass: {
    width: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(13, 21, 28, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    paddingVertical: 4,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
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
    backgroundColor: 'rgba(13, 21, 28, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  styleBadgeText: {
    color: '#F1F5F9',
    fontSize: 10.5,
    fontWeight: '700',
  },

  /* Unfolded / Tablet Floating Left Glass Sheet */
  sideSheetGlass: {
    position: 'absolute',
    width: 344,
    zIndex: 25,
    backgroundColor: 'rgba(13, 21, 28, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    borderRadius: 26,
    padding: 14,
    gap: 11,
    shadowColor: '#000',
    shadowOpacity: 0.48,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sheetKicker: {
    color: 'rgba(203, 213, 225, 0.7)',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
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

  /* Mobile Portrait Top Floating Filter Bar */
  mobileTopWrap: {
    position: 'absolute',
    zIndex: 25,
  },
  mobileHeaderGlass: {
    borderRadius: 20,
    backgroundColor: 'rgba(13, 21, 28, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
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
    backgroundColor: Colors.uncharted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mobileHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  mobileHeaderSub: {
    color: 'rgba(203, 213, 225, 0.8)',
    fontSize: 11,
    fontWeight: '600',
  },
  mobileFiltersInner: {
    paddingHorizontal: 10,
    paddingBottom: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },

  /* Filter Pills & Awards */
  filterBlock: {
    gap: 8,
  },
  pillRow: {
    gap: 6,
    paddingRight: 8,
  },
  inlineIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
    backgroundColor: Colors.uncharted,
    borderColor: '#FF8B5E',
  },
  glassPillTealActive: {
    backgroundColor: Colors.accent,
    borderColor: '#2DD4BF',
  },
  glassPillText: {
    color: 'rgba(241, 245, 249, 0.86)',
    fontSize: 11.5,
    fontWeight: '700',
  },
  glassPillTextActive: {
    color: '#FFFFFF',
  },
  awardsBox: {
    gap: 7,
    padding: 9,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  awardsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  awardRowLabel: {
    color: 'rgba(203, 213, 225, 0.8)',
    fontSize: 11,
    fontWeight: '700',
  },
  awardClearText: {
    color: '#FF8B5E',
    fontSize: 11.5,
    fontWeight: '700',
  },
  matchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  matchText: {
    color: 'rgba(203, 213, 225, 0.8)',
    fontSize: 11.5,
  },
  matchBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  matchBtnActive: {
    backgroundColor: Colors.accent,
    borderColor: '#2DD4BF',
  },
  matchBtnText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '700',
  },
  matchBtnTextActive: {
    color: '#FFFFFF',
  },
  webLinkText: {
    color: '#4FD1C5',
    fontSize: 11.5,
    fontWeight: '700',
    textDecorationLine: 'underline',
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
    color: 'rgba(226, 232, 240, 0.88)',
    fontSize: 11.5,
    fontWeight: '600',
  },
  regionChipTextActive: {
    color: Colors.navy,
    fontWeight: '800',
  },

  /* Mobile Portrait Bottom Floating Sheet */
  bottomSheetGlass: {
    position: 'absolute',
    zIndex: 25,
    backgroundColor: 'rgba(13, 21, 28, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 24,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 12,
    gap: 10,
    shadowColor: '#000',
    shadowOpacity: 0.48,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 12,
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
    gap: 6,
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
  miniLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  miniLegendText: {
    color: 'rgba(203, 213, 225, 0.72)',
    fontSize: 10,
    fontWeight: '600',
    marginRight: 4,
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
  bedBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  bedMiniIcon: {
    width: 18,
    height: 18,
    borderRadius: 9,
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
    fontSize: 15,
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
    backgroundColor: 'rgba(8, 14, 20, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  oddsRingNum: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  oddsRingLbl: {
    color: 'rgba(203, 213, 225, 0.72)',
    fontSize: 8,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 7,
  },
  primaryBtn: {
    backgroundColor: Colors.uncharted,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  savedBtnActive: {
    backgroundColor: 'rgba(244, 63, 94, 0.22)',
    borderColor: 'rgba(251, 113, 133, 0.55)',
  },
  secondaryBtnText: {
    color: '#F1F5F9',
    fontSize: 12,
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
    color: '#FF8B5E',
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
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  stayRowActive: {
    backgroundColor: 'rgba(255, 93, 34, 0.2)',
    borderColor: 'rgba(255, 139, 94, 0.55)',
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
    backgroundColor: Colors.uncharted,
    borderColor: '#FF8B5E',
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
  reopenPillGlass: {
    position: 'absolute',
    zIndex: 25,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: 'rgba(13, 21, 28, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  reopenBottomPos: {
    alignSelf: 'center',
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

export default lazyTab(withRailShortcuts(WorldMapScreen));
