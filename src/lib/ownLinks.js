// Words for the links a learner makes between two ideas (components/ConnectIdeas.jsx, pages/AnalyticsPage.jsx), and for the
// one answer the learner's own page leads with. Pure. Nothing here scores or compares anyone.
export const LINK_MIN = 20;
export const LINK_MAX = 600;

// What the check can say about a link. "open" is not a miss: the readings simply do not settle it.
export const LINK_RESULT = {
  holds: 'Both readings support that link.',
  against: 'One part says the opposite of a reading.',
  open: 'These two readings do not settle it. It is your idea, and it may well be right.',
  none: 'We could not check this one. Compare it with what each reading says.',
};
export const LINK_KEPT = { holds: 'both readings support it', against: 'part of it went against a reading', open: 'your own idea, not settled by the readings' };

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const inWords = (n) => WORDS[n] ?? String(n);
const first = (s) => s[0].toUpperCase() + s.slice(1);

// "Am I getting better at understanding this alone?" in at most two sentences, each said only when it is true. An empty
// list means there is nothing true to say yet, and the page says that instead.
export function plainAnswer(independence) {
  const out = [];
  const alone = independence?.nowAlone ?? [];
  if (alone.length) out.push(alone.length === 1 ? 'One idea you once found hard, you now get right on your own.' : `${first(inWords(alone.length))} ideas you once found hard, you now get right on your own.`);
  if (independence?.state === 'less_help') {
    const { before, now } = independence;
    const parts = (n) => (n === 0 ? 'almost none' : `about ${inWords(n)} in ten parts`);
    out.push(`You need help less often. In ${inWords(now.readings)} recent readings you needed it on ${parts(now.outOfTen)}; in ${inWords(before.readings)} earlier ones that were no harder, on ${parts(before.outOfTen)}.`);
  }
  return out;
}
