import type { WorldAirportsMapProps } from './WorldAirportsMap';

/** our own turning globe is only in the Android app (SpinGlobe.android.tsx): the iPhone has Apple's */
export default function SpinGlobe(_: WorldAirportsMapProps & { onCannot: () => void }) { return null; }
