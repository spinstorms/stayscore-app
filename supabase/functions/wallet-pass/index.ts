// @ts-nocheck: Deno code (Supabase Edge Function); the app's own TypeScript check doesn't know Deno.
/**
 * wallet-pass: signs StayOdds "stay passes" for Apple Wallet (build 1.3.5+).
 *
 *   POST /functions/v1/wallet-pass   JSON stay (see normaliseInput in passkit.js)
 *     Accept: application/json         -> { pass: <base64 .pkpass>, serial }
 *     otherwise                        -> the .pkpass itself (application/vnd.apple.pkpass)
 *   GET  /functions/v1/wallet-pass   -> { ok, signer: 'ready' | <what is wrong> } (no secret is ever shown)
 *
 * Secrets (set by .github/workflows/wallet-pass-deploy.yml from the GitHub secrets of the same names):
 *   WALLET_PASS_P12            base64 .p12: Pass Type ID certificate + private key + Apple WWDR G4
 *   WALLET_PASS_P12_PASSWORD   its password
 * Free: no database, no storage; pictures are fetched per request and nothing is kept. Photos Wallet can't take
 * as they are (WebP, the app's card photos) are turned into a small JPEG by wsrv.nl, the free open-source image
 * proxy; if that fails too the pass is made without a photo.
 */
import forge from 'npm:node-forge@1.4.4';
import * as fflate from 'npm:fflate@0.8.4';
import jpeg from 'npm:jpeg-js@0.4.4';
import { allianceMark, cardLook, createPassKit, createSigner, normaliseFlight, normaliseInput, normalisePassport, normaliseStatusCard, DEFAULTS } from './passkit.js';
import { cleanCountries, worldMap } from './worldmap.js';
import { airlineLogoSource, googleFlight, googlePassport, googleSaveUrl, googleSigner, googleStatus, googleStay } from './google.js';

const kit = createPassKit({ forge, fflate, jpeg });
/** the programmes' large logos, in this public repo (scripts/google-card-art.py) */
const ART_FILES = 'https://raw.githubusercontent.com/spinstorms/stayscore-app/app-duo-foldables-and-website-parity/store/wallet-art/';

let signer = null;
let signerError = null;
function getSigner() {
  if (signer) return signer;
  try {
    signer = createSigner(forge, Deno.env.get('WALLET_PASS_P12'), Deno.env.get('WALLET_PASS_P12_PASSWORD'));
    signerError = null;
  } catch (e) {
    signerError = String(e?.message || e);
    signer = null;
  }
  return signer;
}

// light rate limit, per running copy of the function: 12 passes per 10 minutes per address, 400 an hour in all
const perIp = new Map();
let hourStart = Date.now();
let hourCount = 0;
function limited(ip) {
  const now = Date.now();
  if (now - hourStart > 3600_000) {
    hourStart = now;
    hourCount = 0;
  }
  if (++hourCount > 400) return true;
  const list = (perIp.get(ip) || []).filter((t) => now - t < 600_000);
  list.push(now);
  perIp.set(ip, list);
  if (perIp.size > 5000) perIp.clear();
  return list.length > 12;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, accept, x-client-info',
};
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/** A picture from the web: https only, images only, at most 6 MB, 8 seconds. */
async function fetchImage(url) {
  if (!url) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 8000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, redirect: 'follow', headers: { Accept: 'image/png,image/jpeg,image/*;q=0.8' } });
    if (!res.ok || !new URL(res.url).protocol.startsWith('https')) return null;
    const type = res.headers.get('content-type') || '';
    if (type && !/^image\/|octet-stream/i.test(type)) return null;
    const len = Number(res.headers.get('content-length') || 0);
    if (len > 6_000_000) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    return buf.length > 6_000_000 ? null : buf;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const isPngOrJpeg = (b) => b && b.length > 8 && ((b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0xff && b[1] === 0xd8));

