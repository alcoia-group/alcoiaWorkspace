import { useEffect, useRef, useState } from 'react';
import { apiPost, ApiError } from '../lib/api.js';

const ERRORS = {
  invalid_code: 'That code is not right. Check the email and try again.',
  code_expired: 'That code has expired. Send a new one.',
  code_used: 'That code has already been used. Send a new one.',
  too_many_attempts: 'Too many wrong tries for that code. Send a new one.',
  resend_too_soon: 'Wait a moment before asking for another code.',
  magic_link_rate_limit: 'Too many emails to this address. Wait 15 minutes.',
  code_rate_limit: 'Too many tries from this network. Wait a few minutes.',
};

// One field, not six boxes: phones can fill it from the email, pasting works, and a screen reader
// reads it as one value. It takes focus when shown and checks itself at the sixth digit.
export default function CodeEntry({ requestId, onSignedIn, onResend }) {
  // Matches the server's wait between codes. The parent remounts this for each new code.
  const [wait, setWait] = useState(30);
  useEffect(() => {
    if (wait <= 0) return undefined;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function resend() {
    setError('');
    setWait(30);
    try {
      await onResend();
    } catch (err) {
      setError(ERRORS[err instanceof ApiError ? err.code : null] ?? 'Could not send a new code. Try again.');
    }
  }

  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sending = useRef(false);
  const input = useRef(null);

  async function submit(value) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const body = await apiPost('/api/auth/magic-link/verify-code', { requestId, code: value });
      onSignedIn(body);
    } catch (err) {
      setError(ERRORS[err instanceof ApiError ? err.code : null] ?? 'Could not check the code. Try again.');
      setCode('');
      setBusy(false);
      sending.current = false;
      input.current?.focus();
    }
  }

  function handleChange(event) {
    const digits = event.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    if (digits.length === 6) submit(digits);
  }

  return (
    <div className="code-entry">
      <label htmlFor="signin-code">Six-digit code</label>
      {/* One real input lies over six drawn boxes, so paste, phone autofill and screen readers still work. */}
      <div className="code-boxes">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} aria-hidden="true" className={i === Math.min(code.length, 5) ? 'code-box current' : 'code-box'}>
            {code[i] ?? ''}
          </span>
        ))}
        <input
          id="signin-code"
          ref={input}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          value={code}
          onChange={handleChange}
          // Typing always goes on the end; there is no visible cursor to move.
          onSelect={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)}
          readOnly={busy}
          // The person has just asked for a code; typing it is the only thing to do here.
          // eslint-disable-next-line jsx-a11y/no-autofocus
          autoFocus
          aria-describedby={error ? 'signin-code-error' : undefined}
          aria-invalid={error ? 'true' : undefined}
        />
      </div>
      <p role="status">{busy ? 'Signing in' : ''}</p>
      {error && <p id="signin-code-error" role="alert" className="alert alert-error">{error}</p>}
      <p>
        <button type="button" className="link-button" onClick={resend} disabled={wait > 0}>
          {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
        </button>
      </p>
    </div>
  );
}
