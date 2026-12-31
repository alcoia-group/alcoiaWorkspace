import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_SIZES, sizeName, aheadOf, lastTimeLine, nextLine, partAt } from '../src/lib/parts.js';

const part = (start, end, more = {}) => ({ start, end, words: 900, minutes: 6, title: null, ideas: [], opening: null, pages: null, ...more });

test('the part follows from the place', () => {
  const parts = [part(0, 1), part(2, 3)];
  assert.deepEqual([0, 1, 2, 3].map((i) => partAt(parts, i)), [0, 0, 1, 1]);
});

test('what is ahead is only what has not been opened', () => {
  const parts = [part(0, 1, { unitIds: ['a'] }), part(2, 3, { unitIds: ['b', 'c'] }), part(4, 5)];
  assert.deepEqual([...aheadOf(parts, 0)], ['b', 'c']);
  assert.deepEqual([...aheadOf(parts, 1)], []);
});

test('what comes next: its heading, its idea, how it starts, its pages', () => {
  assert.equal(nextLine(part(0, 1, { title: 'Why', ideas: ['base rate'], opening: 'It' })).text, 'Why');
  assert.equal(nextLine(part(0, 1, { ideas: ['base rate'], opening: 'It' })).text, 'base rate');
  assert.equal(nextLine(part(0, 1, { opening: 'It begins', pages: [1, 2] })).text, '“It begins”');
  assert.equal(nextLine(part(0, 1, { pages: [4, 6] })).text, 'pages 4 to 6');
  assert.equal(nextLine(part(0, 1, { pages: [4, 4] })).text, 'page 4');
});

test('"last time" is for someone who has been away, and only when there is something before', () => {
  const now = 10_000_000;
  const parts = [part(0, 1, { ideas: ['chance variation', 'regression'], title: 'One' }), part(2, 3, { title: 'Two' }), part(4, 5)];
  assert.equal(lastTimeLine(parts, 1, now - 3_600_000, now), 'chance variation, regression');
  assert.equal(lastTimeLine(parts, 2, now - 3_600_000, now), 'Two');
  assert.equal(lastTimeLine(parts, 1, now - 60_000, now), null);
  assert.equal(lastTimeLine(parts, 0, now - 3_600_000, now), null);
  assert.equal(lastTimeLine(parts, 1, null, now), null);
});

test('a part is named by its size, and by the idea when the document has no headings', () => {
  assert.equal(sizeName('section', 'headings'), 'One section');
  assert.equal(sizeName('section', 'ideas'), 'One idea');
  assert.deepEqual(ALL_SIZES.map((s) => Boolean(sizeName(s))), [true, true, true, true, true]);
});
