import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import LegalLinks from '../components/LegalLinks.jsx';
import CodeEntry from '../components/CodeEntry.jsx';
import { apiPost, ApiError } from '../lib/api.js';
import { setPendingEmail, setReturnPath, takePendingEmail, takeReturnPath } from '../lib/session.js';
import { useSession } from '../context/SessionContext.jsx';

export default function SignInPage() {
  const { session, signIn } = useSession();
  const [requestId, setRequestId] = useState(null);
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [state, setState] = useState('idle'); // idle | sending | sent | error
  const [message, setMessage] = useState('');

  if (session) return <Navigate to={location.state?.from ?? '/home'} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setState('sending');
    try {
      // app: 'workspace' makes the emailed link open this site, not the
      // console. 'console' is the only browser-session kind the server issues; the
      // 'extension' kind needs a code handoff a web page can't complete.
      const sent = await apiPost('/api/auth/magic-link', { email: email.trim(), kind: 'console', app: 'workspace', code: true });
      setRequestId(sent?.requestId ?? null);
      setPendingEmail(email.trim());
      // Carry the page that sent us here (an invite, say) across the emailed link.
      if (location.state?.from) setReturnPath(location.state.from);
      setState('sent');
    } catch (err) {
      const known = {
        invalid_email: 'That doesn’t look like an email address.',
        resend_too_soon: 'We just sent a code. Wait 30 seconds before asking again.',
        magic_link_rate_limit: 'Too many emails to this address. Wait 15 minutes.',
      };
      setMessage(known[err instanceof ApiError ? err.code : null] ?? 'Could not send the email. Check your connection and try again.');
      setState('error');
    }
  }

  return (
    <section className="signin">
      <div className="signin-box">
        <Logo adaptive className="logo-auth" />
        {state === 'sent' ? (
          <>
            <h1>Check your email</h1>
            {requestId ? (
              <>
                <p>If that address can sign in, a code and a link are on their way. Type the code here, or open the link in the email.</p>
                <CodeEntry
                  key={requestId}
                  requestId={requestId}
                  onResend={async () => {
                    const sent = await apiPost('/api/auth/magic-link', { email: email.trim(), kind: 'console', app: 'workspace', code: true });
                    setRequestId(sent?.requestId ?? null);
                  }}
                  onSignedIn={(body) => {
                    takePendingEmail();
                    takeReturnPath();
                    signIn({ sessionToken: body.sessionToken, kind: body.kind, expiresAt: body.expiresAt, email: email.trim() });
                  }}
                />
                <p><button type="button" className="link-button" onClick={() => { setRequestId(null); setState('idle'); }}>Use a different email</button></p>
              </>
            ) : (
              <p>If that address can sign in, a link is on its way. It works once and expires soon.</p>
            )}
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <h1>Sign in</h1>
            <p>Enter your email address and we will send you a sign-in code and link.</p>
            <label htmlFor="email">Email</label>
            <input id="email" type="email" required autoComplete="email" value={email}
              onChange={(e) => setEmail(e.target.value)} />
            <button type="submit" className="block" disabled={state === 'sending'}>
              {state === 'sending' ? 'Sending' : 'Email me a code and link'}
            </button>
            {state === 'error' && <p className="alert alert-error">{message}</p>}
          </form>
        )}
        <LegalLinks lead="By signing in you agree to the" />
      </div>
    </section>
  );
}
