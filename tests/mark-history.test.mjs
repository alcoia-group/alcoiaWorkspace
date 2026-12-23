import test from 'node:test';
import assert from 'node:assert/strict';
import { historyReducer, startHistory } from '../src/lib/markHistory.js';
import { strokePath, worthKeeping } from '../src/lib/shapes.js';

const empty = { items: [], strokes: [], stickies: [], notes: [], texts: [], bookmarks: [] };
const add = (h, id, at) => historyReducer(h, { type: 'change', at, change: (m) => ({ ...m, items: [...m.items, { id }] }) });

test('two marks made quickly are two undo steps, and redo brings them back', () => {
  let h = add(add(startHistory(empty), 'a', 1000), 'b', 1010);
  h = historyReducer(h, { type: 'undo' });
  assert.deepEqual(h.now.items.map((i) => i.id), ['a']);
  h = historyReducer(h, { type: 'undo' });
  assert.equal(h.now.items.length, 0);
  h = historyReducer(historyReducer(h, { type: 'redo' }), { type: 'redo' });
  assert.deepEqual(h.now.items.map((i) => i.id), ['a', 'b']);
});

test('typing in a note is one step, and a pause starts a new one', () => {
  const type = (h, text, at) => historyReducer(h, { type: 'change', at, change: (m) => ({ ...m, notes: [{ id: 'n', text }] }) });
  let h = startHistory({ ...empty, notes: [{ id: 'n', text: '' }] });
  h = type(type(type(h, 'a', 1000), 'ab', 1100), 'abc', 1200);
  h = type(h, 'abc d', 9000);
  h = historyReducer(h, { type: 'undo' });
  assert.equal(h.now.notes[0].text, 'abc');
  h = historyReducer(h, { type: 'undo' });
  assert.equal(h.now.notes[0].text, '');
});

test('a new change after undo drops the redo steps', () => {
  let h = historyReducer(add(startHistory(empty), 'a', 1), { type: 'undo' });
  h = add(h, 'c', 2);
  assert.equal(h.future.length, 0);
  assert.equal(historyReducer(h, { type: 'redo' }), h);
});

test('shapes: old freehand strokes still draw, boxes close, a click draws nothing', () => {
  assert.equal(strokePath({ points: [[0, 0], [0.5, 0.5]] }), 'M0.0000 0.0000 L0.5000 0.5000');
  assert.match(strokePath({ shape: 'box', points: [[0.1, 0.1], [0.4, 0.3]] }), /Z$/);
  assert.equal((strokePath({ shape: 'arrow', points: [[0.1, 0.1], [0.4, 0.3]], ratio: 0.7 }).match(/M/g)).length, 2);
  assert.equal(worthKeeping({ shape: 'box', points: [[0.1, 0.1], [0.1, 0.1]] }), false);
});
