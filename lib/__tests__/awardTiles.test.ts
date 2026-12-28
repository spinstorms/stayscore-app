import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { onePerAward, withoutAwardRepeats } from '../awardTiles.ts';

const A = (awardBody: string, label: string, year = '2026', sourceUrl = 'https://x.com/a') => ({ awardBody, label, year, sourceUrl }) as any;
const E = (sourceName: string, normalized100: number | null, sourceUrl: string) => ({ sourceName, normalized100, sourceUrl }) as any;

test('one tile for each award body, the exact and newest one', () => {
  assert.deepEqual(onePerAward([A("The World's 50 Best Hotels", "World's 50 Best Hotels"), A("The World's 50 Best Hotels", 'No. 32 in the World (2026)')]).map((a: any) => a.label), ['No. 32 in the World (2026)']);
  assert.deepEqual(onePerAward([A('Forbes Travel Guide', 'Forbes Five-Star', '2025'), A('Forbes Travel Guide', 'Forbes Four-Star', '2026')]).map((a: any) => a.label), ['Forbes Four-Star']);
  assert.equal(onePerAward([A('MICHELIN Guide', '3 MICHELIN Keys'), A('Forbes Travel Guide', 'Forbes Five-Star'), A('Local prize', 'x'), A('Local prize', 'y')]).length, 4);
});
test('an award said again as a critic is left out; another page of theirs stays', () => {
  const aw = [A('LaListe', 'LaListe Top 1000 2026: 99.5/100', '2026', 'https://www.laliste.com/p'), A('Forbes Travel Guide', 'Forbes Five-Star', '2026', 'https://www.forbestravelguide.com/hotels/a/')];
  const kept = withoutAwardRepeats([E('La Liste 2026', 99.5, 'https://timeout.com/n'), E('Forbes Travel Guide', null, 'https://forbestravelguide.com/hotels/a'), E('Forbes Travel Guide', null, 'https://stories.forbestravelguide.com/b'), E('Forbes', null, 'https://forbes.com/c'), E('The Telegraph', 100, 'https://t.co/d')], aw);
  assert.deepEqual(kept.map((x: any) => x.sourceUrl), ['https://stories.forbestravelguide.com/b', 'https://forbes.com/c', 'https://t.co/d']);
});
