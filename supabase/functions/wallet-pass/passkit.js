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
      photoUrl: https(photoUrl) ? photoUrl : '',
      photoUrls,
      logoPath: /^\/assets\/(brand-logos|hotel-logos|hotel-logos-hd)\/[a-z0-9-]+\.png$/.test(logoPath) ? logoPath : '',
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
  const header = stay.stayOdds != null ? [{ key: 'odds', label: 'STAYODDS', value: `${stay.stayOdds}%`, textAlignment: 'PKTextAlignmentRight' }] : [];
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
  back.push(
    { key: 'checkInBack', label: 'CHECK-IN', value: checkInAt, dateStyle: 'PKDateStyleFull', timeStyle: 'PKDateStyleShort', ignoresTimeZone: true },
    { key: 'checkOutBack', label: 'CHECK-OUT', value: checkOutAt, dateStyle: 'PKDateStyleFull', timeStyle: 'PKDateStyleShort', ignoresTimeZone: true },
    { key: 'times', label: 'TIMES', value: `Usual check-in from ${stay.checkInTime} and check-out by ${stay.checkOutTime}, hotel time. Your booking has the exact times.` },
  );
  if (stay.hotelPhone) back.push({ key: 'phone', label: 'HOTEL PHONE', value: stay.hotelPhone });
  back.push({ key: 'address', label: 'ADDRESS', value: [stay.hotelName, stay.hotelAddress || place].filter(Boolean).join('\n') });
  if (stay.localAddress && stay.localAddress !== stay.hotelAddress) back.push({ key: 'localAddress', label: 'ADDRESS FOR THE TAXI', value: stay.localAddress });
  back.push({ key: 'directions', label: 'DIRECTIONS', value: mapsUrl });
  if (stay.tripName) back.push({ key: 'tripBack', label: 'TRIP', value: stay.tripName });
  if (stay.stayOdds != null) {
    back.push({ key: 'oddsBack', label: 'STAYODDS', value: `${stay.stayOdds}% odds of a great stay, from guest ratings and critics.\n${pageUrl}` });
  } else {
    back.push({ key: 'page', label: 'STAYODDS', value: pageUrl });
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
        : { format: 'PKBarcodeFormatQR', message: pageUrl, messageEncoding: 'iso-8859-1', altText: 'stayodds.com' },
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

  function logoFiles(logoBytes, ink) {
    if (!logoBytes) return null;
    const logo = img.decodeImage(logoBytes);
    if (!logo) return null;
    const mask = img.logoMask(logo);
    if (!mask || mask.width < 8 || mask.height < 4) return null;
    const out = {};
    for (const [s, name] of [[1, 'logo.png'], [2, 'logo@2x.png'], [3, 'logo@3x.png']]) {
      // wide wordmarks use the width, tall marks are kept to the logo height
      out[name] = img.encodePNG(img.fitLogo(mask, LOGO.w * s, LOGO.h * s, ink));
    }
    return out;
  }

  async function build(stay, { signer, photoBytes, logoBytes, passTypeIdentifier, teamIdentifier, appStoreId }) {
    const theme = stay.theme || 'peach';
    const look = THEMES[theme];
    const strip = stripFiles(photoBytes, look.wash);
    // the hotel's logo in the pass's ink: near-black on peach, white on the dark and coral looks
    const hotelLogo = logoFiles(logoBytes, look.ink);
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
    files['pass.json'] = new TextEncoder().encode(JSON.stringify(pass, null, 2));
    const manifest = {};
    for (const [name, bytes] of Object.entries(files)) manifest[name] = await sha1Hex(bytes);
    files['manifest.json'] = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
    files['signature'] = signer.sign(files['manifest.json']);
    const zipInput = {};
    for (const [name, bytes] of Object.entries(files)) zipInput[name] = [bytes, { level: name.endsWith('.png') ? 0 : 6 }];
    const pkpass = fflate.zipSync(zipInput);
    return { pkpass, files, pass, serialNumber, hasStrip: Boolean(strip), hasHotelLogo: Boolean(hotelLogo) };
  }

  return { build, imaging: img };
}
