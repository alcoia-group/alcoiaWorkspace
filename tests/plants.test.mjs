import test from 'node:test';
import assert from 'node:assert/strict';
import { plantsLine, growthLine, readingStage } from '../src/lib/plants.js';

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

test('the end of a reading says what the reader did, never how long they looked', async () => {
  const { pickLeftOpen, REASON_WORDS } = await import('../src/lib/leftOpen.js');
  const parts = [{ unitId: 'a', reason: 'missed' }, { unitId: 'b', reason: 'slow' }, { unitId: 'c', reason: 'slow' }, { unitId: 'd', reason: 'skimmed' }, { unitId: 'e', reason: 'skipped' }];
  assert.deepEqual(pickLeftOpen(parts).map((p) => p.unitId), ['a', 'e', 'b', 'c']);
  assert.doesNotMatch(Object.values(REASON_WORDS).join(' '), /quick|long|slow|fast/i);
});

test('the plant for a whole reading is as far as two out of three ideas', () => {
  assert.equal(readingStage([0, 0, 0]), 0);
  assert.equal(readingStage([5, 0, 0]), 1); // one idea far ahead is still only a seed for the reading
  assert.equal(readingStage([2, 2, 0]), 2);
  assert.equal(readingStage([5, 5, 3]), 5);
  assert.equal(readingStage([5, 3, 3]), 3);
});
