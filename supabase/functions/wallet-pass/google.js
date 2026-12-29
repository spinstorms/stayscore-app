// @ts-nocheck: Deno and Node code, shared by the function and its self-test.
/**
 * Google Wallet for Android (14 Dec 2026): the same stays, flights and status cards as the Apple passes, as Google
 * Wallet "generic" passes. The function signs a "Save to Google Wallet" JWT with the stayodds-wallet service account
 * (secret GOOGLE_WALLET_SA_JSON) and the app opens https://pay.google.com/gp/v/save/<jwt>, which Google Wallet (or
 * the browser) takes from there. No native code: it ships over the air.
 *
 * The pass classes go in the JWT with the object, so nothing has to be made in the console first. Pictures must be
 * public https PNG or JPEG: photos go through wsrv.nl as JPEG (like the Apple strip), the logo is the StayOdds icon.
 * Never a boarding pass: a flight is a card with its details, like on iPhone.
 */

import { issuerSite } from './issuer-sites.js';
import { flightLinks } from './passkit.js';

export const ISSUER_ID = '3388000000023250912';
const LOGO = 'https://stayodds.com/assets/stayodds-apple-touch-icon.png';
const PEACH = '#ffefe4';
const CORAL = '#e8501a';
const NAVY = '#1f2a44';
const PACKAGE = 'com.stayodds.app';

/**
 * Flight cards in the airline's own colour (Oliver 19 Dec, after LOT's Google Wallet card), dark enough for white
 * writing; any other airline gets a deep navy. Google picks the text colour from the background.
 */
