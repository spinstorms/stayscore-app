/**
 * StayOdds "stay pass" for Apple Wallet: builds pass.json, the pictures, manifest.json and the PKCS#7 signature,
 * and zips them into a .pkpass. Plain JavaScript with its libraries passed in (node-forge, fflate, jpeg-js), so the
 * Edge Function (Deno) and the Node self-test run exactly this file.
 *
 * The signing key only ever lives in the function's secrets (WALLET_PASS_P12, WALLET_PASS_P12_PASSWORD); the app
 * never sees it.
 */
import { createImaging } from './imaging.js';
import { ASSETS } from './assets.js';
import { cleanCountries, worldMap } from './worldmap.js';

export const DEFAULTS = {
  passTypeIdentifier: 'pass.com.stayodds.app.stay',
  teamIdentifier: '28FL3NRRMJ',
  appStoreId: 6839838086,
};

const THEMES = {
  // the app's soft peach (#FFEFE4) with its deep StayOdds orange labels (#C2410C) and near-black values (#1B1A17).
  // Wallet passes have one fixed background colour and don't follow Dark Mode, so this is the look everywhere.
  peach: { backgroundColor: 'rgb(255, 239, 228)', foregroundColor: 'rgb(27, 26, 23)', labelColor: 'rgb(194, 65, 12)', ink: [27, 26, 23], wash: [255, 239, 228] },
  // the hotel's dark look: near-black with StayOdds coral labels, over the hotel photo
  dark: { backgroundColor: 'rgb(22, 20, 19)', foregroundColor: 'rgb(255, 255, 255)', labelColor: 'rgb(236, 122, 89)', ink: [255, 255, 255], wash: null },
  // StayOdds coral (#E8501A)
  coral: { backgroundColor: 'rgb(232, 80, 26)', foregroundColor: 'rgb(255, 255, 255)', labelColor: 'rgb(255, 221, 205)', ink: [255, 255, 255], wash: null },
};

// Apple's sizes in points (event ticket): strip 375 x 98 (375 x 123 is for the other pass styles, 375 x 144 for
// coupons and store cards), logo up to 160 x 50
const STRIP = { w: 375, h: 98 };
const LOGO = { w: 150, h: 40 };

const b64ToU8 = (b64) => {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
};

function u8ToBinary(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return s;
}
function binaryToU8(s) {
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 0xff;
  return u;
}

// ---------------- input ----------------

const clean = (v, max) =>
  typeof v === 'string'
    ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
    : '';
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
const isClock = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

