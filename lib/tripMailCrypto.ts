import nacl from 'tweetnacl';

/**
 * Trips by email: the lock. The phone makes its own key pair and only ever sends the public half, so the postbox
 * can lock a forwarded booking but nobody except this phone can open it. The server side is server/trip-mail.
 */
export interface TripMailContent {
  from: string;
  subject: string;
  date: string;
  text: string;
}

export function toBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}

export function fromBase64(t: string): Uint8Array {
  const s = atob(t);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

function utf8(s: string): Uint8Array {
  const e = unescape(encodeURIComponent(s));
  const b = new Uint8Array(e.length);
  for (let i = 0; i < e.length; i++) b[i] = e.charCodeAt(i);
  return b;
}

function fromUtf8(b: Uint8Array): string {
  const parts: string[] = [];
  for (let i = 0; i < b.length; i += 8192) parts.push(String.fromCharCode(...b.subarray(i, i + 8192)));
  return decodeURIComponent(escape(parts.join('')));
}

/** 32 secret bytes out of text that came from the phone's secure random source (several random UUIDs) */
export function secretFrom(random: string): Uint8Array {
  if (random.replace(/-/g, '').length < 128) throw new Error('not enough randomness');
  return nacl.hash(utf8(random)).slice(0, 32);
}

export function publicKeyOf(secret: Uint8Array): Uint8Array {
  return nacl.box.keyPair.fromSecretKey(secret).publicKey;
}

/** opens one locked mail: sender's one-time key (32), nonce (24), then the locked words; null when it isn't for us */
export function openMail(box: string, secret: Uint8Array): TripMailContent | null {
  try {
    const all = fromBase64(box);
    if (all.length < 32 + 24 + 16) return null;
    const open = nacl.box.open(all.slice(56), all.slice(32, 56), all.slice(0, 32), secret);
    if (!open) return null;
    const m = JSON.parse(fromUtf8(open)) as Partial<TripMailContent>;
    if (typeof m.text !== 'string') return null;
    return { from: String(m.from ?? ''), subject: String(m.subject ?? ''), date: String(m.date ?? ''), text: m.text };
  } catch {
    return null;
  }
}

// ---- SHA-256 (the postbox keeps only this fingerprint of our password, never the password) ----
const K = /* @__PURE__ */ (() => {
  const k: number[] = [];
  for (let n = 2; k.length < 64; n++) {
    let prime = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (prime) k.push(((Math.cbrt(n) % 1) * 4294967296) | 0);
  }
  return k;
})();

export function sha256Hex(text: string): string {
  const msg = utf8(text);
  const len = ((msg.length + 8) >> 6) * 16 + 16;
  const w = new Array<number>(len).fill(0);
  for (let i = 0; i < msg.length; i++) w[i >> 2] |= msg[i] << (24 - (i % 4) * 8);
  w[msg.length >> 2] |= 0x80 << (24 - (msg.length % 4) * 8);
  w[len - 1] = msg.length * 8;
  let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19].map((x) => x | 0);
  const r = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let i = 0; i < len; i += 16) {
    const m = w.slice(i, i + 16);
    for (let t = 16; t < 64; t++) {
      const a = m[t - 15];
      const b = m[t - 2];
      m[t] = (m[t - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + m[t - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let t = 0; t < 64; t++) {
      const t1 = (hh + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[t] + m[t]) | 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h = [a, b, c, d, e, f, g, hh].map((x, n) => (x + h[n]) | 0);
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
