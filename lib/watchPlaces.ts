/**
 * Where the red Watch button stands (Oliver, 28 Dec 2026: "in the top corner of the home screen, and then the main pages,
 * so people are aware that it exists"). A hotel's page has it only when there is a film of that hotel. Never on Settings,
 * Deals, Holidays, Weather, Road trip and the other side pages, nor on the Map and Flights.
 */
const MAIN = ['home', 'explore', 'trips', 'compare', 'insights'];
export const watchBelongs = (page: string) => MAIN.includes(page);
