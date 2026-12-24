import { useSyncExternalStore } from 'react';

// What was last seen, shown at once, then checked. Coming back to a page draws the answer it had before and asks the
// server again behind it; if something changed, the page updates in place. The copy lives in this tab only
// (sessionStorage, so it survives a page load), and goes when the person signs out or closes the tab.
//
// Only the addresses in KEEP are held, and every component that asks for one also calls useLive() and lists it in its
// effect, or it would stay on the old answer. Anything about money, sign-in, settings or a form being edited is left out.
const PREFIX = 'alcoia_live_';
const MAX_AGE = 24 * 60 * 60 * 1000;
const FRESH = 5000; // an answer this young is not asked for again
const MAX_CHARS = 1_500_000;

// A short, one-way label, so the sign-in token itself is never written down here.
function label(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

export function createLive({ keep, quiet = [], storage = () => window.sessionStorage, now = () => Date.now() }) {
  const running = new Map();
  const listeners = new Set();
  let version = 0;
  let generation = 0; // moves on when something is saved, so an older answer still on its way is not kept

  const tell = () => { version += 1; listeners.forEach((l) => l()); };
  const keyOf = (path, token) => `${PREFIX}${label(token ?? '')}_${path}`;
  function read(key) {
    try {
      const v = JSON.parse(storage().getItem(key));
      return v && now() - v.at < MAX_AGE ? v : null;
    } catch { return null; }
  }
  function write(key, body) {
    try {
      const text = JSON.stringify({ at: now(), body });
      if (text.length <= MAX_CHARS) storage().setItem(key, text);
    } catch { /* full or blocked: it simply loads as before */ }
  }
  function clear() {
    generation += 1;
    try { Object.keys(storage()).filter((k) => k.startsWith(PREFIX)).forEach((k) => storage().removeItem(k)); } catch { /* blocked */ }
  }

  function ask(key, fetcher, had) {
    if (running.has(key)) return running.get(key);
    const mine = generation;
    const p = fetcher().then((body) => {
      if (mine === generation) {
        write(key, body);
        if (had && JSON.stringify(had.body) !== JSON.stringify(body)) tell();
      }
      return body;
    }).finally(() => { if (running.get(key) === p) running.delete(key); });
    running.set(key, p);
    return p;
  }

  return {
    get(path, token, fetcher) {
      if (!keep.some((re) => re.test(path))) return fetcher();
      const key = keyOf(path, token);
      const had = read(key);
      if (!had) return ask(key, fetcher, null);
      if (now() - had.at > FRESH) {
        ask(key, fetcher, had).catch((err) => {
          // Signed out, or no longer allowed: let the page ask again and show that. A lost connection keeps the copy.
          if (err?.status >= 400 && err.status < 500 && err.status !== 429) {
            try { storage().removeItem(key); } catch { /* blocked */ }
            tell();
          }
        });
      }
      return Promise.resolve(had.body);
    },
    // Something was saved: the copies may be out of date, so the next look asks the server.
    changed(path) { if (!quiet.some((re) => re.test(path))) { clear(); running.clear(); } },
    clear() { clear(); running.clear(); },
    refresh: tell,
    subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
    version: () => version,
  };
}

export const live = createLive({
  keep: [
    /^\/api\/assignments\/mine$/,
    /^\/api\/assignments\/[^/]+\/document$/, // the reader does not listen for changes: a document stays put while it is read
    /^\/api\/account\/(learner-analytics|kept|reviews\/due|seat-notices|reading-baseline)$/,
  ],
  quiet: [/^\/api\/reader\/keepalive$/, /^\/api\/beta-feedback/],
});

// Back on this tab or app after a while: look again, without blanking the page.
if (typeof document !== 'undefined') {
  let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') left = Date.now();
    else if (left && Date.now() - left > 15000) live.refresh();
  });
}

// A number that moves when a kept answer changed. Put it in the effect that loads the page.
export const useLive = () => useSyncExternalStore(live.subscribe, live.version);
