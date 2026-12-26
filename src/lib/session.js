// localStorage, not a cookie: the server only ever reads `Authorization: Bearer <token>`, so a
// cookie set here would be no safer and would add an auto-sent credential.
const SESSION_KEY = 'alcoia_assignments_session';
const PENDING_EMAIL_KEY = 'alcoia_assignments_pending_email';

export function getSession() {
  const raw = localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
  if (!parsed?.sessionToken) {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
  // expiresAt is optional: a handed-off bare token carries none, and the
  // server enforces its own TTL on every request regardless.
  if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() <= Date.now()) {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
  return parsed;
}

export function setSession({ sessionToken, kind, expiresAt, email }) {
  localStorage.setItem(
    SESSION_KEY,
    JSON.stringify({ sessionToken, kind, expiresAt: expiresAt ?? null, email: email ?? null }),
  );
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
}

export function setPendingEmail(email) {
  localStorage.setItem(PENDING_EMAIL_KEY, email);
}

export function takePendingEmail() {
  const email = localStorage.getItem(PENDING_EMAIL_KEY);
  localStorage.removeItem(PENDING_EMAIL_KEY);
  return email;
}

// Someone who read what the instructor sees and pressed "Sign in to join" has said yes. Signing in then finishes the
// join; without this they came back to the same page, thought they were in, and left it. Kept an hour, on this device.
const INVITE_KEY = 'alcoia_assignments_joining';
export function setJoining(invite) {
  try { localStorage.setItem(INVITE_KEY, JSON.stringify({ ...invite, until: Date.now() + 3600_000 })); } catch { /* they press Join again */ }
}
export function takeJoining(token) {
  try {
    const saved = JSON.parse(localStorage.getItem(INVITE_KEY) || 'null');
    localStorage.removeItem(INVITE_KEY);
    return saved?.token === token && saved.until > Date.now() ? saved : null;
  } catch { return null; }
}

// Where to go after sign-in finishes. The emailed link opens in a fresh page
// load, so router state is gone by then; this carries the destination (for
// example an invite page) across it.
const RETURN_KEY = 'alcoia_assignments_return';

export function setReturnPath(path) {
  if (typeof path === 'string' && path.startsWith('/') && !path.startsWith('//')) {
    localStorage.setItem(RETURN_KEY, path);
  }
}

export function takeReturnPath() {
  const path = localStorage.getItem(RETURN_KEY);
  localStorage.removeItem(RETURN_KEY);
  return path && path.startsWith('/') && !path.startsWith('//') ? path : null;
}
