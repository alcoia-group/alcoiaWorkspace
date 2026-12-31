// Words and order for the parts a reader left open (components/LeftOpen.jsx). Reasons: extension shared/left-open.js.
// Only what the reader did is said back to them. How long they looked at a part is never mentioned: students called that
// "being watched", and the timing can be wrong. Those parts are offered as not checked yet, and only two of them.
export const REASON_WORDS = {
  help_no: 'The explanation did not help',
  dont_know: 'You did not know this yet',
  missed: 'You missed a question on this',
  help: 'An explanation came up here',
  skipped: 'You skipped a question on this',
  slow: 'Not checked yet',
  skimmed: 'Not checked yet',
};
const TIMED = ['slow', 'skimmed'];
const MAX_TIMED = 2;

export function pickLeftOpen(parts) {
  return [...parts.filter((p) => !TIMED.includes(p.reason)), ...parts.filter((p) => TIMED.includes(p.reason)).slice(0, MAX_TIMED)];
}
