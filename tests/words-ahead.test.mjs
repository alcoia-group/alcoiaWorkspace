import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wordsAhead } from '../src/lib/wordsAhead.js';
import { leftOf } from '../src/lib/resume.js';

const words = (n) => Array(n).fill('word').join(' ');

test('a two-column PDF: the time left goes down within a page, one column after the other', () => {
  // page 1: two paragraphs in the left column, two in the right; page 2: one more, then the sources
  const content = { format: 'pdf', paragraphs: [words(100), words(100), words(100), words(100), words(100), 'References', words(400)], paragraphKinds: [null, null, null, null, null, 'heading', null], textMap: [[[0, 9], [1, 9], [2, 9], [3, 9]], [[3, 2], [4, 9], [5, 1], [6, 30]]] };
  const w = wordsAhead(content);
  assert.deepEqual([w.ahead(0), w.ahead(0, 1), w.ahead(0, 2), w.ahead(0, 3), w.ahead(1)], [1, 0.8, 0.6, 0.4, 0.2]);
  assert.equal(w.ahead(1, 5), 0); // nothing but sources is left
});

test('a paragraph far from the page on the screen is an old one, and is not used', () => {
  const content = { format: 'pdf', paragraphs: [words(10), words(10), words(10), words(10)], paragraphKinds: [], textMap: [[[0, 1]], [[1, 1]], [[2, 1]], [[3, 1]]] };
  assert.equal(wordsAhead(content).ahead(3, 0), 0.25);
});

test('Word, EPUB and slides go by words too, not by how many blocks there are', () => {
  const p = (n) => ({ type: 'paragraph', runs: [{ text: words(n) }] });
  const w = wordsAhead({ format: 'docx', pages: [{ blocks: [p(300), p(50)] }, { blocks: [{ type: 'list', items: [{ runs: [{ text: words(25) }] }, { runs: [{ text: words(25) }] }] }] }] });
  assert.deepEqual([w.ahead(0), w.ahead(1), w.ahead(2), w.ahead(3)], [1, 0.25, 0.125, 0]);
  assert.equal(wordsAhead({ format: 'pptx', slides: [{ shapes: [{ paragraphs: [{ runs: [{ text: words(3) }] }] }] }, { shapes: [{ paragraphs: [{ runs: [{ text: words(1) }] }] }] }] }).ahead(1), 0.25);
  assert.equal(wordsAhead({ format: 'pdf', pageCount: 4 }), null); // a file the server has not read: by pages, as before
});

test('a saved place without a share still says what is left', () => {
  assert.equal(leftOf({ index: 1, total: 4, left: null }), 0.75);
  assert.equal(leftOf({ index: 1, total: 4, left: 0.5 }), 0.5);
});
