// Self-test for the wallet-pass function, with a throwaway self-signed certificate (never the real one).
// Builds sample passes and checks pass.json, the pictures, manifest.json and the signature.
//
//   npm i --prefix /some/dir node-forge@1.4.4 fflate@0.8.4 jpeg-js@0.4.4
//   WALLET_DEPS=/some/dir/node_modules node supabase/functions/wallet-pass/selftest.mjs [outDir] [photo.jpg]
//
// With openssl on the PATH it also verifies the signature (openssl cms -verify) and opens an AES-256 .p12 made by
// openssl, like the ones Keychain Access exports today.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPassKit, createSigner, normaliseFlight, normaliseInput, normalisePassport, normaliseStatusCard } from './passkit.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const deps = process.env.WALLET_DEPS || join(root, 'node_modules');
const require = createRequire(join(deps, 'x.js'));
const forge = require('node-forge');
const fflate = require('fflate');
const jpeg = require('jpeg-js');

const out = process.argv[2] || join(tmpdir(), 'wallet-pass-selftest');
mkdirSync(out, { recursive: true });
let failures = 0;
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures++;
};

// ---------- throwaway certificates: a fake "WWDR" CA and a Pass Type ID leaf ----------
const pki = forge.pki;
function makeCert({ subject, issuer, signKey, publicKey, serial, ca }) {
  const c = pki.createCertificate();
  c.publicKey = publicKey;
  c.serialNumber = serial;
  c.validity.notBefore = new Date(Date.now() - 86400000);
  c.validity.notAfter = new Date(Date.now() + 30 * 86400000);
  c.setSubject(subject);
  c.setIssuer(issuer);
  c.setExtensions(ca ? [{ name: 'basicConstraints', cA: true }, { name: 'keyUsage', keyCertSign: true, cRLSign: true }] : [{ name: 'basicConstraints', cA: false }, { name: 'keyUsage', digitalSignature: true }]);
  c.sign(signKey, forge.md.sha256.create());
  return c;
}
console.log('making throwaway keys…');
const caKeys = pki.rsa.generateKeyPair(2048);
const leafKeys = pki.rsa.generateKeyPair(2048);
const caName = [{ name: 'commonName', value: 'Test Worldwide Developer Relations Certification Authority' }, { name: 'organizationName', value: 'Throwaway Test CA' }];
const ca = makeCert({ subject: caName, issuer: caName, signKey: caKeys.privateKey, publicKey: caKeys.publicKey, serial: '01', ca: true });
const leafName = [
  { type: '0.9.2342.19200300.100.1.1', value: 'pass.com.stayodds.app.stay' },
  { name: 'commonName', value: 'Pass Type ID: pass.com.stayodds.app.stay' },
  { name: 'organizationalUnitName', value: '28FL3NRRMJ' },
  { name: 'organizationName', value: 'Throwaway Test' },
];
const leaf = makeCert({ subject: leafName, issuer: caName, signKey: caKeys.privateKey, publicKey: leafKeys.publicKey, serial: '02', ca: false });
const password = 'throwaway-test';
const p12Der = forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(leafKeys.privateKey, [leaf, ca], password, { algorithm: '3des' })).getBytes();
const p12B64 = forge.util.encode64(p12Der);
writeFileSync(join(out, 'test-ca.pem'), pki.certificateToPem(ca));

const signer = createSigner(forge, p12B64, password);
check(signer.passTypeIdentifier === 'pass.com.stayodds.app.stay', `pass type id read from the certificate (${signer.passTypeIdentifier})`);
check(signer.teamIdentifier === '28FL3NRRMJ', `team id read from the certificate (${signer.teamIdentifier})`);
let threw = '';
try {
  createSigner(forge, p12B64, 'wrong');
} catch (e) {
  threw = e.message;
}
check(/could not open/.test(threw), 'wrong password gives a plain error');