/** width and height of a PNG or JPEG, from its header */
function imageSize(b) {
  if (!b || b.length < 24) return null;
  if (b[0] === 0x89 && b[1] === 0x50) return { w: (b[16] << 24) | (b[17] << 16) | (b[18] << 8) | b[19], h: (b[20] << 24) | (b[21] << 16) | (b[22] << 8) | b[23] };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const m = b[i + 1];
      const len = (b[i + 2] << 8) | b[i + 3];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: (b[i + 7] << 8) | b[i + 8], h: (b[i + 5] << 8) | b[i + 6] };
      i += 2 + len;
    }
  }
  return null;
}

/**
 * The hotel photo for the strip (QA 12 Dec 2026: the 800 px card photos looked soft at @3x, 1,125 px wide): every
 * one of the app's photos is fetched, each as a high-quality JPEG up to 1,800 px wide from wsrv.nl when it isn't a
 * plain PNG/JPEG already, and the widest wins.
 */
async function fetchPhoto(urls) {
  const one = async (url) => {
    const direct = /\.webp(\?|$)/i.test(url) ? null : await fetchImage(url);
    if (direct && isPngOrJpeg(direct) && direct.length < 2_500_000) return direct;
    const big = await fetchImage(`https://wsrv.nl/?url=${encodeURIComponent(url)}&w=1800&h=1200&fit=inside&we&output=jpg&q=92`);
    return big && isPngOrJpeg(big) ? big : null;
  };
  const got = (await Promise.all((urls || []).slice(0, 3).map((u) => one(u).catch(() => null)))).filter(Boolean);
  let best = null;
  let bestW = -1;
  for (const b of got) {
    const w = imageSize(b)?.w || 0;
    if (w > bestW + 50) {
      best = b;
      bestW = w;
    }
  }
  return best;
}

