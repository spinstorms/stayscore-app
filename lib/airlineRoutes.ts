import LIST from './bigAirlines.json';

/**
 * The 30 biggest airlines in the world (first, biggest fleet first) and every other member of the three alliances: the nonstop passenger
 * routes from their main airports, and for the 30 their planes. Adapted from Wikipedia (CC BY-SA 4.0, lib/bigAirlines.json stays under
 * that licence) on 2 Jan 2027; each airline has the month its planes were counted in. Nothing is looked
 * up while you use it. Pure, so it can be tested.
 */
export type AllianceName = 'oneworld' | 'SkyTeam' | 'Star Alliance';
export interface BigAirline {
  code: string; name: string; /** the colour of its routes */ line: string; /** left out when the page's own sum does not add up */ planes?: number; order?: number; asOf?: string; alliance?: AllianceName;
  /** the year it began */ since?: number; /** a member as part of this airline (oneworld lists only Alaska, not Hawaiian) */ with?: string;
  /** the page we read says it does not list every place */ plus?: 1;
  /** each main airport and where it flies to from there; a route between two of them is written once */ hubs: Record<string, string>;
  /** name, our photo's name, how many, how many on order */ fleet?: [string, string, number, number][];
}
export const AIRLINES = LIST as unknown as BigAirline[];
export const ALLIANCES: AllianceName[] = ['oneworld', 'SkyTeam', 'Star Alliance'];
export const inAlliance = (a: AllianceName): BigAirline[] => AIRLINES.filter((x) => x.alliance === a);
export const routesOf = (a: BigAirline): [string, string][] => Object.entries(a.hubs).flatMap(([h, to]) => to.split(' ').filter(Boolean).map((c): [string, string] => [h, c]));
export const placesOf = (a: BigAirline): string[] => [...new Set([...Object.keys(a.hubs), ...routesOf(a).map(([, c]) => c)])];

/** the airline this opening of the app shows: another one each time, from the 30 biggest */
const BIGGEST = 30;
let today: string | null = null;
export function airlineNow(): BigAirline {
  today ??= AIRLINES[Math.floor(Math.random() * BIGGEST)].code;
  return AIRLINES.find((a) => a.code === today)!;
}
export function another(than?: string): BigAirline {
  const rest = AIRLINES.slice(0, BIGGEST).filter((a) => a.code !== than);
  return rest[Math.floor(Math.random() * rest.length)];
}
