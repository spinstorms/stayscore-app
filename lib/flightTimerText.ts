/**
 * Read the plane's own flight timer from text (Oliver 18 Dec): the seat-back map or the Wi-Fi portal shows "Time to
 * destination 2h 35m" or "Arrival 14:05". The traveller copies it (iPhone Live Text on a photo or the camera, Google
 * Lens on Android, or the portal page itself) or, from the next build, scans it in the app; this turns it into a
 * landing moment for setManualLanding.
 */
export type TimerReading = { kind: 'remaining'; minutes: number; landAtMs: number } | { kind: 'clock'; clock: string; landAtMs: number };

const CLOCK = /(\d{1,2})[:.h](\d{2})(?:\s*([ap])\.?m\.?)?/i;

/** minutes from "2h 35m", "2 hr 35 min", "02:35", "2:35", "155 min" */
function durationMinutes(s: string): number | null {
  const hm = /(\d{1,2})\s*(?:h|hr|hrs|hours?)\s*(\d{1,2})?\s*(?:m|min|mins|minutes?)?/i.exec(s);
  if (hm) return +hm[1] * 60 + (hm[2] ? +hm[2] : 0);
  const colon = /(\d{1,2}):(\d{2})/.exec(s);
  if (colon) return +colon[1] * 60 + +colon[2];
  const m = /(\d{1,3})\s*(?:m|min|mins|minutes)\b/i.exec(s);
  return m ? +m[1] : null;
}

/**
 * @param text what was copied or scanned
 * @param arriveMs the landing moment the app shows now
 * @param arriveLocalClock the same landing on the destination's clock ("13:55"), to place an "Arrival 14:05"
 */
export function readFlightTimer(text: string, arriveMs: number, arriveLocalClock?: string, now = Date.now()): TimerReading | null {
  const t = text.replace(/\s+/g, ' ');
  // "time to destination", "remaining", "time left", "flight time remaining", and common Wi-Fi portal wording
  const rem = /(time\s*(?:to|until)\s*(?:destination|arrival|landing)|remaining(?:\s*flight)?\s*time|time\s*remaining|time\s*left|flight\s*time\s*remaining|left\s*to\s*fly)\s*[:\-–]?\s*([0-9hHmMinsr: ]{2,16})/i.exec(t);
  if (rem) {
    const mins = durationMinutes(rem[2]);
    if (mins != null && mins > 0 && mins < 20 * 60) return { kind: 'remaining', minutes: mins, landAtMs: now + mins * 60000 };
  }
  const eta = /(estimated\s*(?:time\s*of\s*)?arrival|arrival\s*time|time\s*of\s*arrival|arriv(?:al|es|ing)|eta|landing(?:\s*time)?|lands?)\s*(?:at|time)?\s*[:\-–]?\s*(?:local\s*time\s*)?(\d{1,2}[:.h]\d{2}(?:\s*[ap]\.?m\.?)?)/i.exec(t);
  if (eta && arriveLocalClock) {
    const c = CLOCK.exec(eta[2]);
    const cur = /^(\d{1,2}):(\d{2})/.exec(arriveLocalClock);
    if (c && cur) {
      let h = +c[1];
      const ap = c[3]?.toLowerCase();
      if (ap === 'p' && h < 12) h += 12;
      if (ap === 'a' && h === 12) h = 0;
      let diff = h * 60 + +c[2] - (+cur[1] * 60 + +cur[2]);
      if (diff > 720) diff -= 1440;
      if (diff < -720) diff += 1440;
      if (Math.abs(diff) <= 6 * 60) return { kind: 'clock', clock: `${String(h).padStart(2, '0')}:${c[2]}`, landAtMs: arriveMs + diff * 60000 };
    }
  }
  // a bare "2h 35m" on its own (the copied bit is often just the timer)
  if (t.length < 24) {
    const mins = durationMinutes(t);
    if (mins != null && mins > 0 && mins < 20 * 60) return { kind: 'remaining', minutes: mins, landAtMs: now + mins * 60000 };
  }
  return null;
}
