import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { onTravelBoards, setTravelBoardsOpen, travelBoardsOpen } from '../lib/flightBoard';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { setJournalChoice, useJournalChoice } from '../lib/journalMode';
import { hingeIsShut, useFoldablePosture } from '../lib/layout';
import { Text } from '../lib/TText';

/** The one switch between the tent boards and the Trip journal (Oliver's Duo, 12 Dec 2026: "I'm a bit unsure of how
 *  we swap between the different modes"). The same control, top left, on every folded screen: boards and journal. */
export const SWITCH_H = 40;
export const SWITCH_W = 196;

// the journal was reached from the Travel boards by hand: it keeps the switch to go back
let fromBoards = false;
export function goToJournal() {
  fromBoards = travelBoardsOpen();
  setJournalChoice('journal');
  setTravelBoardsOpen(false);
  try {
    router.navigate('/my-trips' as never);
  } catch {
    // the Trips tab shows it next time
  }
}

export function BoardsJournalSwitch({ value, tone = 'light' }: { value: 'boards' | 'journal'; tone?: 'light' | 'dark' }) {
  const hingeFolded = useHingeFolded();
  const bg = tone === 'light' ? 'rgba(245,240,232,0.94)' : 'rgba(11,10,9,0.86)';
  const ink = tone === 'light' ? '#1B1A17' : '#FFFFFF';
  const seg = (k: 'boards' | 'journal', icon: 'grid' | 'book', label: string) => {
    const on = value === k;
    return (
      <Pressable
        key={k}
        onPress={() => {
          if (on) return;
          lightImpact();
          if (k === 'journal') goToJournal();
          else {
            setJournalChoice('boards');
            // not folded (iPhone, iPad, an open Duo): the boards were opened by hand, so open them again by hand
            if (!hingeFolded) setTravelBoardsOpen(true);
          }
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        accessibilityLabel={label}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 999, backgroundColor: on ? '#E8501A' : 'transparent' }}
      >
        <Ionicons name={icon} size={15} color={on ? '#FFFFFF' : ink} />
        <Text style={{ color: on ? '#FFFFFF' : ink, fontSize: 14, fontWeight: '800' }} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', height: SWITCH_H, width: SWITCH_W, padding: 3, borderRadius: 999, backgroundColor: bg, borderWidth: 1, borderColor: tone === 'light' ? 'rgba(27,26,23,0.12)' : 'rgba(255,255,255,0.16)' }}>
      {seg('boards', 'grid', t('Boards'))}
      {seg('journal', 'book', t('Journal'))}
    </View>
  );
}

/** a foldable folded at all (book, tent or tabletop): the switch shows */
/** the Travel boards opened by hand (lib/flightBoard), kept up to date */
export function useTravelBoardsOpen(): boolean {
  const [open, setOpen] = useState(travelBoardsOpen());
  useEffect(() => onTravelBoards(setOpen), []);
  return open;
}

/** where the switch shows: any fold, or the Travel boards / their journal opened by hand on any device */
export function useFoldedNow(): boolean {
  const hinge = useHingeFolded();
  const travel = useTravelBoardsOpen();
  const choice = useJournalChoice();
  return hinge || travel || (fromBoards && choice === 'journal');
}

/** a hinge that is folded (book, tent or tabletop) */
export function useHingeFolded(): boolean {
  const fold = useFoldablePosture();
  const hg = fold.hinge;
  return Boolean(hg && !hingeIsShut(hg) && (fold.isTabletop || fold.isBook || hg.angle > 190));
}
