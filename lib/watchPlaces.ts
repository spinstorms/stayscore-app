/**
 * Where the red Watch button stands. Home and Explore only (Oliver, 28 Dec 2026: "I don't want it on the maps. I don't want
 * it on other pages. I feel like it's too intrusive"): Trips and Compare hold maps of their own, so not there either.
 * A hotel's page has it only when there is a film of that hotel, and plays that film. Never on the Map, Flights, Trips,
 * Compare, Insights, Settings, Deals, Holidays, Weather, Road trip or any side page.
 */
const MAIN = ['home', 'explore'];
export const watchBelongs = (page: string) => MAIN.includes(page);

/**
 * Where the plane (your flights) stands on a page opened over the menu: your trip and a hotel's page only. It used to be on
 * every such page, "Our logos and colours" included (Oliver, 30 Dec 2026: "Why is there a random plane icon there?").
 * Route names of app/, and the page names the full and Quick view pages use.
 */
const WITH_PLANE = ['trips', 'trip-weather', 'trip-bags', 'hotel/[id]'];
export const planeBelongs = (page?: string) => WITH_PLANE.includes(page || '');
