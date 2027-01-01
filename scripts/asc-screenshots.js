// App Store screenshots through the App Store Connect API (key: EXPO_ASC_API_KEY_P8 secret).
// Config: store/asc-screenshots.json  { "mode": "status" | "upload", "version": "1.3.0", "sets": { "APP_IPHONE_67": "promo-artwork/final-v3/iphone-6.9" } }
// status: lists every App Store version, its state and the screenshot sets (type, count, first image size/name).
// upload: replaces the screenshots in each listed set of that version (all its localizations), in file-name order.
// version: { "mode": "version", "version": "1.3.1", "build": "43", "text": "store/release-1.3.1-en.json", "textLocales": ["en-GB","en-US"],
//   "sets": { "APP_IPHONE_67": "promo-artwork/final-v10/iphone-6.9" }, "setLocales": ["en-US"] }
//   "textDir": "store/i18n-1.3.1" writes <locale>.json to each language.
//   "titles": "store/next-titles.json", "reviewNotes": "store/review-notes.txt", "releaseType": "AFTER_APPROVAL" (each optional)
//   creates the version if missing (Apple copies the last version's text and screenshots), attaches the build, writes the text to the
//   listed locales, replaces the listed screenshot sets in setLocales. It never submits for review.
// ASC_CONFIG=<file> runs with another config (for local runs, so the workflow on push stays on "status").
// Never prints the key.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const cfg = JSON.parse(fs.readFileSync(process.env.ASC_CONFIG || path.join(__dirname, '..', 'store', 'asc-screenshots.json'), 'utf8'));
const p8 = (process.env.ASC_P8 || '').replace(/\r/g, '').trim();
const key = crypto.createPrivateKey(p8);
const ISSUER = '69a6de86-ba6b-47e3-e053-5b8c7c11a4d1';
const KID = process.env.ASC_KID || 'MRP6H63ULN';
const BUNDLE = 'com.stayodds.app';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid: KID, typ: 'JWT' });
  const body = b64({ iss: ISSUER, iat: now, exp: now + 1100, aud: 'appstoreconnect-v1' });
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
}
async function api(method, p, body) {
  const r = await fetch(`https://api.appstoreconnect.apple.com${p}`, {
    method,
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${method} ${p} -> ${r.status} ${t.slice(0, 4000)}`);
  return t ? JSON.parse(t) : {};
}

async function fillSet(set, type, dir, locale) {
  const files = fs.readdirSync(dir).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  for (let round = 0; round < 5; round++) {
    const old = (await api('GET', `/v1/appScreenshotSets/${set.id}/appScreenshots?limit=50`)).data;
    console.log(`  ${locale} ${type}: removing ${old.length} old`);
    if (!old.length) break;
    for (const o of old) await api('DELETE', `/v1/appScreenshots/${o.id}`);
    await new Promise((r) => setTimeout(r, 5000));
  }
  const ids = [];
  for (const f of files) {
    const buf = fs.readFileSync(path.join(dir, f));
    const name = `stayodds-${type.toLowerCase()}-${f}`;
    const shot = (await api('POST', '/v1/appScreenshots', { data: { type: 'appScreenshots', attributes: { fileName: name, fileSize: buf.length }, relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } } } })).data;
    for (const op of shot.attributes.uploadOperations) {
      const part = buf.subarray(op.offset, op.offset + op.length);
      const headers = Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value]));
      const r = await fetch(op.url, { method: op.method, headers, body: part });
      if (!r.ok) throw new Error(`upload part ${f} -> ${r.status}`);
    }
    const md5 = crypto.createHash('md5').update(buf).digest('hex');
    await api('PATCH', `/v1/appScreenshots/${shot.id}`, { data: { type: 'appScreenshots', id: shot.id, attributes: { uploaded: true, sourceFileChecksum: md5 } } });
    ids.push(shot.id);
    console.log(`  ${locale} ${type} uploaded ${f}`);
  }
  await api('PATCH', `/v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, { data: ids.map((id) => ({ type: 'appScreenshots', id })) });
}

// The app name and subtitle of the version being prepared (cfg.titles: { titles: { <locale>: { title, subtitle } } }), the notes
// for App Review (cfg.reviewNotes: a text file; the contact stays as it is) and release straight after approval.
const LIVE = ['READY_FOR_SALE', 'READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_VERSION'];
async function writeTitles(app, file) {
  const { titles } = JSON.parse(fs.readFileSync(file, 'utf8'));
  const infos = (await api('GET', `/v1/apps/${app.id}/appInfos`)).data;
  const inf = infos.find((x) => !LIVE.includes(x.attributes.appStoreState || x.attributes.state));
  if (!inf) throw new Error('no editable app info for the titles');
  const have = (await api('GET', `/v1/appInfos/${inf.id}/appInfoLocalizations`)).data;
  for (const l of have) {
    const x = titles[l.attributes.locale];
    if (!x) { console.log('NO TITLE FOR', l.attributes.locale); continue; }
    const a = (await api('PATCH', `/v1/appInfoLocalizations/${l.id}`, { data: { type: 'appInfoLocalizations', id: l.id, attributes: { name: x.title, subtitle: x.subtitle } } })).data.attributes;
    console.log(`title ${l.attributes.locale}: "${a.name}" / "${a.subtitle}" ${a.name === x.title && a.subtitle === x.subtitle ? 'ok' : 'DIFFERENT'}`);
  }
}
// The App Clip card's picture, the same in every language (cfg.clipImage: 1800 x 1200, a photo with no words and no app
// screens, Apple's rule): the photo behind the header and search banners, so the listing is one design (Oliver, 30 Dec 2026).
async function writeClipImage(v, file) {
  const x = (await api('GET', `/v1/appStoreVersions/${v.id}/appClipDefaultExperience`)).data;
  const buf = fs.readFileSync(file), md5 = crypto.createHash('md5').update(buf).digest('hex');
  const locs = (await api('GET', `/v1/appClipDefaultExperiences/${x.id}/appClipDefaultExperienceLocalizations?limit=50`)).data;
  if (!locs.length) throw new Error('the app clip card has no languages');
  for (const l of locs) {
    const old = (await api('GET', `/v1/appClipDefaultExperienceLocalizations/${l.id}/appClipHeaderImage`).catch(() => ({}))).data;
    if (old?.attributes?.sourceFileChecksum === md5) { console.log('app clip picture already right', l.attributes.locale); continue; }
    if (old) await api('DELETE', `/v1/appClipHeaderImages/${old.id}`);
    const im = (await api('POST', '/v1/appClipHeaderImages', { data: { type: 'appClipHeaderImages', attributes: { fileName: path.basename(file), fileSize: buf.length }, relationships: { appClipDefaultExperienceLocalization: { data: { type: 'appClipDefaultExperienceLocalizations', id: l.id } } } } })).data;
    for (const op of im.attributes.uploadOperations) {
      const r = await fetch(op.url, { method: op.method, headers: Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value])), body: buf.subarray(op.offset, op.offset + op.length) });
      if (!r.ok) throw new Error(`app clip picture part -> ${r.status}`);
    }
    await api('PATCH', `/v1/appClipHeaderImages/${im.id}`, { data: { type: 'appClipHeaderImages', id: im.id, attributes: { uploaded: true, sourceFileChecksum: md5 } } });
    let st = '';
    for (let i = 0; i < 30 && st !== 'COMPLETE'; i++) {
      await new Promise((r) => setTimeout(r, 4000));
      st = (await api('GET', `/v1/appClipHeaderImages/${im.id}`)).data.attributes.assetDeliveryState?.state;
      if (st === 'FAILED') throw new Error('Apple refused the app clip picture');
    }
    if (st !== 'COMPLETE') throw new Error(`app clip picture still ${st}`);
    console.log('app clip picture replaced', l.attributes.locale);
  }
}
async function writeReview(v, file) {
  const d = (await api('GET', `/v1/appStoreVersions/${v.id}/appStoreReviewDetail`)).data;
  if (!d) throw new Error('no review contact on this version');
  const a = (await api('PATCH', `/v1/appStoreReviewDetails/${d.id}`, { data: { type: 'appStoreReviewDetails', id: d.id, attributes: { notes: fs.readFileSync(file, 'utf8').trim() } } })).data.attributes;
  console.log(`review notes ${String(a.notes || '').length} characters, contact ${a.contactEmail && a.contactPhone && a.contactFirstName ? 'complete' : 'INCOMPLETE'}, sign-in needed ${a.demoAccountRequired}`);
}

