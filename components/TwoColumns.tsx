/**
 * Cards in two columns that end about level (Oliver, 26 Dec 2026: "so much wasted space, at least on the open folding
 * phones"). Each card is measured once, then the split with the smallest gap is used; the first card always stays top
 * left and every column keeps the reading order. Settles in the first seconds and then stays put, so opening a row
 * inside a card never makes the others jump.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { bestSplit } from '../lib/columns';

export function TwoColumns({ items, gap = 14 }: { items: { key: string; node: React.ReactNode }[]; gap?: number }) {
  const shown = items.filter((i) => i.node != null && i.node !== false);
  const heights = useRef<Record<string, number>>({});
  const settled = useRef(false);
  const [right, setRight] = useState<string[]>(() => shown.filter((_, i) => i % 2 === 1).map((i) => i.key));
  useEffect(() => {
    const id = setTimeout(() => {
      settled.current = true;
    }, 4000);
    return () => clearTimeout(id);
  }, []);
  const keys = shown.map((i) => i.key);
  const measured = useCallback(
    (key: string, h: number) => {
      if (settled.current || heights.current[key] === h) return;
      heights.current[key] = h;
      if (keys.some((k) => heights.current[k] == null)) return;
      const next = bestSplit(keys, heights.current, gap, right);
      if (next.join() !== right.join()) setRight(next);
    },
    [keys, right, gap]
  );
  const column = (side: boolean) => (
    <View style={[st.col, { gap }]}>
      {shown.filter((i) => right.includes(i.key) === side).map((i) => (
        <View key={i.key} onLayout={(e) => measured(i.key, Math.round(e.nativeEvent.layout.height))}>
          {i.node}
        </View>
      ))}
    </View>
  );
  return (
    <View style={[st.row, { gap }]}>
      {column(false)}
      {column(true)}
    </View>
  );
}

const st = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'flex-start' }, col: { flex: 1, minWidth: 0 } });
