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
