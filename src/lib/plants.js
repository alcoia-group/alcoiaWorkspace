// The words for the plants (components/Plants.jsx). Stage 0 is an idea nothing has been answered on yet.
export const STAGE_NAMES = ['Not planted yet', 'Seed', 'Sprout', 'Young plant', 'Shrub', 'Tree'];

const many = (n, one, more) => (n === 1 ? one : more);

export function plantsLine(ideas) {
  const growing = ideas.filter((i) => i.stage >= 2).length;
  const check = ideas.filter((i) => i.needsCheck).length;
  const total = `${ideas.length} ${many(ideas.length, 'idea', 'ideas')} in this reading`;
  if (!ideas.some((i) => i.stage > 0)) return `${total}.`;
  return `${total}. ${growing} growing${check ? `, ${check} ${many(check, 'needs', 'need')} a check` : ''}.`;
}

// What one answer did: { idea, from, stage } from the server, or null. Same rules as the card's line in the extension.
export function growthLine(growth) {
  const name = STAGE_NAMES[growth?.stage];
  if (!name || growth.stage < 1) return null;
  const idea = growth.idea || 'This idea';
  if (growth.from === 0 && growth.stage === 1) return `${idea}: a seed. It grows when you answer on your own.`;
  if (growth.from === growth.stage) return `${idea} grew a little (${name}).`;
  return growth.from > 0 ? `${idea} grew: ${STAGE_NAMES[growth.from]} to ${name}.` : `${idea} grew: ${name}.`;
}
