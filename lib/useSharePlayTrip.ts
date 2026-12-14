/**
 * "Plan together" on the trip page: keeps the local trip and the SharePlay trip in step and follows the hotels
 * people open. See lib/sharePlay.ts for the session itself.
 *
 * - Hotels added by anyone on the call are added to the local copy of the trip (the host's own trip, or the same
 *   trip on a phone that already has it), with toggleHotelInCollection.
 * - Hotels added on this phone the usual way (the trip page's own picker) are shared with everyone.
 * - When someone opens a hotel, this phone opens it too (/hotel/<id>); opening a hotel of the shared trip here
 *   opens it on everyone's phone.
 * - When the session ends, people who don't have the trip yet are asked whether to keep a copy
 *   (createTripCollection + toggleHotelInCollection).
 */
import { usePathname, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { Alert } from 'react-native';
import { t } from './i18n';
import {
  getSharePlayState,
  isSharePlaySupported,
  leaveSharePlay,
  onRemoteOpen,
  shareAddHotels,
  shareOpenHotel,
  startSharePlay,
  subscribeSharePlay,
  takeEndedSession,
  toggleShareVote,
  type EndedSession,
} from './sharePlay';
import { useStayOdds, type TripCollection } from './store';
import { baseHotelId } from './tripExport';

export function useSharePlayTrip(trip: TripCollection | null) {
  const s = useSyncExternalStore(subscribeSharePlay, getSharePlayState, getSharePlayState);
  const { tripCollections, toggleHotelInCollection, createTripCollection } = useStayOdds();
  const router = useRouter();
  const pathname = usePathname();
  const supported = useMemo(() => isSharePlaySupported(), []);

  const sharedId = s.active ? s.trip?.id : undefined;
  const linked = useMemo(() => (sharedId ? tripCollections.find((c) => c.id === sharedId) ?? null : null), [sharedId, tripCollections]);

  // 1. shared hotels -> local copy (each id once, so a slow store update can't toggle it back out)
  const appliedRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!s.active) appliedRef.current = new Set();
  }, [s.active]);
  useEffect(() => {
    if (!linked || !s.trip) return;
    const have = new Set(linked.hotelIds);
    // hotels this phone has had are never put back after being removed here
    linked.hotelIds.forEach((id) => appliedRef.current.add(id));
    // toggleHotelInCollection puts new hotels first, so add in reverse to keep the shared order
    const missing = s.trip.hotelIds.filter((id) => !have.has(id) && !appliedRef.current.has(id));
    for (const id of [...missing].reverse()) {
      appliedRef.current.add(id);
      toggleHotelInCollection(linked.id, id);
    }
  }, [linked, s.trip, toggleHotelInCollection]);

  // 2. hotels added here the usual way -> everyone
  useEffect(() => {
    if (!linked || !s.trip) return;
    const shared = new Set(s.trip.hotelIds);
    const extra = linked.hotelIds.filter((id) => !shared.has(id));
    if (extra.length) {
      extra.forEach((id) => appliedRef.current.add(id));
      shareAddHotels(extra);
    }
  }, [linked?.hotelIds, s.trip]); // eslint-disable-line react-hooks/exhaustive-deps

  // 3. someone opened a hotel -> open it here
  const remoteOpenRef = useRef<string | null>(null);
  useEffect(() => {
    if (!supported) return;
    return onRemoteOpen((id) => {
      const base = baseHotelId(id);
      remoteOpenRef.current = base;
      if (pathname === `/hotel/${base}`) return;
      router.push({ pathname: '/hotel/[id]', params: { id: base } });
    });
  }, [supported, router, pathname]);

  // 4. a hotel of the shared trip opened here -> open it for everyone
  const lastPathRef = useRef<string>('');
  useEffect(() => {
    if (!s.active || !s.trip || pathname === lastPathRef.current) return;
    lastPathRef.current = pathname;
    const m = /^\/hotel\/([^/?#]+)/.exec(pathname || '');
    if (!m) return;
    const id = decodeURIComponent(m[1]);
    if (remoteOpenRef.current === id) {
      remoteOpenRef.current = null;
      return;
    }
    if (s.trip.hotelIds.some((h) => baseHotelId(h) === id)) shareOpenHotel(id);
  }, [pathname, s.active, s.trip]);

  // 5. session over -> offer to keep a copy (only to people who don't already have the trip)
  const keepCopy = useCallback(
    (e: EndedSession) => {
      const ids = e.trip.hotelIds;
      if (!ids.length) return;
      const created = createTripCollection(e.trip.name || t('Shared trip'), ids[ids.length - 1]);
      if (!created) return;
      for (const id of ids.slice(0, -1).reverse()) toggleHotelInCollection(created.id, id);
    },
    [createTripCollection, toggleHotelInCollection]
  );
  useEffect(() => {
    if (s.active) return;
    const e = takeEndedSession();
    if (!e) return;
    if (e.wasHost || tripCollections.some((c) => c.id === e.trip.id)) return;
    Alert.alert(
      t('Keep a copy of {name}?', { name: e.trip.name || t('the trip') }),
      t('Planning together has finished. Keep the {n} hotels in your own trips?', { n: e.trip.hotelIds.length }),
      [
        { text: t('Not now'), style: 'cancel' },
        { text: t('Keep a copy'), onPress: () => keepCopy(e) },
      ]
    );
  }, [s.active]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = useCallback(async () => {
    if (!trip) return;
    const r = await startSharePlay({ id: trip.id, name: trip.name, hotelIds: trip.hotelIds });
    if (r === 'no-call') {
      Alert.alert(t('Start a FaceTime call first'), t('Call the people you are travelling with, then tap Plan together again.'));
    } else if (r === 'disabled') {
      Alert.alert(t('SharePlay is turned off'), t('Turn on SharePlay in Settings, FaceTime, SharePlay, then try again.'));
    } else if (r === 'error' || r === 'unavailable') {
      Alert.alert(t("Couldn't start SharePlay"), t('Please try again in a moment.'));
    }
  }, [trip]);

  const openHotel = useCallback(
    (hotelId: string) => {
      const base = baseHotelId(hotelId);
      shareOpenHotel(base);
      remoteOpenRef.current = base; // already sent, don't send again when the path changes
      router.push({ pathname: '/hotel/[id]', params: { id: base } });
    },
    [router]
  );

  const leave = useCallback(() => {
    void leaveSharePlay(false);
  }, []);

  return {
    state: s,
    supported,
    /** the shared trip is the one on screen */
    isThisTrip: Boolean(s.active && trip && s.trip?.id === trip.id),
    start,
    openHotel,
    addHotel: (id: string) => shareAddHotels([id]),
    toggleVote: toggleShareVote,
    leave,
  };
}
