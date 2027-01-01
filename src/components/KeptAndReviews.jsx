import Glyph from './Glyph.jsx';
import { STAGE_NAMES, growthLine } from '../lib/plants.js';
import { live, useLive } from '../lib/live.js';
import { useEffect, useState } from 'react';
import { apiGet, apiPost } from '../lib/api.js';
import { useBetaQuestions } from '../lib/beta.js'; // BETA-FEEDBACK
import BetaRemembered from './BetaRemembered.jsx'; // BETA-FEEDBACK

// "Ready to check again" and "Kept" (folded to one line, since what to read next matters more). Both are read from the account (private learner memory). Each part stays out of the way
// when there is nothing to show, and both stay hidden when account-based learning is off (the server answers 403).

const dayLong = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });
const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

// "From Cell respiration. You first met this on 3 November and needed an explanation then."
const WHY = { helped: 'and needed an explanation then', missed: 'and missed it then', kept_up: 'and got it right then' };
function origin(r) {
  const from = r.reading ? `From ${r.reading}.` : '';
  if (!r.firstMet) return from;
  // Read without trouble and without a question, so nobody knows yet, the reader included.
  if (r.why === 'not_asked') return `${from} You read this on ${dayLong(r.firstMet)} and have not answered a question on it yet.`.trim();
  return `${from} You first met this on ${dayLong(r.firstMet)} ${WHY[r.why] ?? ''}`.trim().replace(/\s+$/, '') + '.';
}

// How much work an idea needs, in words. How far it has come is the plant (Growth below).
const NEEDS = { worst: 'Something you wrote did not match the reading.', high: 'Not sticking yet.', medium: 'You asked for help here.' };
// The plant this paragraph has reached, with the ones still to come drawn faint. Its name is written beside it; there is no
// number, because a plant is not a score. `stage` comes from the server; `box` is what an older server sends.
const STEPS = STAGE_NAMES.slice(1);
export function Growth({ stage }) {
  const box = stage;
  const name = STEPS[box - 1];
  if (!name) return null;
  return (
    <p className="growth">
      <span className="growth-row" aria-hidden="true">
        {STEPS.map((s, i) => <span key={s} className={i + 1 === box ? 'is-now' : i + 1 < box ? 'is-past' : undefined}><Glyph name={`grow${i + 1}`} size={26} /></span>)}
      </span>
      <strong>{name}</strong>
    </p>
  );
}

// Reviews climb: choices first, then the reader's own words, then a new case (the server says which). A typed one has
// to be tried, because recalling is what makes an idea stay. "I don't know" is the way down: it brings the choices.
const HOW = { own_words: 'You picked the right answer before. This time, say it in your own words.', new_case: 'You know this one. Now try it on something new.' };
function Typed({ review, busy, unchecked, onAnswer }) {
  const [text, setText] = useState('');
  if (unchecked) return <p>We could not check that one. Pick the answer instead:</p>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) onAnswer(text.trim()); }}>
      <textarea className="review-answer" rows={3} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} disabled={busy} aria-label={review.question} placeholder="A sentence is enough" />
      <p className="review-retry">
        <button type="submit" className="button" disabled={busy || !text.trim()}>{busy ? 'Checking' : 'Check'}</button>
      </p>
    </form>
  );
}

// Past using an idea comes doubting it. Nobody marks this step and nothing is sent: they say what would make them doubt the
// claim, then hold it against the reasons the reading gives.
function Doubt({ doubt }) {
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  return (
    <div className="doubt">
      <p>The reading claims: {doubt.claim}</p>
      <label htmlFor="doubt-text"><strong>What would make you doubt it?</strong></label>
      <textarea id="doubt-text" className="review-answer" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} disabled={shown} />
      {!shown && <button type="button" className="button secondary" onClick={() => setShown(true)}>{text.trim() ? 'Compare with the reading\u2019s reasons' : 'Show the reading\u2019s reasons'}</button>}
      {shown && (
        <>
          <p>What the reading gives for it:</p>
          <ul>{doubt.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          <p className="muted small">{text.trim() ? 'Do they answer your doubt?' : 'Are they enough?'} This is for you. Nobody marks it.</p>
        </>
      )}
    </div>
  );
}

