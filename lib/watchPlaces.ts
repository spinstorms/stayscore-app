/**
 * Where the red Watch button stands. Home and Explore only (Oliver, 28 Dec 2026: "I don't want it on the maps. I don't want
 * it on other pages. I feel like it's too intrusive"): Trips and Compare hold maps of their own, so not there either.
 * A hotel's page has it only when there is a film of that hotel, and plays that film. Never on the Map, Flights, Trips,
 * Compare, Insights, Settings, Deals, Holidays, Weather, Road trip or any side page.
 */
const MAIN = ['home', 'explore'];
export const watchBelongs = (page: string) => MAIN.includes(page);
