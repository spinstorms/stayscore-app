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