export default function KeptAndReviews({ sessionToken, assignmentId = null }) {
  // With assignmentId (the reader page) only that reading's due checks are shown, and not the Kept list.
  const [kept, setKept] = useState([]);
  const [due, setDue] = useState([]);
  const [open, setOpen] = useState(null); // the review being answered
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(null); // a wrong pick, before the answer is shown: 'ask' | 'again' | 'right'
  const [choices, setChoices] = useState(null); // a typed review shown with its choices: 'asked' | 'unchecked'
  const fresh = useLive();
  const betaOn = useBetaQuestions(sessionToken); // BETA-FEEDBACK
  const [betaAsked, setBetaAsked] = useState(false); // BETA-FEEDBACK: once per visit

  useEffect(() => {
    let cancelled = false;
    const opts = { sessionToken };
    if (!assignmentId) apiGet('/api/account/kept', opts).then((r) => !cancelled && setKept(r.items ?? [])).catch(() => {});
    apiGet('/api/account/reviews/due', opts).then((r) => !cancelled && setDue((r.reviews ?? []).filter((x) => !assignmentId || x.assignmentId === assignmentId))).catch(() => {});
    return () => { cancelled = true; };
  }, [sessionToken, assignmentId, fresh]);

  async function answer(review, choiceId, typed = null) {
    setBusy(true);
    try {
      const body = typed ? { reviewId: review.reviewId, answer: typed } : choiceId === null ? { reviewId: review.reviewId, dontKnow: true } : { reviewId: review.reviewId, choiceId };
      const r = await apiPost('/api/account/reviews/answer', body, { sessionToken });
      if (r.unchecked) { setChoices('unchecked'); return; }
      // One more look before the answer. The first answer is already recorded, so a second pick changes nothing.
      setRetry(!typed && r.correct === false && r.span && !/_{3,}/.test(review.question) && review.choices.length > 2 ? 'ask' : null);
      setResult({ review, picked: choiceId, typed, ...r });
    } catch {
      setResult({ review, error: true });
    } finally { setBusy(false); }
  }

  function next() {
    const rest = due.filter((x) => x.reviewId !== result.review.reviewId);
    setDue(rest);
    setOpen(rest[0] ?? null); // "Next" is the next one, not the card closed with a Start button again
    setResult(null); setRetry(null); setChoices(null);
    if (due.length <= 1) live.refresh(); // the last one: the plants and what still needs a check are asked for again
    if (betaOn) setBetaAsked(true); // BETA-FEEDBACK: the beta question comes with the first review only
  }

  if (!kept.length && !due.length) return null;
  return (
    <>
      {due.length > 0 && (
        <section className="ov-card ov-span" aria-labelledby="ov-review">
          <div className="ov-card-head"><h2 id="ov-review"><Glyph name="again" size={20} />Ready to check again</h2></div>
          {!open && (
            <>
              <p className="muted small">{due.length === 1 ? 'One idea' : `${due.length} ideas`}, under a minute each.</p>
              <button type="button" className="button secondary" onClick={() => setOpen(due[0])}>Start</button>
            </>
          )}
          {open && !result && (
            <div>
              {(open.reading || open.firstMet) && <p className="muted small">{origin(open)}</p>}
              <Growth stage={open.stage ?? open.box} />
              {NEEDS[open.needsWork] && <p className="muted small">{NEEDS[open.needsWork]}</p>}
              {HOW[open.ask] && !choices && <p className="muted small">{HOW[open.ask]}</p>}
              <p><strong>{open.question}</strong></p>
              {HOW[open.ask] && choices !== 'asked' && <Typed key={open.reviewId} review={open} busy={busy} unchecked={choices === 'unchecked'} onAnswer={(t) => answer(open, null, t)} />}
              <ul className="ov-list">
                {(!HOW[open.ask] || choices) && open.choices.map((c) => (
                  <li key={c.id}><button type="button" className="button secondary" disabled={busy} onClick={() => answer(open, c.id)}>{c.text}</button></li>
                ))}
                <li><button type="button" className="button link" disabled={busy} onClick={() => (HOW[open.ask] && !choices ? setChoices('asked') : answer(open, null))}>I don&rsquo;t know</button></li>
              </ul>
            </div>
          )}
          {open && result && (retry === 'ask' || retry === 'again') && (
            <div>
              <p><strong>{open.question}</strong></p>
              {retry === 'ask' ? (
                <>
                  <p>Not this time.</p>
                  <p className="review-retry">
                    <button type="button" className="button" onClick={() => setRetry('again')}>Look again</button>
                    <button type="button" className="button link" onClick={() => setRetry(null)}>Just show me</button>
                  </p>
                </>
              ) : (
                <>
                  <p className="muted small">{result.spanBefore ? 'You need both of these sentences. Pick again:' : 'The answer is in this sentence. Pick again:'}</p>
                  {result.spanBefore && <blockquote className="review-span">{result.spanBefore}</blockquote>}
                  <blockquote className="review-span">{result.span}</blockquote>
                  <ul className="ov-list">
                    {open.choices.filter((c) => c.id !== result.picked).map((c) => (
                      <li key={c.id}><button type="button" className="button secondary" onClick={() => setRetry(c.id === result.correctChoiceId ? 'right' : null)}>{c.text}</button></li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
          {open && result && retry !== 'ask' && retry !== 'again' && (
            <div>
              {result.error ? <p className="alert alert-error">That did not save. Try again in a moment.</p> : (
                <>
                  <p><strong>{result.correct ? 'Right.' : retry === 'right' ? 'That’s it.' : 'Not this time.'}</strong> {result.explanation}</p>
                  {result.typed && <p className="muted small">You wrote: &ldquo;{result.typed}&rdquo;</p>}
                  {result.typed && !result.correct && result.answer && <p>The answer: {result.answer}</p>}
                  {result.spanBefore && <p className="muted small">Earlier in the reading: &ldquo;{result.spanBefore}&rdquo;</p>}
                  {result.span && <p className="muted small">{result.spanBefore ? 'And later' : 'From the reading'}: &ldquo;{result.span}&rdquo;</p>}
                  {result.thenAndNow?.missedAt && <p className="muted">On {dayLong(result.thenAndNow.missedAt)} this was hard for you. Today you got it without help.</p>}
                  {growthLine(result.growth) && <p className="grew"><Glyph name={`grow${result.growth.stage}`} size={24} />{growthLine(result.growth)}</p>}
                  {result.doubt && <Doubt key={result.review.reviewId} doubt={result.doubt} />}
                  {/* BETA-FEEDBACK */}
                  {betaOn && !betaAsked && <BetaRemembered sessionToken={sessionToken} />}
                </>
              )}
              <button type="button" className="button secondary" onClick={next}>{due.length > 1 ? 'Next' : 'Done'}</button>
            </div>
          )}
        </section>
      )}
      {kept.length > 0 && (
        <details className="ov-card ov-span ov-kept">
          <summary>
            <Glyph name="kept" /><strong>Kept:</strong> {kept.length === 1 ? 'one idea' : `${kept.length} ideas`} you missed once and got on your own later.
          </summary>
          <ul className="ov-list">
            {kept.slice(0, 8).map((k) => (
              <li key={`${k.assignmentId}-${k.recalledOn}-${k.missedOn}`}>
                <span>{k.reading || 'A reading'}</span>
                <span className="muted small">missed {day(k.missedOn)}, recalled {day(k.recalledOn)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
