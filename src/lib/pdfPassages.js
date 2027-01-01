// The paragraphs of the open PDF, exactly as the server has them.
//
// pdf.js draws a page as loose pieces of text. The page used to group those into paragraphs itself, by pixel distances, so
// its paragraphs were never the server's: no stored question, plant or class result about a PDF ever matched what was on
// screen. The server now sends its paragraphs with the document, and for each page which pieces belong to which (textMap:
// runs of [paragraph, how many pieces], in the order the file gives them, which is the order pdf.js gives them here too).
//
// Two columns side by side cross the reading line together, so the column being read is followed: the left one until the
// reader has come to its end and goes back up, or selects in the right one. Pure apart from reading positions.
let current = null; // { paragraphs, kinds, map, pages: Map(page -> pieces), els: Map(paragraph -> element), side: Map(page -> 0 | 1) }
let wentUp = 0;

const QUIET = new Set(['note', 'caption', 'front', 'label', 'reference']); // beside the reading, never judged by pace
const STUDIED = new Set(['code', 'table', 'math']); // studied, not read line by line

export function openPdfText(content) {
  current = content?.textMap && Array.isArray(content.paragraphs)
    ? { paragraphs: content.paragraphs, kinds: content.paragraphKinds ?? [], map: content.textMap, pages: new Map(), els: new Map(), side: new Map() }
    : null;
  return () => { current = null; };
}

// pieces: pdf.js's own list of elements for a page, one for each piece of text. null when the page is taken away.
export function notePdfPage(page, pieces) {
  if (!current) return;
  if (!pieces) { current.pages.delete(page); return; }
  const runs = current.map[page - 1] ?? [];
  if (runs.reduce((n, [, count]) => n + count, 0) !== pieces.length) { current.pages.delete(page); return; } // not the same file as the server read
  current.pages.set(page, pieces);
}

export const piecesByParagraph = (runs, pieces) => {
  const out = new Map();
  let at = 0;
  for (const [n, count] of runs) {
    if (n >= 0) out.set(n, [...(out.get(n) ?? []), ...pieces.slice(at, at + count)]);
    at += count;
  }
  return out;
};

const around = (r) => {
  const left = Math.min(...r.map((x) => x.left)); const right = Math.max(...r.map((x) => x.right));
  const top = Math.min(...r.map((x) => x.top)); const bottom = Math.max(...r.map((x) => x.bottom));
  return { left, right, top, bottom, width: right - left, height: bottom - top };
};
const NOWHERE = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };

// The two columns of a page, or null: paragraphs wholly on either side of its middle, side by side in height.
export function columnsOf(boxes, middle) {
  const l = boxes.filter((b) => b.right <= middle + 4);
  const r = boxes.filter((b) => b.left >= middle - 4);
  const beside = l.some((a) => r.some((b) => a.top < b.bottom && b.top < a.bottom));
  return l.length && r.length && beside && l.reduce((n, b) => n + b.height, 0) > 120 && r.reduce((n, b) => n + b.height, 0) > 120 ? { l, r } : null;
}

// Which side is being read. line: where on the screen reading happens, in the same measure as the boxes.
// 0 the left column, 'end' its foot (still the left one), 1 the right column.
export function nextSide(side, { l, r }, line) {
  const foot = Math.max(...l.map((b) => b.bottom));
  const head = Math.min(...r.map((b) => b.top));
  const tall = Math.max(...r.map((b) => b.bottom)) - head;
  if (side === 0 && line > foot - 60) return 'end';
  // Back up near the top of the right column after the foot of the left: that is the next column, not a second reading.
  if (side === 'end' && line < head + tall * 0.35) return 1;
  if (side === 1 && line < head - 120) return 0; // well above both: starting again
  return side;
}

// The paragraph some of whose text this is (a selection in the page), or null.
export function pdfPassageOf(node) {
  if (!current || !node) return null;
  for (const [page, pieces] of current.pages) {
    const at = pieces.findIndex((p) => p === node || p.contains?.(node));
    if (at < 0) continue;
    let seen = 0;
    for (const [n, count] of current.map[page - 1]) { seen += count; if (at < seen) return n < 0 ? null : current.els.get(n) ?? null; }
  }
  return null;
}

