/**
 * Open the full-screen flight board (the tent-mode view) by hand on any phone: from the flip clock's expand button.
 * Tent mode opens it by itself on the Duo and foldables (Oliver 11 Dec: the posture wasn't always seen as tent).
 */
type Listener = (open: boolean) => void;
const listeners = new Set<Listener>();
export function setFlightBoardOpen(open: boolean) {
  listeners.forEach((l) => l(open));
}
export function onFlightBoard(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** the flight tapped on the Flights page: the board opens on that one (Oliver, 30 Dec 2026: "it should be the one highlighted") */
let chosen: string | null = null;
const choiceListeners = new Set<() => void>();
export const boardFlight = () => chosen;
export function setBoardFlight(key: string | null) {
  if (chosen === key) return;
  chosen = key;
  choiceListeners.forEach((l) => l());
}
export function onBoardFlight(l: () => void): () => void {
  choiceListeners.add(l);
  return () => {
    choiceListeners.delete(l);
  };
}

/** "Preview the flight board": replays your last flight (or the demo flight) as if it were in the air now. */
type PreviewListener = () => void;
const previewListeners = new Set<PreviewListener>();
export function previewFlightBoard() {
  previewListeners.forEach((l) => l());
}
export function onFlightBoardPreview(l: PreviewListener): () => void {
  previewListeners.add(l);
  return () => {
    previewListeners.delete(l);
  };
}

/** Home's demo buttons for the fold features (Oliver 11 Dec: "add some demo buttons on the homepage"): open the board
 *  straight at the time dial, after landing, the taxi card or the bedside clock, on any phone in any posture. */
export type TryBoardFeature = 'timeDial' | 'landed' | 'taxi' | 'bedside';
type TryListener = (k: TryBoardFeature) => void;
const tryListeners = new Set<TryListener>();
export function tryBoardFeature(k: TryBoardFeature) {
  tryListeners.forEach((l) => l(k));
}
export function onTryBoardFeature(l: TryListener): () => void {
  tryListeners.add(l);
  return () => {
    tryListeners.delete(l);
  };
}

/** "Travel boards" (Oliver 12 Dec: what does a normal iPhone or an iPad get?): the boards for the current trip opened by
 *  hand on any device, from Trips ⋯ or Home's trip card, with the Boards | Journal switch and a close X. They stay open
 *  (turning the device lays them out again) until closed; turning the device alone never opens them. */
type BoardsListener = (open: boolean) => void;
const boardsListeners = new Set<BoardsListener>();
let boardsOpen = false;
export function setTravelBoardsOpen(open: boolean) {
  if (boardsOpen === open) return;
  boardsOpen = open;
  boardsListeners.forEach((l) => l(open));
}
export function travelBoardsOpen() {
  return boardsOpen;
}
export function onTravelBoards(l: BoardsListener): () => void {
  boardsListeners.add(l);
  return () => {
    boardsListeners.delete(l);
  };
}

/** Is a board on the screen now? The first-time guides wait for it to go: one lit up empty map on a folding phone (29 Dec 2026). */
let covering = false;
const coverListeners = new Set<() => void>();
export function setBoardCovers(on: boolean) {
  if (covering === on) return;
  covering = on;
  coverListeners.forEach((l) => l());
}
export const boardCovers = () => covering;
export function onBoardCovers(l: () => void): () => void {
  coverListeners.add(l);
  return () => {
    coverListeners.delete(l);
  };
}
