import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSession } from '../context/SessionContext.jsx';
import ToolIcon from './ToolIcon.jsx';
import Logo from './Logo.jsx';
import { useSessionKeepAlive } from '../lib/keepalive.js';
import { initials } from '../lib/format.js';

export default function AppLayout() {
  const { session, signOut } = useSession();
  useSessionKeepAlive(session);
  // On a phone the menu is a bar at the bottom, put away while a reading is open (the line above it leads back).
  const reading = /^\/[af]\//.test(useLocation().pathname);
  return (
    <>
      <header className="global-bar">
        <Link to={session ? '/home' : '/sign-in'} className="global-brand" aria-label="alcoia home"><Logo onDark /></Link>
        {/* BETA-FEEDBACK: remove with the beta */}
        <span className="beta-badge" title="Alcoia is in beta. You may be asked a short question after a reading; you can turn these off in Settings.">beta <span aria-hidden="true">/β/</span></span>
        {session && (
          <>
            <nav className={`global-nav${reading ? ' is-reading' : ''}`} aria-label="Main">
              <NavLink to="/home"><ToolIcon name="home" /><span>Overview</span></NavLink>
              <NavLink to="/assignments"><ToolIcon name="book" /><span>Materials</span></NavLink>
              <NavLink to="/files"><ToolIcon name="folder" /><span>My files</span></NavLink>
              <NavLink to="/analytics"><ToolIcon name="chart" /><span><span className="nav-long">Learner&nbsp;</span><span className="nav-cap">analytics</span></span></NavLink>
              {/* EXAM MODE OFF FOR LAUNCH (AI cost): <Link to="/exam">Exam Mode</Link> */}
              <NavLink to="/settings"><ToolIcon name="sliders" /><span>Settings</span></NavLink>
            </nav>
            <div className="global-user">
              <span className="avatar" aria-hidden="true">{initials(session.email)}</span>
              {session.email && <span className="global-email">{session.email}</span>}
              <button type="button" className="link-button" onClick={signOut}>Sign out</button>
            </div>
          </>
        )}
      </header>
      <main>
        <Outlet />
      </main>
    </>
  );
}
