/**
 * Cards in two columns that end about level (Oliver, 26 Dec 2026: "so much wasted space, at least on the open folding
 * phones"). Each card is measured once, then the split with the smallest gap is used; the first card always stays top
 * left and every column keeps the reading order. Settles in the first seconds and then stays put, so opening a row
 * inside a card never makes the others jump.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { bestSplit } from '../lib/columns';

export function TwoColumns({ items, gap = 14, again = '', beside, one }: { /** a phone: all in one line, in this order */ one?: boolean; items: { key: string; node: React.ReactNode }[]; gap?: number; /** levels the columns once more when this changes (a card grew because dates were picked) */ again?: string; /** the card that always sits on the right, next to the first one */ beside?: string }) {
  const shown = items.filter((i) => i.node != null && i.node !== false);
  const heights = useRef<Record<string, number>>({});
  const settled = useRef(false);
  // a card that changes column is built again (a live map too) and measures differently while it loads, so the columns
  // could swap back and forth: two moves at most (Oliver's Duo, 26 Dec 2026)
  const moves = useRef(0);
  // a card that turns out to hold nothing leaves no gap either
  const [empty, setEmpty] = useState<string[]>([]);
  const [right, setRight] = useState<string[]>(() => shown.filter((_, i) => i % 2 === 1).map((i) => i.key));
  useEffect(() => {
    settled.current = false;
    moves.current = 0;
    const id = setTimeout(() => {
      settled.current = true;
    }, 4000);
    return () => clearTimeout(id);
  }, [again]);
  const keys = shown.map((i) => i.key);
  const measured = useCallback(
    (key: string, h: number) => {
      setEmpty((e) => (e.includes(key) === (h === 0) ? e : h === 0 ? [...e, key] : e.filter((k) => k !== key)));
      if (settled.current || moves.current >= 2 || heights.current[key] === h) return;
      heights.current[key] = h;
      if (keys.some((k) => heights.current[k] == null)) return;
      const next = bestSplit(keys, heights.current, gap, right, beside);
      if (next.join() !== right.join()) {
        moves.current++;
        setRight(next);
      }
    },
    [keys, right, gap, beside]
  );
  const column = (side: boolean) => (
    <View style={[st.col, { gap }]}>
      {shown.filter((i) => right.includes(i.key) === side).map((i) => (
        <View key={i.key} style={empty.includes(i.key) ? { marginBottom: -gap } : null} onLayout={(e) => measured(i.key, Math.round(e.nativeEvent.layout.height))}>
          {i.node}
        </View>
      ))}
    </View>
  );
  if (one) return <View style={{ gap }}>{shown.map((i) => <View key={i.key} style={empty.includes(i.key) ? { marginBottom: -gap } : null} onLayout={(e) => { const h = e.nativeEvent.layout.height; setEmpty((x) => (x.includes(i.key) === (h < 1) ? x : h < 1 ? [...x, i.key] : x.filter((k) => k !== i.key))); }}>{i.node}</View>)}</View>;
  return (
    <View style={[st.row, { gap }]}>
      {column(false)}
      {column(true)}
    </View>
  );
}

const st = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'flex-start' }, col: { flex: 1, minWidth: 0 } });
