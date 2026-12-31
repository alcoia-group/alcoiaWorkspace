import test from 'node:test';
import assert from 'node:assert/strict';
import { switchOwner } from '../src/lib/deviceOwner.js';

function store(init) {
  const m = new Map(Object.entries(init));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i], getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), all: () => Object.fromEntries(m) };
}

test('the next person on a shared computer does not see the last one\'s notes, and gets their own back', () => {
  const s = store({ 'alcoia_workspace_marks_a:1': 'ana notes', alcoia_assignments_session: 'tok' });
  switchOwner('Ana@x.edu', s); // first sign-in since this exists: what is here is hers
  assert.equal(s.getItem('alcoia_workspace_marks_a:1'), 'ana notes');
  switchOwner('ben@x.edu', s);
  assert.equal(s.getItem('alcoia_workspace_marks_a:1'), null);
  assert.equal(s.getItem('alcoia_assignments_session'), 'tok');
  s.setItem('alcoia_workspace_marks_a:1', 'ben notes');
  switchOwner('ana@x.edu', s);
  assert.equal(s.getItem('alcoia_workspace_marks_a:1'), 'ana notes');
  switchOwner('ben@x.edu', s);
  assert.equal(s.getItem('alcoia_workspace_marks_a:1'), 'ben notes');
  switchOwner(null, s);
  assert.equal(s.getItem('alcoia_workspace_marks_a:1'), 'ben notes');
});
