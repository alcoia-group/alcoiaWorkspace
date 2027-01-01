import { createContext, useContext, useMemo, useState } from 'react';
import { apiPost } from '../lib/api.js';
import { switchOwner } from '../lib/deviceOwner.js';
import { live } from '../lib/live.js';
import { getSession, setSession as persistSession, clearSession as clearPersistedSession } from '../lib/session.js';

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [session, setSessionState] = useState(() => getSession());

  const value = useMemo(
    () => ({
      session,
      signIn(sessionData) {
        live.clear();
        switchOwner(sessionData.email);
        persistSession(sessionData);
        setSessionState(sessionData);
      },
      signOut() {
        // Revoke on the server too. Best effort: signing out here must work offline.
        if (session?.sessionToken) apiPost('/api/auth/sign-out', {}, { sessionToken: session.sessionToken }).catch(() => {});
        clearPersistedSession();
        live.clear();
        setSessionState(null);
      },
    }),
    [session],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within a SessionProvider');
  return ctx;
}
