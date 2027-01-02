import { AIRLINES, type BigAirline } from './airlineRoutes';
import FACTS from './planeFacts.json';

/** What a plane is: typical seats, range and cruising speed, length, its first year in service. From Wikipedia (CC BY-SA 4.0) and the makers' own pages,
 *  read 2 Jan 2027. What the sources do not give, or give differently, is left out. */
export interface PlaneFacts { seats?: number; km?: number; kmh?: number; m?: number; since?: number; engines?: number; aisles?: number; cargo?: boolean }
export const planeFacts = (name: string): PlaneFacts => (FACTS as Record<string, PlaneFacts>)[name] ?? {};
/** which of the big airlines fly it, or wait for it, most first */
export const flownBy = (name: string): { airline: BigAirline; n: number; more: number }[] => AIRLINES.flatMap((airline) => { const f = airline.fleet?.find((x) => x[0] === name); return f ? [{ airline, n: f[2], more: f[3] }] : []; }).sort((a, b) => b.n - a.n || b.more - a.more);
