import { useEffect, useRef, useState } from 'react';
import { askPart, goToPart, subscribeLeftOpen } from '../detection/leftOpenBridge.js';
import { pickLeftOpen, REASON_WORDS } from '../lib/leftOpen.js';
import { formatMinutes } from '../lib/readingTime.js';
import { aheadOf, nextLine, sizeName } from '../lib/parts.js';

const about = (m) => `about ${formatMinutes(m)}`;

// Above the reading: the choice, or which part they are in. Always reversible, never timed.
export function PartsBar({ cut, at, total, on, onChange, onSize }) {
  const { parts, size, sizes, sectionsBy } = cut;
  const { title, minutes } = parts[at];
  if (!on) {
    return (
      <div className="parts-bar">
        <span>{total ? `This reading takes ${about(total)}.` : 'This is a long reading.'}</span>
        <button type="button" className="secondary" onClick={() => onChange(true)}>Read one part, {about(minutes)}</button>
      </div>
    );
  }
  return (
    <div className="parts-bar">
      <span><strong>Part {at + 1} of {parts.length}</strong>{title ? <> <span className="parts-title">{title}</span></> : null}, {about(minutes)}</span>
      <span className="parts-do">
        {sizes.length > 1 && (
          <label>Each part{' '}
            <select value={size} onChange={(e) => onSize(e.target.value)}>
              {sizes.map((s) => <option key={s} value={s}>{sizeName(s, sectionsBy)}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="link-button" onClick={() => onChange(false)}>Show the whole reading</button>
      </span>
    </div>
  );
}

// Coming back after a while: the page opens in the middle, so the line stands at the bottom of the screen until they have
// scrolled a screen away or closed it.
export function LastTime({ text }) {
  const [open, setOpen] = useState(true);
  useEffect(() => {
    let from = null;
    const settled = setTimeout(() => { from = window.scrollY; }, 1500);
    const onScroll = () => { if (from !== null && Math.abs(window.scrollY - from) > window.innerHeight * 0.8) setOpen(false); };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { clearTimeout(settled); window.removeEventListener('scroll', onScroll); };
  }, []);
  if (!open) return null;
  return (
    <aside className="last-time" data-anno-skip aria-label="Last time">
      <p><span>Last time:</span> {text}</p>
      <button type="button" className="link-button" onClick={() => setOpen(false)}>Close</button>
    </aside>
  );
}

// The one thing in this part most worth another look. `offered` holds what an earlier part's end already showed, so a thing
// they chose to leave does not follow them; it is still in the full list at the end of the reading.
function OneOpen({ offered, ahead, here }) {
  const box = useRef(null);
  const [parts, setParts] = useState([]);
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);
  const [none, setNone] = useState(false);
  useEffect(() => subscribeLeftOpen(setParts), []);
  const left = pickLeftOpen(parts).filter((p) => !offered.current.has(p.unitId) && !ahead.has(p.unitId));
  const first = left.find((p) => here.has(p.unitId)) ?? left[0] ?? null; // this part's own before an earlier one's
  const shown = picked ? parts.find((p) => p.unitId === picked) : first;
  const id = first?.unitId;
  // Settled on once they can see it: a card that swaps its question for another one reads as work without end.
  useEffect(() => {
    if (picked || !id || !box.current || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      offered.current.add(id);
      setPicked(id);
    }, { threshold: 0.5 });
    io.observe(box.current);
    return () => io.disconnect();
  }, [id, picked, offered]);
  if (!shown) return null;
  async function ask() {
    setBusy(true);
    setNone(!(await askPart(shown)));
    setBusy(false);
  }
  return (
    <div className="part-end-open" ref={box}>
      <p><strong>{REASON_WORDS[shown.reason]}</strong></p>
      <q>{shown.text}…</q>
      <div className="left-open-do">
        <button type="button" className="secondary" disabled={busy} onClick={ask}>{busy ? 'One moment' : 'Ask me'}</button>
        <button type="button" className="link-button" onClick={() => goToPart(shown)}>Show me</button>
      </div>
      {none && <p className="muted small">Nothing to ask here right now.</p>}
    </div>
  );
}

// Where a part ends. Stopping is as good a choice as going on: spacing a reading out is how it stays. What is still open
// never stands in the way of either.
export function PartEnd({ at, parts: all, offered, onNext, onStop }) {
  const next = all[at + 1];
  const line = nextLine(next);
  return (
    <section className="part-end" data-anno-skip aria-label={`End of part ${at + 1}`}>
      <p className="part-end-where">End of part {at + 1} of {all.length}. A good place to stop.</p>
      <OneOpen key={at} offered={offered} ahead={aheadOf(all, at)} here={new Set(all[at].unitIds)} />
      <p className="part-end-next"><span>{line.label}:</span> {line.text}</p>
      <div className="part-end-do">
        <button type="button" onClick={onNext}>Read part {at + 2}, {about(next.minutes)}</button>
        <button type="button" className="secondary" onClick={onStop}>Stop here for now</button>
      </div>
      <p className="muted small">If you stop, you start again from here.</p>
    </section>
  );
}
