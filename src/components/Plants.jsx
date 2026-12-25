import { useCallback, useEffect, useState } from 'react';
import Glyph from './Glyph.jsx';
import { apiGet } from '../lib/api.js';
import { STAGE_NAMES, plantsLine } from '../lib/plants.js';

// The learner's own plants: each idea of a reading grows as they show it on their own. The server decides the stage
// (alcoiaServer src/knowledgeState/growth.js) and sends no number, so none is shown. Hidden when learner memory is off
// (403), when the reading has no ideas yet, or when nothing loads.

export function Plant({ stage, size = 22 }) {
  return stage > 0 ? <Glyph name={`grow${stage}`} size={size} /> : <span className="plant-none" style={{ width: size, height: size }} aria-hidden="true" />;
}

// On the reading page: one line, which opens to the list of ideas.
export default function Plants({ assignmentId, sessionToken }) {
  const [ideas, setIdeas] = useState([]);
  const load = useCallback(() => apiGet(`/api/assignments/${encodeURIComponent(assignmentId)}/growth`, { sessionToken })
    .then((r) => setIdeas(Array.isArray(r.ideas) ? r.ideas : [])).catch(() => {}), [assignmentId, sessionToken]);
  useEffect(() => { load(); }, [load]);
  if (!ideas.length) return null;
  const started = ideas.some((i) => i.stage > 0);
  return (
    <details className="ov-card plants" onToggle={(e) => { if (e.currentTarget.open) load(); }}>
      <summary>
        <span className="plants-row" aria-hidden="true">{ideas.slice(0, 12).map((i) => <Plant key={i.id} stage={i.stage} />)}</span>
        <span>{plantsLine(ideas)}</span>
      </summary>
      <p className="muted">
        {started ? 'Each idea' : 'Nothing is planted yet. Each idea'} starts as a seed. It grows when you answer on your own, use the
        idea somewhere new, or still know it weeks later. Help never makes it grow, and it never shrinks: an idea you
        may have lost says &ldquo;needs a check&rdquo;. Only you see this.
      </p>
      <ul className="plants-list">
        {ideas.map((i) => (
          <li key={i.id} className={i.needsCheck ? 'needs-check' : undefined}>
            <Plant stage={i.stage} size={28} />
            <span><strong>{i.name}</strong><span className="muted">{STAGE_NAMES[i.stage]}{i.needsCheck ? ', needs a check' : ''}</span></span>
          </li>
        ))}
      </ul>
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
