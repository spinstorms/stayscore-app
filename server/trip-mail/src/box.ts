// Box ids, addresses, hashes and the encryption.
import nacl from "tweetnacl";

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const ID = `[${ALPHABET}]{10}`;
const ID_RE = new RegExp(`^${ID}$`);
const ADDRESS_RE = new RegExp(`^trip-(${ID})(?:\\+[^@]*)?@[^@]+$`);
const KEY_RE = new RegExp(`^\\d{15}-[${ALPHABET}]{8}$`);

export interface Letter {
  v: 1;
  from: string;
  subject: string;
  date: string;
  text: string;
}

export const isId = (s: string) => ID_RE.test(s);
export const isMailKey = (s: string) => KEY_RE.test(s);

/** The box id in trip-<id>@domain or trip-<id>+anything@domain, in any case. */
export function idFromAddress(address: string): string | null {
  return ADDRESS_RE.exec(address.trim().toLowerCase())?.[1] ?? null;
}

export function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Strict: exactly 32 bytes in standard base64, or null. */
export function decodePublicKey(pub: unknown): Uint8Array | null {
  if (typeof pub !== "string" || !/^[A-Za-z0-9+/]{43}=$/.test(pub)) return null;
  const bytes = Uint8Array.from(atob(pub), (c) => c.charCodeAt(0));
  return bytes.length === 32 && toBase64(bytes) === pub ? bytes : null;
}

const sha256 = async (bytes: Uint8Array<ArrayBuffer>) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));

export async function idFromPublicKey(pub: Uint8Array): Promise<string> {
  const hash = await sha256(new Uint8Array(pub));
  let id = "";
  let bits = 0;
  let value = 0;
  for (const byte of hash) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5 && id.length < 10) {
      bits -= 5;
      id += ALPHABET[(value >> bits) & 31];
    }
    value &= (1 << bits) - 1;
    if (id.length === 10) break;
  }
  return id;
}

/** base64(ephemeral public key || nonce || ciphertext) */
export function seal(letter: Letter, pub: Uint8Array): string {
  const once = nacl.box.keyPair();
  const nonce = nacl.randomBytes(nacl.box.nonceLength);
  const sealed = nacl.box(new TextEncoder().encode(JSON.stringify(letter)), nonce, pub, once.secretKey);
  const out = new Uint8Array(32 + nonce.length + sealed.length);
  out.set(once.publicKey, 0);
  out.set(nonce, 32);
  out.set(sealed, 32 + nonce.length);
  return toBase64(out);
}

const unhex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));

export async function hashHex(text: string): Promise<string> {
  const hash = await sha256(new TextEncoder().encode(text));
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function sameHash(a: string, b: string): boolean {
  const [x, y] = [unhex(a), unhex(b)];
  return x.length === y.length && crypto.subtle.timingSafeEqual(x, y);
}

/** Sorts by time: fifteen digits of milliseconds, then eight random letters. */
export const newMailKey = (at: number) =>
  `${String(at).padStart(15, "0")}-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => ALPHABET[b & 31]).join("")}`;
