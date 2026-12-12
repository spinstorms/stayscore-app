import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { setJournalChoice } from '../lib/journalMode';
import { hingeIsShut, useFoldablePosture } from '../lib/layout';
import { Text } from '../lib/TText';

/** The one switch between the tent boards and the Trip journal (Oliver's Duo, 12 Dec 2026: "I'm a bit unsure of how
 *  we swap between the different modes"). The same control, top left, on every folded screen: boards and journal. */
export const SWITCH_H = 40;
export const SWITCH_W = 196;

export function goToJournal() {
  setJournalChoice('journal');
  try {
    router.navigate('/my-trips' as never);
  } catch {
    // the Trips tab shows it next time
  }
}

export function BoardsJournalSwitch({ value, tone = 'light' }: { value: 'boards' | 'journal'; tone?: 'light' | 'dark' }) {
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
          else setJournalChoice('boards');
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
export function useFoldedNow(): boolean {
  const fold = useFoldablePosture();
  const hg = fold.hinge;
  return Boolean(hg && !hingeIsShut(hg) && (fold.isTabletop || fold.isBook || hg.angle > 190));
}
