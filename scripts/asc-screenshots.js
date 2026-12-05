// App Store screenshots through the App Store Connect API (key: EXPO_ASC_API_KEY_P8 secret).
// Config: store/asc-screenshots.json  { "mode": "status" | "upload", "version": "1.3.0", "sets": { "APP_IPHONE_67": "promo-artwork/final-v3/iphone-6.9" } }
// status: lists every App Store version, its state and the screenshot sets (type, count, first image size/name).
// upload: replaces the screenshots in each listed set of that version (all its localizations), in file-name order.
// Never prints the key.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'store', 'asc-screenshots.json'), 'utf8'));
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
  if (!r.ok) throw new Error(`${method} ${p} -> ${r.status} ${t.slice(0, 600)}`);
  return t ? JSON.parse(t) : {};
}

async function main() {
  const app = (await api('GET', `/v1/apps?filter[bundleId]=${BUNDLE}`)).data[0];
  console.log('app', app.id, app.attributes.name);
  const vers = (await api('GET', `/v1/apps/${app.id}/appStoreVersions?filter[platform]=IOS&limit=10`)).data;
  for (const v of vers) console.log('version', v.attributes.versionString, v.attributes.appStoreState || v.attributes.appVersionState, v.id);

  if (cfg.mode === 'status') {
    for (const v of vers.slice(0, 1)) {
      const locs = (await api('GET', `/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations`)).data;
      for (const l of locs) {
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
