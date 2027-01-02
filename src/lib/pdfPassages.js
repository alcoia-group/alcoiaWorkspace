// The paragraphs of the open PDF, exactly as the server has them.
//
// pdf.js draws a page as loose pieces of text. The page used to group those into paragraphs itself, by pixel distances, so
// its paragraphs were never the server's: no stored question, plant or class result about a PDF ever matched what was on
// screen. The server now sends its paragraphs with the document, and for each page which pieces belong to which (textMap:
// runs of [paragraph, how many pieces], in the order the file gives them, which is the order pdf.js gives them here too).
//
// Which column of a page is being read is settled by the tracker itself (the extension's signals/columns.js, synced): here
// each paragraph only says which page it is on and every place it covers, two when it runs over into the next column.
let current = null; // { paragraphs, kinds, map, pages: Map(page -> pieces), els: Map(paragraph -> element) }

const QUIET = new Set(['note', 'caption', 'front', 'label', 'reference']); // beside the reading, never judged by pace
const STUDIED = new Set(['code', 'table', 'math']); // studied, not read line by line

export function openPdfText(content) {
  current = content?.textMap && Array.isArray(content.paragraphs)
    ? { paragraphs: content.paragraphs, kinds: content.paragraphKinds ?? [], map: content.textMap, pages: new Map(), els: new Map() }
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

// Which paragraph of the open PDF an element stands for, or null. Counted from 0, in reading order.
export function passageIndexOf(el) {
  for (const [n, own] of current?.els ?? []) if (own === el) return n;
  return null;
}

export function pdfBlocks(doc, countWords, { line = () => window.innerHeight * 0.4 } = {}) {
  if (!current || !current.pages.size) return null;
  const text = current;
  const places = new Map(); // paragraph -> [{ sheet, pieces }]
  for (const page of [...text.pages.keys()].sort((a, b) => a - b)) {
    const pieces = text.pages.get(page);
    const sheet = pieces.find((p) => p.isConnected)?.closest?.('.pdf-page');
    if (!sheet) { text.pages.delete(page); continue; }
    for (const [n, els] of piecesByParagraph(text.map[page - 1], pieces)) places.set(n, [...(places.get(n) ?? []), { sheet, pieces: els }]);
  }
  return [...places.keys()].sort((a, b) => a - b).map((n) => {
    let el = text.els.get(n);
    if (!el) { el = doc.createElement('span'); el.textContent = text.paragraphs[n]; text.els.set(n, el); }
    // Where it is now, as boxes on the screen.
    const boxes = () => places.get(n).flatMap(({ sheet, pieces }) => runsOf(pieces).map((r) => ({ sheet, ...r })));
    // For a card or a mark, which need one place: of a paragraph in two, the one nearest the reading line.
    el.getBoundingClientRect = () => {
      const y = line();
      const away = (r) => Math.max(r.top - y, y - r.bottom, 0);
      return boxes().sort((a, b) => away(a) - away(b))[0] ?? NOWHERE;
    };
    const kind = text.kinds[n];
    return { el, words: countWords(text.paragraphs[n]), media: STUDIED.has(kind) || QUIET.has(kind), sheet: places.get(n)[0].sheet, boxes };
  });
}

// The pieces of one paragraph on one page as boxes: one, or one for each column when it runs over. Given in reading order,
// so a piece that stands well above the one before it, clear of it to the side, is the top of the next column.
export function runsOf(pieces) {
  const runs = [];
  let last = null;
  for (const e of pieces) {
    const r = e.getBoundingClientRect();
    if (!r.width && !r.height) continue;
    const run = runs[runs.length - 1];
    if (run && !(r.top < last.top - r.height * 2 && r.left >= around(run).right - 4)) run.push(r); else runs.push([r]);
    last = r;
  }
  return runs.map(around);
}