function b64ToU8(b64) {
  try {
    const s = atob(b64);
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  } catch {
    return null;
  }
}
function u8ToB64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method === 'GET') {
    // the flight Passport's map for Google Wallet, which only takes pictures from a web address: country codes only
    const map = new URL(req.url).searchParams.get('map');
    if (map !== null) {
      const png = kit.imaging.encodePNG(worldMap(cleanCountries(map), 1032, 336));
      return new Response(png, { status: 200, headers: { ...CORS, 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable' } });
    }
    // the pictures on a Google Wallet status card: a design from our own logos, nothing about the traveller
    const q = new URL(req.url).searchParams;
    if (q.has('art')) {
      const a = { art: q.get('art'), logo: q.get('logo') || '', bg: `#${q.get('bg')}`, ink: `#${q.get('ink')}`, mark: q.get('mark') || '', layout: q.get('layout') || '' };
      const hex = /^#[0-9a-f]{6}$/i;
      const good = hex.test(a.bg) && hex.test(a.ink) && ['', 'star', 'skyteam', 'oneworld', 'oneworld-emerald', 'oneworld-sapphire', 'oneworld-ruby'].includes(a.mark)
        && (a.art === 'hero' ? a.layout === 'club' || a.mark : ['logo', 'wide'].includes(a.art) && /^(air|hotel)-[a-z0-9]{2,20}$/.test(a.logo));
      if (!good) return json(400, { error: 'No such picture.' });
      try {
        const get = (name) => fetch(`${ART_FILES}${name}.png`, { signal: AbortSignal.timeout(8000) }).then(async (r) => { if (!r.ok) throw new Error(`${name} ${r.status}`); return new Uint8Array(await r.arrayBuffer()); });
        const pics = a.art === 'hero'
          ? { mark: a.mark === 'star' ? await get('mark-star') : null, ...(a.layout === 'club' ? { crest: await get('mark-ba-crest'), words: await get('mark-ba-words') } : {}) }
          : { logo: await get(a.logo) };
        return new Response(kit.googleArt(a, pics), { status: 200, headers: { ...CORS, 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=31536000, immutable' } });
      } catch (e) {
        console.error('card art:', String(e?.message || e).slice(0, 200));
        return json(404, { error: 'No such picture.' });
      }
    }
    const s = getSigner();
    let google = 'ready';
    try {
      await googleSigner(Deno.env.get('GOOGLE_WALLET_SA_JSON'));
    } catch (e) {
      google = String(e?.message || e);
    }
    return json(200, {
      google,
      ok: Boolean(s),
      kinds: ['stay', 'status', 'flight', 'passport'],
      signer: s ? 'ready' : signerError,
      passTypeIdentifier: s?.passTypeIdentifier ?? null,
      certificateValidUntil: s?.notAfter ?? null,
    });
  }
  if (req.method !== 'POST') return json(405, { error: 'POST a stay' });

  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return json(429, { error: 'Too many passes just now. Try again in a few minutes.' });

  const len = Number(req.headers.get('content-length') || 0);
  if (len > 600_000) return json(413, { error: 'Too big' });
  let body;
  try {
    const text = await req.text();
    if (text.length > 600_000) return json(413, { error: 'Too big' });
    body = JSON.parse(text);
  } catch {
    return json(400, { error: 'Send the stay as JSON.' });
  }
  // Android (14 Dec 2026): a "Save to Google Wallet" link for the same stay, flight or status card
  if (body?.wallet === 'google') {
    const parsedG = body.kind === 'passport' ? normalisePassport(body) : body.kind === 'status' ? normaliseStatusCard(body) : body.kind === 'flight' ? normaliseFlight(body) : normaliseInput(body);
    if (!parsedG.ok) return json(400, { error: parsedG.error });
    let gs;
    try {
      gs = await googleSigner(Deno.env.get('GOOGLE_WALLET_SA_JSON'));
    } catch (e) {
      console.error('google wallet signer:', String(e?.message || e));
      return json(503, { error: 'Google Wallet is not set up yet.' });
    }
    try {
      if (body.kind === 'flight') {
        // the airline's logo on the card only when stayodds.com has one (Google refuses a pass whose picture is missing)
        const f = parsedG.flight;
        const code = f.airline || (f.flightNumber.match(/^([A-Z0-9]{2})\s?\d/) || [])[1] || '';
        f.hasAirlineLogo = code ? await fetch(airlineLogoSource(code), { method: 'HEAD', signal: AbortSignal.timeout(2500) }).then((r) => r.ok).catch(() => false) : false;
      }
      if (body.kind === 'status' && parsedG.card.airline) {
        parsedG.card.hasAirlineLogo = await fetch(airlineLogoSource(parsedG.card.airline), { method: 'HEAD', signal: AbortSignal.timeout(2500) }).then((r) => r.ok).catch(() => false);
      }
      if (body.kind === 'status') {
        const c = parsedG.card;
        // Google refuses a pass whose picture is missing, so the logo is looked up first
        c.hasArt = c.logoKey && c.bg.length ? await fetch(`${ART_FILES}${c.logoKey}.png`, { method: 'HEAD', signal: AbortSignal.timeout(2500) }).then((r) => r.ok).catch(() => false) : false;
        c.cardInk = `#${cardLook(c).ink.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
        c.mark = allianceMark(c) || '';
      }
      const pass = body.kind === 'passport' ? googlePassport(parsedG.passport) : body.kind === 'status' ? googleStatus(parsedG.card) : body.kind === 'flight' ? googleFlight(parsedG.flight) : googleStay(parsedG.stay);
      return json(200, { saveUrl: await googleSaveUrl(gs, pass), id: pass.object.id });
    } catch (e) {
      console.error('google wallet failed:', String(e?.message || e).slice(0, 300));
      return json(500, { error: "Couldn't make the pass just now." });
    }
  }
  const s = getSigner();
  if (!s) {
    console.error('wallet-pass signer:', signerError);
    return json(503, { error: 'Wallet passes are not set up yet.' });
  }
  const ids = {
    passTypeIdentifier: Deno.env.get('WALLET_PASS_TYPE_ID') || s.passTypeIdentifier || DEFAULTS.passTypeIdentifier,
    teamIdentifier: Deno.env.get('WALLET_TEAM_ID') || s.teamIdentifier || DEFAULTS.teamIdentifier,
  };
  const wantsJson = /application\/json/i.test(req.headers.get('accept') || '');
  const reply = (out) =>
    wantsJson
      ? json(200, { pass: u8ToB64(out.pkpass), serial: out.serialNumber })
      : new Response(out.pkpass, {
          status: 200,
          headers: { ...CORS, 'Content-Type': 'application/vnd.apple.pkpass', 'Content-Disposition': `attachment; filename="${out.serialNumber}.pkpass"`, 'Cache-Control': 'no-store' },
        });
  if (body?.kind === 'passport') {
    const parsedP = normalisePassport(body);
    if (!parsedP.ok) return json(400, { error: parsedP.error });
    try {
      return reply(await kit.buildPassport(parsedP.passport, { signer: s, ...ids }));
    } catch (e) {
      console.error('wallet-pass build failed:', String(e?.message || e).slice(0, 300));
      return json(500, { error: "Couldn't make the pass just now." });
    }
  }
  // 1.3.7+: the traveller's own airline status card, and a flight's details (never a boarding pass)
  if (body?.kind === 'status' || body?.kind === 'flight') {
    const parsedX = body.kind === 'status' ? normaliseStatusCard(body) : normaliseFlight(body);
    if (!parsedX.ok) return json(400, { error: parsedX.error });
    const item = parsedX.card || parsedX.flight;
    const logo = item.logoPng ? b64ToU8(item.logoPng) : null;
    try {
      const out = body.kind === 'status'
        ? await kit.buildStatusCard(item, { signer: s, logoBytes: logo && isPngOrJpeg(logo) ? logo : null, ...ids })
        : await kit.buildFlight(item, { signer: s, logoBytes: logo && isPngOrJpeg(logo) ? logo : null, photoBytes: item.photoUrls?.length ? await fetchPhoto(item.photoUrls) : null, ...ids });
      return reply(out);
    } catch (e) {
      console.error('wallet-pass build failed:', String(e?.message || e).slice(0, 300));
      return json(500, { error: "Couldn't make the pass just now." });
    }
  }

  const parsed = normaliseInput(body);
  if (!parsed.ok) return json(400, { error: parsed.error });
  const stay = parsed.stay;

  // the logo at the top of the pass: the app's own PNG, else the first of the hotel's or brand's logos on stayodds.com
  // that can be read; the StayOdds mark only when none can
  const fetchLogo = async () => {
    const own = stay.logoPng ? b64ToU8(stay.logoPng) : null;
    if (own && isPngOrJpeg(own)) return own;
    for (const pth of stay.logoPaths || []) {
      const b = await fetchImage(`https://stayodds.com${pth}`);
      if (b && isPngOrJpeg(b)) return b;
    }
    return null;
  };
  const [photoBytes, logoBytes] = await Promise.all([fetchPhoto(stay.photoUrls), fetchLogo()]);

  try {
    const out = await kit.build(stay, {
      signer: s,
      photoBytes,
      logoBytes,
      passTypeIdentifier: Deno.env.get('WALLET_PASS_TYPE_ID') || s.passTypeIdentifier || DEFAULTS.passTypeIdentifier,
      teamIdentifier: Deno.env.get('WALLET_TEAM_ID') || s.teamIdentifier || DEFAULTS.teamIdentifier,
    });
    const wantsJson = /application\/json/i.test(req.headers.get('accept') || '');
    if (wantsJson) return json(200, { pass: u8ToB64(out.pkpass), serial: out.serialNumber, strip: out.hasStrip, hotelLogo: out.hasHotelLogo });
    return new Response(out.pkpass, {
      status: 200,
      headers: {
        ...CORS,
        'Content-Type': 'application/vnd.apple.pkpass',
        'Content-Disposition': `attachment; filename="${out.serialNumber}.pkpass"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (e) {
    console.error('wallet-pass build failed:', String(e?.message || e).slice(0, 300));
    return json(500, { error: "Couldn't make the pass just now." });
  }
});
