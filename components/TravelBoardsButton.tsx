import { Ionicons } from '../lib/SystemIcon';
import { plannedStart } from '../lib/pastTrips';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';

import { calendarDaysUntil } from '../lib/countdown';
import { readTripMeta } from '../lib/demoTrip';
import { setTravelBoardsOpen } from '../lib/flightBoard';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { setJournalChoice } from '../lib/journalMode';
import { Text } from '../lib/TText';

/** Opens the Travel boards (flight board, Around, taxi card, bedside clock) for the current trip, on any device. */
export function openTravelBoards() {
  lightImpact();
  setJournalChoice('boards');
  setTravelBoardsOpen(true);
}

/** true from the day before the trip's first day to its last day */
export function useTripUnderWay(tripId?: string | null): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!tripId) return setOn(false);
    let live = true;
    AsyncStorage.getItem('stayodds_trip_plan_meta_v2')
      .then((raw) => {
        const m = readTripMeta(raw)[tripId];
        const days = calendarDaysUntil(plannedStart(m) || undefined);
        const nights = Object.values(m?.nightsByHotel ?? {}).reduce((a: number, b) => a + (Number(b) || 0), 0) + Object.values(m?.gapBefore ?? {}).reduce((a: number, b) => a + (Number(b) || 0), 0);
        if (live) setOn(days != null && days <= 1 && days >= -Math.max(1, nights));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [tripId]);
  return on;
}

/** Home's trip card, during a trip: "Travel boards" */
export function TravelBoardsButton({ tripId, dark = false }: { tripId?: string | null; dark?: boolean }) {
  const on = useTripUnderWay(tripId);
  if (!on) return null;
  return (
    <Pressable
      onPress={openTravelBoards}
      accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, backgroundColor: dark ? 'rgba(255,255,255,0.12)' : '#E8501A', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, marginBottom: 12 }}
    >
      <Ionicons name="grid" size={16} color="#FFFFFF" />
      <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>{t('Travel boards')}</Text>
    </Pressable>
  );
}
