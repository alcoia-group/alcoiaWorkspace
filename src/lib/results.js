import { apiGet } from './api.js';
import { CONSOLE_URL } from './analytics.js';

// What an instructor sees first when they open Alcoia from inside their LMS. Everything comes from the server's own
// class view, already floored and banded, so nothing here computes a figure the console would not also show. A band
// (none, few, some, most, all) or a withheld value (null) is only ever put into words; a withheld value is never read
// as zero. The full class view stays in the console.

export const fetchTaughtClasses = (sessionToken) => apiGet('/api/lti/results', { sessionToken });
export const fetchClassView = (assignmentId, sessionToken) => apiGet(`/api/assignments/${assignmentId}/aggregate`, { sessionToken });
export const consoleViewUrl = (assignmentId) => `${CONSOLE_URL}/aggregate/${assignmentId}`;

function sizeText(obj, name) {
  if (!obj) return null;
  if (typeof obj[name] === 'number') return String(obj[name]);
  if (typeof obj[`${name}AtLeast`] === 'number') return `at least ${obj[`${name}AtLeast`]}`;
  return null;
}

// "7 of 24 students have results so far", or the same with the count withheld.
export function participationLine(participation) {
  if (!participation || typeof participation.enrolledStudents !== 'number') return null;
  const n = sizeText(participation, 'studentsWithRecordedEvidence');
  const total = participation.enrolledStudents;
  if (n === null) return `${total} student${total === 1 ? '' : 's'} in the class. The number with results is hidden to protect privacy.`;
  return `${n} of ${total} student${total === 1 ? '' : 's'} have results so far.`;
}

const shorten = (text, max) => (!text || text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`);

function whereText(entry) {
  if (Number.isInteger(entry?.slide)) return `Slide ${entry.slide}`;
  if (Number.isInteger(entry?.page)) return `Page ${entry.page}`;
  return null;
}

export function stateLine(c) {
  const s = c.partCount === 1 ? '' : 's';
  if (c.state === 'sure_wrong') return `${c.sureWrongParts} of ${c.partCount} passage${s} where students were sure and wrong${c.hardParts ? `, and ${c.hardParts} where they had trouble` : ''}.`;
  if (c.state === 'hard') return `${c.hardParts} of ${c.partCount} passage${s} where students had trouble.`;
  return null;
}

// The ideas that need a look, each with its flagged passages quoted so the instructor can check them.
export function ideasNeedingLook(agg, max = 4) {
  const cv = agg?.conceptView;
  if (!cv || cv.status !== 'ok') return [];
  return (cv.concepts ?? [])
    .filter((c) => c.state === 'sure_wrong' || c.state === 'hard')
    .slice(0, max)
    .map((c) => ({
      id: c.id,
      name: c.name,
      line: stateLine(c),
      passages: c.parts
        .filter((p) => p.sureWrong || p.hard)
        .slice(0, 3)
        .map((p) => {
          const entry = agg.passages?.units?.[p.unitId];
          return { id: p.unitId, quote: entry?.excerpt ? shorten(entry.excerpt, 170) : (p.name || 'A passage'), where: whereText(entry), sureWrong: !!p.sureWrong };
        }),
    }));
}

export function adviceNotes(agg) {
  const seen = new Set();
  return (Array.isArray(agg?.advice) ? agg.advice : []).filter((a) => {
    if (typeof a?.text !== 'string' || !a.text || seen.has(a.text)) return false;
    seen.add(a.text);
    return true;
  }).slice(0, 3);
}
