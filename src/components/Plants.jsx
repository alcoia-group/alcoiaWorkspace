import { useCallback, useEffect, useState } from 'react';
import Glyph from './Glyph.jsx';
import { apiGet } from '../lib/api.js';
import { STAGE_NAMES, plantsLine } from '../lib/plants.js';
import { plantDrawing } from '../lib/plantDrawing.js';

// The learner's own plants: each idea of a reading grows as they show it on their own. The server decides the stage
// (alcoiaServer src/knowledgeState/growth.js) and sends no number, so none is shown. Hidden when learner memory is off
// (403), when the reading has no ideas yet, or when nothing loads.

export function Plant({ stage, size = 22 }) {
  return stage > 0 ? <Glyph name={`grow${stage}`} size={size} /> : <span className="plant-none" style={{ width: size, height: size }} aria-hidden="true" />;
}

// The ideas of one reading with their plants, loaded again whenever an answer makes one grow.
export function useIdeas(assignmentId, sessionToken) {
  const [ideas, setIdeas] = useState([]);
  const load = useCallback(() => apiGet(`/api/assignments/${encodeURIComponent(assignmentId)}/growth`, { sessionToken })
    .then((r) => setIdeas(Array.isArray(r.ideas) ? r.ideas : [])).catch(() => {}), [assignmentId, sessionToken]);
  useEffect(() => {
    load();
    window.addEventListener('alcoia:growth', load);
    return () => window.removeEventListener('alcoia:growth', load);
  }, [load]);
  return ideas;
}

const Drawing = ({ stage, height, tallest }) => <span className="bed-plant" dangerouslySetInnerHTML={{ __html: plantDrawing(stage, height, tallest) }} />;

// All ideas of a reading on one bed, each at its real height. named: with the idea's and the plant's name under it.
export function Bed({ ideas, named = false }) {
  const tallest = Math.max(0, ...ideas.map((i) => i.stage));
  return (
    <ul className={named ? 'bed bed-named' : 'bed'}>
      {ideas.map((i) => (
        <li key={i.id} className={i.needsCheck ? 'needs-check' : undefined} title={named ? undefined : `${i.name}: ${STAGE_NAMES[i.stage]}`}>
          <Drawing stage={i.stage} height={named ? 84 : 58} tallest={tallest} />
          <span className={named ? 'bed-name' : 'visually-hidden'}><strong>{i.name}</strong> <span className="muted">{STAGE_NAMES[i.stage]}{i.needsCheck ? ', needs a check' : ''}</span></span>
        </li>
      ))}
    </ul>
  );
}

// Above the reading: the bed, and one line. It opens to the names. The full bed stands again at the end of the reading.
export default function Plants({ assignmentId, sessionToken }) {
  const ideas = useIdeas(assignmentId, sessionToken);
  const [open, setOpen] = useState(false);
  if (!ideas.length) return null;
  return (
    <details className="ov-card plants" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span>{plantsLine(ideas)}</span>
        {!open && ideas.some((i) => i.stage > 0) && <Bed ideas={ideas} />}
      </summary>
      <Bed ideas={ideas} named />
      <p className="muted">
        An idea grows when you answer about it on your own, and again when you still know it weeks later. Only you see this.
      </p>
    </details>
  );
}

// For a list of readings: assignmentId -> { ideas, growing, needsCheck, stages }.
export function usePlantSummaries(sessionToken, fresh) {
  const [map, setMap] = useState({});
  useEffect(() => {
    let gone = false;
    apiGet('/api/account/growth', { sessionToken })
      .then((r) => { if (!gone) setMap(Object.fromEntries((r.readings ?? []).map((x) => [x.assignmentId, x]))); })
      .catch(() => {});
    return () => { gone = true; };
  }, [sessionToken, fresh]);
  return map;
}

export function PlantSummary({ summary }) {
  if (!summary?.ideas) return null;
  const { stages = [], growing, ideas, needsCheck } = summary;
  return (
    <div className="plants-mini muted small">
      <span className="plants-row" aria-hidden="true">{[...stages].filter((s) => s > 0).sort((a, b) => b - a).slice(0, 6).map((s, i) => <Plant key={i} stage={s} size={18} />)}</span>
      {growing} of {ideas} {ideas === 1 ? 'idea' : 'ideas'} growing{needsCheck ? `, ${needsCheck} ${needsCheck === 1 ? 'needs' : 'need'} a check` : ''}
    </div>
  );
}
