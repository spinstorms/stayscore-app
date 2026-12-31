import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import nacl from 'tweetnacl';
// @ts-ignore node --test reads the .ts file directly
import { openMail, publicKeyOf, secretFrom, sha256Hex, toBase64 } from '../tripMailCrypto.ts';

const seal = (body: string, pub: Uint8Array) => {
  const k = nacl.box.keyPair();
  const n = nacl.randomBytes(24);
  return Buffer.concat([k.publicKey, n, nacl.box(new Uint8Array(Buffer.from(body)), n, pub, k.secretKey)]).toString('base64');
};
const secret = () => secretFrom(Array.from({ length: 6 }, () => randomUUID()).join(''));

test('sha256 matches the real one, at every awkward length', () => {
  for (const s of ['', 'abc', 'é東京', ...Array.from({ length: 140 }, (_, i) => 'x'.repeat(i))]) {
    assert.equal(sha256Hex(s), createHash('sha256').update(s).digest('hex'));
  }
});

test('only the phone it was sent to can open a mail', () => {
  const mine = secret();
  const text = 'Hôtel 東京 🛫 '.repeat(4000);
  const box = seal(JSON.stringify({ v: 1, from: 'a@example.com', subject: 'Réservation', date: '2026-12-31', text }), publicKeyOf(mine));
  assert.equal(openMail(box, mine)?.text, text);
  assert.equal(openMail(box, mine)?.subject, 'Réservation');
  assert.equal(openMail(box, secret()), null);
  const bent = Buffer.from(box, 'base64');
  bent[bent.length - 1] ^= 1;
  assert.equal(openMail(toBase64(new Uint8Array(bent)), mine), null);
  assert.equal(openMail('rubbish', mine), null);
});

test('refuses weak randomness', () => assert.throws(() => secretFrom('short')));
