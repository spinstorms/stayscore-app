import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

// payload.ts pulls in the whole app, so the one function is lifted out of it
const src = readFileSync(new URL('../payload.ts', import.meta.url), 'utf8');
const body = /export (function plainText[\s\S]*?\n})/.exec(src)![1];
const plainText = new Function(`${stripTypeScriptTypes(body)}; return plainText;`)() as (v: string) => string;

test('web page code reads as the letters it stands for', () => {
  assert.equal(plainText('Aman&#x27;s resort on Phuket&#39;s beach'), "Aman's resort on Phuket's beach");
  assert.equal(plainText('Bed &amp; breakfast'), 'Bed & breakfast');
  assert.equal(plainText('Bangkok&amp;#x27;s river'), "Bangkok's river");
});
test('ordinary words with an & stay as they are', () => {
  assert.equal(plainText('Food & drink; AT&T'), 'Food & drink; AT&T');
  assert.equal(plainText('R&unknown; x'), 'R&unknown; x');
});
