import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, type FlatListProps } from 'react-native';

/** rows kept below the last one seen, so nothing in view is ever taken away */
const SPARE = 12;

/**
 * A long list that stops building when its page is not the one on the screen.
 *
 * A hidden tab measures as nothing, so an ordinary list there never finds itself full and goes on adding rows for ever:
 * Listings, prepared behind the other tabs, built its 4,000 and more hotels at 100 MB a second until Android shut the app
 * for memory (28 Dec 2026). While hidden this one is only given the rows down to where you were, so there is nothing more
 * to build, and coming back is in the same place. (maxToRenderPerBatch 0 looks simpler, but React Native's list can throw on it.)
 * Use this for any long list on a tab.
 */
export default function RestingList<T>({ ref, data, ...props }: Omit<FlatListProps<T>, 'onViewableItemsChanged' | 'data'> & { data: readonly T[]; ref?: React.Ref<FlatList<T>> }) {
  const seen = useRef(0);
  const [upTo, setUpTo] = useState(SPARE);
  useFocusEffect(useCallback(() => {
    setUpTo(Infinity);
    return () => setUpTo(seen.current + SPARE);
  }, []));
  const onSeen = useCallback(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    if (viewableItems.length) seen.current = Math.max(...viewableItems.map((v) => v.index ?? 0));
  }, []);
  const rows = useMemo(() => (upTo < data.length ? data.slice(0, upTo) : data), [upTo, data]);
  return <FlatList ref={ref} {...props} data={rows} onViewableItemsChanged={onSeen} />;
}
