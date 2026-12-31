// The words for the plants (components/Plants.jsx). Stage 0 is an idea nothing has been answered on yet.
export const STAGE_NAMES = ['Not started', 'Seed', 'Sprout', 'Young plant', 'Shrub', 'Tree'];

const many = (n, one, more) => (n === 1 ? one : more);

// One plant for the whole reading: the furthest stage that two out of three of its ideas have reached, and a seed as soon
// as anything has started. It does not shrink, because no idea's plant does.
export function readingStage(stages = []) {
  if (!stages.some((s) => s > 0)) return 0;
  const need = Math.ceil((stages.length * 2) / 3);
  let at = 1;
  for (let s = 2; s <= 5; s += 1) if (stages.filter((x) => x >= s).length >= need) at = s;
  return at;
}

export function plantsLine(ideas) {
  const growing = ideas.filter((i) => i.stage >= 2).length;
  const check = ideas.filter((i) => i.needsCheck).length;
  const total = `${ideas.length} ${many(ideas.length, 'idea', 'ideas')} in this reading`;
  if (!growing) return `${total}.`;
  return `${total}. ${growing} growing${check ? `, ${check} ${many(check, 'needs', 'need')} a check` : ''}.`;
}

// What one answer did: { idea, from, stage } from the server, or null. Same rules as the card's line in the extension.
export function growthLine(growth) {
  const name = STAGE_NAMES[growth?.stage];
  if (!name || growth.stage < 1) return null;
  const idea = growth.idea?.replace(/^\p{Ll}(?=\p{Ll}*(?:\P{L}|$))/u, (c) => c.toUpperCase()) || 'This idea'; // not mRNA
  if (growth.from === 0 && growth.stage === 1) return `${idea}: a seed. It grows when you answer on your own.`;
  if (growth.from === growth.stage) return `${idea} grew a little (${name}).`;
  return growth.from > 0 ? `${idea} grew: ${STAGE_NAMES[growth.from]} to ${name}.` : `${idea} grew: ${name}.`;
}
