import { fmtNum } from './format';
import { usesMiles } from './weatherDetail';

/** a figure and its unit stay together, minus first, in Arabic and Farsi */
const ltr = (x: string) => `\u2066${x}\u2069`;
const n = (v: number, step: number) => fmtNum(Math.round(v / step) * step);
export const planeHigh = (m: number) => ltr(usesMiles() ? `${n(m * 3.28084, 100)} ft` : `${n(m, 100)} m`);
/** the height while the plane is followed live: as finely as planes send it (25 ft), and running through what is between */
export const planeHighLive = (m: number, moving: boolean) => ltr(usesMiles() ? `${n(m * 3.28084, moving ? 1 : 25)} ft` : `${n(m, moving ? 1 : 10)} m`);
export const planeFast = (k: number) => ltr(usesMiles() ? `${n(k / 1.609344, 1)} mph` : `${n(k, 1)} km/h`);
export const planeFar = (km: number) => ltr(usesMiles() ? `${n(km / 1.609344, 1)} mi` : `${n(km, 1)} km`);
