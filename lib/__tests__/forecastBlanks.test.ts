import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore the test loader is plain JavaScript
import { load } from './helpers/appModules.mjs';

const { forecastDays } = load('packing') as typeof import('../packing');

test('days the forecast sends empty are left out, never shown as 0 degrees', () => {
  const got = forecastDays({ time: ['2027-01-15', '2027-01-16', '2027-01-17'], temperature_2m_max: [1.9, null, null], temperature_2m_min: [-1.3, null, null], precipitation_probability_max: [40, null, null], uv_index_max: [0.4, null, null], weather_code: [73, null, null] });
  assert.deepEqual(got.map((d) => d.date), ['2027-01-15']);
});
test('a real 0 degrees stays', () => assert.equal(forecastDays({ time: ['2027-01-15'], temperature_2m_max: [0], temperature_2m_min: [0], weather_code: [3] }).length, 1));
