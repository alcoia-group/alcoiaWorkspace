// ONE PART AT A TIME. The server cuts a long reading into sittings (GET /api/assignments/:id/parts); this file only knows
// how to use the answer. A part's `start` and `end` are the viewer's own units, the same index lib/resume.js keeps, so the
// part a reader is in always follows from their place. No parts (short reading, slides, older server): nothing is offered.
export const partAt = (parts, index) => Math.max(0, parts.findIndex((p) => index <= p.end));

// How big a part is: a section of the document, or minutes at the reader's pace. The server says which ones cut this reading.
export const SIZE_NAMES = { section: 'One section', 3: '3 minutes', 6: '6 minutes', 10: '10 minutes', 15: '15 minutes' };
export const ALL_SIZES = ['section', '3', '6', '10', '15'];
// A document without headings is cut where it brings in a new idea.
export const sizeName = (size, sectionsBy) => (size === 'section' && sectionsBy === 'ideas' ? 'One idea' : SIZE_NAMES[size]);

// The paragraphs of the parts not opened yet. Something left open there on an earlier visit cannot be shown from here.
export const aheadOf = (parts, at) => new Set(parts.slice(at + 1).flatMap((p) => p.unitIds ?? []));

// What comes next, in the document's own words: its heading, else the idea it brings in, else how it starts, else its pages.
export function nextLine(part) {
  const named = part.title || part.ideas?.[0];
  if (named) return { label: 'Next', text: named };
  if (part.opening) return { label: 'Next, it starts', text: `“${part.opening}”` };
  const [a, b] = part.pages ?? [];
  return { label: 'Next', text: a === b ? `page ${a}` : `pages ${a} to ${b}` };
}

// One line for someone coming back after a while: what the part before was about. Null when there is nothing to say.
const AWAY_MS = 30 * 60 * 1000;
export function lastTimeLine(parts, at, leftAt, now = Date.now()) {
  const before = parts[at - 1];
  if (!before || !leftAt || now - leftAt < AWAY_MS) return null;
  return before.ideas?.length ? before.ideas.join(', ') : before.title || null;
}
