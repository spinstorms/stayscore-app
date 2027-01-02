import { registerHotelGeo } from './regionalPhotos';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { noteGoodMoment } from './nearby';
import { noteLocalChange, noteTripDeleted, startSync } from './sync';
import { Image } from 'expo-image';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { checkForNewerData, fetchStayOddsData, loadBundledSnapshot, loadCachedDataWithMeta, onBackgroundRefresh } from './api';
import { AppState } from 'react-native';
import { lightImpact } from './haptics';
import { examplePlanChanged } from './demoTrip';
import type { AffiliateDeal, Hotel, VideoItem } from './types';
import { syncWidgetsAndWatch } from './widgetSync';

const SHORTLIST_STORAGE_KEY = 'stayodds_shortlist_v1';
export const SHOWCASE_TRIP_ID = 'trip_showcase_asia_maldives';
/** The example trip, only for people who ask to see one (My trips, Settings); it can be hidden again. */
function makeShowcaseTrip(): TripCollection {
  return {
    id: SHOWCASE_TRIP_ID,
    name: 'Grand Asia & Maldives',
    hotelIds: ['capella-bangkok', 'st-regis-bali', 'the-sira-lombok', 'taaktana-labuan-bajo', 'w-maldives'],
    targetMonth: 7,
    createdAt: Date.now(),
    isExample: true,
  } as TripCollection;
}

const COLLECTIONS_STORAGE_KEY = 'stayodds_trip_collections_v1';
const RECENT_SEARCHES_KEY = 'stayodds_recent_searches_v1';

export interface TripCollection {
  id: string;
  name: string;
  hotelIds: string[];
  /** Optional target travel month (1-12) for automatic Best Season / Off-Peak weather badges */
  targetMonth?: number;
  createdAt: number;
  /** just a flight somebody added: it has a place here so the widgets, watch and Lock Screen follow it, but it is no trip on any page until they make it one (Oliver, 1 Jan 2027: "flights first, and then option to add a trip") */
  flightOnly?: true;
}

export interface PersistedMapCamera {
  latitude: number;
  longitude: number;
  zoom: number;
  latitudeDelta?: number;
  longitudeDelta?: number;
}