async function main() {
  const app = (await api('GET', `/v1/apps?filter[bundleId]=${BUNDLE}`)).data[0];
  console.log('app', app.id, app.attributes.name);
  const vers = (await api('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).data;
  for (const v of vers) console.log('version', v.attributes.versionString, v.attributes.appStoreState || v.attributes.appVersionState, v.id);

  if (cfg.mode === 'uploads') {
    // read-only: what Apple says about the newest uploads (still working, failed and why), before a build is listed at all
    const ups = (await api('GET', `/v1/apps/${app.id}/buildUploads?sort=-uploadedDate&limit=5`)).data;
    for (const u of ups) console.log('== upload', JSON.stringify(u.attributes));
    const bs = (await api('GET', `/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=5`)).data;
    for (const b of bs) console.log('== build', b.attributes.version, b.attributes.processingState, b.attributes.uploadedDate);
    return;
  }

  if (cfg.mode === 'tips') {
    // the three tips (Oliver, 31 Dec 2026: "set up the payments … in both of them"). Safe to run again: it only adds what is missing.
    // It never sends anything to App Review: the first in-app purchases go with an app version
    const { tips, note, names } = JSON.parse(fs.readFileSync(cfg.tips, 'utf8'));
    const lands = (await api('GET', '/v1/territories?limit=200')).data.map((x) => ({ type: 'territories', id: x.id }));
    const have = (await api('GET', `/v1/apps/${app.id}/inAppPurchasesV2?limit=50`)).data;
    for (const tip of tips) {
      let p = have.find((x) => x.attributes.productId === tip.id);
      if (!p) p = (await api('POST', '/v2/inAppPurchases', { data: { type: 'inAppPurchases', attributes: { name: tip.ref, productId: tip.id, inAppPurchaseType: 'CONSUMABLE', reviewNote: note }, relationships: { app: { data: { type: 'apps', id: app.id } } } } })).data;
      const locs = (await api('GET', `/v2/inAppPurchases/${p.id}/inAppPurchaseLocalizations?limit=50`)).data;
      for (const [locale, w] of Object.entries(names)) {
        if (locs.some((l) => l.attributes.locale === locale)) continue;
        await api('POST', '/v1/inAppPurchaseLocalizations', { data: { type: 'inAppPurchaseLocalizations', attributes: { locale, name: w[tip.name], description: w.line }, relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: p.id } } } } });
      }
      const priced = await api('GET', `/v1/inAppPurchasePriceSchedules/${p.id}/manualPrices?limit=5`).then((r) => r.data.length, () => 0);
      if (!priced) {
        const pt = (await api('GET', `/v2/inAppPurchases/${p.id}/pricePoints?filter[territory]=USA&limit=8000`)).data.find((x) => Number(x.attributes.customerPrice) === Number(tip.usd));
        if (!pt) throw new Error(`no price ${tip.usd}`);
        await api('POST', '/v1/inAppPurchasePriceSchedules', {
          data: { type: 'inAppPurchasePriceSchedules', relationships: { inAppPurchase: { data: { type: 'inAppPurchases', id: p.id } }, baseTerritory: { data: { type: 'territories', id: 'USA' } }, manualPrices: { data: [{ type: 'inAppPurchasePrices', id: '${p}' }] } } },
          included: [{ type: 'inAppPurchasePrices', id: '${p}', attributes: { startDate: null }, relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: p.id } }, inAppPurchasePricePoint: { data: { type: 'inAppPurchasePricePoints', id: pt.id } } } }],
        });
      }
      if (!(await api('GET', `/v2/inAppPurchases/${p.id}/inAppPurchaseAvailability`).then((r) => r.data, () => null))) {
        await api('POST', '/v1/inAppPurchaseAvailabilities', { data: { type: 'inAppPurchaseAvailabilities', attributes: { availableInNewTerritories: true }, relationships: { inAppPurchase: { data: { type: 'inAppPurchases', id: p.id } }, availableTerritories: { data: lands } } } });
      }
      if (!(await api('GET', `/v2/inAppPurchases/${p.id}/appStoreReviewScreenshot`).then((r) => r.data, () => null))) {
        const buf = fs.readFileSync(cfg.picture);
        const im = (await api('POST', '/v1/inAppPurchaseAppStoreReviewScreenshots', { data: { type: 'inAppPurchaseAppStoreReviewScreenshots', attributes: { fileName: path.basename(cfg.picture), fileSize: buf.length }, relationships: { inAppPurchaseV2: { data: { type: 'inAppPurchases', id: p.id } } } } })).data;
        for (const op of im.attributes.uploadOperations) {
          const r = await fetch(op.url, { method: op.method, headers: Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value])), body: buf.subarray(op.offset, op.offset + op.length) });
          if (!r.ok) throw new Error(`tip picture part -> ${r.status}`);
        }
        await api('PATCH', `/v1/inAppPurchaseAppStoreReviewScreenshots/${im.id}`, { data: { type: 'inAppPurchaseAppStoreReviewScreenshots', id: im.id, attributes: { uploaded: true, sourceFileChecksum: crypto.createHash('md5').update(buf).digest('hex') } } });
      }
      const now = (await api('GET', `/v2/inAppPurchases/${p.id}`)).data.attributes;
      const all = await api('GET', `/v1/inAppPurchasePriceSchedules/${p.id}/automaticPrices?include=inAppPurchasePricePoint,territory&limit=200`).catch(() => ({ data: [] }));
      const gb = all.data.find((x) => x.relationships?.territory?.data?.id === 'GBR'), at = all.included?.find((x) => x.id === gb?.relationships?.inAppPurchasePricePoint?.data?.id)?.attributes;
      console.log(`TIP ${now.productId} ${now.state} languages=${Object.keys(names).length} usd=${tip.usd} gbp=${at?.customerPrice} you keep gbp=${at?.proceeds} places=${lands.length}`);
    }
    return;
  }

  if (cfg.mode === 'status') {
    // read-only: the app name/subtitle, and each of the newest versions' build, text and screenshots
    const infos = (await api('GET', `/v1/apps/${app.id}/appInfos`)).data;
    for (const inf of infos.slice(0, 2)) {
      const il = (await api('GET', `/v1/appInfos/${inf.id}/appInfoLocalizations`)).data;
      for (const x of il) console.log(`appinfo ${inf.attributes.appStoreState || inf.attributes.state} ${x.attributes.locale}: name="${x.attributes.name}" subtitle="${x.attributes.subtitle}"`);
    }
    // what App Review holds, the banner and watch pictures sent on their own too
    const subs = (await api('GET', `/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&limit=20`)).data;
    for (const x of subs.sort((m, n) => String(n.attributes.submittedDate || '').localeCompare(String(m.attributes.submittedDate || ''))).slice(0, 5)) {
      const items = (await api('GET', `/v1/reviewSubmissions/${x.id}/items?limit=50`).catch(() => ({ data: [] }))).data;
      console.log(`REVIEW ${x.attributes.submittedDate || 'not sent'} ${x.attributes.state} items=${items.length} ${items.map((i) => i.attributes.state).join(',')}`);
    }
    for (const v of vers.slice(0, cfg.versions || 1)) {
      const b = (await api('GET', `/v1/appStoreVersions/${v.id}/build`).catch(() => ({}))).data;
      console.log(`== ${v.attributes.versionString} state=${v.attributes.appStoreState} build=${b?.attributes?.version || 'none'} release=${v.attributes.releaseType}`);
      const rd = (await api('GET', `/v1/appStoreVersions/${v.id}/appStoreReviewDetail`).catch(() => ({}))).data?.attributes;
      console.log(`review notes: ${rd?.notes || 'none'}`);
      const locs = (await api('GET', `/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data;
      for (const l of locs) {
        const a = l.attributes;
        if (/^en/.test(a.locale)) {
          console.log(`---- ${a.locale} promo: ${a.promotionalText}`);
          console.log(`---- ${a.locale} keywords: ${a.keywords}`);
          console.log(`---- ${a.locale} whatsNew:\n${a.whatsNew}`);
          console.log(`---- ${a.locale} description:\n${a.description}`);
        } else console.log(`---- ${a.locale} (desc ${String(a.description || '').length} chars, whatsNew ${a.whatsNew ? 'yes' : 'none'}) promo: ${a.promotionalText || 'none'}`);
        const sets = (await api('GET', `/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets?include=appScreenshots`)).data;
        for (const s of sets) {
          const shots = (await api('GET', `/v1/appScreenshotSets/${s.id}/appScreenshots`)).data;
          const f = shots[0]?.attributes;
          console.log(`  ${v.attributes.versionString} ${l.attributes.locale} ${s.attributes.screenshotDisplayType}: ${shots.length} shots: ${shots.map((x) => `${x.attributes.fileName} ${x.attributes.imageAsset?.width}x${x.attributes.imageAsset?.height}`).join(' | ')}`);
        }
        const prev = (await api('GET', `/v1/appStoreVersionLocalizations/${l.id}/appPreviewSets`)).data;
        for (const s of prev) console.log(`  ${v.attributes.versionString} ${l.attributes.locale} PREVIEW ${s.attributes.previewType}`);
      }
    }
    return;
  }


  if (cfg.mode === 'rename' || cfg.renameFrom) {
    // a version that was never submitted takes the next number (20 Dec: 1.5.3 had a watch bug, 1.5.4 goes instead)
    const v = vers.find((x) => x.attributes.versionString === cfg.renameFrom);
    if (v && !vers.some((x) => x.attributes.versionString === cfg.version)) {
      await api('PATCH', `/v1/appStoreVersions/${v.id}`, { data: { type: 'appStoreVersions', id: v.id, attributes: { versionString: cfg.version } } });
      console.log('renamed', cfg.renameFrom, 'to', cfg.version);
      vers.find((x) => x.id === v.id).attributes.versionString = cfg.version;
    } else console.log('rename skipped', cfg.renameFrom, '->', cfg.version);
    if (cfg.mode === 'rename') return;
  }

  if (cfg.mode === 'resubmit') {
    // Pull cfg.version back from App Review (if it is waiting/in review), attach build cfg.build, and only send it
    // for review again when cfg.submit is true. Oliver 10 Dec 2026: swap build 46 for 48 (matching island).
    // cfg.pullFrom: the version now in review is pulled back and takes the new number (20 Dec: 1.5.4 out, 1.5.5 in)
    const v = vers.find((x) => x.attributes.versionString === (cfg.pullFrom || cfg.version));
    if (!v) throw new Error(`no version ${cfg.pullFrom || cfg.version}`);
    const subs = (await api('GET', `/v1/reviewSubmissions?filter[app]=${app.id}&filter[platform]=IOS&limit=20`)).data;
    for (const s of subs) console.log('submission', s.id, s.attributes.state, s.attributes.submittedDate || '');
    const ready = async () => {
      // wait up to 2 hours for Apple (30 Dec 2026: 1.8.10 took over an hour) to finish processing a build uploaded just before this run
      let b;
      for (let i = 0; i < 240 && !b; i++) {
        const builds = (await api('GET', `/v1/builds?filter[app]=${app.id}&filter[preReleaseVersion.version]=${cfg.version}&sort=-uploadedDate&limit=10`)).data;
        console.log('builds', builds.map((x) => `${x.attributes.version}:${x.attributes.processingState}`).join(', '));
        b = builds.find((x) => x.attributes.version === String(cfg.build) && x.attributes.processingState === 'VALID');
        if (!b) await new Promise((r) => setTimeout(r, 30000));
      }
      if (!b) throw new Error(`build ${cfg.build} not VALID yet`);
      return b;
    };
    // the new build must be ready before the old version leaves the queue (1 Jan 2027: never be left with nothing in review)
    if (cfg.build && cfg.cancel) await ready();
    for (const id of cfg.cancelIds || []) {  // other submissions to pull back, e.g. a header/search-art one blocking the version
      const s = subs.find((x) => x.id === id);
      if (!s || !['WAITING_FOR_REVIEW', 'IN_REVIEW', 'UNRESOLVED_ISSUES', 'READY_FOR_REVIEW'].includes(s.attributes.state)) { console.log('skip', id, s?.attributes.state); continue; }
      await api('PATCH', `/v1/reviewSubmissions/${id}`, { data: { type: 'reviewSubmissions', id, attributes: { canceled: true } } });
      console.log('canceled', id);
    }
    if (cfg.cancel) {
      for (const s of subs.filter((x) => ['WAITING_FOR_REVIEW', 'IN_REVIEW', 'UNRESOLVED_ISSUES'].includes(x.attributes.state))) {
        const items = (await api('GET', `/v1/reviewSubmissions/${s.id}/items?include=appStoreVersion`)).data;
        const hasVersion = items.some((it) => it.relationships?.appStoreVersion?.data?.id === v.id);
        console.log('submission', s.id, 'items', items.length, 'has', cfg.version, hasVersion);
        if (!hasVersion) continue;
        await api('PATCH', `/v1/reviewSubmissions/${s.id}`, { data: { type: 'reviewSubmissions', id: s.id, attributes: { canceled: true } } });
        console.log('canceled', s.id);
      }
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 15000));
        const st = (await api('GET', `/v1/appStoreVersions/${v.id}`)).data.attributes;
        console.log('version state', st.appStoreState || st.appVersionState);
        if (!['WAITING_FOR_REVIEW', 'IN_REVIEW'].includes(st.appStoreState)) break;
      }
    }
    if (cfg.pullFrom) {
      await api('PATCH', `/v1/appStoreVersions/${v.id}`, { data: { type: 'appStoreVersions', id: v.id, attributes: { versionString: cfg.version } } });
      console.log('renamed', cfg.pullFrom, 'to', cfg.version);
    }
    if (cfg.textDir) {
      const locs = (await api('GET', `/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data;
      for (const l of locs) {
        const f = path.join(cfg.textDir, `${l.attributes.locale}.json`);
        if (!fs.existsSync(f)) continue;
        await api('PATCH', `/v1/appStoreVersionLocalizations/${l.id}`, { data: { type: 'appStoreVersionLocalizations', id: l.id, attributes: JSON.parse(fs.readFileSync(f, 'utf8')) } });
        console.log('text written', l.attributes.locale);
      }
    }
    if (cfg.reviewNotes) await writeReview(v, cfg.reviewNotes);
    if (cfg.build) {
      const b = await ready();
      await api('PATCH', `/v1/appStoreVersions/${v.id}/relationships/build`, { data: { type: 'builds', id: b.id } });
      console.log('build attached', b.attributes.version);
    }
    if (cfg.clipFrom) {  // a new version needs its App Clip card: copy it from cfg.clipFrom (the live version)
      const have = (await api('GET', `/v1/appStoreVersions/${v.id}/appClipDefaultExperience`).catch(() => ({}))).data;
      if (have) console.log('app clip card already set', have.id);
      else {
        const from = vers.find((x) => x.attributes.versionString === cfg.clipFrom);
        const tpl = (await api('GET', `/v1/appStoreVersions/${from.id}/appClipDefaultExperience`)).data;
        const clip = (await api('GET', `/v1/apps/${app.id}/appClips`)).data[0];
        const made = (await api('POST', '/v1/appClipDefaultExperiences', { data: { type: 'appClipDefaultExperiences', attributes: {}, relationships: {
          appClip: { data: { type: 'appClips', id: clip.id } },
          releaseWithAppStoreVersion: { data: { type: 'appStoreVersions', id: v.id } },
          appClipDefaultExperienceTemplate: { data: { type: 'appClipDefaultExperiences', id: tpl.id } } } } })).data;
        console.log('app clip card copied from', cfg.clipFrom, made.id);
        await new Promise((r) => setTimeout(r, 10000));
      }
    }
    if (cfg.clipImage) await writeClipImage(v, cfg.clipImage);
    if (cfg.submit) {
      const open = subs.find((x) => x.attributes.state === 'READY_FOR_REVIEW');  // reuse a draft left by a failed run
      const rs = open || (await api('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: { data: { type: 'apps', id: app.id } } } } })).data;
      if (open) console.log('reusing draft submission', open.id);
      // just after a build is attached Apple can say "Version is not ready to be submitted yet, please try again later"
      // (26 Dec: 1.7.3 was out of review and 1.7.4 not in): that answer alone is tried again, for up to 15 minutes
      for (let i = 0; ; i++) {
        try {
          await api('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: rs.id } }, appStoreVersion: { data: { type: 'appStoreVersions', id: v.id } } } } });
          break;
        } catch (e) {
          // a stopped run may have put this very version on the draft already (26 Dec, 1.7.6): then only the submit is left
          if (e.message.includes(v.id) && /already added to this reviewSubmission/i.test(e.message)) {
            console.log('version already on the draft submission');
            break;
          }
          if (i >= 30 || !/try again later/i.test(e.message)) throw e;
          console.log('Apple: not ready yet, trying again in 30 s');
          await new Promise((r) => setTimeout(r, 30000));
        }
      }
      // the first in-app purchases go in the same submission as the version (cfg.withTips; Oliver, 31 Dec 2026). If one can't be
      // added nothing is sent: the version alone would leave the tips behind and the review notes wrong
      if (cfg.withTips) {
        console.log('items on the submission before the tips', (await api('GET', `/v1/reviewSubmissions/${rs.id}/items?limit=50`)).data.length);
        for (const p of (await api('GET', `/v1/apps/${app.id}/inAppPurchasesV2?limit=50`)).data) {
          const iv = (await api('GET', `/v2/inAppPurchases/${p.id}/versions?limit=10`)).data.sort((x, y) => (y.attributes.version || 0) - (x.attributes.version || 0))[0];
          console.log('tip', p.attributes.productId, p.attributes.state, 'version', iv?.attributes.version, iv?.attributes.state);
          if (!iv) throw new Error(`no version of ${p.attributes.productId}`);
          if (['WAITING_FOR_REVIEW', 'IN_REVIEW', 'APPROVED', 'ACCEPTED'].includes(iv.attributes.state)) continue;
          try {
            await api('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: rs.id } }, inAppPurchaseVersion: { data: { type: 'inAppPurchaseVersions', id: iv.id } } } } });
          } catch (e) {
            if (!/already added/i.test(e.message)) throw e;
          }
          console.log('  added');
        }
      }
      await api('PATCH', `/v1/reviewSubmissions/${rs.id}`, { data: { type: 'reviewSubmissions', id: rs.id, attributes: { submitted: true } } });
      console.log('submitted for review', rs.id);
    }
    const b2 = (await api('GET', `/v1/appStoreVersions/${v.id}/build`).catch(() => ({}))).data;
    const st2 = (await api('GET', `/v1/appStoreVersions/${v.id}`)).data.attributes;
    console.log(`== ${cfg.version} state=${st2.appStoreState} build=${b2?.attributes?.version || 'none'}`);
    return;
  }

  if (cfg.mode === 'version') {
    console.log('primary locale', app.attributes.primaryLocale);
    let v = vers.find((x) => x.attributes.versionString === cfg.version);
    if (!v) {
      v = (await api('POST', '/v1/appStoreVersions', { data: { type: 'appStoreVersions', attributes: { platform: 'IOS', versionString: cfg.version }, relationships: { app: { data: { type: 'apps', id: app.id } } } } })).data;
      console.log('created version', cfg.version, v.id);
      await new Promise((r) => setTimeout(r, 15000));
    } else console.log('version exists', cfg.version, v.attributes.appStoreState);
    const builds = (await api('GET', `/v1/builds?filter[app]=${app.id}&filter[preReleaseVersion.version]=${cfg.version}&filter[processingState]=VALID&sort=-uploadedDate&limit=10`)).data;
    console.log('valid builds', builds.map((b) => `${b.attributes.version} (${b.attributes.uploadedDate})`).join(', '));
    const b = cfg.build ? builds.find((x) => x.attributes.version === String(cfg.build)) : builds[0];
    if (b) {
      await api('PATCH', `/v1/appStoreVersions/${v.id}/relationships/build`, { data: { type: 'builds', id: b.id } });
      console.log('build attached', b.attributes.version);
    } else console.log('no build attached');
    const locs = (await api('GET', `/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data;
    console.log('locales', locs.map((l) => l.attributes.locale).join(' '));
    if (cfg.releaseType) {
      const a = (await api('PATCH', `/v1/appStoreVersions/${v.id}`, { data: { type: 'appStoreVersions', id: v.id, attributes: { releaseType: cfg.releaseType } } })).data.attributes;
      console.log('release', a.releaseType);
    }
    if (cfg.titles) await writeTitles(app, cfg.titles);
    if (cfg.reviewNotes) await writeReview(v, cfg.reviewNotes);
    if (cfg.text) {
      const text = JSON.parse(fs.readFileSync(cfg.text, 'utf8'));
      for (const l of locs.filter((x) => (cfg.textLocales || []).includes(x.attributes.locale))) {
        await api('PATCH', `/v1/appStoreVersionLocalizations/${l.id}`, { data: { type: 'appStoreVersionLocalizations', id: l.id, attributes: text } });
        console.log('text written', l.attributes.locale);
      }
    }
    if (cfg.textDir) {  // one <locale>.json per language (promotionalText, keywords, whatsNew, description)
      for (const l of locs) {
        const f = path.join(cfg.textDir, `${l.attributes.locale}.json`);
        if (!fs.existsSync(f)) continue;
        await api('PATCH', `/v1/appStoreVersionLocalizations/${l.id}`, { data: { type: 'appStoreVersionLocalizations', id: l.id, attributes: JSON.parse(fs.readFileSync(f, 'utf8')) } });
        console.log('text written', l.attributes.locale);
      }
    }
    for (const l of locs.filter((x) => (cfg.setLocales || []).includes(x.attributes.locale))) {
      for (const [type, dir] of Object.entries(cfg.sets || {})) {
        const sets = (await api('GET', `/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets`)).data;
        let set = sets.find((s) => s.attributes.screenshotDisplayType === type);
        if (!set) set = (await api('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: type }, relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: l.id } } } } })).data;
        await fillSet(set, type, dir, l.attributes.locale);
      }
    }
    await new Promise((r) => setTimeout(r, 40000));
    for (const l of locs.filter((x) => /^en/.test(x.attributes.locale))) {
      const a = (await api('GET', `/v1/appStoreVersionLocalizations/${l.id}`)).data.attributes;
      console.log(`${l.attributes.locale}: promo ${String(a.promotionalText || '').length}, whatsNew ${String(a.whatsNew || '').length}, desc ${String(a.description || '').length}, keywords "${a.keywords}"`);
      const sets = (await api('GET', `/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets`)).data;
      for (const s of sets) {
        const shots = (await api('GET', `/v1/appScreenshotSets/${s.id}/appScreenshots`)).data;
        console.log(`  ${s.attributes.screenshotDisplayType}: ${shots.map((x) => `${x.attributes.fileName}:${x.attributes.assetDeliveryState?.state}`).join(', ')}`);
      }
    }
    return;
  }

  if (cfg.mode === 'ppo') {
    // Product page test with one treatment holding the new screenshots; no new app build needed.
    console.log('primary locale', app.attributes.primaryLocale);
    let exp = (await api('GET', `/v1/apps/${app.id}/appStoreVersionExperimentsV2?limit=20`)).data.find((e) => e.attributes.name === cfg.experimentName);
    if (!exp) {
      exp = (await api('POST', '/v2/appStoreVersionExperiments', { data: { type: 'appStoreVersionExperiments', attributes: { name: cfg.experimentName, platform: 'IOS', trafficProportion: cfg.traffic || 50 }, relationships: { app: { data: { type: 'apps', id: app.id } } } } })).data;
      console.log('created test', exp.id);
    } else console.log('test exists', exp.id, exp.attributes.state);
    let tr = (await api('GET', `/v2/appStoreVersionExperiments/${exp.id}/appStoreVersionExperimentTreatments`)).data[0];
    if (!tr) tr = (await api('POST', '/v1/appStoreVersionExperimentTreatments', { data: { type: 'appStoreVersionExperimentTreatments', attributes: { name: 'New screenshots' }, relationships: { appStoreVersionExperimentV2: { data: { type: 'appStoreVersionExperiments', id: exp.id } } } } })).data;
    console.log('treatment', tr.id);
    let tlocs = (await api('GET', `/v1/appStoreVersionExperimentTreatments/${tr.id}/appStoreVersionExperimentTreatmentLocalizations`)).data;
    for (const loc of cfg.locales || [app.attributes.primaryLocale]) {
      if (!tlocs.find((x) => x.attributes.locale === loc)) {
        tlocs.push((await api('POST', '/v1/appStoreVersionExperimentTreatmentLocalizations', { data: { type: 'appStoreVersionExperimentTreatmentLocalizations', attributes: { locale: loc }, relationships: { appStoreVersionExperimentTreatment: { data: { type: 'appStoreVersionExperimentTreatments', id: tr.id } } } } })).data);
      }
    }
    for (const l of tlocs) {
      console.log('treatment locale', l.attributes.locale);
      for (const [type, dir] of Object.entries(cfg.sets)) {
        const sets = (await api('GET', `/v1/appStoreVersionExperimentTreatmentLocalizations/${l.id}/appScreenshotSets`)).data;
        let set = sets.find((s) => s.attributes.screenshotDisplayType === type);
        if (!set) set = (await api('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: type }, relationships: { appStoreVersionExperimentTreatmentLocalization: { data: { type: 'appStoreVersionExperimentTreatmentLocalizations', id: l.id } } } } })).data;
        await fillSet(set, type, dir, l.attributes.locale);
      }
    }
    await new Promise((r) => setTimeout(r, 40000));
    for (const l of tlocs) {
      const sets = (await api('GET', `/v1/appStoreVersionExperimentTreatmentLocalizations/${l.id}/appScreenshotSets`)).data;
      for (const s of sets) {
        const shots = (await api('GET', `/v1/appScreenshotSets/${s.id}/appScreenshots`)).data;
        console.log(`  ${l.attributes.locale} ${s.attributes.screenshotDisplayType}: ${shots.map((x) => `${x.attributes.imageAsset?.width}x${x.attributes.imageAsset?.height}:${x.attributes.assetDeliveryState?.state}`).join(', ')}`);
      }
    }
    if (cfg.submit) {
      const open = subs.find((x) => x.attributes.state === 'READY_FOR_REVIEW');  // reuse a draft left by a failed run
      const rs = open || (await api('POST', '/v1/reviewSubmissions', { data: { type: 'reviewSubmissions', attributes: { platform: 'IOS' }, relationships: { app: { data: { type: 'apps', id: app.id } } } } })).data;
      if (open) console.log('reusing draft submission', open.id);
      await api('POST', '/v1/reviewSubmissionItems', { data: { type: 'reviewSubmissionItems', relationships: { reviewSubmission: { data: { type: 'reviewSubmissions', id: rs.id } }, appStoreVersionExperimentV2: { data: { type: 'appStoreVersionExperiments', id: exp.id } } } } });
      await api('PATCH', `/v1/reviewSubmissions/${rs.id}`, { data: { type: 'reviewSubmissions', id: rs.id, attributes: { submitted: true } } });
      console.log('submitted for review', rs.id);
    }
    return;
  }

  const v = vers.find((x) => x.attributes.versionString === cfg.version);
  if (!v) throw new Error(`version ${cfg.version} not found`);
  const locs = (await api('GET', `/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data;
  for (const l of locs) {
    for (const [type, dir] of Object.entries(cfg.sets)) {
      const files = fs.readdirSync(dir).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
      const sets = (await api('GET', `/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets`)).data;
      let set = sets.find((s) => s.attributes.screenshotDisplayType === type);
      if (!set) {
        set = (await api('POST', '/v1/appScreenshotSets', { data: { type: 'appScreenshotSets', attributes: { screenshotDisplayType: type }, relationships: { appStoreVersionLocalization: { data: { type: 'appStoreVersionLocalizations', id: l.id } } } } })).data;
      }
      const old = (await api('GET', `/v1/appScreenshotSets/${set.id}/appScreenshots`)).data;
      for (const o of old) await api('DELETE', `/v1/appScreenshots/${o.id}`);
      const ids = [];
      for (const f of files) {
        const buf = fs.readFileSync(path.join(dir, f));
        const name = `stayodds-${type.toLowerCase()}-${f}`;
        const shot = (await api('POST', '/v1/appScreenshots', { data: { type: 'appScreenshots', attributes: { fileName: name, fileSize: buf.length }, relationships: { appScreenshotSet: { data: { type: 'appScreenshotSets', id: set.id } } } } })).data;
        for (const op of shot.attributes.uploadOperations) {
          const part = buf.subarray(op.offset, op.offset + op.length);
          const headers = Object.fromEntries((op.requestHeaders || []).map((h) => [h.name, h.value]));
          const r = await fetch(op.url, { method: op.method, headers, body: part });
          if (!r.ok) throw new Error(`upload part ${f} -> ${r.status}`);
        }
        const md5 = crypto.createHash('md5').update(buf).digest('hex');
        await api('PATCH', `/v1/appScreenshots/${shot.id}`, { data: { type: 'appScreenshots', id: shot.id, attributes: { uploaded: true, sourceFileChecksum: md5 } } });
        ids.push(shot.id);
        console.log(`  ${l.attributes.locale} ${type} uploaded ${f}`);
      }
      await api('PATCH', `/v1/appScreenshotSets/${set.id}/relationships/appScreenshots`, { data: ids.map((id) => ({ type: 'appScreenshots', id })) });
    }
  }
  // wait for Apple to process, then report
  await new Promise((r) => setTimeout(r, 30000));
  for (const l of locs.slice(0, 1)) {
    const sets = (await api('GET', `/v1/appStoreVersionLocalizations/${l.id}/appScreenshotSets`)).data;
    for (const s of sets) {
      const shots = (await api('GET', `/v1/appScreenshotSets/${s.id}/appScreenshots`)).data;
      console.log(`  ${l.attributes.locale} ${s.attributes.screenshotDisplayType}: ${shots.map((x) => x.attributes.assetDeliveryState?.state).join(',')}`);
    }
  }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
