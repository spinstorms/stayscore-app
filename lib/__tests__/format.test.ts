import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore
import { fmtNum, fmtNumEn, setNumberLanguage, wholeFacts, placeName } from '../format.ts';

test('thousands and decimals the way each language writes them', () => {
  const at = (l: string) => { setNumberLanguage(l); return `${fmtNum(4000)}+ ${fmtNum(1234567.5)} ${fmtNum(-12)}`; };
  assert.equal(at('de'), '4.000+ 1.234.567,5 -12');
  assert.equal(at('fr'), '4\u00a0000+ 1\u00a0234\u00a0567,5 -12');
  assert.equal(at('ja'), '4,000+ 1,234,567.5 -12');
  setNumberLanguage('de');
  assert.equal(fmtNumEn(4000), '4,000');
  assert.equal(at('en'), '4,000+ 1,234,567.5 -12');
});

test('a wrapped line never breaks inside a short fact', () => {
  assert.equal(wholeFacts('10 to 26 Jul 2027 \u00b7 5 hotels \u00b7 16 nights'), '10 to 26 Jul 2027\u00a0\u00b7 5\u00a0hotels\u00a0\u00b7 16\u00a0nights');
  assert.equal(wholeFacts('16 nights in Bali'), '16 nights in Bali');
});

test('a typed place is written as a name', () => {
  assert.deepEqual(['bali', 'koh samui', 'isle of skye', 'the maldives', 'W Maldives', 'são paulo'].map(placeName), ['Bali', 'Koh Samui', 'Isle of Skye', 'The Maldives', 'W Maldives', 'São Paulo']);
});
