import { piecesByParagraph } from './pdfPassages.js';

// How much of a reading is still ahead, by its words. It used to go by pages, so in a two-column paper the time left said
// the same from the top of the first column to the foot of the last, and a page of pictures counted like a page of text.
// Left out, as in the server's own count: the list of sources, authors and addresses, and words inside a drawing.
const NOT_READ = new Set(['reference', 'front', 'label']);
const SOURCES = /^(?:\d+\.?\s*)?(?:references|bibliography|works cited|literature cited|sources|notes and references|références|bibliographie|literaturverzeichnis|bibliografía|referencias|referências)$/i;

const count = (t) => (String(t ?? '').match(/\S+/g) ?? []).length;
const runs = (list) => (list ?? []).map((r) => r.text ?? '').join('');

const blockText = (b) => {
  if (b.type === 'list') return (b.items ?? []).map((i) => runs(i.runs)).join(' ');
  if (b.type === 'table') return b.text ?? (b.rows ?? []).flat().flatMap((c) => c.blocks ?? []).map(blockText).join(' ');
  return b.text ?? runs(b.runs);
};

// A list of { text, heading, kind } to words: nothing for what stands under "References".
function wordsOf(list) {
  let sources = false;
  return list.map((p) => {
    if (p.heading) sources = SOURCES.test(p.text.trim());
    return sources || NOT_READ.has(p.kind) ? 0 : count(p.text);
  });
}

// { ahead(index, paragraph) }: the share of the words still ahead (1 to 0) from a place: a 0-based page, block or slide, as
// the viewers count them, and for a PDF the paragraph being read when it is known. null when the text is not known.
export function wordsAhead(content) {
  if (!content) return null;
  let words; // in reading order
  let firstAt; // the first of them at or after a place
  if (content.format === 'pdf') {
    if (!Array.isArray(content.paragraphs) || !content.textMap) return null;
    const kinds = content.paragraphKinds ?? [];
    words = wordsOf(content.paragraphs.map((text, i) => ({ text, heading: kinds[i] === 'heading', kind: kinds[i] })));
    const starts = []; // paragraph -> page it starts on
    content.textMap.forEach((page, p) => { for (const n of piecesByParagraph(page, []).keys()) starts[n] ??= p; });
    firstAt = (index) => { const n = starts.findIndex((p) => p >= index); return n < 0 ? words.length : n; };
    const near = (n, index) => starts[n] !== undefined && Math.abs(starts[n] - index) <= 1;
    return share(words, (index, paragraph) => (Number.isInteger(paragraph) && near(paragraph, index) ? paragraph : firstAt(index)));
  }
  if (content.slides) words = content.slides.map((s) => count((s.shapes ?? []).flatMap((x) => [...(x.paragraphs ?? []), ...(x.rows ?? []).flat().flatMap((c) => c.paragraphs ?? [])]).map((p) => runs(p.runs)).join(' ')));
  else words = wordsOf((content.pages ?? []).flatMap((p) => p.blocks ?? []).map((b) => ({ text: blockText(b), heading: b.type === 'heading', kind: null })));
  return share(words, (index) => index);
}

function share(words, at) {
  const all = words.reduce((a, b) => a + b, 0);
  if (!all) return null;
  return { ahead: (index, paragraph) => words.slice(at(index, paragraph)).reduce((a, b) => a + b, 0) / all };
}