// True for a moment after the reader went on to the next column, which looks like going back to re-read and is not.
export const movedToNextColumn = (now = Date.now()) => now - wentUp < 5000;

export function pdfBlocks(doc, countWords, { line = () => window.innerHeight * 0.4, selected = () => window.getSelection?.()?.anchorNode?.parentElement } = {}) {
  if (!current || !current.pages.size) return null;
  const text = current;
  const boxes = new Map(); // paragraph -> [{ page, side, left, right, top, bottom }], measured from its page's top left corner
  for (const page of [...text.pages.keys()].sort((a, b) => a - b)) {
    const pieces = text.pages.get(page);
    const frameEl = pieces.find((p) => p.isConnected)?.closest?.('.pdf-page');
    if (!frameEl) { text.pages.delete(page); continue; }
    const frame = frameEl.getBoundingClientRect();
    const middle = frame.width / 2;
    const own = { page, frameEl, columns: null, side: text.side.get(page) ?? 0, at: null };
    const list = [];
    for (const [n, els] of piecesByParagraph(text.map[page - 1], pieces)) {
      const rects = els.map((e) => e.getBoundingClientRect()).filter((x) => x.width || x.height)
        .map((x) => ({ left: x.left - frame.left, right: x.right - frame.left, top: x.top - frame.top, bottom: x.bottom - frame.top, width: x.width, height: x.height }));
      if (!rects.length) continue;
      const l = rects.filter((x) => x.left + x.width / 2 < middle);
      const r = rects.filter((x) => x.left + x.width / 2 >= middle);
      // A paragraph that runs over from the left column into the right has a box in each.
      const split = l.length && r.length && Math.max(...l.map((x) => x.right)) <= middle + 4 && Math.min(...r.map((x) => x.left)) >= middle - 4;
      for (const part of split ? [l, r] : [rects]) list.push({ n, own, ...around(part) });
    }
    own.columns = columnsOf(list, middle);
    // The whole page on the screen at once: nothing says which column is being read, so nothing on it is timed.
    own.untimed = Boolean(own.columns) && frame.height < (window.innerHeight || 0) * 1.05;
    for (const b of list) {
      b.side = own.columns ? (own.columns.l.includes(b) ? 0 : own.columns.r.includes(b) ? 1 : null) : null;
      boxes.set(b.n, [...(boxes.get(b.n) ?? []), b]);
    }
  }
  const sideNow = (own, frame) => {
    if (own.at === frame.top) return own.side;
    own.at = frame.top;
    let side = nextSide(own.side, own.columns, line() - frame.top);
    const chosen = selected();
    if (chosen && own.frameEl.contains(chosen)) { const r = chosen.getBoundingClientRect(); side = r.left + r.width / 2 - frame.left >= frame.width / 2 ? 1 : 0; }
    if (side === 1 && own.side !== 1) wentUp = Date.now();
    own.side = side;
    text.side.set(own.page, side);
    return side;
  };
  return [...boxes.keys()].sort((a, b) => a - b).map((n) => {
    let el = text.els.get(n);
    if (!el) { el = doc.createElement('span'); el.textContent = text.paragraphs[n]; text.els.set(n, el); }
    const mine = boxes.get(n);
    // Measured each time it is asked, like a real element. Of a paragraph in two places, the one at the reading line.
    el.getBoundingClientRect = () => {
      const y = line();
      let first = null;
      for (const b of mine) {
        const frame = b.own.frameEl.getBoundingClientRect();
        if (b.side !== null && b.side !== (sideNow(b.own, frame) === 1 ? 1 : 0)) continue;
        const r = { left: b.left + frame.left, right: b.right + frame.left, top: b.top + frame.top, bottom: b.bottom + frame.top, width: b.width, height: b.height };
        if (r.top <= y && r.bottom >= y) return r;
        first ??= r;
      }
      return first ?? NOWHERE;
    };
    const kind = text.kinds[n];
    return { el, words: countWords(text.paragraphs[n]), media: STUDIED.has(kind) || QUIET.has(kind) || mine.some((b) => b.own.untimed) };
  });
}