const AIRLINE_COLOURS = {
  AA: '#0a4a8a', AC: '#d22630', AF: '#002157', AY: '#0b1560', AZ: '#0a2d73', BA: '#0b2d6b', CX: '#005d63', DL: '#003366',
  EI: '#006a4e', EK: '#c8102e', ET: '#1a6b35', EY: '#7a5c2e', FI: '#0a3a7a', FR: '#073590', GA: '#005e6a', IB: '#c8102e',
  JL: '#b00000', KE: '#0a4fa3', KL: '#0072b5', LH: '#05164d', LO: '#11397e', LX: '#d0021b', MH: '#00205b', NH: '#13448f',
  OS: '#c8102e', QF: '#c00000', QR: '#5c0632', RJ: '#7a1d2e', SK: '#000f4f', SN: '#003366', SQ: '#1d2b5c', TG: '#4b0f6b',
  TK: '#c8102e', TP: '#c8102e', U2: '#e05206', UA: '#002244', VN: '#00557f', VS: '#b0002a', W6: '#a3005f', WY: '#8a1538',
};
/** the airline's IATA code: sent by the app, else the start of the flight number ("LO 1285") */
const airlineCode = (f) => f.airline || (f.flightNumber.match(/^([A-Z0-9]{2})\s?\d/) || [])[1] || '';
/** the airline's wordmark (stayodds.com's public logo set) padded onto a white circle for Google's round logo */
export const airlineLogoSource = (code) => `https://raw.githubusercontent.com/spinstorms/uncharted-itinerary-live/main/data/airline-logos/${code}.png`;
const airlineLogo = (code) =>
  `https://wsrv.nl/?url=${encodeURIComponent(`wsrv.nl/?url=${airlineLogoSource(code).replace(/^https:\/\//, '')}&w=160&h=160&fit=inside&output=png`)}&w=220&h=220&fit=contain&cbg=white&we&output=png`;
/** the Open StayOdds button on Android (or the Play Store if the app isn't there) */
const appLink = (what) => ({ androidAppLinkInfo: { title: str('StayOdds'), description: str(what), appTarget: { packageName: PACKAGE } } });

/** a button to a company's own site: Android opens their app for it when it is there. Google wants a web link for this */
const siteLink = (s) => ({ webAppLinkInfo: { appTarget: { targetUri: { uri: s.uri, description: s.name } } } });

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** "Wed 16 Dec" from YYYY-MM-DD */
function dayText(ymd) {
  const d = new Date(`${ymd}T12:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
const str = (value) => ({ defaultValue: { language: 'en-GB', value: String(value) } });
const img = (uri, alt) => ({ sourceUri: { uri }, contentDescription: str(alt) });
/** a photo Google can show: JPEG through wsrv.nl, wide for the hero band */
const hero = (url) => `https://wsrv.nl/?url=${encodeURIComponent(url)}&w=1032&h=336&fit=cover&a=centre&output=jpg&q=88`;
/** a field from the pass's details, for the rows on the front of the card */
const field = (id) => ({ firstValue: { fields: [{ fieldPath: `object.textModulesData['${id}']` }] } });
/** the front of the card: rows of two details, like the Apple pass's fields under the photo */
const front = (pairs) => ({ cardTemplateOverride: { cardRowTemplateInfos: pairs.map(([a, b]) => ({ twoItems: { startItem: field(a), endItem: field(b) } })) } });
/** ids: letters, digits, dot, dash and underscore only */
const safeId = (s) => String(s).replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);

/** Hotel time to an ISO string with its offset, for Google's start and end (the same maths as the Apple pass). */
function zoned(ymd, hhmm, timeZone) {
  const [y, mo, d] = ymd.split('-').map(Number);
  const [h, mi] = (hhmm || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  let off = 0;
  try {
    const f = new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    const p = Object.fromEntries(f.formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
    off = Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) - guess) / 60000);
  } catch {
    off = 0;
  }
  const sign = off < 0 ? '-' : '+';
  const a = Math.abs(off);
  return `${ymd}T${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:00${sign}${String(Math.floor(a / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}`;
}

function rows(list) {
  return list.filter((r) => r && r.body).map((r, i) => ({ id: r.id || `r${i}`, header: r.header, body: String(r.body) }));
}

/** a stay (normaliseInput's shape) as a generic object */
export function googleStay(stay, issuer = ISSUER_ID) {
  const serial = safeId(`stay-${stay.hotelId || stay.hotelName}-${stay.checkIn}`);
  const where = [stay.location, stay.country].filter(Boolean).join(', ');
  const object = {
    id: `${issuer}.${serial}`,
    classId: `${issuer}.stayodds_stay`,
    state: 'ACTIVE',
    hexBackgroundColor: PEACH,
    logo: img(LOGO, 'StayOdds'),
    // the hotel's own logo across the top, as on the Apple pass
    ...(stay.logoPaths?.[0] ? { wideLogo: img(`https://stayodds.com${stay.logoPaths[0]}`, stay.hotelName) } : {}),
    cardTitle: str(stay.tripName || 'StayOdds'),
    subheader: str(where || 'Your stay'),
    header: str(stay.hotelName),
    ...(stay.photoUrls?.[0] ? { heroImage: img(hero(stay.photoUrls[0]), stay.hotelName) } : {}),
    validTimeInterval: { start: { date: zoned(stay.checkIn, '00:00', stay.timeZone) }, end: { date: zoned(stay.checkOut, stay.checkOutTime, stay.timeZone) } },
    textModulesData: rows([
      { id: 'in', header: `Check in from ${stay.checkInTime}`, body: dayText(stay.checkIn) },
      { id: 'out', header: `Check out by ${stay.checkOutTime}`, body: dayText(stay.checkOut) },
      { id: 'nights', header: 'Nights', body: String(stay.nights) },
      { id: 'odds', header: 'StayOdds', body: stay.stayOdds != null ? `${stay.stayOdds}%` : '' },
      { header: 'Booking ref', body: stay.bookingRef },
      { header: 'Room', body: stay.roomType },
      { header: 'Guests', body: stay.guests },
      { header: 'Price', body: stay.price },
      { header: 'Booked with', body: stay.bookedVia },
      { header: stay.programme ? `${stay.programme} (added by you)` : 'Status', body: stay.programme ? [stay.loyaltyTier, stay.loyaltyNumber].filter(Boolean).join(' · ') : '' },
      { header: 'Points', body: stay.pointsEstimate ? `About ${stay.pointsEstimate.toLocaleString('en-GB')} ${stay.pointsName || 'points'}` : '' },
      { header: 'Address', body: stay.hotelAddress },
      { header: 'Address in the local language', body: stay.localAddress },
    ]),
    linksModuleData: {
      uris: [
        ...(stay.hotelPhone ? [{ id: 'phone', uri: `tel:${stay.hotelPhone.replace(/[^\d+]/g, '')}`, description: `Call the hotel: ${stay.hotelPhone}` }] : []),
        ...(stay.lat != null ? [{ id: 'map', uri: `https://www.google.com/maps/search/?api=1&query=${stay.lat},${stay.lng}`, description: 'Directions' }] : []),
        { id: 'app', uri: 'https://stayodds.com/', description: 'Made in StayOdds' },
      ],
    },
    appLinkData: appLink('Open your trip in StayOdds'),
  };
  const pairs = [['in', 'out'], stay.stayOdds != null ? ['nights', 'odds'] : null].filter(Boolean);
  return { classes: [{ id: `${issuer}.stayodds_stay`, issuerName: 'StayOdds', hexBackgroundColor: PEACH, classTemplateInfo: front(pairs) }], object };
}

/** a flight (normaliseFlight's shape): its details, never a boarding pass */
export function googleFlight(f, issuer = ISSUER_ID) {
  const serial = safeId(`flight-${f.flightNumber}-${f.date}`);
  const code = airlineCode(f);
  const links = flightLinks(f);
  const object = {
    id: `${issuer}.${serial}`,
    classId: `${issuer}.stayodds_flight`,
    state: 'ACTIVE',
    hexBackgroundColor: AIRLINE_COLOURS[code] || NAVY,
    // the airline's logo when stayodds.com has it (index.ts checks first), else the StayOdds mark
    logo: f.hasAirlineLogo && code ? img(airlineLogo(code), f.airlineName || code) : img(LOGO, 'StayOdds'),
    cardTitle: str(f.airlineName ? `${f.airlineName} ${f.flightNumber}` : f.flightNumber),
    subheader: str(dayText(f.date)),
    header: str(`${f.fromName || f.from} to ${f.toName || f.to}`),
    ...(f.photoUrls?.[0] ? { heroImage: img(hero(f.photoUrls[0]), f.toName || f.to) } : {}),
    validTimeInterval: {
      start: { date: zoned(f.date, '00:00', f.fromZone) },
      end: { date: zoned(f.arriveDate || f.date, '23:59', f.toZone) },
    },
    textModulesData: rows([
      { id: 'dep', header: `Departs ${f.from}`, body: f.departTime ? `${f.departTime}${f.departWas ? ` (was ${f.departWas})` : ''}` : dayText(f.date) },
      { id: 'arr', header: `Lands ${f.to}`, body: f.arriveTime ? `${f.arriveTime}${f.arriveDate && f.arriveDate !== f.date ? ' +1' : ''}` : 'TBC' },
      { id: 'term', header: 'Terminal', body: f.terminal || 'TBC' },
      { id: 'gate', header: 'Gate', body: f.gate || 'TBC' },
      { id: 'seat', header: 'Seat', body: f.seat },
      { header: 'Booking ref', body: f.bookingRef },
      { header: 'Aircraft', body: f.aircraft },
      { header: 'Flight time', body: f.duration },
      { header: f.programme ? `${f.programme} (added by you)` : 'Status', body: f.programme ? [f.tier, f.number].filter(Boolean).join(' · ') : '' },
      { header: 'Photo', body: f.photoCredit },
    ]),
    linksModuleData: {
      uris: [
        { id: 'airport', uri: links.googleDirections, description: `Directions to ${links.fromAirport}` },
        { id: 'explore', uri: links.googleExplore, description: `Explore ${links.toPlace}` },
        { id: 'app', uri: 'https://stayodds.com/', description: 'Made in StayOdds. Not a boarding pass.' },
      ],
    },
    appLinkData: appLink(`Track ${f.flightNumber} live in StayOdds`),
  };
  return { classes: [{ id: `${issuer}.stayodds_flight`, issuerName: 'StayOdds', hexBackgroundColor: NAVY, classTemplateInfo: front([['dep', 'arr'], ['term', 'gate']]) }], object };
}

/** where the pictures of a status card come from: index.ts answers these. The design only, never a name or number */
const ART = 'https://yfupehkygkkccybefuam.supabase.co/functions/v1/wallet-pass';
export const artUrl = (art, q) => `${ART}?${new URLSearchParams({ art, ...q, v: '1' })}`;

/** the traveller's own status card, airline or hotel, in the colour of the real card and laid out like the Apple one */
export function googleStatus(card, issuer = ISSUER_ID) {
  // the same name since 29 Dec 2026, so adding a card again updates the one already in Wallet instead of making a second
  const serial = safeId(`status3-${card.airline || card.programme}-${card.number || card.tier}`);
  const alliance = Boolean(card.alliance && card.allianceTier);
  const by = 'by';
  const site = issuerSite(card);
  const front3 = card.number ? [['number', card.name ? 'tier' : by], ...(alliance ? [['alliance', card.name ? by : 'programme']] : card.name ? [['programme', by]] : [])] : card.name ? [['tier', by]] : [[alliance ? 'alliance' : 'programme', by]];
  // Google keeps a layout for good once a card uses it, so each layout has its own name
  const classId = `${issuer}.stayodds_status4_${front3.flat().map((x) => x[0] + x.length).join('')}`;
  const bg = (card.bg?.[0] || CORAL).slice(1);
  const ink = (card.cardInk || '#ffffff').slice(1);
  const look = { logo: card.logoKey || '', bg, ink };
  const club = card.layout === 'club';
  const object = {
    id: `${issuer}.${serial}`,
    classId,
    state: 'ACTIVE',
    hexBackgroundColor: `#${bg}`,
    // the programme's own logo in the card's colours; else the airline's; else the StayOdds mark
    logo: card.hasArt ? img(artUrl('logo', look), card.programme) : card.hasAirlineLogo ? img(airlineLogo(card.airline), card.airlineName) : img(LOGO, 'StayOdds'),
    ...(card.hasArt ? { wideLogo: img(artUrl('wide', look), card.programme) } : {}),
    // as on the real card: British Airways' crest, words and oneworld; for the others their alliance's logo
    ...(club || card.mark ? { heroImage: img(artUrl('hero', { bg, ink, mark: card.mark || '', layout: club ? 'club' : 'band' }), [card.programme, alliance ? `${card.alliance} ${card.allianceTier}` : ''].filter(Boolean).join(', ')) } : {}),
    cardTitle: str(card.programme),
    ...(card.name ? { subheader: str('Name') } : { subheader: str('Status') }),
    header: str(card.name || card.tier),
    textModulesData: rows([
      { id: 'number', header: 'Membership number', body: card.number },
      { id: 'tier', header: 'Status', body: card.name ? card.tier : '' },
      { id: 'alliance', header: card.alliance, body: alliance ? card.allianceTier : '' },
      { id: 'programme', header: card.hotel ? 'Hotels' : 'Airline', body: card.airlineName && card.airlineName !== card.programme ? card.airlineName : '' },
      { id: 'by', header: 'Made in', body: 'StayOdds' },
      { id: 'about', header: 'About this card', body: `Made in StayOdds, by you. Not issued by ${card.hotel ? 'the hotel group' : 'the airline'}.` },
    ]),
    // the airline or hotel group itself; StayOdds only for a programme we don't know
    appLinkData: site ? { ...siteLink(site), displayText: str(`Open ${site.name}`) } : { ...appLink('Your loyalty cards in StayOdds'), displayText: str('Open StayOdds') },
  };
  // under the card only what is not on its front: it said oneworld and Made in StayOdds twice (29 Dec 2026)
  const below = [...(front3.flat().includes('programme') ? [] : ['programme']), 'about'];
  const details = { detailsTemplateOverride: { detailsItemInfos: below.map((id) => ({ item: field(id) })) } };
  return { classes: [{ id: classId, classTemplateInfo: { ...front(front3), ...details } }], object };
}

/** the flight Passport: totals on the front, and the world map with your countries as the picture */
export function googlePassport(p, issuer = ISSUER_ID) {
  const ids = p.stats.map((_, i) => `s${i}`);
  const pairs = [];
  for (let i = 0; i + 1 < Math.min(6, ids.length); i += 2) pairs.push([ids[i], ids[i + 1]]);
  const classId = `${issuer}.stayodds_passport_${pairs.length}`;
  const map = `https://yfupehkygkkccybefuam.supabase.co/functions/v1/wallet-pass?map=${p.countries.join(',')}&look=2`;
  const object = {
    id: `${issuer}.${safeId(`passport-${p.id}-${p.period}`)}`,
    classId,
    state: 'ACTIVE',
    hexBackgroundColor: '#101a38',
    logo: img(LOGO, 'StayOdds'),
    cardTitle: str('StayOdds'),
    subheader: str(p.period),
    header: str(p.title),
    heroImage: img(map, p.title),
    textModulesData: [
      ...p.stats.map((x, i) => ({ id: ids[i], header: x.label, body: x.value })),
      ...(p.countryNames ? [{ id: 'countries', header: p.countriesLabel, body: p.countryNames }] : []),
      { id: 'about', header: 'StayOdds', body: p.about },
    ],
    appLinkData: appLink('Open your flight Passport'),
  };
  return { classes: [{ id: classId, classTemplateInfo: front(pairs) }], object };
}

const b64url = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));

