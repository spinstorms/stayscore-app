import { useEffect, useState } from 'react';

/**
 * Trip journal or tent boards: which one the person last picked (Oliver's Duo, 12 Dec 2026: folding it a few degrees
 * flashed the journal for a second, then the Around board covered it and there was no way back).
 *
 * - 'journal': the Trip journal (TripBookView on the Trips page) is shown and the tent boards stay away, from a board's
 *   "Trip journal" button or the trip card's ⋯ menu, on any device.
 * - 'boards': the tent boards are shown while the phone stays folded, from the journal's "Boards" button.
 * - null: the full planner (since 15 Dec 2026; it used to be the fold's call).
 * - (old) null: the fold decided. With a gravity reading (1.3.9 builds) held like a book = journal, stood as a tent = boards;
 *   without one (1.3.8 and earlier, where a book and a tent look the same) every fold = boards, and the journal only
 *   opens from a button, so it never flashes up first.
 *
 * The choice holds while the phone stays folded and is forgotten when it is opened flat or shut (TentFlightView).
 * In memory only.
 */
export type JournalChoice = 'journal' | 'boards' | null;

let choice: JournalChoice = null;
/** "See an example" in the journal: the trip to go back to from the example trip */
let exampleFrom: string | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setJournalChoice(c: JournalChoice): void {
  if (c === choice) return;
  choice = c;
  emit();
}

export function getJournalChoice(): JournalChoice {
  return choice;
}

export function setJournalExampleFrom(tripId: string | null): void {
  if (tripId === exampleFrom) return;
  exampleFrom = tripId;
  emit();
}

function useStore<T>(read: () => T): T {
  const [v, setV] = useState(read);
  useEffect(() => {
    const l = () => setV(read);
    listeners.add(l);
    l();
    return () => {
      listeners.delete(l);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return v;
}

export function useJournalChoice(): JournalChoice {
  return useStore(() => choice);
}

export function useJournalExampleFrom(): string | null {
  return useStore(() => exampleFrom);
}

/** Should the Trips page show the journal? `isBook` and `hasGravity` from useFoldablePosture (hingeAxis != null). */
export function journalWanted(c: JournalChoice, isBook: boolean, hasGravity: boolean): boolean {
  if (c === 'journal') return true;
  if (c === 'boards') return false;
  // Trips always opens on the full planner: held like a book, the Pixel Fold went straight into the journal and hid the
  // planner's buttons (Oliver 15 Dec 2026). The journal opens from the trip's Journal tile, the board's button or ⋯
  void isBook;
  void hasGravity;
  return false;
}
