import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { hotelsInVideo } from '../videoMatch.ts';
import type { Hotel, VideoItem } from '../types';

const hotel = (id: string, name: string, more: object = {}) => ({ id, name, ...more }) as unknown as Hotel;
const video = (title: string, id = 'zzzzzzzzzzz') => ({ id, title, url: `https://www.youtube.com/shorts/${id}` }) as unknown as VideoItem;
const ids = (v: VideoItem, l: Hotel[]) => hotelsInVideo(v, l).map((h) => h.id);
const list = [
  hotel('hadahaa', 'Park Hyatt Maldives Hadahaa', { visitedByUs: true }),
  hotel('ritz', 'The Ritz-Carlton, Bangkok'),
  hotel('film', 'Aman Tokyo', { videoId: 'abcdefghijk' }),
  hotel('review', 'Some Hotel', { youtubeReviews: [{ sourceUrl: 'https://youtu.be/revrevrevre' }] }),
  hotel('short', 'Nihi', { shorts: [{ id: 'shoshoshosh', url: '' }] }),
];

test('a video finds its hotel by its own film, Short or review first', () => {
  assert.deepEqual(ids(video('Park Hyatt Maldives', 'abcdefghijk'), list), ['film']);
  assert.deepEqual(ids(video('x', 'revrevrevre'), list), ['review']);
  assert.deepEqual(ids(video('x', 'shoshoshosh'), list), ['short']);
});

test('else by the name in its title, by its first three words or a hashtag', () => {
  assert.deepEqual(ids(video('Morning from Park Hyatt Maldives'), list), ['hadahaa']);
  assert.deepEqual(ids(video('Wow #Parkhyattmaldives'), list), ['hadahaa']);
  assert.deepEqual(ids(video('A night at The Ritz-Carlton'), list), ['ritz']);
  assert.deepEqual(ids(video('Nihi'), list), []);
});

test('our own stays come first and there are never more than three', () => {
  const same = [1, 2, 3, 4].map((n) => hotel(`h${n}`, 'Six Senses', { visitedByUs: n === 4 }));
  assert.deepEqual(ids(video('Six Senses tour'), same), ['h4', 'h1', 'h2']);
});
