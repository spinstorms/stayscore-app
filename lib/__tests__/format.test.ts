import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore
import { fmtNum, fmtNumEn, setNumberLanguage } from '../format.ts';

test('thousands and decimals the way each language writes them', () => {
  const at = (l: string) => { setNumberLanguage(l); return `${fmtNum(4000)}+ ${fmtNum(1234567.5)} ${fmtNum(-12)}`; };
  assert.equal(at('de'), '4.000+ 1.234.567,5 -12');
  assert.equal(at('fr'), '4\u00a0000+ 1\u00a0234\u00a0567,5 -12');
  assert.equal(at('ja'), '4,000+ 1,234,567.5 -12');
  setNumberLanguage('de');
  assert.equal(fmtNumEn(4000), '4,000');
  assert.equal(at('en'), '4,000+ 1,234,567.5 -12');
});
