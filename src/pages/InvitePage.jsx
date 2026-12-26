import { useEffect, useRef, useState } from 'react';
import LegalLinks from '../components/LegalLinks.jsx';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useSession } from '../context/SessionContext.jsx';
import { ApiError } from '../lib/api.js';
import { previewInvite, acceptInvite } from '../lib/invites.js';
import { setJoining as rememberJoining, setReturnPath, takeJoining } from '../lib/session.js';
import ReportingNotice from '../components/ReportingNotice.jsx';

const PREVIEW_ERRORS = {
  invalid_request: 'This invite link is missing its code.',
  invalid_invite: 'This invite link is not valid. Ask your instructor for a new one.',
  invite_revoked: 'This invite link was cancelled. Ask your instructor for a new one.',
  invite_expired: 'This invite link has expired. Ask your instructor for a new one.',
  invite_full: 'This invite link has been used up. Ask your instructor for a new one.',
  org_plan_expired: 'This class is not accepting new students right now. Ask your instructor.',
  invite_preview_rate_limit: 'Too many attempts. Try again in a little while.',
};

const JOIN_ERRORS = {
  ...PREVIEW_ERRORS,
  domain_mismatch: 'This invite is only for people with a particular school email address, and the address you signed in with does not match.',
  seat_capacity_exceeded: 'This class is full. Ask your instructor.',
};

export default function InvitePage() {
  const [params] = useSearchParams();
  const token = params.get('token') || params.get('code');
  const { session, signOut } = useSession();
  const location = useLocation();
  const navigate = useNavigate();
  const [state, setState] = useState(token ? { status: 'loading' } : { status: 'error', message: PREVIEW_ERRORS.invalid_request });
  const [joining, setJoining] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [joinError, setJoinError] = useState('');
  const resumed = useRef(false);

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    previewInvite(token)
      .then((info) => !cancelled && setState({ status: 'ready', info }))
      .catch((err) => {
        if (cancelled) return;
        const code = err instanceof ApiError ? err.code : null;
        setState({ status: 'error', message: PREVIEW_ERRORS[code] ?? 'This invite could not be checked. Try again in a moment.' });
      });
    return () => { cancelled = true; };
  }, [token]);

  function goSignIn() {
    const here = location.pathname + location.search;
    setReturnPath(here);
    rememberJoining({ token, name: displayName, mode: state.info.reportingMode, completion: state.info.completionVisible === true });
    navigate('/sign-in', { state: { from: here } });
  }

  async function handleJoin(name = displayName) {
    setJoining(true);
    setJoinError('');
    try {
      await acceptInvite(token, session.sessionToken, name);
      navigate('/assignments', { replace: true });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : null;
      if (code === 'already_a_member') {
        navigate('/assignments', { replace: true });
      } else if (err instanceof ApiError && err.status === 401) {
        signOut();
        setJoinError('Your sign-in ended. Sign in again to join.');
      } else {
        setJoinError(JOIN_ERRORS[code] ?? 'Could not join the class. Check your connection and try again.');
      }
    } finally {
      setJoining(false);
    }
  }

  // Back from signing in: finish what they already agreed to, unless what the instructor sees has changed since.
  useEffect(() => {
    if (!session || state.status !== 'ready' || resumed.current) return;
    resumed.current = true;
    const saved = takeJoining(token);
    if (!saved || saved.mode !== state.info.reportingMode || saved.completion !== (state.info.completionVisible === true)) return;
    handleJoin(typeof saved.name === 'string' ? saved.name : '');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, state]);

  return (
    <section className="page narrow">
      <h1 className="page-title">Join a class</h1>
      {state.status === 'loading' && <p className="muted">Checking your invite.</p>}
      {state.status === 'error' && <p className="alert alert-error">{state.message}</p>}

      {state.status === 'ready' && (
        <>
          <p>You have been invited to <strong>{state.info.className}</strong>.</p>
          <ReportingNotice className={state.info.className} reportingMode={state.info.reportingMode} completionVisible={state.info.completionVisible === true} />
          {state.info.domain && (
            <p className="muted">This invite is for people with an <strong>@{state.info.domain}</strong> email address.</p>
          )}
          {state.info.completionVisible === true && (
            <label className="field">
              Your name (optional)
              <input type="text" maxLength={80} autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              <span className="muted">Your instructor will see this next to your email address. Leave it empty to be shown by email only.</span>
            </label>
          )}
          {session ? (
            <button type="button" onClick={() => handleJoin()} disabled={joining}>
              {joining ? 'Joining' : 'Join this class'}
            </button>
          ) : (
            <button type="button" onClick={goSignIn}>Sign in to join</button>
          )}
          {joinError && <p className="alert alert-error">{joinError}</p>}
          <LegalLinks lead="By joining you agree to the" />
        </>
      )}
    </section>
  );
}
