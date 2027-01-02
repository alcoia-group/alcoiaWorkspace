import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LINK_RESULT, plainAnswer } from '../src/lib/ownLinks.js';

test('the plain answer says only what is true', () => {
  assert.deepEqual(plainAnswer({ state: 'not_enough', nowAlone: [] }), []);
  assert.deepEqual(plainAnswer({ state: 'not_clear', nowAlone: [] }), []); // never "you needed more help"
  assert.deepEqual(plainAnswer(undefined), []); // an older server
  assert.deepEqual(plainAnswer({ state: 'not_clear', nowAlone: ['a', 'b', 'c', 'd', 'e', 'f'] }), ['Six ideas you once found hard, you now get right on your own.']);
  const [only] = plainAnswer({ state: 'less_help', before: { readings: 2, outOfTen: 5 }, now: { readings: 2, outOfTen: 1 }, nowAlone: [] });
  assert.match(only, /In two recent readings you needed it on about one in ten parts; in two earlier ones/);
});

test('a link the readings do not settle is never called wrong', () => {
  assert.doesNotMatch(LINK_RESULT.open, /wrong|not right|incorrect/i);
});
