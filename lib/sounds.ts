/**
 * Small app sounds with expo-audio (builds from 1.3.6; older builds stay silent). The only sound so far is
 * assets/sounds/chime-soft.wav: a soft two-note chime made for StayOdds (synthesised sine tones, no third-party audio),
 * played when a bedside-clock alarm is set. It follows the silent switch and mixes with whatever else is playing.
 */
import { optionalPackage } from './nativeOptional';

type AudioPkg = typeof import('expo-audio');

function audio(): AudioPkg | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return optionalPackage<AudioPkg>('ExpoAudio', () => require('expo-audio'));
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const CHIME = require('../assets/sounds/chime-soft.wav');

let modeSet = false;

export function playChime(volume = 0.45): void {
  const A = audio();
  if (!A) return;
  try {
    if (!modeSet) {
      modeSet = true;
      void A.setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
    }
    const player = A.createAudioPlayer(CHIME);
    player.volume = volume;
    player.play();
    // the chime is 1.4 s; let it go after that
    setTimeout(() => {
      try {
        player.remove();
      } catch {}
    }, 2500);
  } catch {
    // a missing sound never matters
  }
}
