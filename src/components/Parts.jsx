import { formatMinutes } from '../lib/readingTime.js';
import { nextLine } from '../lib/parts.js';

const about = (m) => (m < 1 ? 'about a minute' : `about ${formatMinutes(m)}`);

// Above the reading: the choice, or which part they are in. Always reversible, never timed.
export function PartsBar({ parts, at, minutes, total, on, onChange }) {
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
      <span><strong>Part {at + 1} of {parts.length}</strong>{parts[at].title ? <> <span className="parts-title">{parts[at].title}</span></> : null}, {about(minutes)}</span>
      <button type="button" className="link-button" onClick={() => onChange(false)}>Show the whole reading</button>
    </div>
  );
}

// Where a part ends. Stopping is as good a choice as going on: spacing a reading out is how it stays.
export function PartEnd({ at, count, next, minutes, onNext, onStop }) {
  const line = nextLine(next);
  return (
    <section className="part-end" data-anno-skip aria-label={`End of part ${at + 1}`}>
      <p className="part-end-where">End of part {at + 1} of {count}. A good place to stop.</p>
      <p className="part-end-next"><span>{line.label}:</span> {line.text}</p>
      <div className="part-end-do">
        <button type="button" onClick={onNext}>Read part {at + 2}, {about(minutes)}</button>
        <button type="button" className="secondary" onClick={onStop}>Stop here for now</button>
      </div>
      <p className="muted small">If you stop, you start again from here.</p>
    </section>
  );
}
