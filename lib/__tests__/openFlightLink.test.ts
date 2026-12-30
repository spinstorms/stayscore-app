import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore run by node, which needs the .ts
import { openFlightLink } from '../openFlightLink.ts';

test('a flight card opens its own flight', () => {
  assert.equal(openFlightLink({ carrier: 'am 8', date: '2026-12-29' }), 'stayodds://flights?carrier=AM8&date=2026-12-29');
  assert.equal(openFlightLink({ carrier: 'TG 911' }), 'stayodds://flights?carrier=TG911');
  assert.equal(openFlightLink({}), 'stayodds://flights');
});
