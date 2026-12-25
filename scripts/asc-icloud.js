// Is iCloud switched on for com.stayodds.app in the Apple developer account? With TURN_ON=1 it switches it on (Oliver said yes,
// 25 Dec 2026, for the Passport through the person's own iCloud). Changes nothing else and never prints the key.
const crypto = require('crypto');
const key = crypto.createPrivateKey((process.env.ASC_P8 || '').replace(/\r/g, '').trim());
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
async function api(method, p, body) {
  const now = Math.floor(Date.now() / 1000);
  const t = `${b64({ alg: 'ES256', kid: 'MRP6H63ULN', typ: 'JWT' })}.${b64({ iss: '69a6de86-ba6b-47e3-e053-5b8c7c11a4d1', iat: now, exp: now + 600, aud: 'appstoreconnect-v1' })}`;
  const sig = crypto.sign('sha256', Buffer.from(t), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  const r = await fetch(`https://api.appstoreconnect.apple.com${p}`, { method, headers: { Authorization: `Bearer ${t}.${sig}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const s = await r.text();
  if (!r.ok) throw new Error(`${method} ${p} -> ${r.status} ${s.slice(0, 1500)}`);
  return s ? JSON.parse(s) : {};
}
(async () => {
  const ids = (await api('GET', '/v1/bundleIds?filter[identifier]=com.stayodds.app&limit=50')).data;
  const app = ids.find((x) => x.attributes.identifier === 'com.stayodds.app');
  const list = async () => (await api('GET', `/v1/bundleIds/${app.id}/bundleIdCapabilities`)).data.map((c) => c.attributes.capabilityType).sort();
  const before = await list();
  console.log('before:', before.join(', '));
  if (process.env.TURN_ON === '1' && !before.includes('ICLOUD')) {
    await api('POST', '/v1/bundleIdCapabilities', { data: { type: 'bundleIdCapabilities', attributes: { capabilityType: 'ICLOUD', settings: [{ key: 'ICLOUD_VERSION', options: [{ key: 'XCODE_6' }] }] }, relationships: { bundleId: { data: { type: 'bundleIds', id: app.id } } } } });
    console.log('after: ', (await list()).join(', '));
  }
  const p = (await api('GET', `/v1/bundleIds/${app.id}/profiles?limit=50`)).data;
  for (const x of p) console.log('profile:', x.attributes.profileType, x.attributes.profileState, String(x.attributes.createdDate || '').slice(0, 10));
})().catch((e) => { console.error(e.message); process.exit(1); });
