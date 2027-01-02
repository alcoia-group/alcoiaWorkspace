import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notePdfPage, openPdfText, passageIndexOf, pdfBlocks, pdfPassageOf, piecesByParagraph, runsOf } from '../src/lib/pdfPassages.js';

// The server says which pieces of a page belong to which paragraph: runs of [paragraph, how many], -1 for page numbers.
test('pieces go to the paragraph the server gave them, also when it is in two places', () => {
  const out = piecesByParagraph([[0, 2], [-1, 1], [1, 1], [0, 1]], ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual([...out], [[0, ['a', 'b', 'e']], [1, ['d']]]);
});

const frame = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 2000 }), contains: () => false };
const piece = (left, top) => ({ isConnected: true, closest: () => frame, contains: () => false, getBoundingClientRect: () => ({ left, right: left + 200, top, bottom: top + 20, width: 200, height: 20 }) });
const doc = { createElement: () => ({ textContent: '' }) };
globalThis.window ??= { innerHeight: 900 };

test('blocks carry the server\'s own text, and a selection finds its paragraph', () => {
  const close = openPdfText({ paragraphs: ['First paragraph.', 'x = 1'], paragraphKinds: [null, 'math'], textMap: [[[0, 2], [1, 1], [-1, 1]]] });
  const pieces = [piece(50, 10), piece(50, 40), piece(50, 90), piece(50, 1900)];
  notePdfPage(1, pieces);
  const blocks = pdfBlocks(doc, (t) => t.split(' ').length, { line: () => 50 });
  assert.deepEqual(blocks.map((b) => b.el.textContent), ['First paragraph.', 'x = 1']);
  assert.equal(blocks[1].media, true); // an equation is studied, never timed like prose
  assert.equal(pdfPassageOf(pieces[1]), blocks[0].el);
  assert.equal(passageIndexOf(blocks[1].el), 1);
  assert.equal(blocks[0].sheet, frame);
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

test('a paragraph that runs over into the next column has a box in each, on its page', () => {
  const close = openPdfText({ paragraphs: ['It starts at the foot and ends at the head.'], paragraphKinds: [null], textMap: [[[0, 4]]] });
  const pieces = [piece(50, 1800), piece(50, 1830), piece(320, 100), piece(320, 130)];
  notePdfPage(1, pieces);
  const [block] = pdfBlocks(doc, () => 9, { line: () => 1810 });
  assert.deepEqual(block.boxes().map((b) => [b.sheet === frame, b.left, b.top, b.bottom]), [[true, 50, 1800, 1850], [true, 320, 100, 150]]);
  assert.equal(block.el.getBoundingClientRect().top, 1800); // the place a card stands beside: the one being read
  assert.equal(runsOf([piece(50, 10), piece(120, 6), piece(50, 40)]).length, 1); // a raised 2 in a line is not a column
  close();
});
