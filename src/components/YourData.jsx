import { useState } from 'react';
import { apiDelete, apiGet, ApiError } from '../lib/api.js';

// The learner's own data, where they actually are: a class student uses this app and nothing else. The server decides what
// is deleted and what stands in the way; this shows it and asks once more. An LMS student has no email here that they
// would know, so the last step is typing "delete" and not an address.
const WORD = 'delete';

function save(data, name) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Item({ label, hint, action, children }) {
  return (
    <>
      <div className="set-row">
        <div className="set-text"><span className="set-label">{label}</span><span className="set-hint">{hint}</span></div>
        <div className="set-control">{action}</div>
      </div>
      {children}
    </>
  );
}

export default function YourData({ token, signOut, onMemoryDeleted }) {
  const [open, setOpen] = useState(null); // 'memory' | 'account' | null
  const [preview, setPreview] = useState(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(null);
  const [note, setNote] = useState(null); // { text, error }

  async function run(name, fn) {
    if (busy) return;
    setBusy(name);
    setNote(null);
    try { await fn(); } catch (err) {
      const code = err instanceof ApiError ? err.code : null;
      setNote({
        error: true,
        text: code === 'recent_sign_in_required'
          ? 'For your safety this needs a fresh sign-in. Sign out and in again (or open the reading from your course again), then delete your account within 15 minutes.'
          : code === 'erasure_blocked'
            ? 'Your account cannot be deleted yet: a paid plan is still active.'
            : 'That did not work, and nothing was changed. Try again.',
      });
    } finally { setBusy(null); }
  }
  const close = () => { setOpen(null); setTyped(''); setPreview(null); };

  const download = () => run('download', async () => {
    save(await apiGet('/api/account/export', { sessionToken: token }), `alcoia-export-${new Date().toISOString().slice(0, 10)}.json`);
    setNote({ text: 'Downloaded.' });
  });
  const deleteMemory = () => run('memory', async () => {
    await apiDelete('/api/account/learning-memory', { sessionToken: token });
    close();
    onMemoryDeleted?.();
    setNote({ text: 'Deleted what alcoia remembered about your learning.' });
  });
  const review = () => run('account', async () => {
    setPreview(await apiGet('/api/account/deletion-preview', { sessionToken: token }));
    setOpen('account');
  });
  const deleteAccount = (e) => {
    e.preventDefault();
    run('account', async () => {
      await apiDelete('/api/account', { body: { confirmEmail: preview.email }, sessionToken: token });
      signOut();
    });
  };

  const blocked = (preview?.blockers ?? []).length > 0;
  const orgs = preview?.deletes?.ownOrgs ?? [];
  return (
    <div className="set-card" id="your-data">
      <h2 className="set-card-title">Your data</h2>
      <Item label="Download my data" hint="Everything stored about your account, as a file."
        action={<button type="button" className="secondary" onClick={download} disabled={Boolean(busy)}>{busy === 'download' ? 'Preparing' : 'Download'}</button>} />
      <Item label="Delete what alcoia remembers" hint="Your learning record, your plants and the ideas waiting to be checked. Your account and classes stay."
        action={open !== 'memory' && <button type="button" className="secondary" onClick={() => { close(); setNote(null); setOpen('memory'); }} disabled={Boolean(busy)}>Delete</button>}>
        {open === 'memory' && (
          <div className="set-confirm">
            <p>Delete your learning record? This cannot be undone.</p>
            <div className="set-confirm-actions">
              <button type="button" className="btn-danger" onClick={deleteMemory} disabled={Boolean(busy)}>Delete it</button>
              <button type="button" className="secondary" onClick={close}>Keep it</button>
            </div>
          </div>
        )}
      </Item>
      <Item label="Delete my account" hint="Your account and everything tied to it."
        action={open !== 'account' && <button type="button" className="secondary" onClick={review} disabled={Boolean(busy)}>Delete</button>}>
        {open === 'account' && preview && (
          <form className="set-confirm" onSubmit={deleteAccount}>
            <p>
              This removes your {preview.deletes?.seats === 1 ? 'place in 1 class' : `place in ${preview.deletes?.seats ?? 0} classes`} and your
              learning record, and you are signed out everywhere. It cannot be undone. Highlights and notes on this device stay
              until you clear your browser&apos;s site data.
            </p>
            {orgs.length > 0 && <p>You also run {orgs.map((o) => o.name).join(', ')}. It would be deleted with its classes and readings, and its students would lose them.</p>}
            {preview.keeps && <p className="muted">{preview.keeps}</p>}
            {blocked ? (
              <p className="alert alert-error">A paid plan is still active on this account. Cancel it first, or write to hello@alcoia.app.</p>
            ) : (
              <p>
                <label htmlFor="yd-word">Type <strong>{WORD}</strong> to confirm</label>{' '}
                <input id="yd-word" type="text" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="none" />
              </p>
            )}
            <div className="set-confirm-actions">
              {!blocked && <button type="submit" className="btn-danger" disabled={Boolean(busy) || typed.trim().toLowerCase() !== WORD}>{busy === 'account' ? 'Deleting' : 'Delete my account'}</button>}
              <button type="button" className="secondary" onClick={close}>Keep my account</button>
            </div>
          </form>
        )}
      </Item>
      {note && <p className={note.error ? 'alert alert-error' : 'muted'} role="status">{note.text}</p>}
    </div>
  );
}
