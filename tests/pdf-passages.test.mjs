import { test } from 'node:test';
import assert from 'node:assert/strict';
import { columnsOf, nextSide, notePdfPage, openPdfText, pdfBlocks, pdfPassageOf, piecesByParagraph } from '../src/lib/pdfPassages.js';

// The server says which pieces of a page belong to which paragraph: runs of [paragraph, how many], -1 for page numbers.
test('pieces go to the paragraph the server gave them, also when it is in two places', () => {
  const out = piecesByParagraph([[0, 2], [-1, 1], [1, 1], [0, 1]], ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual([...out], [[0, ['a', 'b', 'e']], [1, ['d']]]);
});

test('two columns are found only when they stand side by side', () => {
  const left = { left: 50, right: 280, top: 0, bottom: 300, height: 300 };
  const right = { left: 320, right: 550, top: 0, bottom: 300, height: 300 };
  assert.ok(columnsOf([left, right], 300));
  assert.equal(columnsOf([{ ...left, right: 550 }], 300), null);
  assert.equal(columnsOf([left, { ...right, top: 400, bottom: 700 }], 300), null);
});

test('the left column is read to its foot, then the right one from its head', () => {
  const cols = { l: [{ top: 0, bottom: 800 }], r: [{ top: 0, bottom: 800 }] };
  assert.equal(nextSide(0, cols, 400), 0);
  assert.equal(nextSide(0, cols, 790), 'end');
  assert.equal(nextSide('end', cols, 700), 'end');
  assert.equal(nextSide('end', cols, 100), 1); // back up: the next column, not a second reading
  assert.equal(nextSide(1, cols, 700), 1);
  assert.equal(nextSide(1, cols, -200), 0);
});

const frame = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 2000 }), contains: () => false };
const piece = (left, top) => ({ isConnected: true, closest: () => frame, contains: () => false, getBoundingClientRect: () => ({ left, right: left + 200, top, bottom: top + 20, width: 200, height: 20 }) });
const doc = { createElement: () => ({ textContent: '' }) };
globalThis.window ??= { innerHeight: 900 };

test('blocks carry the server\'s own text, and a selection finds its paragraph', () => {
  const close = openPdfText({ paragraphs: ['First paragraph.', 'x = 1'], paragraphKinds: [null, 'math'], textMap: [[[0, 2], [1, 1], [-1, 1]]] });
  const pieces = [piece(50, 10), piece(50, 40), piece(50, 90), piece(50, 1900)];
  notePdfPage(1, pieces);
  const blocks = pdfBlocks(doc, (t) => t.split(' ').length, { line: () => 50, selected: () => null });
  assert.deepEqual(blocks.map((b) => b.el.textContent), ['First paragraph.', 'x = 1']);
  assert.equal(blocks[1].media, true); // an equation is studied, never timed like prose
  assert.equal(pdfPassageOf(pieces[1]), blocks[0].el);
  assert.equal(pdfPassageOf(pieces[3]), null); // the page number belongs to nothing
  close();
  assert.equal(pdfBlocks(doc, () => 0), null);
});

test('a page whose pieces do not add up is left alone rather than guessed at', () => {
  const close = openPdfText({ paragraphs: ['One.'], paragraphKinds: [null], textMap: [[[0, 3]]] });
  notePdfPage(1, [piece(50, 10)]);
  assert.equal(pdfBlocks(doc, () => 1), null);
  close();
});
