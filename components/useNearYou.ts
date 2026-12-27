import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import { lightImpact } from '../lib/haptics';
import { t } from '../lib/i18n';
import { findNearby, getCurrentLocation, getLastLocation, getLocationStatus, getNearbyAlertState, nearbySupported, requestLocation, setNearbyAlerts, type LatLng, type LocationStatus } from '../lib/nearby';
import type { Hotel } from '../lib/types';
import { resyncWidgetsAndWatch } from '../lib/widgetSync';

/** The best scored hotels around you, asking for the phone's location, and the alert when you pass one (Home, Near you). */
export function useNearYou(hotels: Hotel[], limit = 8) {
  const [status, setStatus] = useState<LocationStatus>('notDetermined');
  const [here, setHere] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState(false);
  const [alerts, setAlerts] = useState<{ enabled: boolean; supported: boolean }>({ enabled: false, supported: false });

  const locate = useCallback(async () => {
    const loc = await getCurrentLocation();
    if (loc) {
      setHere(loc);
      // the Watch, widgets and CarPlay pick up the new nearby list
      resyncWidgetsAndWatch();
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const s = await getLocationStatus();
      if (!alive) return;
      setStatus(s);
      const last = await getLastLocation();
      if (alive && last) setHere(last);
      if (s === 'always' || s === 'whenInUse') void locate();
      const a = await getNearbyAlertState();
      if (alive) setAlerts({ enabled: a.enabled, supported: a.supported });
    })();
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      void getLocationStatus().then((s) => {
        setStatus(s);
        if (s === 'always' || s === 'whenInUse') void locate();
      });
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [locate]);

  const nearby = useMemo(() => (here && hotels.length ? findNearby(hotels, here, limit) : []), [hotels, here, limit]);

  const allow = async () => {
    lightImpact();
    setBusy(true);
    const s = await requestLocation();
    setStatus(s);
    if (s === 'always' || s === 'whenInUse') await locate();
    setBusy(false);
  };

  const toggleAlerts = async (on: boolean) => {
    lightImpact();
    if (on && Platform.OS === 'android') {
      // Google Play requires this disclosure before asking for background location
      const ok = await new Promise<boolean>((resolve) =>
        Alert.alert(
          t('Nearby alerts use your location'),
          t(
            'StayOdds collects location data to alert you when you pass a hotel scoring 85% or more, even when the app is closed or not in use. StayOdds never saves your location on its servers. On the next screens, choose "Allow all the time".'
          ),
          [
            { text: t('Not now'), style: 'cancel', onPress: () => resolve(false) },
            { text: t('Continue'), onPress: () => resolve(true) },
          ],
          { cancelable: true, onDismiss: () => resolve(false) }
        )
      );
      if (!ok) return;
    }
    setAlerts((a) => ({ ...a, enabled: on }));
    const s = await setNearbyAlerts(on, 85);
    if (s === 'unsupported') setAlerts({ enabled: false, supported: false });
    else if (s === 'always' || s === 'whenInUse') setStatus(s);
    const a = await getNearbyAlertState();
    setAlerts({ enabled: a.enabled, supported: a.supported });
  };

  /** the phone can still be asked where it is */
  const canAsk = nearbySupported() && status !== 'denied' && status !== 'restricted' && status !== 'unavailable';
  return { nearby, here, busy, alerts, allow, toggleAlerts, canAsk };
}
