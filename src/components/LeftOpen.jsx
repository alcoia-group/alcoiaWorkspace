import { useEffect, useRef, useState } from 'react';
import { askPart, goToPart, subscribeLeftOpen } from '../detection/leftOpenBridge.js';
import { pickLeftOpen, REASON_WORDS } from '../lib/leftOpen.js';
import { Bed, ReadingPlant, useIdeas } from './Plants.jsx';

const SHOWN = 3;

// The end of a reading. Nothing interrupts a student who scrolls past a part they did not follow; it is shown here instead,
// once, where they can go back or leave it. Then the plants, so the end of the reading shows what grew.
export default function EndOfReading({ assignmentId, sessionToken }) {
  const [parts, setParts] = useState([]);
  const [all, setAll] = useState(false);
  const [gone, setGone] = useState(null);
  const ideas = useIdeas(assignmentId, sessionToken);
  useEffect(() => subscribeLeftOpen(setParts), []);
  const [asking, setAsking] = useState(null);
  async function ask(part) {
    setAsking(part.unitId);
    setGone((await askPart(part)) ? null : part.unitId);
    setAsking(null);
  }
  // The list only gets shorter. A part that was not on it when they reached the end does not take the place of one they
  // have just settled: a list that fills up again reads as work without end.
  const box = useRef(null);
  const [offered, setOffered] = useState(null);
  useEffect(() => {
    if (offered || !box.current || !('IntersectionObserver' in window)) return undefined;
    const seen = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setOffered(new Set(pickLeftOpen(parts).map((p) => p.unitId))); });
    seen.observe(box.current);
    return () => seen.disconnect();
  }, [offered, parts]);
  const rows = offered ? parts.filter((p) => offered.has(p.unitId)) : pickLeftOpen(parts);
  const growing = ideas.some((i) => i.stage > 0);
  if (!rows.length && !ideas.length) return null;
  return (
    <section ref={box} className="ov-card end-of-reading" aria-label="End of the reading">
      {rows.length > 0 && (
        <>
          <h2>Still open</h2>
          <ul className="left-open">
            {(all ? rows : rows.slice(0, SHOWN)).map((r) => (
              <li key={r.unitId}>
                <span>
                  <span className="left-open-why">{REASON_WORDS[r.reason]}</span>
                  <q>{r.text}…</q>
                </span>
                <span className="left-open-do">
                  <button type="button" className="secondary" disabled={asking === r.unitId} onClick={() => ask(r)}>{asking === r.unitId ? 'One moment' : 'Ask me'}</button>
                  <button type="button" className="link-button" onClick={() => setGone(goToPart(r) ? null : r.unitId)}>Show me</button>
                </span>
                {gone === r.unitId && <span className="muted small">Nothing to ask here right now.</span>}
              </li>
            ))}
          </ul>
          {rows.length > SHOWN && !all && <button type="button" className="link-button" onClick={() => setAll(true)}>Show {rows.length - SHOWN} more</button>}
          <p className="muted small">One short question each. Or leave them: what you got help with or missed comes back another day.</p>
        </>
      )}
      {ideas.length > 0 && (
        <>
          {growing && <ReadingPlant ideas={ideas} />}
          {growing && <Bed ideas={ideas.filter((i) => i.stage > 0)} named />}
          <p className="muted small">{growing ? 'Each idea grows when you answer about it on your own. Only you see this.' : 'Each idea in this reading has a plant. It starts when you answer about the idea on your own. Only you see this.'}</p>
        </>
      )}
    </section>
  );
}
