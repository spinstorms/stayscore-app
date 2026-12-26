import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { FULL_REFRESH_MS, keepSavedList } from '../dataRefresh.ts';

const now = Date.parse('2026-12-26T19:00:00Z');
const day = 86400000;
test('the same version is not downloaded again', () => {
  assert.equal(keepSavedList({ savedVersion: 'a', siteVersion: 'a', fullAt: now - day, now }), true);
});
test('a new version, no version or an unreachable site downloads the list', () => {
  assert.equal(keepSavedList({ savedVersion: 'a', siteVersion: 'b', fullAt: now - day, now }), false);
  assert.equal(keepSavedList({ savedVersion: null, siteVersion: 'a', fullAt: now - day, now }), false);
  assert.equal(keepSavedList({ savedVersion: 'a', siteVersion: null, fullAt: now - day, now }), false);
});
test('once a week the list is fetched anyway, and a clock set back does not keep it for ever', () => {
  assert.equal(keepSavedList({ savedVersion: 'a', siteVersion: 'a', fullAt: now - FULL_REFRESH_MS, now }), false);
  assert.equal(keepSavedList({ savedVersion: 'a', siteVersion: 'a', fullAt: now + day, now }), false);
  assert.equal(keepSavedList({ savedVersion: 'a', siteVersion: 'a', fullAt: null, now }), false);
});
