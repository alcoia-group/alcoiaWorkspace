import { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api.js';
import { LINK_MAX, LINK_MIN, LINK_RESULT } from '../lib/ownLinks.js';

// "Connect two ideas": an idea the learner knows, a few others they know from other readings, and the question which of them
// it connects to. They pick and they write; no link is ever suggested. Only then do the two readings speak. Hidden when the
// server has nothing to ask (fewer than three ideas known, asked lately, or learning memory off).
export default function ConnectIdeas({ sessionToken }) {
  const [pair, setPair] = useState(null);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  async function load(more = false) {
    const r = await apiGet(`/api/account/connections/next${more ? '?more=1' : ''}`, { sessionToken }).catch(() => null);
    setPick(null); setText(''); setResult(null); setError(null);
    setPair(r?.first ? r : null);
  }
  useEffect(() => { load(); }, [sessionToken]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!pair) return null;
  const { first, others } = pair;
  const second = others.find((o) => o.key === pick);

  async function send(e) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      setResult(await apiPost('/api/account/connections', { first: first.key, second: pick, text: text.trim() }, { sessionToken }));
    } catch (err) {
      setError(err.status === 429 ? 'That is a lot of links for one hour. Come back to this later.' : 'That did not go through. What you wrote is still here.');
    } finally { setBusy(false); }
  }
  async function none() {
    setBusy(true);
    await apiPost('/api/account/connections', { first: first.key, seen: others.map((o) => o.key) }, { sessionToken }).catch(() => {});
    setBusy(false);
    setPair(null);
  }

  return (
    <section className="ov-card ov-span connect" aria-labelledby="ov-connect">
      <div className="ov-card-head"><h2 id="ov-connect">Connect two ideas</h2></div>
      {!open && (
        <>
          <p className="muted small">You know {first.label}. Something from another reading may have to do with it.</p>
          <button type="button" className="button secondary" onClick={() => setOpen(true)}>Look for a link</button>
        </>
      )}
      {open && !result && (
        <form onSubmit={send}>
          <fieldset className="connect-choices" disabled={busy}>
            <legend><strong>Which of these has to do with {first.label}?</strong>{first.reading && <span className="muted small"> You met it in {first.reading}.</span>}</legend>
            {others.map((o) => (
              <label key={o.key}>
                <input type="radio" name="connect" value={o.key} checked={pick === o.key} onChange={() => setPick(o.key)} />
                <span>{o.label}{o.reading && <span className="muted small"> from {o.reading}</span>}</span>
              </label>
            ))}
          </fieldset>
          {second && (
            <>
              <label htmlFor="connect-text">How are {first.label} and {second.label} connected?</label>
              <textarea id="connect-text" className="review-answer" rows={3} maxLength={LINK_MAX} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} />
            </>
          )}
          <p className="review-retry">
            {second && <button type="submit" className="button" disabled={busy || text.trim().length < LINK_MIN}>{busy ? 'Comparing' : 'Compare with the readings'}</button>}
            <button type="button" className="button link" disabled={busy} onClick={none}>I see no link</button>
          </p>
          {error && <p className="alert alert-error">{error}</p>}
        </form>
      )}
      {open && result && (
        <div>
          <p className="muted small">You wrote: &ldquo;{text.trim()}&rdquo;</p>
          <p><strong>{LINK_RESULT[result.verdict] ?? LINK_RESULT.none}</strong>{result.quote && <> You wrote &ldquo;{result.quote}&rdquo;.</>}</p>
          <dl className="connect-readings">
            {result.readings.map((r) => (
              <div key={r.key} className={result.against === r.key ? 'is-against' : undefined}>
                <dt>{r.label}{r.reading && <span className="muted small"> in {r.reading}</span>}</dt>
                <dd>{r.says} <a href={`/a/${r.assignmentId}`}>Open the reading</a></dd>
              </div>
            ))}
          </dl>
          <p className="muted small">The two summaries are written by AI.</p>
          <p className="review-retry">
            <button type="button" className="button secondary" onClick={() => setPair(null)}>Done</button>
            <button type="button" className="button link" onClick={() => load(true)}>Another pair</button>
          </p>
        </div>
      )}
    </section>
  );
}
