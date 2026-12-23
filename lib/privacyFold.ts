/**
 * Privacy fold: on a foldable (iPhone Duo, Pixel Fold, Galaxy Z Fold) that is only partly open, like a book you are
 * peeking into on a train, prices and booking references are masked across the app. Open the phone fully (or close
 * it and use the outer screen) and they come straight back. Phones without a hinge are never masked.
 *
 * Built on expo-hinge (angle in degrees: 0 closed, 180 flat). One shared hinge listener feeds every <Private> and
 * usePrivacyFold() caller, so a screen full of prices doesn't add one native subscription each.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addHingeListener, getHinge, type Hinge } from 'expo-hinge';
import { useSyncExternalStore } from 'react';
import { Dimensions } from 'react-native';

/*
 * Thresholds (degrees between the two halves):
 * - MASK_FROM..MASK_TO (30 to 75): partly closed, the screen is a narrow V that only you can see into. Masked.
 * - Below 30 the phone is all but shut (the inner screen is about to go off, the outer one takes over): not masked.
 * - Above 75 it is a laptop / book at reading angle and the person is using it properly: not masked.
 * - UNMASK_BELOW / UNMASK_ABOVE give 10 degrees of hysteresis, so a hand resting near an edge doesn't flicker.
 * - The tent / tabletop board pose (hinge running across the screen, window taller than wide, or folded back past
 *   180) is never masked: that's the flight board on a table, meant to be seen from across the room.
 */
export const PRIVACY_MASK_FROM = 30;
export const PRIVACY_MASK_TO = 75;
const UNMASK_BELOW = 20;
const UNMASK_ABOVE = 85;

const ENABLED_KEY = 'stayodds_privacy_fold_v1';

type Snap = { hidden: boolean; hinge: Hinge | null; enabled: boolean; preview: boolean };

let hinge: Hinge | null = safeGetHinge();
let masked = false;
let enabled = true;
let preview = false;
let snap: Snap = { hidden: false, hinge, enabled, preview };
const listeners = new Set<() => void>();
let started = false;

function safeGetHinge(): Hinge | null {
  try {
    return getHinge();
  } catch {
    return null;
  }
}

/** tabletop / laptop / tent: the hinge runs across a window that is taller than wide (same rule as useFoldablePosture) */
function isBoardPose(): boolean {
  const { width, height } = Dimensions.get('window');
  return height > width;
}

function recompute() {
  const h = hinge;
  if (!h || h.status === 'closed' || isBoardPose() || h.angle > 180) {
    masked = false;
  } else if (masked) {
    // stay masked until clearly opened (or shut)
    masked = h.angle >= UNMASK_BELOW && h.angle <= UNMASK_ABOVE;
  } else {
    masked = h.angle >= PRIVACY_MASK_FROM && h.angle <= PRIVACY_MASK_TO;
  }
  const hidden = preview || (enabled && masked);
  // prices only care whether they are hidden: a new angle on its own redraws nothing
  if (hidden !== snap.hidden || Boolean(h) !== Boolean(snap.hinge) || enabled !== snap.enabled || preview !== snap.preview) {
    snap = { hidden, hinge: h, enabled, preview };
    listeners.forEach((l) => l());
  }
}

function start() {
  if (started) return;
  started = true;
  try {
    addHingeListener((e) => {
      hinge = e.hinge;
      recompute();
    });
  } catch {
    // no hinge module (web, older builds): never masked
  }
  Dimensions.addEventListener('change', recompute);
  AsyncStorage.getItem(ENABLED_KEY)
    .then((v) => {
      if (v === 'off') {
        enabled = false;
        recompute();
      }
    })
    .catch(() => undefined);
  hinge = safeGetHinge();
  recompute();
}

function subscribe(l: () => void) {
  start();
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
const getSnap = () => snap;

/**
 * { hidden } is true while prices and booking references should be masked (phone partly closed, see the thresholds
 * above). Also returns the hinge (null = none; its angle is not kept live), and whether the feature is switched on.
 */
export function usePrivacyFold(): Snap {
  return useSyncExternalStore(subscribe, getSnap, getSnap);
}

/** Turn the privacy fold on or off for this phone (kept on the phone). On by default. */
export function setPrivacyFoldEnabled(on: boolean) {
  enabled = on;
  AsyncStorage.setItem(ENABLED_KEY, on ? 'on' : 'off').catch(() => undefined);
  recompute();
}

/** Force the mask on (demo, screenshots, checking a screen without a foldable); null or false lets the hinge decide. */
export function setPrivacyFoldPreview(on: boolean | null) {
  preview = Boolean(on);
  start();
  recompute();
}

/** The dots shown in place of an amount or a reference. */
export const PRIVATE_DOTS = '•••';

/**
 * For prices inside a sentence ("Total for your dates · £1,240"): every amount's digits become dots, the currency
 * symbol stays so it still reads as a price. Returns the text unchanged when not hidden.
 */
export function privateText(text: string, hidden: boolean): string {
  if (!hidden) return text;
  return text.replace(/\d[\d,.   ]*\d|\d/g, PRIVATE_DOTS);
}

/** A booking reference or other code, fully dotted when hidden. */
export function privateRef(ref: string, hidden: boolean): string {
  return hidden ? '••••••' : ref;
}
