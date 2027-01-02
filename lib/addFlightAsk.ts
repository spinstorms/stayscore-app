/**
 * "New flight" pressed somewhere else (the plus on Trips): the Flights page opens its Add a flight window by itself.
 * Oliver, 2 Jan 2027: "If I click new flight, it should just open up a new flight, not the flights page." The page's address
 * alone did this only the first time. So the press is kept here until a Flights page has really opened the window: a page
 * that is already there hears it, and one that is built again a moment later still finds it waiting.
 */
let asked = 0;
const heard = new Set<() => void>();

export function askAddFlight(): void {
  asked = Date.now();
  heard.forEach((f) => f());
}

/** a press is still waiting for its window (for a few seconds only, so an old one never opens it later) */
export function addFlightWaiting(now = Date.now()): boolean {
  return asked > 0 && now - asked < 8000;
}

/** the window is open: the press is used up */
export function addFlightOpened(): void {
  asked = 0;
}

export function onAddFlightAsked(f: () => void): () => void {
  heard.add(f);
  return () => { heard.delete(f); };
}
