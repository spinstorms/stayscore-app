import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts ending
import { findByWeather } from '../weatherFinder.ts';

const row = (place: string, h: number, r: number, more = {}) => ({ place, country: '', id: place, hotel: '', h: Array(12).fill(h), r: Array(12).fill(r), p: null, ...more });
const wx = [row('Wet', 31, 300), row('Dry', 31, 5, { sea: Array(12).fill(28) }), row('Snowy', -4, 30), row('Cheap', 26, 20, { p: Array(12).fill(-30) })] as never;
const names = (x: { place: string }[]) => x.map((y) => y.place);

test('hot, driest first', () => assert.deepEqual(names(findByWeather(wx, 1, 'hot', [])), ['Dry', 'Wet']));
test('a wish leaves out a place with no record of it', () => assert.deepEqual(names(findByWeather(wx, 1, null, ['sea'])), ['Dry']));
test('wishes add up', () => assert.deepEqual(names(findByWeather(wx, 1, 'hot', ['dry', 'price'])), []));
test('cold means cold', () => assert.deepEqual(names(findByWeather(wx, 1, 'cold', [])), ['Snowy']));
test('cheaper than usual', () => assert.deepEqual(names(findByWeather(wx, 1, null, ['price'])), ['Cheap']));
