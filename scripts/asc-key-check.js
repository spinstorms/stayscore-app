// Prints which App Store Connect key ID the saved .p8 (EXPO_ASC_API_KEY_P8 secret) belongs to. Never prints the key.
const crypto = require('crypto');
const https = require('https');
const p8 = (process.env.ASC_P8 || '').replace(/\r/g, '').trim();
const issuer = '69a6de86-ba6b-47e3-e053-5b8c7c11a4d1';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
console.log('p8 looks like a private key:', /BEGIN PRIVATE KEY/.test(p8) && /END PRIVATE KEY/.test(p8), 'lines:', p8.split('\n').length);
let key;
try { key = crypto.createPrivateKey(p8); console.log('key parses: yes'); } catch (e) { console.log('key parses: NO', e.message); process.exit(0); }
const call = (kid) => new Promise((res) => {
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'ES256', kid, typ: 'JWT' });
  const body = b64({ iss: issuer, iat: now, exp: now + 600, aud: 'appstoreconnect-v1' });
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  https.get({ host: 'api.appstoreconnect.apple.com', path: '/v1/apps?limit=1', headers: { Authorization: `Bearer ${head}.${body}.${sig}` } }, (r) => { r.resume(); res(r.statusCode); }).on('error', () => res('error'));
});
(async () => { for (const kid of ['MRP6H63ULN', 'S7RMAV38G3']) console.log(kid, '->', await call(kid)); })();
