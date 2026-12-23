import { useEffect, useRef, useState } from 'react';

// A tool with choices beside it, as in Word: the main part turns the tool on, the arrow opens the
// choices. `children` gets a function that closes the menu.
export default function ToolMenu({ icon, label, title, active, onToggleTool, menuLabel, children }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const arrowRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); arrowRef.current?.focus(); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <span className="tool-menu" ref={wrapRef}>
      <button type="button" className={active ? 'tool on split-main' : 'tool split-main'} onClick={onToggleTool} aria-pressed={active} title={title}>
        <span className="tool-face">{icon}</span><span className="tool-name">{label}</span>
      </button>
      <button type="button" ref={arrowRef} className={open ? 'tool on split-arrow' : 'tool split-arrow'} onClick={() => setOpen((v) => !v)} aria-haspopup="dialog" aria-expanded={open} aria-label={menuLabel} title={menuLabel}>
        <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true" focusable="false"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && <div className="tool-pop annotator-ui" role="dialog" aria-label={menuLabel}>{children(() => setOpen(false))}</div>}
    </span>
  );
}
