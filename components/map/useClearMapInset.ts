import { useEffect, useState } from 'react';
import { holdMapInsetClear } from '../../lib/widgetSync';

/**
 * Clears the shared Apple map bottom inset (lib/widgetSync setMapBottomInset) for as long as this map is on screen, so
 * MapKit centres and fits inside the whole map, with the Legal mark at its real bottom edge. The clear runs in the
 * first render, before the native map reads the inset.
 */
export function useClearMapInset(active = true): void {
  const [release] = useState(() => (active ? holdMapInsetClear() : null));
  useEffect(() => () => release?.(), [release]);
}
