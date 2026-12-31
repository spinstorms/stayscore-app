import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore: plain JavaScript, loads the app's files as the phone does
import { load } from './helpers/appModules.mjs';
const { goesTo } = load('tripPlace');
const fly = (fromCode: string, toCode: string) => ({ mode: 'flight', carrier: 'QF 2', fromCode, toCode, date: '2027-01-15' });
const code = (meta: any, name?: string) => goesTo(meta, name)?.code ?? null;

test('a trip shows where it goes, even when its only flight was saved as the way home', () => {
  assert.equal(code({ arrivalLeg: fly('LHR', 'SIN') }, 'London to Singapore'), 'SIN');
  assert.equal(code({ departureLeg: fly('LHR', 'SIN') }, 'London to Singapore'), 'SIN');
});
test('a real flight home still means the place it leaves', () => {
  assert.equal(code({ departureLeg: fly('SIN', 'LHR') }, 'Our honeymoon'), 'SIN');
  assert.equal(code({ departureLeg: fly('SIN', 'LHR') }, 'Singapore'), 'SIN');
  assert.equal(code({ arrivalLeg: fly('LHR', 'SIN'), departureLeg: fly('SIN', 'LHR') }, 'Singapore to London'), 'SIN');
});
test('a trip with no flight left goes by its name', () => assert.equal(code({}, 'Helsinki to Bangkok'), 'BKK'));
