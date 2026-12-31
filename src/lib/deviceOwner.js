// Marks, notes, answers and what the reading help remembers are kept on this device. When somebody else signs in on the
// same computer (a library, a lab), theirs are put aside and that person's own come back. Nothing is deleted.
const OWNER = 'alcoia_device_owner';
const ASIDE = 'alcoia_aside:';
// About signing in or the screen, or already kept per account.
const SHARED = ['alcoia_assignments_', 'alcoia_ws_position:', 'alcoia_ws_pace:', 'alcoia_workspace_theme', OWNER, ASIDE];

const keysOf = (store) => Array.from({ length: store.length }, (_, i) => store.key(i));

export function switchOwner(email, store = globalThis.localStorage) {
  const next = String(email ?? '').trim().toLowerCase();
  if (!next) return; // some LMS sign-ins carry no address: leave things as they are
  try {
    const before = store.getItem(OWNER);
    if (before === next) return;
    if (before) {
      const move = (from, to) => { const v = store.getItem(from); store.removeItem(from); store.setItem(to, v); };
      for (const k of keysOf(store)) if (k.startsWith('alcoia_') && !SHARED.some((p) => k.startsWith(p))) move(k, `${ASIDE}${before}:${k}`);
      const mine = `${ASIDE}${next}:`;
      for (const k of keysOf(store)) if (k.startsWith(mine)) move(k, k.slice(mine.length));
    }
    store.setItem(OWNER, next);
  } catch { /* storage blocked: nothing is kept on this device either */ }
}
