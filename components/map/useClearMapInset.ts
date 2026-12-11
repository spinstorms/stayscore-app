import { useEffect } from 'react';
import { holdMapInsetClear } from '../../lib/widgetSync';

/**
 * Clears the shared Apple map bottom inset (lib/widgetSync setMapBottomInset) while `active`, so MapKit centres and
 * fits inside the whole map, with the Legal mark at its real bottom edge. The maps that use this are only made once
 * their size is measured (a later render), so the inset is already clear when MapKit first reads it.
 */
export function useClearMapInset(active = true): void {
  useEffect(() => (active ? holdMapInsetClear() : undefined), [active]);
}
