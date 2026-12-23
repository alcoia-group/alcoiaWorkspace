// Undo and redo for the reader's marks. Pure: the time is passed in with the action.
// Adding or removing a mark is always its own step. Changes that leave the number of marks the
// same (typing in a note, dragging a pin, trying colours) made close together count as one step,
// so one press of Undo takes back a sentence and not a letter.
export const HISTORY_MAX = 100;
export const MERGE_MS = 900;
const LISTS = ['items', 'strokes', 'stickies', 'notes', 'texts', 'bookmarks'];
const sameCount = (a, b) => LISTS.every((k) => (a[k]?.length ?? 0) === (b[k]?.length ?? 0));

export const startHistory = (now) => ({ now, past: [], future: [], at: 0 });

export function historyReducer(h, action) {
  if (action.type === 'reset') return startHistory(action.marks);
  if (action.type === 'undo') {
    if (h.past.length === 0) return h;
    return { now: h.past[h.past.length - 1], past: h.past.slice(0, -1), future: [h.now, ...h.future], at: 0 };
  }
  if (action.type === 'redo') {
    if (h.future.length === 0) return h;
    return { now: h.future[0], past: [...h.past, h.now], future: h.future.slice(1), at: 0 };
  }
  const next = action.change(h.now);
  if (next === h.now) return h;
  const merge = sameCount(h.now, next) && h.at > 0 && action.at - h.at < MERGE_MS && h.past.length > 0;
  return {
    now: next,
    past: merge ? h.past : [...h.past, h.now].slice(-HISTORY_MAX),
    future: [],
    at: sameCount(h.now, next) ? action.at : 0,
  };
}