/** reads GOOGLE_WALLET_SA_JSON once; returns { email, key } or throws with what is wrong (never the key) */
let signerCache = null;
export async function googleSigner(saJson, subtle = crypto.subtle) {
  if (signerCache) return signerCache;
  if (!saJson) throw new Error('GOOGLE_WALLET_SA_JSON is not set');
  let sa;
  try {
    sa = JSON.parse(saJson);
  } catch {
    throw new Error('GOOGLE_WALLET_SA_JSON is not JSON');
  }
  if (!sa.client_email || !sa.private_key) throw new Error('GOOGLE_WALLET_SA_JSON has no client_email or private_key');
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  signerCache = { email: sa.client_email, key, subtle };
  return signerCache;
}

async function signJwt(signer, claims) {
  const unsigned = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc(claims)}`;
  const sig = new Uint8Array(await signer.subtle.sign('RSASSA-PKCS1-v1_5', signer.key, new TextEncoder().encode(unsigned)));
  return `${unsigned}.${b64url(sig)}`;
}

/** an access token for the Wallet API (service account flow), kept for 50 minutes */
let token = null;
async function accessToken(signer, fetcher) {
  if (token && token.until > Date.now()) return token.value;
  const now = Math.floor(Date.now() / 1000);
  const assertion = await signJwt(signer, { iss: signer.email, scope: 'https://www.googleapis.com/auth/wallet_object.issuer', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 });
  const res = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=${encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer')}&assertion=${assertion}`,
  });
  if (!res.ok) throw new Error(`token ${res.status}`);
  const j = await res.json();
  token = { value: j.access_token, until: Date.now() + 50 * 60_000 };
  return token.value;
}

