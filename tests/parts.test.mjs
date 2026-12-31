import test from 'node:test';
import assert from 'node:assert/strict';
import { nextLine, partAt, partsOf } from '../src/lib/parts.js';

const words = (n, w = 'word') => Array.from({ length: n }, () => w).join(' ');
const p = (n, w) => ({ type: 'paragraph', runs: [{ text: words(n, w) }] });
const h = (text) => ({ type: 'heading', level: 2, runs: [{ text }] });
const doc = (...blocks) => ({ format: 'docx', pages: [{ blocks }] });
const covers = (parts, total) => {
  assert.equal(parts[0].start, 0);
  assert.equal(parts.at(-1).end, total - 1);
  parts.slice(1).forEach((x, i) => assert.equal(x.start, parts[i].end + 1));
};

test('a part ends at a heading once enough is read, and the heading opens the next one', () => {
  const parts = partsOf(doc(h('One'), p(500), p(500), h('Two'), p(600), p(500), h('Three'), p(900)), { wpm: 200 });
  covers(parts, 8);
  assert.deepEqual(parts.map((x) => x.title), ['One', 'Two', 'Three']);
});

test('without headings it still ends, never inside a paragraph and never just after a heading', () => {
  const plain = partsOf(doc(...Array.from({ length: 30 }, () => p(150))), { wpm: 200 });
  covers(plain, 30);
  assert.equal(plain.length, 4);
  assert.ok(plain.every((x) => x.words >= 900 && x.words <= 1500));
  const late = doc(p(100), h('A'), p(1800), h('B'), p(1800));
  for (const x of partsOf(late, { wpm: 200 }).slice(0, -1)) assert.notEqual(late.pages[0].blocks[x.end].type, 'heading');
});

test('a short tail joins the part before it, and a short reading is not cut', () => {
  const parts = partsOf(doc(h('One'), p(1000), h('Two'), p(1100), h('End'), p(60)), { wpm: 200 });
  assert.equal(parts.length, 2);
  covers(parts, 6);
  assert.deepEqual(partsOf(doc(h('One'), p(500), h('Two'), p(300)), { wpm: 200 }), []);
});

test('a slower reader gets shorter parts', () => {
  const d = doc(...Array.from({ length: 40 }, () => p(100)));
  assert.ok(partsOf(d, { wpm: 120 }).length > partsOf(d, { wpm: 300 }).length);
});

test('a PDF is cut by pages; slides and a PDF of unknown length are not cut', () => {
  const parts = partsOf({ format: 'pdf', pageCount: 12 }, { wpm: 200, wordCount: 4800 });
  covers(parts, 12);
  assert.deepEqual(nextLine(parts[1]), { label: 'Next', text: `pages ${parts[1].start + 1} to ${parts[1].end + 1}` });
  assert.deepEqual(partsOf({ format: 'pdf', pageCount: 12 }, { wpm: 200 }), []);
  assert.deepEqual(partsOf({ format: 'pptx', slides: [{}, {}] }, { wpm: 200, wordCount: 9000 }), []);
});

test('the part follows from the place, and what comes next is the document\'s own words', () => {
  const parts = partsOf(doc(h('One'), p(1000), h('Two'), p(1100)), { wpm: 200 });
  assert.deepEqual([0, 1, 2, 3].map((i) => partAt(parts, i)), [0, 0, 1, 1]);
  assert.equal(nextLine(parts[1]).text, 'Two');
  assert.match(nextLine({ title: null, opening: 'It begins' }).text, /It begins/);
});

test('one long section is split evenly, and time for help cards makes parts shorter', () => {
  const d = doc(h('One'), ...Array.from({ length: 20 }, () => p(120)), h('Two'), p(1000));
  const parts = partsOf(d, { wpm: 200 });
  assert.deepEqual(parts.map((x) => x.title), ['One', null, 'Two']);
  assert.ok(Math.abs(parts[0].words - parts[1].words) <= 121);
  assert.ok(partsOf(doc(...Array.from({ length: 40 }, () => p(100))), { wpm: 200, help: true }).length >= partsOf(doc(...Array.from({ length: 40 }, () => p(100))), { wpm: 200 }).length);
});