interface StayOddsContextValue {
  hotels: Hotel[];
  visitedCount: number;
  worldCount: number;
  videos: VideoItem[];
  shorts: VideoItem[];
  deals: AffiliateDeal[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  compareA: string;
  compareB: string;
  compareC: string | null;
  shortlist: string[];
  /** the trips people see */
  tripCollections: TripCollection[];
  /** those and every flight on its own (`flightOnly`), for whatever follows flights: Home, Flights, widgets */
  allCollections: TripCollection[];
  makeTripOf: (collectionId: string) => void;
  recentSearches: string[];
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  /** Preserved across fold/unfold transitions between outer and inner displays */
  selectedExploreHotelId: string;
  setSelectedExploreHotelId: (id: string) => void;
  mapViewportId: string;
  setMapViewportId: (id: string) => void;
  selectedMapHotelId: string | null;
  setSelectedMapHotelId: (id: string | null) => void;
  lastMapCamera: PersistedMapCamera | null;
  setLastMapCamera: (cam: PersistedMapCamera | null) => void;
  setCompareA: (id: string) => void;
  setCompareB: (id: string) => void;
  setCompareC: (id: string | null) => void;
  pushToCompare: (id: string) => void;
  toggleShortlist: (id: string) => void;
  isShortlisted: (id: string) => boolean;
  createTripCollection: (name: string, initialHotelId?: string, targetMonth?: number, flightOnly?: boolean) => TripCollection | null;
  renameTripCollection: (collectionId: string, name: string) => void;
  setTripCollectionMonth: (collectionId: string, month?: number) => void;
  deleteTripCollection: (collectionId: string) => void;
  showExampleTrip: () => void;
  toggleHotelInCollection: (collectionId: string, hotelId: string) => void;
  /** puts a trip's hotel list back exactly as it was (Undo after a removed stop: same hotels, same order) */
  setCollectionHotelIds: (collectionId: string, hotelIds: string[]) => void;
  getCollectionsForHotel: (hotelId: string) => TripCollection[];
  refresh: () => Promise<void>;
}

const StayOddsContext = createContext<StayOddsContextValue | null>(null);

export function StayOddsProvider({ children }: { children: React.ReactNode }) {
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [visitedCount, setVisitedCount] = useState(0);
  const [worldCount, setWorldCount] = useState(0);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [shorts, setShorts] = useState<VideoItem[]>([]);
  const [deals, setDeals] = useState<AffiliateDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // near each other, so the map says something (Oliver 24 Dec 2026)
  const [compareA, setCompareA] = useState('vana-belle-a-luxury-collection-resort');
  const [compareB, setCompareB] = useState('kimpton-kitalay-samui');
  const [compareC, setCompareC] = useState<string | null>(null);
  const [shortlist, setShortlist] = useState<string[]>([]);
  const [allCollections, setTripCollections] = useState<TripCollection[]>([]);
  /** the trips people see; `allCollections` has the flights on their own too */
  const tripCollections = useMemo(() => (allCollections.some((c) => c.flightOnly) ? allCollections.filter((c) => !c.flightOnly) : allCollections), [allCollections]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  // Preserved across fold/unfold posture changes
  const [selectedExploreHotelId, setSelectedExploreHotelId] = useState('taaktana-labuan-bajo');
  const [mapViewportId, setMapViewportId] = useState('world');
  const [selectedMapHotelId, setSelectedMapHotelId] = useState<string | null>(null);
  const [lastMapCamera, setLastMapCamera] = useState<PersistedMapCamera | null>(null);

  // newer data fetched quietly in the background replaces what's on screen
  useEffect(
    () =>
      onBackgroundRefresh((data) => {
        if (!data?.hotels?.length) return;
        setHotels(data.hotels);
        registerHotelGeo(data.hotels);
        setVisitedCount(data.visitedCount);
        setWorldCount(data.worldCount);
        setVideos(data.videos);
        setShorts(data.shorts);
        setDeals(data.deals);
      }),
    []
  );

  // back from the background: look for newer hotel data (photos, pins, scores) without needing a restart
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkForNewerData();
    });
    return () => sub.remove();
  }, []);

  // no hotel list could be fetched (opened without internet): tried again every minute and on coming back to the app, so
  // the full list comes in without a restart
  const missed = useRef(false);
  const hydrate = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const data = await fetchStayOddsData({ forceRefresh: isRefresh });
      setHotels(data.hotels);
      registerHotelGeo(data.hotels);
      setVisitedCount(data.visitedCount);
      setWorldCount(data.worldCount);
      setVideos(data.videos);
      setShorts(data.shorts);
      setDeals(data.deals);
      setError(null);
      missed.current = false;
    } catch (err) {
      missed.current = true;
      setError(err instanceof Error ? err.message : 'Unable to load StayOdds right now.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);
  useEffect(() => {
    const again = () => {
      if (!missed.current || AppState.currentState !== 'active') return;
      missed.current = false; // one try at a time
      void hydrate(false);
    };
    const id = setInterval(again, 60_000);
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') again(); });
    return () => { clearInterval(id); sub.remove(); };
  }, [hydrate]);

  useEffect(() => {
    AsyncStorage.getItem(SHORTLIST_STORAGE_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setShortlist(parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0));
        }
      })
      .catch(() => {});

    Promise.all([
      AsyncStorage.getItem(COLLECTIONS_STORAGE_KEY),
      AsyncStorage.getItem('stayodds_example_off_v1'),
      AsyncStorage.getItem('stayodds_trip_plan_meta_v2'),
    ])
      .then(([raw, exampleOff, plans]) => {
        let valid: TripCollection[] = [];
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            valid = parsed.filter(
              (c): c is TripCollection =>
                c &&
                typeof c.id === 'string' &&
                typeof c.name === 'string' &&
                Array.isArray(c.hotelIds)
            );
          }
        }
        // The example trip is only there for people who ask for it (two people asked "is that my trip?"; Oliver, 26 Dec
        // 2026). It used to be added for everyone: put away once where nobody has changed its hotels, name or plan. Its
        // plan stays saved, so "Show" (My trips, Settings) brings it back as it was.
        if (!exampleOff) {
          const plain = makeShowcaseTrip();
          // somebody may have made it their own (dates, nights, a flight of theirs): then it stays
          let own = false;
          try {
            own = examplePlanChanged(JSON.parse(plans || '{}')?.[SHOWCASE_TRIP_ID]);
          } catch {}
          const kept = valid.filter((c) => c.id !== SHOWCASE_TRIP_ID || own || c.name !== plain.name || c.hotelIds.join() !== plain.hotelIds.join());
          if (kept.length !== valid.length) {
            valid = kept;
            AsyncStorage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(valid)).catch(() => {});
          }
          AsyncStorage.setItem('stayodds_example_off_v1', '1').catch(() => {});
        }
        setTripCollections(valid);
        collectionsRef.current = valid;
        setCollectionsLoaded(true);
      })
      .catch(() => setCollectionsLoaded(true));

    AsyncStorage.getItem(RECENT_SEARCHES_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const clean = parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 1);
          // drop part-typed duplicates saved before (keep the longest of "Clar", "Clari", "Clarion")
          const kept = clean.filter((x, i) => !clean.some((y, j) => j !== i && y.toLowerCase() !== x.toLowerCase() && y.toLowerCase().startsWith(x.toLowerCase())));
          setRecentSearches(kept.filter((x, i) => kept.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i).slice(0, 6));
        }
      })
      .catch(() => {});

    const apply = (data: {
      hotels: Hotel[];
      visitedCount: number;
      worldCount: number;
      videos: VideoItem[];
      shorts: VideoItem[];
      deals: AffiliateDeal[];
    }) => {
      setHotels(data.hotels);
      registerHotelGeo(data.hotels);
      setVisitedCount(data.visitedCount);
      setWorldCount(data.worldCount);
      setVideos(data.videos);
      setShorts(data.shorts);
      setDeals(data.deals);
      setLoading(false);
    };

    loadCachedDataWithMeta()
      .then((cached) => {
        if (cached && cached.data.hotels.length) {
          apply(cached.data);
          if (cached.isFresh) {
            // a small look for anything newer, once the first page is up. It was only done on coming back to the app, so a
            // restart kept old photos, pins and prices for up to 12 hours (2 Jan 2027)
            if ((cached.ageMs ?? 0) > 30 * 60 * 1000) setTimeout(checkForNewerData, 4000);
            return;
          }
        } else {
          const snap = loadBundledSnapshot();
          if (snap) apply(snap);
        }
        hydrate(false);
      })
      .catch(() => {
        const snap = loadBundledSnapshot();
        if (snap) apply(snap);
        hydrate(false);
      });
  }, [hydrate]);

  const addRecentSearch = useCallback((raw: string) => {
    const q = raw.trim();
    if (q.length < 2) return;
    setRecentSearches((prev) => {
      // one chip per search: "Clar" and "Clari" are just "Clarion" part-typed, so a longer search replaces them
      const lq = q.toLowerCase();
      const next = [q, ...prev.filter((item) => {
        const li = item.toLowerCase();
        return li !== lq && !lq.startsWith(li) && !li.startsWith(lq);
      })].slice(0, 6);
      AsyncStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(() => {
    lightImpact();
    setRecentSearches([]);
    AsyncStorage.removeItem(RECENT_SEARCHES_KEY).catch(() => {});
  }, []);

  const pushToCompare = useCallback(
    (id: string) => {
      if (id === compareA) return;
      setCompareB(compareA);
      setCompareA(id);
    },
    [compareA]
  );

  const collectionsRef = useRef<TripCollection[]>([]);
  const persistCollections = useCallback((next: TripCollection[]) => {
    // sync reads this one: a trip just made is in it before the page draws again (1 Jan 2027)
    collectionsRef.current = next;
    AsyncStorage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    noteLocalChange();
  }, []);

  const persistShortlist = useCallback((next: string[]) => {
    AsyncStorage.setItem(SHORTLIST_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
    noteLocalChange();
  }, []);

  // Sync between devices and shared trips: the engine reads the latest lists through refs and writes changes from
  // other devices straight to state and storage (without counting them as local edits).
  const shortlistRef = useRef<string[]>([]);
  shortlistRef.current = shortlist;
  collectionsRef.current = allCollections;
  const [collectionsLoaded, setCollectionsLoaded] = useState(false);
  useEffect(() => {
    if (!collectionsLoaded) return;
    startSync({
      getLocal: () => ({ shortlist: shortlistRef.current, trips: collectionsRef.current }),
      applyRemote: ({ shortlist: nextShortlist, trips }) => {
        collectionsRef.current = trips;
        setTripCollections(trips);
        AsyncStorage.setItem(COLLECTIONS_STORAGE_KEY, JSON.stringify(trips)).catch(() => {});
        if (nextShortlist) {
          shortlistRef.current = nextShortlist;
          setShortlist(nextShortlist);
          AsyncStorage.setItem(SHORTLIST_STORAGE_KEY, JSON.stringify(nextShortlist)).catch(() => {});
        }
      },
    });
  }, [collectionsLoaded]);

  const toggleShortlist = useCallback(
    (id: string) => {
      lightImpact();
      setShortlist((prev) => {
        const exists = prev.includes(id);
        const next = exists ? prev.filter((x) => x !== id) : [id, ...prev];
        persistShortlist(next);
        if (!exists) void noteGoodMoment('shortlist');
        if (exists) {
          setTripCollections((cols) => {
            const updated = cols.map((c) =>
              c.hotelIds.includes(id) ? { ...c, hotelIds: c.hotelIds.filter((h) => h !== id) } : c
            );
            persistCollections(updated);
            return updated;
          });
        }
        return next;
      });
    },
    [persistShortlist, persistCollections]
  );

  const createTripCollection = useCallback(
    (rawName: string, initialHotelId?: string, targetMonth?: number, flightOnly?: boolean): TripCollection | null => {
      const name = rawName.trim();
      if (!name) return null;
      lightImpact();
      const created: TripCollection = {
        id: `trip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        hotelIds: initialHotelId ? [initialHotelId] : [],
        targetMonth: targetMonth && targetMonth >= 1 && targetMonth <= 12 ? targetMonth : undefined,
        createdAt: Date.now(),
        ...(flightOnly ? { flightOnly: true as const } : {}),
      };
      setTripCollections((prev) => {
        const next = [created, ...prev];
        persistCollections(next);
        return next;
      });
      if (!flightOnly) void noteGoodMoment('trip');
      if (initialHotelId) {
        setShortlist((prev) => {
          if (prev.includes(initialHotelId)) return prev;
          const next = [initialHotelId, ...prev];
          persistShortlist(next);
          return next;
        });
      }
      return created;
    },
    [persistCollections, persistShortlist]
  );

  /** a flight on its own becomes a trip people see */
  const makeTripOf = useCallback(
    (collectionId: string) => {
      setTripCollections((prev) => {
        const next = prev.map((c) => (c.id === collectionId ? { ...c, flightOnly: undefined } : c));
        persistCollections(next);
        return next;
      });
    },
    [persistCollections]
  );

  const renameTripCollection = useCallback(
    (collectionId: string, rawName: string) => {
      const name = rawName.trim();
      if (!name) return;
      setTripCollections((prev) => {
        const next = prev.map((c) => (c.id === collectionId ? { ...c, name, flightOnly: undefined } : c));
        persistCollections(next);
        return next;
      });
    },
    [persistCollections]
  );

  const setTripCollectionMonth = useCallback(
    (collectionId: string, month?: number) => {
      lightImpact();
      setTripCollections((prev) => {
        const next = prev.map((c) =>
          c.id === collectionId
            ? { ...c, targetMonth: month && month >= 1 && month <= 12 ? month : undefined }
            : c
        );
        persistCollections(next);
        return next;
      });
    },
    [persistCollections]
  );

  /** Brings the example trip back (as a demo) after it was hidden. */
  const showExampleTrip = useCallback(() => {
    setTripCollections((prev) => {
      if (prev.some((c) => c.id === SHOWCASE_TRIP_ID)) return prev;
      const next = [...prev, makeShowcaseTrip()];
      persistCollections(next);
      return next;
    });
  }, [persistCollections]);

  const deleteTripCollection = useCallback(
    (collectionId: string) => {
      lightImpact();
      // remembered, so sync can't bring it back (the example trip isn't synced)
      if (collectionId !== SHOWCASE_TRIP_ID) noteTripDeleted(collectionId);
      setTripCollections((prev) => {
        const next = prev.filter((c) => c.id !== collectionId);
        persistCollections(next);
        return next;
      });
      // its plan (flights, nights) goes with it, so its flights leave Flights, widgets and the Lock Screen too
      // (17 Dec 2026: a deleted trip's flight still showed in Flights). The example trip keeps its plan for Show again.
      if (collectionId !== SHOWCASE_TRIP_ID) {
        void AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
          .then(async (raw) => {
            const all = raw ? JSON.parse(raw) : null;
            if (!all || typeof all !== 'object' || !(collectionId in all)) return;
            delete all[collectionId];
            await AsyncStorage.setItem('stayodds_trip_plan_meta_v2', JSON.stringify(all));
            /* eslint-disable @typescript-eslint/no-require-imports */
            try {
              (require('./sync') as typeof import('./sync')).notifyMetaChanged();
            } catch {}
            try {
              (require('./widgetSync') as typeof import('./widgetSync')).resyncWidgetsAndWatch();
            } catch {}
            /* eslint-enable @typescript-eslint/no-require-imports */
          })
          .catch(() => {});
      }
    },
    [persistCollections]
  );

  const toggleHotelInCollection = useCallback(
    (collectionId: string, hotelId: string) => {
      lightImpact();
      setTripCollections((prev) => {
        let added = false;
        const next = prev.map((c) => {
          if (c.id !== collectionId) return c;
          const has = c.hotelIds.includes(hotelId);
          if (!has) added = true;
          return {
            ...c,
            // a hotel makes it a trip
            flightOnly: undefined,
            // a new hotel goes after the ones already there: first in the list, it took today's dates from the hotel before it (Oliver, 31 Dec 2026)
            hotelIds: has ? c.hotelIds.filter((x) => x !== hotelId) : [...c.hotelIds, hotelId],
          };
        });
        persistCollections(next);
        if (added) {
          setShortlist((cur) => {
            if (cur.includes(hotelId)) return cur;
            const sNext = [hotelId, ...cur];
            persistShortlist(sNext);
            return sNext;
          });
        }
        return next;
      });
    },
    [persistCollections, persistShortlist]
  );

  const setCollectionHotelIds = useCallback(
    (collectionId: string, hotelIds: string[]) => {
      setTripCollections((prev) => {
        const next = prev.map((c) => (c.id === collectionId ? { ...c, hotelIds: [...hotelIds] } : c));
        persistCollections(next);
        return next;
      });
    },
    [persistCollections]
  );

  const allShortlistSet = useMemo(() => {
    const s = new Set(shortlist);
    for (const c of tripCollections) {
      for (const hid of c.hotelIds) s.add(hid);
    }
    return s;
  }, [shortlist, tripCollections]);

  const effectiveShortlist = useMemo(() => Array.from(allShortlistSet), [allShortlistSet]);

  const prefetchedRef = useRef(false);
  useEffect(() => {
    if (prefetchedRef.current || !hotels.length) return;
    prefetchedRef.current = true;
    const urls = hotels
      .slice(0, 12)
      .map((h) => h.thumbnail)
      .filter((u): u is string => typeof u === 'string' && u.startsWith('http'));
    if (urls.length > 0) {
      Image.prefetch(urls, 'memory-disk').catch(() => {});
    }
  }, [hotels]);

  useEffect(() => {
    if (!hotels.length && !allCollections.length) return;
    void syncWidgetsAndWatch({
      hotels,
      shortlist: effectiveShortlist,
      tripCollections: allCollections,
      videos,
      compareIds: [compareA, compareB],
    });
  }, [hotels, effectiveShortlist, allCollections, videos, compareA, compareB]);

  const isShortlisted = useCallback((id: string) => allShortlistSet.has(id), [allShortlistSet]);

  const getCollectionsForHotel = useCallback(
    (hotelId: string) => tripCollections.filter((c) => c.hotelIds.includes(hotelId)),
    [tripCollections]
  );

  return (
    <StayOddsContext.Provider
      value={{
        hotels,
        visitedCount,
        worldCount,
        videos,
        shorts,
        deals,
        loading,
        refreshing,
        error,
        compareA,
        compareB,
        compareC,
        shortlist: effectiveShortlist,
        tripCollections,
        allCollections,
        makeTripOf,
        recentSearches,
        addRecentSearch,
        clearRecentSearches,
        selectedExploreHotelId,
        setSelectedExploreHotelId,
        mapViewportId,
        setMapViewportId,
        selectedMapHotelId,
        setSelectedMapHotelId,
        lastMapCamera,
        setLastMapCamera,
        setCompareA,
        setCompareB,
        setCompareC,
        pushToCompare,
        toggleShortlist,
        isShortlisted,
        createTripCollection,
        renameTripCollection,
        setTripCollectionMonth,
        deleteTripCollection,
        showExampleTrip,
        toggleHotelInCollection,
        setCollectionHotelIds,
        getCollectionsForHotel,
        refresh: () => hydrate(true),
      }}
    >
      {children}
    </StayOddsContext.Provider>
  );
}

export function useStayOdds() {
  const ctx = useContext(StayOddsContext);
  if (!ctx) throw new Error('useStayOdds must be used inside StayOddsProvider');
  return ctx;
}