function validZone(tz) {
  if (!tz || typeof tz !== 'string' || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * What the app sends (JSON). Returns { ok: true, stay } or { ok: false, error }.
 * {
 *   hotelId, hotelName, location, country, lat, lng, timeZone (IANA, the hotel's),
 *   checkIn 'YYYY-MM-DD', checkOut 'YYYY-MM-DD', checkInTime '15:00', checkOutTime '12:00',
 *   stayOdds 0-100, tripName, bookingRef,
 *   from the traveller's imported confirmation, only when it had them: roomType, guests, price, bookedVia,
 *   hotelPhone, hotelAddress; localAddress (the street in the local language, for a taxi),
 *   photoUrl (https) and photoUrls (https, tried in order), logoPng (base64 PNG) or logoPath
 *   ('/assets/brand-logos/<slug>.png' on stayodds.com), theme 'peach' (default) | 'dark' | 'coral' (optional)
 * }
 */
export function normaliseInput(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Send the stay as JSON.' };
  const hotelName = clean(body.hotelName, 80);
  const checkIn = clean(body.checkIn, 10);
  const checkOut = clean(body.checkOut, 10);
  if (!hotelName) return { ok: false, error: 'hotelName is missing.' };
  if (!isDate(checkIn) || !isDate(checkOut)) return { ok: false, error: 'checkIn and checkOut must be YYYY-MM-DD.' };
  const nights = Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / 86400000);
  if (nights < 1 || nights > 60) return { ok: false, error: 'checkOut must be 1 to 60 nights after checkIn.' };
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  const hasGeo = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  const odds = Number(body.stayOdds);
  const photoUrl = clean(body.photoUrl, 600);
  const https = (u) => /^https:\/\/[^\s]+$/i.test(u);
  const photoUrls = [photoUrl, ...(Array.isArray(body.photoUrls) ? body.photoUrls.slice(0, 4).map((u) => clean(u, 600)) : [])]
    .filter((u, i, a) => u && https(u) && a.indexOf(u) === i)
    .slice(0, 3);
  const phone = clean(body.hotelPhone, 30);
  const LOGO_PATH = /^\/assets\/(brand-logos|hotel-logos|hotel-logos-hd)\/[a-z0-9-]+\.png$/;
  const logoPaths = [clean(body.logoPath, 120), ...(Array.isArray(body.logoPaths) ? body.logoPaths.slice(0, 4).map((u) => clean(u, 120)) : [])]
    .filter((u, i, a) => u && LOGO_PATH.test(u) && a.indexOf(u) === i)
    .slice(0, 3);
  const pts = Number(body.pointsEstimate);
  const site = clean(body.programmeSite, 80);
  const logoPath = clean(body.logoPath, 120);
  const logoPng = typeof body.logoPng === 'string' && body.logoPng.length < 400_000 ? body.logoPng.replace(/^data:image\/png;base64,/, '').replace(/\s+/g, '') : '';
  return {
    ok: true,
    stay: {
      hotelId: clean(body.hotelId, 120).replace(/[^A-Za-z0-9_~.-]/g, ''),
      hotelName,
      location: clean(body.location, 80),
      country: clean(body.country, 60),
      lat: hasGeo ? lat : null,
      lng: hasGeo ? lng : null,
      timeZone: validZone(body.timeZone) ? body.timeZone : 'UTC',
      checkIn,
      checkOut,
      checkInTime: isClock(body.checkInTime) ? body.checkInTime : '15:00',
      checkOutTime: isClock(body.checkOutTime) ? body.checkOutTime : '12:00',
      nights,
      stayOdds: Number.isFinite(odds) && odds >= 0 && odds <= 100 ? Math.round(odds) : null,
      tripName: clean(body.tripName, 60),
      bookingRef: clean(body.bookingRef, 40),
      roomType: clean(body.roomType, 80),
      guests: clean(body.guests, 40),
      price: clean(body.price, 30),
      bookedVia: clean(body.bookedVia, 50),
      hotelPhone: /^\+?[\d\s().-]{7,30}$/.test(phone) && phone.replace(/\D/g, '').length >= 7 ? phone : '',
      hotelAddress: clean(body.hotelAddress, 200),
      localAddress: clean(body.localAddress, 200),
      // the traveller's own status in the hotel's programme (informational: added by them, not issued by the hotel)
      programme: clean(body.programme, 40),
      programmeShort: clean(body.programmeShort, 20).toUpperCase(),
      programmeSite: /^https:\/\/[a-z0-9.-]+\/$/i.test(site) ? site : '',
      loyaltyTier: clean(body.loyaltyTier, 40),
      loyaltyTierShort: clean(body.loyaltyTierShort || body.loyaltyTier, 16),
      loyaltyNumber: clean(body.loyaltyNumber, 30),
      pointsEstimate: Number.isFinite(pts) && pts > 0 && pts < 10_000_000 ? Math.round(pts) : null,
      pointsName: clean(body.pointsName, 40),
      photoUrl: https(photoUrl) ? photoUrl : '',
      photoUrls,
      logoPath: logoPaths[0] || '',
      logoPaths,
      logoPng,
      theme: body.theme === 'coral' || body.theme === 'dark' || body.theme === 'peach' ? body.theme : null,
    },
  };
}

// ---------------- dates ----------------

function zoneOffsetMinutes(timeZone, atMs) {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(atMs)).map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  return Math.round((asUtc - atMs) / 60000);
}

/** '2027-03-10', '15:00', 'Asia/Makassar' -> '2027-03-10T15:00:00+08:00' (W3C, the hotel's own clock) */
export function hotelTime(dateIso, hhmm, timeZone) {
  const [y, m, d] = dateIso.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let off = zoneOffsetMinutes(timeZone, guess);
  off = zoneOffsetMinutes(timeZone, guess - off * 60000);
  const sign = off < 0 ? '-' : '+';
  const a = Math.abs(off);
  const pad = (n) => String(n).padStart(2, '0');
  return `${dateIso}T${hhmm}:00${sign}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

// ---------------- pass.json ----------------

/** "marriott.com" from "https://www.marriott.com/" */
const siteName = (url) => String(url || '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '');

/** an address with a street: a house number, or a street word in a few languages */
export function hasStreet(a) {
  if (!a) return false;
  return /\d/.test(a) || /\b(street|st\.|road|rd\.?|avenue|ave\.?|boulevard|blvd|lane|drive|way|place|square|jalan|jl\.?|rue|via|calle|avenida|strasse|straße|platz|chome|soi|thanon)\b/i.test(a);
}

export function passJson(stay, opts) {
  const { ink: _ink, wash: _wash, ...theme } = THEMES[opts.theme] || THEMES.peach;
  const checkInAt = hotelTime(stay.checkIn, stay.checkInTime, stay.timeZone);
  const checkOutAt = hotelTime(stay.checkOut, stay.checkOutTime, stay.timeZone);
  const place = [stay.location, stay.country].filter(Boolean).join(', ');
  // the front shows the day only (three or four fields share one row under the photo); the back has the times
  const dayField = (key, label, value, align) => ({
    key, label, value, dateStyle: 'PKDateStyleMedium', timeStyle: 'PKDateStyleNone', ignoresTimeZone: true, ...(align ? { textAlignment: align } : {}),
  });
  // the nights are in the row under the photo, so without a StayOdds score the header carries nothing twice
  // with the status next to it the label is just ODDS, so both labels fit beside a wide logo (QA: "STAYO…" "BONV…")
  const twoInHeader = stay.stayOdds != null && !!(stay.programme && stay.loyaltyTierShort);
  const header = stay.stayOdds != null ? [{ key: 'odds', label: twoInHeader ? 'ODDS' : 'STAYODDS', value: `${stay.stayOdds}%`, textAlignment: 'PKTextAlignmentRight' }] : [];
  // the traveller's status in the hotel's programme, next to the score (e.g. BONVOY Titanium)
  if (stay.programme && stay.loyaltyTierShort) {
    header.unshift({ key: 'status', label: stay.programmeShort || stay.programme.toUpperCase(), value: stay.loyaltyTierShort, textAlignment: 'PKTextAlignmentRight' });
  }
  const pageUrl = stay.hotelId ? `https://stayodds.com/stayodds/${encodeURIComponent(stay.hotelId)}/` : 'https://stayodds.com/';
  const mapsUrl = stay.lat != null
    ? `https://maps.apple.com/?q=${encodeURIComponent(stay.hotelName)}&ll=${stay.lat},${stay.lng}`
    : `https://maps.apple.com/?q=${encodeURIComponent([stay.hotelName, stay.hotelAddress || place].filter(Boolean).join(', '))}`;

  // front: one row under the photo (Wallet puts secondary and auxiliary fields in a single row of up to four when
  // there is a strip image); without a photo the auxiliary fields get a row of their own
  const secondary = [
    dayField('checkIn', 'CHECK-IN', checkInAt),
    dayField('checkOut', 'CHECK-OUT', checkOutAt),
    { key: 'nights', label: 'NIGHTS', value: stay.nights },
  ];
  const auxiliary = [];
  if (opts.hasStrip) {
    if (stay.guests) auxiliary.push({ key: 'guests', label: 'GUESTS', value: stay.guests });
    // a free place in the row: the points estimate (QA: use the space)
    if (!stay.guests && stay.pointsEstimate) auxiliary.push({ key: 'pointsFront', label: 'POINTS', value: `~${stay.pointsEstimate.toLocaleString('en-GB')}` });
  } else {
    if (stay.roomType) auxiliary.push({ key: 'room', label: 'ROOM', value: stay.roomType });
    if (stay.guests) auxiliary.push({ key: 'guests', label: 'GUESTS', value: stay.guests });
    if (!auxiliary.length && stay.tripName) auxiliary.push({ key: 'trip', label: 'TRIP', value: stay.tripName });
  }

  // the last field of each row sits against the right edge, like a ticket
  const rows = opts.hasStrip ? [[...secondary, ...auxiliary]] : [secondary, auxiliary];
  for (const row of rows) if (row.length > 1) row[row.length - 1].textAlignment = 'PKTextAlignmentRight';

  // back: the booking first (only what the confirmation said), then the stay, then the hotel
  const back = [];
  if (stay.bookingRef) back.push({ key: 'ref', label: 'CONFIRMATION NUMBER', value: stay.bookingRef });
  if (stay.roomType) back.push({ key: 'roomBack', label: 'ROOM', value: stay.roomType });
  if (stay.guests) back.push({ key: 'guestsBack', label: 'GUESTS', value: stay.guests });
  if (stay.price) back.push({ key: 'price', label: 'TOTAL', value: stay.price });
  if (stay.bookedVia) back.push({ key: 'via', label: 'BOOKED VIA', value: stay.bookedVia });
  if (stay.programme && (stay.loyaltyTier || stay.loyaltyNumber)) {
    back.push({
      key: 'loyalty',
      label: stay.programme.toUpperCase(),
      value: [stay.loyaltyTier, stay.loyaltyNumber ? `Member number ${stay.loyaltyNumber}` : '', 'Added by you in StayOdds, for your own reference. Show your programme card or app at check-in.']
        .filter(Boolean)
        .join('\n'),
    });
  }
  if (stay.pointsEstimate && stay.pointsName) {
    back.push({
      key: 'points',
      label: 'POINTS FOR THIS STAY',
      value: `About ${stay.pointsEstimate.toLocaleString('en-GB')} ${stay.pointsName}\nEstimate: room rate before tax, base points plus your status bonus. Promotions not included.`,
    });
  }
  if (stay.programme && stay.programmeSite) {
    back.push({
      key: 'pointsPrice',
      label: 'POINTS PRICE',
      value: `Points prices change with the dates, so StayOdds doesn't guess them. Check the price for your dates at ${siteName(stay.programmeSite)}.`,
      attributedValue: `Points prices change with the dates, so StayOdds doesn't guess them. Check the price for your dates at <a href="${stay.programmeSite}">${siteName(stay.programmeSite)}</a>.`,
    });
  }
  back.push(
    { key: 'checkInBack', label: 'CHECK-IN', value: checkInAt, dateStyle: 'PKDateStyleFull', timeStyle: 'PKDateStyleShort', ignoresTimeZone: true },
    { key: 'checkOutBack', label: 'CHECK-OUT', value: checkOutAt, dateStyle: 'PKDateStyleFull', timeStyle: 'PKDateStyleShort', ignoresTimeZone: true },
    { key: 'times', label: 'TIMES', value: `Usual check-in from ${stay.checkInTime} and check-out by ${stay.checkOutTime}, hotel time. Your booking has the exact times.` },
  );
  if (stay.hotelPhone) back.push({ key: 'phone', label: 'HOTEL PHONE', value: stay.hotelPhone });
  // an address only when it has a street (a bare "Nusa Dua, Bali" helps nobody); Wallet makes it tappable
  if (hasStreet(stay.hotelAddress)) back.push({ key: 'address', label: 'ADDRESS', value: [stay.hotelName, stay.hotelAddress].join('\n') });
  if (stay.localAddress && stay.localAddress !== stay.hotelAddress) back.push({ key: 'localAddress', label: 'ADDRESS FOR THE TAXI', value: stay.localAddress });
  back.push({ key: 'directions', label: 'DIRECTIONS', value: 'Open in Maps', attributedValue: `<a href="${mapsUrl.replace(/&/g, '&amp;')}">Open in Maps</a>` });
  if (stay.tripName) back.push({ key: 'tripBack', label: 'TRIP', value: stay.tripName });
  if (stay.stayOdds != null) {
    back.push({
      key: 'oddsBack',
      label: 'STAYODDS',
      value: `${stay.stayOdds}% odds of a great stay, from guest ratings and critics.\n${pageUrl}`,
      attributedValue: `${stay.stayOdds}% odds of a great stay, from guest ratings and critics. <a href="${pageUrl}">See the hotel on StayOdds</a>`,
    });
  } else {
    back.push({ key: 'page', label: 'STAYODDS', value: pageUrl, attributedValue: `<a href="${pageUrl}">See the hotel on StayOdds</a>` });
  }

  const pass = {
    formatVersion: 1,
    passTypeIdentifier: opts.passTypeIdentifier,
    teamIdentifier: opts.teamIdentifier,
    serialNumber: opts.serialNumber,
    organizationName: 'StayOdds',
    description: `Hotel stay: ${stay.hotelName}`,
    ...theme,
    suppressStripShine: true,
    relevantDate: checkInAt,
    // iOS 18: relevant all of check-in day (the Lock Screen shows it), older iOS uses relevantDate
    relevantDates: [{ startDate: hotelTime(stay.checkIn, '00:00', stay.timeZone), endDate: hotelTime(stay.checkIn, '23:59', stay.timeZone) }],
    expirationDate: hotelTime(stay.checkOut, '23:59', stay.timeZone),
    // the lower half: the confirmation number as a QR code with the number written under it, for the front desk;
    // with no confirmation number, the hotel's StayOdds page
    barcodes: [
      stay.bookingRef
        ? { format: 'PKBarcodeFormatQR', message: stay.bookingRef, messageEncoding: 'iso-8859-1', altText: `Confirmation ${stay.bookingRef}` }
        : { format: 'PKBarcodeFormatQR', message: pageUrl, messageEncoding: 'iso-8859-1', altText: 'Hotel page on StayOdds' },
    ],
    eventTicket: {
      headerFields: header,
      primaryFields: [{ key: 'hotel', label: (place || stay.tripName || 'Your stay').toUpperCase(), value: stay.hotelName }],
      secondaryFields: secondary,
      auxiliaryFields: auxiliary,
      backFields: back,
    },
    semantics: {
      eventType: 'PKEventTypeGeneric',
      eventName: stay.hotelName,
      venueName: stay.hotelName,
      eventStartDate: checkInAt,
      eventEndDate: checkOutAt,
      ...(stay.lat != null ? { venueLocation: { latitude: stay.lat, longitude: stay.lng } } : {}),
      ...(stay.hotelPhone ? { venuePhoneNumber: stay.hotelPhone } : {}),
      ...(stay.bookingRef ? { confirmationNumber: stay.bookingRef } : {}),
    },
  };
  if (opts.logoText) pass.logoText = opts.logoText;
  if (stay.lat != null) {
    pass.locations = [{ latitude: stay.lat, longitude: stay.lng, relevantText: `Welcome to ${stay.hotelName}` }];
  }
  if (opts.appStoreId) {
    pass.associatedStoreIdentifiers = [opts.appStoreId];
    if (stay.hotelId) pass.appLaunchURL = `stayodds://hotel/${encodeURIComponent(stay.hotelId)}`;
  }
  return pass;
}


// ---------------- airline status card (made by the traveller, not issued by the airline) ----------------

/** card colour from the tier's name: gold card for Gold, platinum grey, silver, burgundy, and so on */
export function tierLook(tier) {
  const t = String(tier || '').toLowerCase();
  const L = (bg, fg, label, ink, dark) => ({ backgroundColor: bg, foregroundColor: fg, labelColor: label, ink, dark });
  const navyText = L('rgb(214, 218, 223)', 'rgb(24, 28, 34)', 'rgb(70, 78, 90)', [24, 28, 34], true);
  if (/burgundy/.test(t)) return L('rgb(110, 22, 52)', 'rgb(255, 255, 255)', 'rgb(240, 200, 210)', [255, 255, 255], false);
  if (/platinum one|solitaire|hon circle|1k|executive platinum|diamond|ultimate|elite plus|black/.test(t)) return L('rgb(28, 28, 30)', 'rgb(255, 255, 255)', 'rgb(205, 190, 150)', [255, 255, 255], false);
  if (/platinum|hawk|pps/.test(t)) return L('rgb(96, 101, 108)', 'rgb(255, 255, 255)', 'rgb(222, 226, 231)', [255, 255, 255], false);
  if (/gold|sparrow|senator|^elite$/.test(t)) return L('rgb(201, 162, 66)', 'rgb(33, 25, 8)', 'rgb(92, 66, 12)', [33, 25, 8], true);
  if (/silver|jay|frequent traveller|classic plus/.test(t)) return navyText;
  if (/bronze|sunbird/.test(t)) return L('rgb(150, 96, 56)', 'rgb(255, 255, 255)', 'rgb(250, 222, 196)', [255, 255, 255], false);
  if (/\bred\b/.test(t)) return L('rgb(180, 18, 30)', 'rgb(255, 255, 255)', 'rgb(255, 210, 210)', [255, 255, 255], false);
  if (/green/.test(t)) return L('rgb(0, 100, 90)', 'rgb(255, 255, 255)', 'rgb(200, 235, 228)', [255, 255, 255], false);
  return L('rgb(26, 54, 110)', 'rgb(255, 255, 255)', 'rgb(200, 214, 240)', [255, 255, 255], false);
}

const HEX = /^#[0-9a-f]{6}$/i;
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const cssOf = (c) => `rgb(${c.map(Math.round).join(', ')})`;
const mixOf = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const lightOf = (c) => {
  const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrastOf = (a, b) => (Math.max(lightOf(a), lightOf(b)) + 0.05) / (Math.min(lightOf(a), lightOf(b)) + 0.05);

/**
 * The colours of the real card, sent by the app (lib/statusCards.ts, 29 Dec 2026): bg one or two hex colours, ink the
 * writing. The writing is always readable: an ink too close to the card turns near-black or white. Older apps send no
 * colours and get tierLook.
 */
export function cardLook(card) {
  if (!card.bg.length) return tierLook(card.tier);
  const bg = rgbOf(card.bg[0]);
  let ink = card.ink ? rgbOf(card.ink) : [255, 255, 255];
  // 3 to 1: Royal Jordanian's own gold card has cream writing at 3.3 (Oliver's real one, 29 Dec 2026)
  if (contrastOf(ink, bg) < 3) ink = contrastOf([255, 255, 255], bg) >= contrastOf([20, 20, 22], bg) ? [255, 255, 255] : [20, 20, 22];
  // the small labels: the ink, softened towards the card, never below 4 to 1 where the ink allows it
  let label = ink;
  if (card.label && contrastOf(rgbOf(card.label), bg) >= 3) label = rgbOf(card.label);
  else for (const k of [0.3, 0.22, 0.14, 0.07]) if (contrastOf(mixOf(ink, bg, k), bg) >= 4) { label = mixOf(ink, bg, k); break; }
  return { backgroundColor: cssOf(bg), foregroundColor: cssOf(ink), labelColor: cssOf(label), ink, dark: lightOf(ink) < 0.4 };
}

/**
 * { airline (IATA), airlineName, programme, tier, number, name?, alliance?, allianceTier?, logoPng?, hotel?, bg?, ink?, label?, layout? }
 * `hotel`: a hotel programme's status (Marriott Bonvoy, 29 Dec 2026) instead of an airline's.
 */
export function normaliseStatusCard(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Send the card as JSON.' };
  const programme = clean(body.programme, 50);
  const tier = clean(body.tier, 40);
  if (!programme || !tier) return { ok: false, error: 'programme and tier are needed.' };
  const alliance = ['oneworld', 'Star Alliance', 'SkyTeam'].includes(body.alliance) ? body.alliance : '';
  return {
    ok: true,
    card: {
      hotel: body.hotel === true,
      bg: (Array.isArray(body.bg) ? body.bg : []).filter((c) => typeof c === 'string' && HEX.test(c)).slice(0, 2),
      ink: typeof body.ink === 'string' && HEX.test(body.ink) ? body.ink : '',
      label: typeof body.label === 'string' && HEX.test(body.label) ? body.label : '',
      // how the real card is laid out: 'corner' = tier over number top right (Marriott Bonvoy); 'name' = name big, number
      // and tier under it (Royal Jordanian)
      layout: body.layout === 'corner' || body.layout === 'name' ? body.layout : body.hotel === true ? 'corner' : 'name',
      airline: clean(body.airline, 3).toUpperCase().replace(/[^A-Z0-9]/g, ''),
      airlineName: clean(body.airlineName, 50),
      programme,
      tier,
      number: clean(body.number, 30),
      name: clean(body.name, 50),
      alliance,
      allianceTier: alliance ? clean(body.allianceTier, 20) : '',
      logoPng: typeof body.logoPng === 'string' && body.logoPng.length < 400_000 ? body.logoPng.replace(/^data:image\/png;base64,/, '').replace(/\s+/g, '') : '',
    },
  };
}

export function statusCardJson(card, opts) {
  const { ink: _i, dark: _d, ...colours } = opts.look;
  const issuer = card.airlineName || card.programme;
  // laid out as the real card is (Oliver, 29 Dec 2026: "if they don't look at least close, people are not going to use
  // them"). No code to scan, and always "Made in StayOdds", so it can't be taken for the official one.
  const right = 'PKTextAlignmentRight';
  const by = { key: 'by', label: 'MADE IN', value: 'StayOdds' };
  const alliance = card.alliance && card.allianceTier ? { key: 'alliance', label: card.alliance.toUpperCase(), value: card.allianceTier } : null;
  const corner = card.layout === 'corner';
  const fields = corner
    ? {
        headerFields: card.number ? [{ key: 'number', label: card.tier.toUpperCase(), value: card.number, textAlignment: right }] : [],
        primaryFields: [card.number && card.name ? { key: 'name', label: 'Member', value: card.name } : { key: 'tier', label: card.programme, value: card.tier }],
        secondaryFields: alliance ? [alliance, { ...by, textAlignment: right }] : [by],
        auxiliaryFields: [],
      }
    : {
        headerFields: [],
        primaryFields: [card.name ? { key: 'name', label: 'NAME', value: card.name } : { key: 'tier', label: 'TIER', value: card.tier }],
        secondaryFields: [
          ...(card.number ? [{ key: 'number', label: 'MEMBERSHIP NUMBER', value: card.number }] : []),
          ...(card.name ? [{ key: 'tier', label: 'TIER', value: card.tier.toUpperCase(), ...(card.number ? { textAlignment: right } : {}) }] : []),
        ],
        auxiliaryFields: alliance ? [alliance, { ...by, textAlignment: right }] : [by],
      };
  const pass = {
    formatVersion: 1,
    passTypeIdentifier: opts.passTypeIdentifier,
    teamIdentifier: opts.teamIdentifier,
    serialNumber: opts.serialNumber,
    organizationName: 'StayOdds',
    description: `Your ${card.programme} status (made by you in StayOdds)`,
    ...colours,
    [corner ? 'storeCard' : 'generic']: {
      ...fields,
      backFields: [
        { key: 'about', label: 'ABOUT THIS CARD', value: `Your status card, made by you in StayOdds. Not issued by ${issuer}. ${card.hotel ? 'The hotel' : 'Airline staff'} may ask for your official card or app.` },
        { key: 'programmeBack', label: 'PROGRAMME', value: [card.programme, card.tier, card.number ? `Member number ${card.number}` : ''].filter(Boolean).join('\n') },
        ...(card.alliance && card.allianceTier ? [{ key: 'allianceBack', label: 'ALLIANCE', value: `${card.alliance} ${card.allianceTier}` }] : []),
        { key: 'stayodds', label: 'STAYODDS', value: 'https://stayodds.com/' },
      ],
    },
  };
  if (opts.logoText) pass.logoText = opts.logoText;
  return pass;
}

// ---------------- flight Passport: all your flights, or one year's (25 Dec 2026) ----------------

const PASSPORT_LOOK = { backgroundColor: 'rgb(16, 26, 56)', foregroundColor: 'rgb(255, 255, 255)', labelColor: 'rgb(238, 200, 126)' };

/**
 * { id (made on the phone, so a card added again takes the old one's place), period ("ALL TIME" or "2026"), title,
 *   stats: [{ label, value }] (up to 6, written in the app's language), countries: ["GB"], countryNames?, about? }
 */
export function normalisePassport(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Send the card as JSON.' };
  const id = String(body.id || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  const stats = (Array.isArray(body.stats) ? body.stats : []).slice(0, 6).map((x) => ({ label: clean(x?.label, 24), value: clean(x?.value, 24) })).filter((x) => x.label && x.value);
  if (id.length < 8 || stats.length < 2) return { ok: false, error: 'id and stats are needed.' };
  return {
    ok: true,
    passport: {
      id,
      period: clean(body.period, 20) || 'ALL TIME',
      title: clean(body.title, 40) || 'Flight Passport',
      stats,
      countries: cleanCountries(body.countries),
      countriesLabel: clean(body.countriesLabel, 40) || 'Countries',
      countryNames: clean(body.countryNames, 4000),
      about: clean(body.about, 300) || 'Your flights, counted by StayOdds. Not a travel document.',
    },
  };
}

export function passportJson(p, opts) {
  const f = (x, i, right) => ({ key: `s${i}`, label: x.label.toUpperCase(), value: x.value, ...(right ? { textAlignment: 'PKTextAlignmentRight' } : {}) });
  const row = (a, from) => a.map((x, i) => f(x, from + i, a.length > 1 && i === a.length - 1));
  return {
    formatVersion: 1,
    passTypeIdentifier: opts.passTypeIdentifier,
    teamIdentifier: opts.teamIdentifier,
    serialNumber: opts.serialNumber,
    organizationName: 'StayOdds',
    description: `${p.title}, ${p.period}`,
    logoText: p.title,
    ...PASSPORT_LOOK,
    associatedStoreIdentifiers: [opts.appStoreId],
    appLaunchURL: 'stayodds://flights?tab=passport',
    storeCard: {
      headerFields: [{ key: 'period', label: 'STAYODDS', value: p.period, textAlignment: 'PKTextAlignmentRight' }],
      primaryFields: [],
      secondaryFields: row(p.stats.slice(0, 3), 0),
      auxiliaryFields: row(p.stats.slice(3, 6), 3),
      backFields: [
        ...(p.countryNames ? [{ key: 'countries', label: p.countriesLabel, value: p.countryNames }] : []),
        { key: 'about', label: 'StayOdds', value: p.about },
      ],
    },
  };
}

// ---------------- flight details (not a boarding pass) ----------------

/**
 * { flightNumber 'BA 15', airline (IATA), airlineName, date 'YYYY-MM-DD', departTime 'HH:mm', arriveTime, arriveDate,
 *   from 'LHR', to 'SIN', fromName, toName, fromZone, toZone (IANA), fromLat, fromLng, terminal, gate, seat, aircraft,
 *   duration, bookingRef, programme, tier, number (the traveller's own status with that airline), logoPng }
 */
export function normaliseFlight(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Send the flight as JSON.' };
  const flightNumber = clean(body.flightNumber, 12).toUpperCase();
  const date = clean(body.date, 10);
  const from = clean(body.from, 3).toUpperCase();
  const to = clean(body.to, 3).toUpperCase();
  if (!flightNumber || !isDate(date) || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) return { ok: false, error: 'flightNumber, date, from and to are needed.' };
  const lat = Number(body.fromLat);
  const lng = Number(body.fromLng);
  const hasGeo = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  const arriveDate = clean(body.arriveDate, 10);
  return {
    ok: true,
    flight: {
      flightNumber,
      airline: clean(body.airline, 3).toUpperCase().replace(/[^A-Z0-9]/g, ''),
      airlineName: clean(body.airlineName, 50),
      date,
      departTime: isClock(body.departTime) ? body.departTime : '',
      arriveTime: isClock(body.arriveTime) ? body.arriveTime : '',
      arriveDate: isDate(arriveDate) ? arriveDate : date,
      from,
      to,
      fromName: clean(body.fromName, 60),
      toName: clean(body.toName, 60),
      fromZone: validZone(body.fromZone) ? body.fromZone : 'UTC',
      toZone: validZone(body.toZone) ? body.toZone : 'UTC',
      fromLat: hasGeo ? lat : null,
      fromLng: hasGeo ? lng : null,
      terminal: clean(body.terminal, 8),
      gate: clean(body.gate, 8),
      seat: clean(body.seat, 6),
      aircraft: clean(body.aircraft, 30),
      duration: clean(body.duration, 12),
      bookingRef: clean(body.bookingRef, 12),
      departWas: clean(body.departWas, 5),
      programme: clean(body.programme, 50),
      tier: clean(body.tier, 40),
      number: clean(body.number, 30),
      logoPng: typeof body.logoPng === 'string' && body.logoPng.length < 400_000 ? body.logoPng.replace(/^data:image\/png;base64,/, '').replace(/\s+/g, '') : '',
      // a photo of where you're flying to, for the strip (Oliver 13 Dec: "add some images ... picture of the location")
      photoUrls: (Array.isArray(body.photoUrls) ? body.photoUrls.slice(0, 3).map((u) => clean(u, 600)) : []).filter((u, i, a) => u && /^https:\/\/[^\s]+$/i.test(u) && a.indexOf(u) === i),
      photoCredit: clean(body.photoCredit, 160),
    },
  };
}

/**
 * The links under a flight card (Oliver 19 Dec, after LOT's iPhone pass: Share Flight Tracker, Go to airport in Maps,
 * Explore London): directions to the departure airport, a look at where you land, and the flight in StayOdds, which
 * tracks it live (Oliver 19 Dec: no outside trackers, send people to the app). Shared by the Apple and Google cards.
 */
export function flightLinks(f) {
  const airport = (name, iata) => (name ? (/airport/i.test(name) ? name : `${name} Airport`) : `${iata} Airport`);
  const fromAirport = airport(f.fromName, f.from);
  const toPlace = f.toName || f.to;
  const geo = f.fromLat != null ? `${f.fromLat},${f.fromLng}` : null;
  return {
    fromAirport,
    toPlace,
    appleDirections: `https://maps.apple.com/?daddr=${encodeURIComponent(geo || fromAirport)}&dirflg=d`,
    googleDirections: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(geo || fromAirport)}`,
    appleExplore: `https://maps.apple.com/?q=${encodeURIComponent(toPlace)}`,
    googleExplore: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(toPlace)}`,
    app: `stayodds://flights?carrier=${encodeURIComponent(f.flightNumber.replace(/\s+/g, ''))}&date=${f.date}`,
  };
}

export function flightPassJson(f, opts) {
  const { ink: _i, wash: _w, ...theme } = THEMES.peach;
  const dep = f.departTime ? hotelTime(f.date, f.departTime, f.fromZone) : hotelTime(f.date, '00:00', f.fromZone);
  const arr = f.arriveTime ? hotelTime(f.arriveDate, f.arriveTime, f.toZone) : null;
  // times alone in the row: two full dates side by side ran into each other ("13 Dec 2026 at 17:5013 Dec 2026 at
  // 20:50", Oliver's iPhone 13 Dec); the day goes above the route instead
  const clock = (key, label, value, align) => ({ key, label, value, dateStyle: 'PKDateStyleNone', timeStyle: 'PKDateStyleShort', ignoresTimeZone: true, ...(align ? { textAlignment: align } : {}) });
  let duration = f.duration;
  if (!duration && arr && f.departTime) {
    const mins = Math.round((Date.parse(arr) - Date.parse(dep)) / 60000);
    if (mins > 20 && mins < 24 * 60) duration = `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
  }
  const nextDay = arr && f.arriveDate !== f.date;
  const row = [];
  if (f.departTime) row.push(clock('departs', `DEPARTS ${f.from}`, dep));
  else row.push({ key: 'departs', label: 'DATE', value: dep, dateStyle: 'PKDateStyleMedium', timeStyle: 'PKDateStyleNone', ignoresTimeZone: true });
  if (duration) row.push({ key: 'duration', label: 'FLIGHT TIME', value: duration, textAlignment: 'PKTextAlignmentCenter' });
  if (arr) row.push(clock('arrives', nextDay ? `LANDS ${f.to} +1` : `LANDS ${f.to}`, arr));
  // the first of gate, seat, terminal fills the row's last place; the rest go on a row of their own (no photo) or
  // the back
  const extras = [];
  if (f.gate) extras.push({ key: 'gate', label: 'GATE', value: f.gate });
  if (f.seat) extras.push({ key: 'seat', label: 'SEAT', value: f.seat });
  if (f.terminal) extras.push({ key: 'terminal', label: 'TERMINAL', value: f.terminal });
  if (f.tier) extras.push({ key: 'status', label: (f.programme || 'STATUS').toUpperCase().slice(0, 18), value: f.tier });
  // a second row under the photo, so the front isn't half empty (Oliver 13 Dec): the new time if late, the booking
  // reference, the aircraft
  const more = [];
  if (f.departWas) more.push({ key: 'was', label: 'WAS', value: f.departWas });
  if (f.bookingRef) more.push({ key: 'ref', label: 'BOOKING', value: f.bookingRef });
  if (f.aircraft) more.push({ key: 'aircraft', label: 'AIRCRAFT', value: f.aircraft });
  let secondary;
  let auxiliary;
  if (opts.hasStrip) {
    // times under the photo, then gate, seat, terminal, booking and aircraft on a second row
    secondary = row.slice(0, 4);
    auxiliary = [...extras, ...more].slice(0, 4);
  } else {
    secondary = row;
    auxiliary = [...extras, ...more].slice(0, 4);
  }
  for (const r of [secondary, auxiliary]) if (r.length > 1) r[r.length - 1].textAlignment = 'PKTextAlignmentRight';
  const onFront = new Set([...secondary, ...auxiliary].map((x) => x.key));
  const [yy, mm, dd] = f.date.split('-').map(Number);
  const dayLabel = new Date(Date.UTC(yy, mm - 1, dd)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '').toUpperCase();
  const links = flightLinks(f);
  const link = (key, label, url, text) => ({ key, label, value: url, attributedValue: `<a href="${url}">${text}</a>` });
  const back = [
    { key: 'notBoarding', label: 'NOT A BOARDING PASS', value: `Your flight details from StayOdds. To board, use the boarding pass from ${f.airlineName || 'your airline'}.` },
    link('toAirport', 'GO TO THE AIRPORT', links.appleDirections, `Directions to ${links.fromAirport}`),
    { key: 'route', label: 'ROUTE', value: [`${f.fromName || f.from} (${f.from})`, `${f.toName || f.to} (${f.to})`].join('\nto ') },
  ];
  if (f.bookingRef && !onFront.has('ref')) back.push({ key: 'refBack', label: 'BOOKING REFERENCE', value: f.bookingRef });
  for (const x of extras) if (!onFront.has(x.key)) back.push({ ...x, key: `${x.key}Back` });
  if (f.aircraft && !onFront.has('aircraft')) back.push({ key: 'aircraftBack', label: 'AIRCRAFT', value: f.aircraft });
  if (duration) back.push({ key: 'durationBack', label: 'FLIGHT TIME', value: duration });
  back.push(link('arrival', 'WHERE YOU LAND', links.appleExplore, `Explore ${links.toPlace} in Maps`));
  if (f.programme && (f.tier || f.number)) {
    back.push({ key: 'loyalty', label: f.programme.toUpperCase(), value: [f.tier, f.number ? `Member number ${f.number}` : '', 'Added by you in StayOdds, for your own reference.'].filter(Boolean).join('\n') });
  }
  back.push({ key: 'times', label: 'TIMES', value: 'Local time at each airport. Check your airline for changes on the day.' });
  if (opts.hasStrip && f.photoCredit) back.push({ key: 'photo', label: 'PHOTO', value: f.photoCredit });
  const pass = {
    formatVersion: 1,
    passTypeIdentifier: opts.passTypeIdentifier,
    teamIdentifier: opts.teamIdentifier,
    serialNumber: opts.serialNumber,
    organizationName: 'StayOdds',
    description: `Flight ${f.flightNumber} ${f.from} to ${f.to} (details, not a boarding pass)`,
    ...theme,
    relevantDate: dep,
    relevantDates: [{ startDate: hotelTime(f.date, '00:00', f.fromZone), endDate: arr || hotelTime(f.date, '23:59', f.fromZone) }],
    expirationDate: hotelTime(f.arriveDate, '23:59', f.toZone),
    eventTicket: {
      headerFields: [{ key: 'flight', label: 'FLIGHT', value: f.flightNumber, textAlignment: 'PKTextAlignmentRight' }],
      // with the photo: the day over the route ("SUN 13 DEC"), the airports' names are on the back
      primaryFields: [{ key: 'route', label: opts.hasStrip ? dayLabel : [f.fromName, f.toName].filter(Boolean).length === 2 ? `${dayLabel} · ${f.fromName} to ${f.toName}`.toUpperCase().slice(0, 48) : dayLabel, value: `${f.from} → ${f.to}` }],
      secondaryFields: secondary,
      auxiliaryFields: auxiliary.slice(0, 4),
      backFields: back,
    },
    semantics: {
      eventType: 'PKEventTypeGeneric',
      eventName: `${f.flightNumber} ${f.from} to ${f.to}`,
      eventStartDate: dep,
      ...(arr ? { eventEndDate: arr } : {}),
    },
  };
  if (opts.logoText) pass.logoText = opts.logoText;
  if (f.fromLat != null) pass.locations = [{ latitude: f.fromLat, longitude: f.fromLng, relevantText: `${f.flightNumber} to ${f.toName || f.to}` }];
  if (opts.appStoreId) {
    pass.associatedStoreIdentifiers = [opts.appStoreId];
    // the app's button on the pass opens this flight in StayOdds, where it's tracked live
    pass.appLaunchURL = links.app;
  }
  return pass;
}

// ---------------- signing ----------------

/**
 * Reads the .p12 (base64) once: the Pass Type ID certificate, its private key and Apple's WWDR intermediate.
 * Throws a plain message (never the secret) when something is missing.
 */
export function createSigner(forge, p12Base64, password) {
  if (!p12Base64) throw new Error('WALLET_PASS_P12 is not set');
  const der = forge.util.decode64(String(p12Base64).replace(/\s+/g, ''));
  let p12;
  try {
    p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(der), password || '');
  } catch (e) {
    throw new Error(`could not open the .p12 (wrong password or unsupported format): ${String(e && e.message).slice(0, 120)}`);
  }
  const oids = forge.pki.oids;
  const keys = [
    ...(p12.getBags({ bagType: oids.pkcs8ShroudedKeyBag })[oids.pkcs8ShroudedKeyBag] || []),
    ...(p12.getBags({ bagType: oids.keyBag })[oids.keyBag] || []),
  ].map((b) => b.key).filter(Boolean);
  const certs = (p12.getBags({ bagType: oids.certBag })[oids.certBag] || []).map((b) => b.cert).filter(Boolean);
  if (!keys.length) throw new Error('no private key in the .p12');
  let key = null;
  let cert = null;
  for (const k of keys)
    for (const c of certs)
      if (c.publicKey && c.publicKey.n && k.n && c.publicKey.n.equals(k.n)) {
        key = k;
        cert = c;
      }
  if (!cert) throw new Error('no certificate in the .p12 matches its private key');
  const wwdr =
    certs.find((c) => c !== cert && c.subject.hash === cert.issuer.hash) ||
    certs.find((c) => c !== cert && /Worldwide Developer Relations/i.test((c.subject.getField('CN') || {}).value || ''));
  if (!wwdr) throw new Error("Apple's WWDR intermediate certificate is not in the .p12");
  const uid = cert.subject.getField({ type: '0.9.2342.19200300.100.1.1' });
  const ou = cert.subject.getField('OU');
  return {
    passTypeIdentifier: uid ? uid.value : null,
    teamIdentifier: ou ? ou.value : null,
    notAfter: cert.validity.notAfter,
    wwdrName: (wwdr.subject.getField('CN') || {}).value || '',
    /** detached PKCS#7 (DER) over manifest.json, SHA-256, with both certificates */
    sign(manifest) {
      const p7 = forge.pkcs7.createSignedData();
      p7.content = forge.util.createBuffer(u8ToBinary(manifest), 'raw');
      p7.addCertificate(cert);
      p7.addCertificate(wwdr);
      p7.addSigner({
        key,
        certificate: cert,
        digestAlgorithm: oids.sha256,
        authenticatedAttributes: [
          { type: oids.contentType, value: oids.data },
          { type: oids.messageDigest },
          { type: oids.signingTime, value: new Date() },
        ],
      });
      p7.sign({ detached: true });
      return binaryToU8(forge.asn1.toDer(p7.toAsn1()).getBytes());
    },
  };
}

// ---------------- the whole pass ----------------

async function sha1Hex(u8) {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-1', u8));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * deps: { forge, fflate, jpeg }
 * Returns { build(stay, { signer, photoBytes, logoBytes }) -> { pkpass: Uint8Array, files, pass } }
 */
export function createPassKit(deps) {
  const img = createImaging(deps);
  const { fflate } = deps;

  function stripFiles(photoBytes, wash) {
    if (!photoBytes) return null;
    const photo = img.decodeImage(photoBytes);
    if (!photo || photo.width < 200 || photo.height < 60) return null;
    const out = {};
    for (const [s, name] of [[1, 'strip.png'], [2, 'strip@2x.png'], [3, 'strip@3x.png']]) {
      out[name] = img.encodePNG(img.stripImage(photo, STRIP.w * s, STRIP.h * s, 0.45, wash));
    }
    return out;
  }

  function logoFiles(logoBytes, ink, maxW = LOGO.w) {
    if (!logoBytes) return null;
    const logo = img.decodeImage(logoBytes);
    if (!logo) return null;
    const mask = img.logoMask(logo);
    if (!mask || mask.width < 8 || mask.height < 4) return null;
    const out = {};
    for (const [s, name] of [[1, 'logo.png'], [2, 'logo@2x.png'], [3, 'logo@3x.png']]) {
      // wide wordmarks use the width, tall marks are kept to the logo height
      out[name] = img.encodePNG(img.fitLogo(mask, maxW * s, LOGO.h * s, ink));
    }
    return out;
  }

  async function build(stay, { signer, photoBytes, logoBytes, passTypeIdentifier, teamIdentifier, appStoreId }) {
    const theme = stay.theme || 'peach';
    const look = THEMES[theme];
    const strip = stripFiles(photoBytes, look.wash);
    // the hotel's logo in the pass's ink: near-black on peach, white on the dark and coral looks
    // two header fields (score + status) need room: a wide wordmark like EDITION is kept narrower
    const hotelLogo = logoFiles(logoBytes, look.ink, stay.stayOdds != null && stay.programme && stay.loyaltyTierShort ? 105 : LOGO.w);
    const files = {};
    files['icon.png'] = b64ToU8(ASSETS['icon.png']);
    files['icon@2x.png'] = b64ToU8(ASSETS['icon@2x.png']);
    files['icon@3x.png'] = b64ToU8(ASSETS['icon@3x.png']);
    let logoText = null;
    if (hotelLogo) Object.assign(files, hotelLogo);
    else {
      // the StayOdds mark in its own colours (navy key, coral circle) on peach; white-keyed on dark; all white on coral
      const m = theme === 'coral' ? 'markWhite' : theme === 'peach' ? 'markLight' : 'mark';
      files['logo.png'] = b64ToU8(ASSETS[`${m}.png`]);
      files['logo@2x.png'] = b64ToU8(ASSETS[`${m}@2x.png`]);
      files['logo@3x.png'] = b64ToU8(ASSETS[`${m}@3x.png`]);
      logoText = 'StayOdds';
    }
    if (strip) Object.assign(files, strip);
    const serialSource = [stay.hotelId || stay.hotelName, stay.checkIn, stay.checkOut, stay.tripName].join('|');
    const serialNumber = `stay-${(await sha1Hex(new TextEncoder().encode(serialSource))).slice(0, 24)}`;
    const pass = passJson(stay, {
      theme,
      hasStrip: Boolean(strip),
      logoText,
      serialNumber,
      passTypeIdentifier: passTypeIdentifier || DEFAULTS.passTypeIdentifier,
      teamIdentifier: teamIdentifier || DEFAULTS.teamIdentifier,
      appStoreId: appStoreId === undefined ? DEFAULTS.appStoreId : appStoreId,
    });
    const pkpass = await pack(files, pass, signer);
    return { pkpass, files, pass, serialNumber, hasStrip: Boolean(strip), hasHotelLogo: Boolean(hotelLogo) };
  }

  /** pass.json + manifest + signature, zipped */
  async function pack(files, pass, signer) {
    files['pass.json'] = new TextEncoder().encode(JSON.stringify(pass, null, 2));
    const manifest = {};
    for (const [name, bytes] of Object.entries(files)) manifest[name] = await sha1Hex(bytes);
    files['manifest.json'] = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
    files['signature'] = signer.sign(files['manifest.json']);
    const zipInput = {};
    for (const [name, bytes] of Object.entries(files)) zipInput[name] = [bytes, { level: name.endsWith('.png') ? 0 : 6 }];
    return fflate.zipSync(zipInput);
  }

  /** icon + logo (the given logo in `ink`, else the StayOdds mark with "StayOdds" next to it) */
  function baseFiles(logoBytes, ink, markName) {
    const files = {
      'icon.png': b64ToU8(ASSETS['icon.png']),
      'icon@2x.png': b64ToU8(ASSETS['icon@2x.png']),
      'icon@3x.png': b64ToU8(ASSETS['icon@3x.png']),
    };
    const logo = logoFiles(logoBytes, ink);
    if (logo) Object.assign(files, logo);
    else for (const sfx of ['', '@2x', '@3x']) files[`logo${sfx}.png`] = b64ToU8(ASSETS[`${markName}${sfx}.png`]);
    return { files, hasLogo: Boolean(logo) };
  }

  /** the band behind the tier's name: the card's own colours with a soft shine across, melting into the card top and bottom */
  function sheen(a, b, lightCard) {
    const out = {};
    const shine = lightCard ? 0.34 : 0.12;
    for (const [k, name] of [[1, 'strip.png'], [2, 'strip@2x.png'], [3, 'strip@3x.png']]) {
      const w = 375 * k;
      const h = 144 * k;
      const data = new Uint8Array(w * h * 3);
      for (let y = 0; y < h; y++) {
        const edge = Math.sin((Math.PI * (y + 0.5)) / h) ** 0.7;
        for (let x = 0; x < w; x++) {
          const t = Math.min(1, Math.max(0, (x / w) * 0.75 + (y / h) * 0.25));
          const band = Math.exp(-(((x / w + (y / h) * 0.35 - 0.86) / 0.17) ** 2));
          const c = mixOf(mixOf(a, b, t), [255, 255, 255], band * shine);
          const d = (y * w + x) * 3;
          for (let i = 0; i < 3; i++) data[d + i] = Math.round(a[i] + (c[i] - a[i]) * edge);
        }
      }
      out[name] = img.encodePNG({ width: w, height: h, data, channels: 3 });
    }
    return out;
  }

  /** The traveller's own status card, airline or hotel (storeCard): see statusCardJson. */
  async function buildStatusCard(card, { signer, logoBytes, passTypeIdentifier, teamIdentifier }) {
    const look = cardLook(card);
    const { files, hasLogo } = baseFiles(logoBytes, look.ink, look.dark ? 'markLight' : 'markWhite');
    // one flat colour, as Wallet's real cards are; the band only where the real card itself runs from one colour to another
    if (card.bg[1] && card.layout === 'corner') Object.assign(files, sheen(rgbOf(card.bg[0]), rgbOf(card.bg[1]), look.dark));
    const serialNumber = `status-${(await sha1Hex(new TextEncoder().encode([card.airline, card.programme, card.number].join('|')))).slice(0, 24)}`;
    const pass = statusCardJson(card, {
      look,
      logoText: hasLogo ? null : card.airlineName || card.programme,
      serialNumber,
      passTypeIdentifier: passTypeIdentifier || DEFAULTS.passTypeIdentifier,
      teamIdentifier: teamIdentifier || DEFAULTS.teamIdentifier,
    });
    return { pkpass: await pack(files, pass, signer), pass, serialNumber, hasLogo };
  }

  /** A flight's details (eventTicket on peach, never a boarding pass): see flightPassJson. */
  async function buildFlight(flight, { signer, logoBytes, photoBytes, passTypeIdentifier, teamIdentifier, appStoreId }) {
    const look = THEMES.peach;
    const { files, hasLogo } = baseFiles(logoBytes, look.ink, 'markLight');
    const strip = stripFiles(photoBytes, look.wash);
    if (strip) Object.assign(files, strip);
    const serialNumber = `flight-${(await sha1Hex(new TextEncoder().encode([flight.flightNumber, flight.date, flight.from, flight.to].join('|')))).slice(0, 24)}`;
    const pass = flightPassJson(flight, {
      hasStrip: Boolean(strip),
      logoText: hasLogo ? null : flight.airlineName || flight.flightNumber,
      serialNumber,
      passTypeIdentifier: passTypeIdentifier || DEFAULTS.passTypeIdentifier,
      teamIdentifier: teamIdentifier || DEFAULTS.teamIdentifier,
      appStoreId: appStoreId === undefined ? DEFAULTS.appStoreId : appStoreId,
    });
    return { pkpass: await pack(files, pass, signer), files, pass, serialNumber, hasLogo, hasStrip: Boolean(strip) };
  }

  /** The flight Passport (storeCard): the world with your countries lit up, and your totals. */
  async function buildPassport(p, { signer, passTypeIdentifier, teamIdentifier, appStoreId }) {
    const { files } = baseFiles(null, [255, 255, 255], 'markWhite');
    for (const [k, name] of [[1, 'strip.png'], [2, 'strip@2x.png'], [3, 'strip@3x.png']]) files[name] = img.encodePNG(worldMap(p.countries, 375 * k, 144 * k));
    const serialNumber = `passport-${(await sha1Hex(new TextEncoder().encode(`${p.id}|${p.period}`))).slice(0, 24)}`;
    const pass = passportJson(p, {
      serialNumber,
      passTypeIdentifier: passTypeIdentifier || DEFAULTS.passTypeIdentifier,
      teamIdentifier: teamIdentifier || DEFAULTS.teamIdentifier,
      appStoreId: appStoreId || DEFAULTS.appStoreId,
    });
    return { pkpass: await pack(files, pass, signer), files, pass, serialNumber };
  }

  return { build, buildStatusCard, buildFlight, buildPassport, imaging: img };
}
