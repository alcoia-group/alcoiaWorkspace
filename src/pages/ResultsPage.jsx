import { useEffect, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useSession } from '../context/SessionContext.jsx';
import { ApiError } from '../lib/api.js';
import { fetchTaughtClasses, fetchClassView, participationLine, ideasNeedingLook, adviceNotes, consoleViewUrl } from '../lib/results.js';
import { CONSOLE_URL } from '../lib/analytics.js';
import ExternalIcon from '../components/ExternalIcon.jsx';

// An instructor who opened Alcoia from their course lands here. It is deliberately small: where the class needs help,
// and a way to the full class view in the console. Setting up, billing and everything else stay in the console.
export default function ResultsPage() {
  const { session } = useSession();
  const { assignmentId } = useParams();
  const [state, setState] = useState({ status: 'loading', classes: [] });

  useEffect(() => {
    let cancelled = false;
    fetchTaughtClasses(session.sessionToken)
      .then((body) => !cancelled && setState({ status: 'ready', classes: body.classes ?? [] }))
      .catch((err) => {
        if (cancelled) return;
        // A session that did not come from a course launch has no such list.
        setState({ status: err instanceof ApiError && err.code === 'wrong_session_kind' ? 'not_lms' : 'error', classes: [] });
      });
    return () => { cancelled = true; };
  }, [session.sessionToken]);

  if (state.status === 'loading') return <main className="page"><p className="muted" role="status">Loading your classes…</p></main>;
  if (state.status === 'not_lms') {
    return (
      <main className="page">
        <h1>Results</h1>
        <p>This page is for instructors who open Alcoia from their course. To see results from here, open Alcoia from the course link.</p>
        <p><a className="button" href={`${CONSOLE_URL}/aggregate`}>Open the console<ExternalIcon /></a></p>
      </main>
    );
  }
  if (state.status === 'error') return <main className="page"><p role="alert">Could not load your classes. Check your connection and open Alcoia from the course again.</p></main>;
  // A student's launch session teaches nothing: their place is the reading list.
  if (state.classes.length === 0) return <Navigate to="/assignments" replace />;

  const all = state.classes.flatMap((c) => c.assignments.map((a) => ({ ...a, className: c.name })));
  const open = assignmentId ? all.find((a) => a.assignmentId === assignmentId) : all.length === 1 ? all[0] : null;
  if (open) return <MaterialResults item={open} sessionToken={session.sessionToken} showBack={all.length > 1} />;

  return (
    <main className="page">
      <h1>Results</h1>
      {all.length === 0 && <p>Nothing has been assigned yet. Add a reading to this class in the console, then come back here to see how students are doing.</p>}
      {state.classes.map((c) => (
        <section key={c.classId}>
          <h2>{c.name}</h2>
          {c.assignments.length === 0 ? <p className="muted">No readings assigned yet.</p> : (
            <ul>
              {c.assignments.map((a) => (
                <li key={a.assignmentId}><Link to={`/results/${a.assignmentId}`}>{a.name || 'Reading'}</Link></li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <p><a href={CONSOLE_URL}>Set up classes and readings in the console<ExternalIcon /></a></p>
    </main>
  );
}

function MaterialResults({ item, sessionToken, showBack }) {
  const [view, setView] = useState({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    setView({ status: 'loading' });
    fetchClassView(item.assignmentId, sessionToken)
      .then((agg) => !cancelled && setView({ status: 'ready', agg }))
      .catch(() => !cancelled && setView({ status: 'error' }));
    return () => { cancelled = true; };
  }, [item.assignmentId, sessionToken]);

  const agg = view.agg;
  const line = participationLine(agg?.participation);
  const ideas = ideasNeedingLook(agg);
  const notes = adviceNotes(agg);
  return (
    <main className="page">
      {showBack && <p><Link to="/results">All readings</Link></p>}
      <h1>{item.name || 'Reading'}</h1>
      <p className="muted">{item.className}</p>
      {view.status === 'loading' && <p className="muted" role="status">Loading results…</p>}
      {view.status === 'error' && <p role="alert">Could not load the results for this reading. Try again, or open the full class view in the console.</p>}
      {view.status === 'ready' && (
        <>
          {line && <p>{line}</p>}
          {ideas.length === 0 && notes.length === 0
            ? <p>Nothing stands out yet. That does not show everyone understood it.</p>
            : ideas.length > 0 && (
              <section>
                <h2>Ideas that need a look</h2>
                {ideas.map((c) => (
                  <div key={c.id} className="card">
                    <p><strong>{c.name}</strong></p>
                    {c.line && <p className="muted">{c.line}</p>}
                    <ul>
                      {c.passages.map((p) => (
                        <li key={p.id}>“{p.quote}”{p.where ? <span className="muted"> ({p.where})</span> : null} <span className="muted">{p.sureWrong ? 'Students were sure and wrong.' : 'Students had trouble.'}</span></li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            )}
          {notes.length > 0 && (
            <section>
              <h2>Advice</h2>
              <ul>{notes.map((n) => <li key={n.knowledgeUnitId}>{n.text}</li>)}</ul>
            </section>
          )}
        </>
      )}
      <p><a className="button" href={consoleViewUrl(item.assignmentId)}>Open the full class view in the console<ExternalIcon /></a></p>
    </main>
  );
}
