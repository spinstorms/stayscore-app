import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-ignore a plain JS helper
import { load } from './helpers/appModules.mjs';

const { movedKeys } = load('tripCalendar');

test('a trip moved by a week takes the place of its old calendar entries', () => {
  assert.deepEqual(movedKeys(['stay:novotel:2027-01-15', 'leg:arrival:2027-01-14'], ['stay:novotel:2027-01-22', 'leg:arrival:2027-01-21']), {
    'stay:novotel:2027-01-22': 'stay:novotel:2027-01-15',
    'leg:arrival:2027-01-21': 'leg:arrival:2027-01-14',
  });
});

test('nothing moved, a new hotel, or another flight takes nothing', () => {
  assert.deepEqual(movedKeys(['stay:a:2027-01-15'], ['stay:a:2027-01-15', 'stay:b:2027-01-18', 'leg:arrival#1:2027-01-14']), {});
});

test('the same hotel twice: each keeps its own entry, and one still in the plan is never taken', () => {
  assert.deepEqual(movedKeys(['stay:a:2027-01-15', 'stay:a:2027-01-25'], ['stay:a:2027-01-16', 'stay:a:2027-01-26']), {
    'stay:a:2027-01-16': 'stay:a:2027-01-15',
    'stay:a:2027-01-26': 'stay:a:2027-01-25',
  });
  assert.deepEqual(movedKeys(['stay:a:2027-01-15'], ['stay:a:2027-01-15', 'stay:a:2027-01-20']), {});
});
