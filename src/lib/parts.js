// ONE PART AT A TIME. A long reading cut into stretches of about TARGET_MINUTES at the reader's own pace, each ending
// where the document itself has a break. Pure, no model call, nothing stored here. A part is a run of the viewer's own
// units: top-level blocks (Word, EPUB) or pages (PDF), the same index lib/resume.js keeps, so the part a reader is in
// always follows from their place. Slides are one at a time already and are not cut.
import { HELP_ALLOWANCE } from './readingTime.js';

export const TARGET_MINUTES = 6; // first guess
const MIN_SHARE = 0.6; // a heading opens a new part once this much of the target has gone by
const TAIL_SHARE = 0.35; // less than this is not a part of its own
const TITLE_CHARS = 90;

const flat = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const runsText = (runs) => flat((runs ?? []).map((r) => r.text).join(''));
const count = (s) => (s ? s.split(' ').length : 0);

function blockText(b) {
  if (b.type === 'list') return flat((b.items ?? []).map((i) => runsText(i.runs)).join(' '));
  if (b.type === 'table') return flat((b.rows ?? []).flatMap((r) => r.flatMap((c) => (c.blocks ?? []).map(blockText))).join(' '));
  return runsText(b.runs);
}

const cut = (s, n = TITLE_CHARS) => (s.length <= n ? s : `${s.slice(0, s.lastIndexOf(' ', n) > 20 ? s.lastIndexOf(' ', n) : n)}…`);

// Returns [{ start, end, words, title, opening }], end inclusive. Fewer than two parts means there is nothing to cut: [].
export function partsOf(content, { wpm, wordCount = null, help = false, targetMinutes = TARGET_MINUTES } = {}) {
  const target = Math.max(200, Math.round((help ? wpm / (1 + HELP_ALLOWANCE) : wpm) * targetMinutes));
  let units = [];
  if (content?.format === 'pdf') {
    if (!content.pageCount || !wordCount) return [];
    units = Array.from({ length: content.pageCount }, () => ({ words: wordCount / content.pageCount, heading: false }));
  } else if (Array.isArray(content?.pages)) {
    units = content.pages.flatMap((p) => p.blocks ?? []).map((b) => {
      const text = blockText(b);
      return { words: count(text), heading: b.type === 'heading' && Boolean(text), text };
    });
  }
  if (units.length < 2) return [];
  const sum = (from, to) => units.slice(from, to + 1).reduce((n, u) => n + u.words, 0);
  // First whole sections, short ones together.
  const groups = [];
  let start = 0;
  let words = 0;
  units.forEach((u, i) => {
    if (i > start && u.heading && words >= target * MIN_SHARE) { groups.push([start, i - 1]); start = i; words = 0; }
    words += u.words;
  });
  if (groups.length && words < target * TAIL_SHARE) groups[groups.length - 1][1] = units.length - 1;
  else groups.push([start, units.length - 1]);
  // Then a section much longer than one sitting is split evenly, between paragraphs and never just after a heading.
  const parts = groups.flatMap(([from, to]) => {
    const all = sum(from, to);
    const n = Math.max(1, Math.round(all / target));
    const out = [];
    let begin = from;
    let read = 0;
    for (let i = from; i < to; i += 1) {
      read += units[i].words;
      if (out.length < n - 1 && read >= (all * (out.length + 1)) / n - units[i + 1].words / 2 && !units[i].heading
        && sum(begin, i) >= target * TAIL_SHARE && sum(i + 1, to) >= target * TAIL_SHARE) {
        out.push({ start: begin, end: i });
        begin = i + 1;
      }
    }
    return [...out, { start: begin, end: to }].map((x) => ({ ...x, words: sum(x.start, x.end) }));
  });
  if (parts.length < 2) return [];
  return parts.map((p) => {
    const inside = units.slice(p.start, p.end + 1);
    const lead = inside.find((u) => u.text);
    const prose = inside.find((u) => u.text && !u.heading);
    return {
      ...p,
      words: Math.round(p.words),
      title: lead?.heading ? cut(lead.text) : null,
      opening: prose ? cut(prose.text) : null,
      pages: content.format === 'pdf' ? [p.start + 1, p.end + 1] : null,
    };
  });
}

export const partAt = (parts, index) => Math.max(0, parts.findIndex((p) => index <= p.end));

// What comes next, in the document's own words: its heading, else how it starts, else its pages.
export function nextLine(part) {
  if (part.title) return { label: 'Next', text: part.title };
  if (part.opening) return { label: 'Next, it starts', text: `“${part.opening}”` };
  const [a, b] = part.pages ?? [];
  return { label: 'Next', text: a === b ? `page ${a}` : `pages ${a} to ${b}` };
}

// Whether this reader takes readings a part at a time. Their own choice, kept on this device, for every reading.
const keyFor = (account) => `alcoia_ws_parts:${(account || 'anon').toLowerCase()}`;
export function readsInParts(account) {
  try { return localStorage.getItem(keyFor(account)) === 'on'; } catch { return false; }
}
export function setReadsInParts(account, on) {
  try { if (on) localStorage.setItem(keyFor(account), 'on'); else localStorage.removeItem(keyFor(account)); } catch { /* storage blocked: only this page remembers */ }
}