const hasOpenssl = (() => {
  try {
    execFileSync('openssl', ['version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();
if (hasOpenssl) {
  // a modern .p12 (AES-256-CBC, PBKDF2, SHA-256 MAC), as openssl 3 and current Keychain Access write
  writeFileSync(join(out, 'leaf.pem'), pki.certificateToPem(leaf));
  writeFileSync(join(out, 'leaf.key'), pki.privateKeyToPem(leafKeys.privateKey));
  execFileSync('openssl', ['pkcs12', '-export', '-inkey', join(out, 'leaf.key'), '-in', join(out, 'leaf.pem'), '-certfile', join(out, 'test-ca.pem'), '-out', join(out, 'modern.p12'), '-passout', `pass:${password}`, '-keypbe', 'AES-256-CBC', '-certpbe', 'AES-256-CBC', '-macalg', 'sha256'], { stdio: 'ignore' });
  let ok = false;
  try {
    const s2 = createSigner(forge, readFileSync(join(out, 'modern.p12')).toString('base64'), password);
    ok = s2.passTypeIdentifier === 'pass.com.stayodds.app.stay';
  } catch (e) {
    console.log('   ', e.message);
  }
  check(ok, 'opens an AES-256 / SHA-256 .p12 made by openssl');
}

// ---------- sample pictures ----------
let photoBytes;
if (process.argv[3] && existsSync(process.argv[3])) photoBytes = readFileSync(process.argv[3]);
else {
  const w = 1600, h = 1067;
  const data = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      data[o] = 40 + (180 * x) / w;
      data[o + 1] = 90 + (120 * y) / h;
      data[o + 2] = 160;
      data[o + 3] = 255;
    }
  photoBytes = jpeg.encode({ data, width: w, height: h }, 85).data;
}
const logoPath = join(root, process.env.WALLET_LOGO || 'assets/brand-logos/aman.png');
const logoBytes = existsSync(logoPath) ? readFileSync(logoPath) : null;

const kit = createPassKit({ forge, fflate, jpeg });

const base = {
  hotelId: 'amandari',
  hotelName: 'Amandari',
  location: 'Ubud',
  country: 'Indonesia',
  lat: -8.4983,
  lng: 115.2459,
  timeZone: 'Asia/Makassar',
  checkIn: '2027-03-10',
  checkOut: '2027-03-13',
  stayOdds: 92,
  tripName: 'Bali 2027',
  bookingRef: 'AMN-48213',
  roomType: 'Valley Suite',
  guests: '2 adults',
  price: 'USD 3,150.00',
  bookedVia: 'Virtuoso',
  hotelPhone: '+62 361 975333',
  hotelAddress: 'Jalan Raya Kedewatan, Ubud, Bali 80571',
};

const bad = normaliseInput({ ...base, checkOut: '2027-03-09' });
check(!bad.ok, 'refuses check-out before check-in');
check(!normaliseInput({ ...base, hotelName: '' }).ok, 'refuses a missing hotel name');
check(normaliseInput({ ...base, photoUrl: 'http://x/y.jpg' }).stay.photoUrl === '', 'drops a non-https photo link');
check(normaliseInput({ ...base, logoPath: '/../../etc/passwd' }).stay.logoPath === '', 'drops a logo path outside stayodds.com logos');
check(normaliseInput({ ...base, hotelPhone: 'call us' }).stay.hotelPhone === '', 'drops a phone that is not a number');
check(normaliseInput({ ...base, photoUrl: 'https://a/1.jpg', photoUrls: ['https://a/1.jpg', 'http://b/2.jpg', 'https://c/3.webp'] }).stay.photoUrls.join() === 'https://a/1.jpg,https://c/3.webp', 'photo list: https only, no repeats');

const REQUIRED = ['formatVersion', 'passTypeIdentifier', 'teamIdentifier', 'serialNumber', 'organizationName', 'description'];
const W3C = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/;

async function run(name, input, pics) {
  const n = normaliseInput(input);
  check(n.ok, `${name}: input accepted`);
  const t0 = Date.now();
  const res = await kit.build(n.stay, { signer, ...pics });
  console.log(`     built in ${Date.now() - t0} ms, ${res.pkpass.length} bytes, strip=${res.hasStrip} hotelLogo=${res.hasHotelLogo}`);
  const file = join(out, `${name}.pkpass`);
  writeFileSync(file, res.pkpass);
  const dir = join(out, name);
  mkdirSync(dir, { recursive: true });
  const unz = fflate.unzipSync(res.pkpass);
  for (const [k, v] of Object.entries(unz)) writeFileSync(join(dir, k), v);
  const pass = JSON.parse(Buffer.from(unz['pass.json']).toString('utf8'));
  check(REQUIRED.every((k) => pass[k] !== undefined && pass[k] !== ''), `${name}: pass.json has the required keys`);
  check(pass.formatVersion === 1 && pass.teamIdentifier === '28FL3NRRMJ' && pass.passTypeIdentifier === 'pass.com.stayodds.app.stay', `${name}: ids`);
  check(W3C.test(pass.relevantDate) && W3C.test(pass.expirationDate), `${name}: W3C dates (${pass.relevantDate})`);
  check(pass.relevantDate === '2027-03-10T15:00:00+08:00', `${name}: check-in 15:00 hotel time in Bali`);
  const keys = [];
  for (const area of ['headerFields', 'primaryFields', 'secondaryFields', 'auxiliaryFields', 'backFields']) for (const f of pass.eventTicket[area] || []) keys.push(f.key);
  check(new Set(keys).size === keys.length, `${name}: field keys are unique`);
  check(pass.eventTicket.headerFields.length <= 3 && pass.eventTicket.primaryFields.length <= 2, `${name}: field counts within Wallet limits`);
  if (res.hasStrip) check(pass.eventTicket.secondaryFields.length + pass.eventTicket.auxiliaryFields.length <= 4, `${name}: one row of at most four fields under the photo`);
  const backKeys = pass.eventTicket.backFields.map((f) => f.key);
  for (const [k, field] of [['bookingRef', 'ref'], ['roomType', 'roomBack'], ['guests', 'guestsBack'], ['price', 'price'], ['bookedVia', 'via'], ['hotelPhone', 'phone']]) {
    check(Boolean(n.stay[k]) === backKeys.includes(field), `${name}: back ${field} only when ${k} was sent`);
  }
  check(pass.barcodes?.[0]?.format === 'PKBarcodeFormatQR', `${name}: QR code fills the lower half (${pass.barcodes?.[0]?.altText})`);
  const manifest = JSON.parse(Buffer.from(unz['manifest.json']).toString('utf8'));
  const crypto = await import('node:crypto');
  const listed = Object.keys(manifest).sort();
  const present = Object.keys(unz).filter((k) => k !== 'manifest.json' && k !== 'signature').sort();
  check(JSON.stringify(listed) === JSON.stringify(present), `${name}: manifest lists every file`);
  check(present.every((k) => crypto.createHash('sha1').update(unz[k]).digest('hex') === manifest[k]), `${name}: manifest SHA-1s match`);
  check(['icon.png', 'icon@2x.png', 'logo.png', 'logo@2x.png', 'logo@3x.png', 'pass.json'].every((k) => unz[k]), `${name}: icon and logo present`);
  for (const k of present.filter((x) => x.endsWith('.png'))) {
    const img = kit.imaging.decodePNG(unz[k]);
    if (!img) check(false, `${name}: ${k} decodes`);
    else if (k.startsWith('strip')) {
      const s = k.includes('@3x') ? 3 : k.includes('@2x') ? 2 : 1;
      check(img.width === 375 * s && img.height === 98 * s, `${name}: ${k} is ${img.width}x${img.height}`);
    } else if (k.startsWith('logo')) {
      const s = k.includes('@3x') ? 3 : k.includes('@2x') ? 2 : 1;
      check(img.width <= 160 * s && img.height <= 50 * s, `${name}: ${k} fits 160x50 pt (${img.width}x${img.height})`);
    }
  }
  if (hasOpenssl) {
    let ok = false;
    try {
      execFileSync('openssl', ['cms', '-verify', '-binary', '-inform', 'DER', '-in', join(dir, 'signature'), '-content', join(dir, 'manifest.json'), '-CAfile', join(out, 'test-ca.pem'), '-purpose', 'any', '-out', join(dir, 'verified.out')], { stdio: 'pipe' });
      ok = true;
    } catch (e) {
      console.log('   ', String(e.stderr || e.message).slice(0, 300));
    }
    check(ok, `${name}: signature verifies against manifest.json (openssl cms)`);
    let tampered = false;
    try {
      writeFileSync(join(dir, 'manifest.tampered'), Buffer.concat([Buffer.from(unz['manifest.json']), Buffer.from(' ')]));
      execFileSync('openssl', ['cms', '-verify', '-binary', '-inform', 'DER', '-in', join(dir, 'signature'), '-content', join(dir, 'manifest.tampered'), '-CAfile', join(out, 'test-ca.pem'), '-purpose', 'any', '-out', join(dir, 'x.out')], { stdio: 'pipe' });
    } catch {
      tampered = true;
    }
    check(tampered, `${name}: a changed manifest fails verification`);
  }
  return pass;
}

await run('photo-and-hotel-logo', base, { photoBytes, logoBytes });
await run('photo-no-logo', { ...base, bookingRef: '', roomType: '', price: '', bookedVia: '', hotelPhone: '' }, { photoBytes, logoBytes: null });
await run('peach-no-photo', { ...base, stayOdds: null, hotelId: '', guests: '' }, { photoBytes: null, logoBytes: null });
await run('dark-photo', { ...base, theme: 'dark' }, { photoBytes, logoBytes });

// the traveller's status in the hotel's programme, and the points estimate
{
  const pass = await run('status-and-points', { ...base, programme: 'Marriott Bonvoy', programmeShort: 'BONVOY', programmeSite: 'https://www.marriott.com/', loyaltyTier: 'Titanium Elite', loyaltyTierShort: 'Titanium', loyaltyNumber: '123456789', pointsEstimate: 23400, pointsName: 'Bonvoy points' }, { photoBytes, logoBytes });
  check(pass.eventTicket.headerFields[0]?.value === 'Titanium' && pass.eventTicket.headerFields.length === 2 && pass.eventTicket.headerFields[1]?.label === 'ODDS', 'status in the header next to the score');
  const keys = pass.eventTicket.backFields.map((f) => f.key);
  check(['loyalty', 'points', 'pointsPrice'].every((k) => keys.includes(k)), 'status, points estimate and points price note on the back');
}

// airline status card and flight details
async function runOther(name, built) {
  const unz = fflate.unzipSync(built.pkpass);
  const dir = join(out, name);
  mkdirSync(dir, { recursive: true });
  for (const [k, v] of Object.entries(unz)) writeFileSync(join(dir, k), v);
  writeFileSync(join(out, `${name}.pkpass`), built.pkpass);
  const pass = JSON.parse(Buffer.from(unz['pass.json']).toString('utf8'));
  check(REQUIRED.every((k) => pass[k] !== undefined && pass[k] !== ''), `${name}: pass.json has the required keys`);
  check(!pass.boardingPass && !pass.barcodes, `${name}: no boarding pass style and no barcode`);
  if (hasOpenssl) {
    let ok = false;
    try {
      execFileSync('openssl', ['cms', '-verify', '-binary', '-inform', 'DER', '-in', join(dir, 'signature'), '-content', join(dir, 'manifest.json'), '-CAfile', join(out, 'test-ca.pem'), '-purpose', 'any', '-out', join(dir, 'verified.out')], { stdio: 'pipe' });
      ok = true;
    } catch {}
    check(ok, `${name}: signature verifies`);
  }
  return pass;
}
const airlineLogo = existsSync(join(root, 'assets/airline-logos/RJ.png')) ? readFileSync(join(root, 'assets/airline-logos/RJ.png')) : null;
const card = normaliseStatusCard({ airline: 'RJ', airlineName: 'Royal Jordanian', programme: 'Royal Club', tier: 'Gold Sparrow', number: 'RJ1234567', alliance: 'oneworld', allianceTier: 'Sapphire' });
check(card.ok, 'status card input accepted');
const cardPass = await runOther('status-card', await kit.buildStatusCard(card.card, { signer, logoBytes: airlineLogo }));
check(Boolean(cardPass.generic) && /Not issued by Royal Jordanian/.test(JSON.stringify(cardPass.generic.backFields)), 'status card: name big, says it is not issued by the airline');
check(!cardPass.barcodes && !cardPass.barcode && /"MADE IN","value":"StayOdds"/.test(JSON.stringify(cardPass)), 'status card: nothing to scan, and Made in StayOdds on the front');
check(cardPass.backgroundColor === 'rgb(201, 162, 66)', `status card: gold card for a gold tier (${cardPass.backgroundColor})`);
{
  // the colours of the real card, and a hotel programme's card (29 Dec 2026)
  const { googleStatus } = await import('./google.js');
  const brand = (n) => (existsSync(join(root, `assets/brand-logos/${n}.png`)) ? readFileSync(join(root, `assets/brand-logos/${n}.png`)) : null);
  const h = normaliseStatusCard({ hotel: true, airlineName: 'Marriott', programme: 'Marriott Bonvoy', tier: 'Titanium Elite', number: '123456789', name: 'Alex Morgan', bg: ['#4b4f54', '#8c9196'], ink: '#ffffff' });
  const t0 = Date.now();
  const hp = await runOther('status-hotel', await kit.buildStatusCard(h.card, { signer, logoBytes: brand('marriott-bonvoy') }));
  check(Date.now() - t0 < 2500, `hotel card: made in ${Date.now() - t0} ms`);
  check(hp.backgroundColor === 'rgb(75, 79, 84)' && /The hotel may ask/.test(JSON.stringify(hp)) && !/Airline staff/.test(JSON.stringify(hp)), 'hotel card: its own colour, says it is not issued by the hotel');
  check(hp.generic?.headerFields?.[0]?.value === 'Titanium Elite' && hp.generic.primaryFields[0].value === 'Alex Morgan' && hp.generic.secondaryFields[0].value === '123456789' && hp.generic.auxiliaryFields[0].value === 'StayOdds' && !hp.barcodes, 'hotel card: status top right, name, number and Made in one under the other, nothing to scan');
  const rj = await runOther('status-rj', await kit.buildStatusCard(normaliseStatusCard({ airline: 'RJ', airlineName: 'Royal Jordanian', programme: 'Royal Club', tier: 'Gold Sparrow', number: '1234567890', name: 'Alex Morgan', alliance: 'oneworld', allianceTier: 'Sapphire', bg: ['#aa7a36'], ink: '#fff3d6', label: '#fff3d6' }).card, { signer }));
  check(rj.foregroundColor === 'rgb(255, 243, 214)' && rj.labelColor === 'rgb(255, 243, 214)' && rj.generic.primaryFields[0].value === 'Alex Morgan', 'airline card: the real gold with its cream writing, name big');
  const ba = await runOther('status-ba', await kit.buildStatusCard(normaliseStatusCard({ airline: 'BA', airlineName: 'British Airways', programme: 'The British Airways Club', tier: 'Gold', number: '12345678', name: 'Alex Morgan', alliance: 'oneworld', allianceTier: 'Emerald', bg: ['#9a7002'], ink: '#ffffff' }).card, { signer }));
  check(ba.eventTicket?.secondaryFields[0].value === 'Alex Morgan' && ba.eventTicket.auxiliaryFields.map((f) => f.row).join() === '0,1', 'airline card: name, number and Made in on lines of their own');
  const bad = normaliseStatusCard({ programme: 'X', tier: 'Gold', bg: ['red', 'url(x)', '#fff'], ink: '#000' });
  check(bad.ok && bad.card.bg.length === 0 && !bad.card.ink, 'status card: only real hex colours are taken');
  const pale = await runOther('status-pale', await kit.buildStatusCard(normaliseStatusCard({ programme: 'Pale', tier: 'Silver', bg: ['#e4e6e8'], ink: '#ffffff' }).card, { signer }));
  check(pale.foregroundColor === 'rgb(20, 20, 22)', 'status card: white writing on a pale card turns dark');
  const g = googleStatus({ ...h.card });
  check(g.object.hexBackgroundColor === '#4b4f54' && /hotel group/.test(JSON.stringify(g.object)), 'google status: the same colour');
  check(h.card.logoKey === 'hotel-marriott' && normaliseStatusCard({ airline: 'BA', programme: 'x', tier: 'Gold' }).card.logoKey === 'air-ba' && !normaliseStatusCard({ programme: 'x', tier: 'y', logoKey: '../z' }).card.logoKey, 'google status: finds the logo, for older apps too');
  const secret = googleStatus({ ...normaliseStatusCard({ airline: 'BA', airlineName: 'British Airways', programme: 'The British Airways Club', tier: 'Gold', number: '12345678', name: 'Alex Morgan', alliance: 'oneworld', allianceTier: 'Emerald', bg: ['#9a7002'], ink: '#ffffff' }).card, hasArt: true, cardInk: '#ffffff', mark: 'oneworld-emerald' }).object;
  check(secret.appLinkData.webAppLinkInfo.appTarget.targetUri.uri === 'https://www.britishairways.com/' && secret.appLinkData.displayText.defaultValue.value === 'Open British Airways' && g.object.appLinkData.displayText.defaultValue.value === 'Open Marriott Bonvoy', 'google status: the button opens the airline or hotel group');
  check([secret.logo, secret.wideLogo, secret.heroImage].every((x) => x && !/12345678|Alex/.test(x.sourceUri.uri)), 'google status: no name or number in a picture address');
  for (const [file, a, pics] of [['ba-hero', { art: 'hero', bg: '#9a7002', ink: '#ffffff', mark: 'oneworld-emerald', layout: 'club' }, { crest: 'mark-ba-crest', words: 'mark-ba-words' }], ['ba-logo', { art: 'logo', bg: '#9a7002', ink: '#ffffff' }, { logo: 'air-ba' }], ['ba-wide', { art: 'wide', bg: '#9a7002', ink: '#ffffff' }, { logo: 'air-ba' }], ['tg-hero', { art: 'hero', bg: '#4b0f6b', ink: '#ffffff', mark: 'star', layout: 'band' }, { mark: 'mark-star' }], ['mb-logo', { art: 'logo', bg: '#3f222e', ink: '#ffffff' }, { logo: 'hotel-marriott' }], ['mb-wide', { art: 'wide', bg: '#3f222e', ink: '#ffffff' }, { logo: 'hotel-marriott' }]]) {
    const t1 = Date.now();
    const png = kit.googleArt(a, Object.fromEntries(Object.entries(pics).map(([k, v]) => [k, readFileSync(join(root, `store/wallet-art/${v}.png`))])));
    writeFileSync(join(out, `google-${file}.png`), png);
    check(png.length > 2000 && Date.now() - t1 < 1500, `google art ${file}: ${png.length} bytes in ${Date.now() - t1} ms`);
  }
}
const fl = normaliseFlight({ flightNumber: 'RJ 111', airline: 'RJ', airlineName: 'Royal Jordanian', date: '2027-03-10', departTime: '15:45', arriveTime: '19:30', from: 'LHR', to: 'AMM', fromName: 'London Heathrow', toName: 'Amman', fromZone: 'Europe/London', toZone: 'Asia/Amman', fromLat: 51.47, fromLng: -0.4543, terminal: '3', seat: '2A', programme: 'Royal Club', tier: 'Gold Sparrow' });
check(fl.ok, 'flight input accepted');
const flPass = await runOther('flight', await kit.buildFlight(fl.flight, { signer, logoBytes: airlineLogo }));
check(flPass.relevantDate === '2027-03-10T15:45:00+00:00' && flPass.locations?.length === 1, `flight: relevant at departure (${flPass.relevantDate}) near the airport`);
check(/NOT A BOARDING PASS/.test(JSON.stringify(flPass.eventTicket.backFields)), 'flight: back says it is not a boarding pass');
check(!/flightradar/i.test(JSON.stringify(flPass)) && /Directions to London Heathrow Airport/.test(JSON.stringify(flPass.eventTicket.backFields)), 'flight: back has airport directions and no outside tracker');
check(flPass.appLaunchURL === 'stayodds://flights?carrier=RJ111&date=2027-03-10', `flight: opens in StayOdds (${flPass.appLaunchURL})`);
{
  const { googleFlight } = await import('./google.js');
  const g = googleFlight({ ...fl.flight, hasAirlineLogo: true });
  check(g.object.hexBackgroundColor === '#7a1d2e' && /airline-logos%2FRJ\.png/.test(g.object.logo.sourceUri.uri), 'google flight: airline colour and logo');
  check(g.object.linksModuleData.uris.length === 3 && g.object.appLinkData.androidAppLinkInfo.appTarget.packageName === 'com.stayodds.app', 'google flight: links and Open StayOdds');
  const g2 = googleFlight({ ...fl.flight, airline: '', airlineName: '', hasAirlineLogo: false, flightNumber: 'ZZ 1' });
  check(g2.object.hexBackgroundColor === '#1f2a44' && /stayodds/.test(g2.object.logo.sourceUri.uri), 'google flight: unknown airline gets navy and the StayOdds mark');
}

{
  const { googlePassport } = await import('./google.js');
  const pp = normalisePassport({ id: 'abcdef123456', period: 'ALL TIME', title: 'Flight Passport', stats: [{ label: 'Flights', value: '66' }, { label: 'Distance', value: '94,978 mi' }, { label: 'Countries', value: '17' }, { label: 'Time in the air', value: '9d 4h' }, { label: 'Airports', value: '31' }, { label: 'Airlines', value: '12' }], countries: ['GB', 'US', 'SG', 'MV', 'JP', 'TH', 'ID', 'ES', 'FR', 'gb', 'x'], countryNames: 'United Kingdom, Japan' });
  check(pp.ok && pp.passport.countries.length === 9, 'passport input accepted, countries cleaned');
  const t0 = Date.now();
  const pass = await runOther('passport', await kit.buildPassport(pp.passport, { signer }));
  check(Date.now() - t0 < 1500, `passport: made in ${Date.now() - t0} ms`);
  check(pass.storeCard.secondaryFields.length === 3 && pass.storeCard.auxiliaryFields.length === 3 && /Not a travel document/.test(JSON.stringify(pass)), 'passport: six totals, says it is not a travel document');
  const g = googlePassport(pp.passport);
  check(/map=GB,US/.test(g.object.heroImage.sourceUri.uri) && g.classes[0].classTemplateInfo.cardTemplateOverride.cardRowTemplateInfos.length === 3, 'google passport: map and three rows');
  check(!normalisePassport({ id: 'x', stats: [] }).ok, 'passport: refuses an empty card');
}

console.log(failures ? `\n${failures} check(s) FAILED` : '\nall checks passed');
console.log(`passes and their unpacked files: ${out}`);
process.exit(failures ? 1 : 0);
