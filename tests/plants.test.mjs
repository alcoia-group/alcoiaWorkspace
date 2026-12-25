import test from 'node:test';
import assert from 'node:assert/strict';
import { plantsLine, growthLine } from '../src/lib/plants.js';

test('the line above a reading counts ideas and says what wants a check', () => {
  const i = (stage, needsCheck = false) => ({ stage, needsCheck });
  assert.equal(plantsLine([i(0), i(0)]), '2 ideas in this reading.');
  assert.equal(plantsLine([i(1), i(3, true), i(2)]), '3 ideas in this reading. 2 growing, 1 needs a check.');
});
test('what an answer did, never with a number', () => {
  assert.equal(growthLine({ idea: 'Demand', from: 2, stage: 3 }), 'Demand grew: Sprout to Young plant.');
  assert.equal(growthLine({ idea: 'Demand', from: 2, stage: 2 }), 'Demand grew a little (Sprout).');
  assert.equal(growthLine({ idea: 'Demand', from: 0, stage: 1 }), 'Demand: a seed. It grows when you answer on your own.');
  assert.equal(growthLine(null), null);
});