const API = 'https://walletobjects.googleapis.com/walletobjects/v1';
const madeClasses = new Set();
/** puts the class (once per running copy) and the object in Google's store; a pass saved again is updated */
async function store(signer, pass, fetcher) {
  const auth = { Authorization: `Bearer ${await accessToken(signer, fetcher)}`, 'Content-Type': 'application/json' };
  for (const c of pass.classes) {
    if (madeClasses.has(c.id)) continue;
    let r = await fetcher(`${API}/genericClass`, { method: 'POST', headers: auth, body: JSON.stringify(c) });
    if (r.status === 409) r = await fetcher(`${API}/genericClass/${encodeURIComponent(c.id)}`, { method: 'PUT', headers: auth, body: JSON.stringify(c) });
    if (!r.ok) throw new Error(`class ${r.status}: ${(await r.text()).slice(0, 200)}`);
    madeClasses.add(c.id);
  }
  let r = await fetcher(`${API}/genericObject`, { method: 'POST', headers: auth, body: JSON.stringify(pass.object) });
  if (r.status === 409) r = await fetcher(`${API}/genericObject/${encodeURIComponent(pass.object.id)}`, { method: 'PUT', headers: auth, body: JSON.stringify(pass.object) });
  if (!r.ok) throw new Error(`object ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

/**
 * The "Save to Google Wallet" link for one pass. The pass is stored through the API first so the link only carries
 * its id (a link with the whole pass in it can be too long); if the API can't be reached, the whole pass goes in the
 * link instead.
 */
export async function googleSaveUrl(signer, pass, fetcher = fetch) {
  let payload;
  try {
    await store(signer, pass, fetcher);
    payload = { genericObjects: [{ id: pass.object.id, classId: pass.object.classId }] };
  } catch (e) {
    console.error('google wallet store:', String(e?.message || e).slice(0, 300));
    payload = { genericClasses: pass.classes, genericObjects: [pass.object] };
  }
  const jwt = await signJwt(signer, { iss: signer.email, aud: 'google', typ: 'savetowallet', iat: Math.floor(Date.now() / 1000), origins: [], payload });
  return `https://pay.google.com/gp/v/save/${jwt}`;
}
