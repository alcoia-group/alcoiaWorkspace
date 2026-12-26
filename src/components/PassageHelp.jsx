import Glyph from './Glyph.jsx';
import { useEffect, useRef, useState } from 'react';
import { HELP_GLYPH, SELF_REPORT_CHOICES, selfReportAt, selfReportAvailable, subscribeSelfReportAvailable } from '../detection/selfReportBridge.js';

// Phones only: selecting words in the reading opens this strip along the bottom, where the phone's own copy menu
// never sits. It asks for help and nothing else; the marking tools stay off on phones (lib/useEditingTools.js).
// It listens to `selectionchange` because dragging a phone's selection handles fires no touch events on the page.
const SETTLE_MS = 350; // the finger is still moving a handle
const MIN_CHARS = 3;

export default function PassageHelp({ rootRef }) {
  const [available, setAvailable] = useState(selfReportAvailable());
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(null); // null | true | false
  const node = useRef(null);
  const words = useRef('');
  const pressing = useRef(false);
  const busy = useRef(false);
  const closing = useRef(0);
  useEffect(() => subscribeSelfReportAvailable(setAvailable), []);

  useEffect(() => {
    let timer = 0;
    const read = () => {
      if (pressing.current || busy.current) return; // tapping a button can clear the selection before the tap counts
      const sel = window.getSelection();
      const at = sel && sel.rangeCount && !sel.isCollapsed ? sel.getRangeAt(0).startContainer : null;
      const el = at?.nodeType === 1 ? at : at?.parentElement;
      const inReading = el && rootRef.current?.querySelector('.annotator-doc')?.contains(el)
        && !el.closest('[data-anno-skip], .annotator-ui, input, textarea');
      if (inReading && sel.toString().trim().length >= MIN_CHARS) { node.current = at; words.current = sel.toString(); setOpen(true); } else setOpen(false);
    };
    const onChange = () => { clearTimeout(timer); timer = setTimeout(read, SETTLE_MS); };
    const onUp = () => { pressing.current = false; onChange(); };
    document.addEventListener('selectionchange', onChange);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    return () => {
      clearTimeout(timer); clearTimeout(closing.current);
      document.removeEventListener('selectionchange', onChange);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
    };
  }, [rootRef]);

  const close = () => { busy.current = false; setOpen(false); setSent(null); window.getSelection()?.removeAllRanges(); };
  const ask = (subtype) => {
    if (busy.current) return;
    busy.current = true;
    setSent(selfReportAt(node.current, subtype, words.current));
    closing.current = setTimeout(close, 1100);
  };

  if (!available || !open) return null;
  return (
    <div className="passage-help annotator-ui" data-anno-skip role="group" aria-label="Ask for help on this passage" onPointerDown={() => { pressing.current = true; }}>
      <div className="passage-help-top">
        <span>Need help with this passage?</span>
        <button type="button" className="passage-help-x" onClick={close} aria-label="Close">✕</button>
      </div>
      {sent === null ? (
        <div className="passage-help-row">
          {SELF_REPORT_CHOICES.map((c) => (
            <button key={c.subtype} type="button" className="secondary" aria-label={c.full} onClick={() => ask(c.subtype)}><Glyph name={HELP_GLYPH[c.subtype]} size={22} />{c.label}</button>
          ))}
        </div>
      ) : (
        <p role="status">{sent ? 'Thanks. Help is on its way for this passage.' : 'Could not find that passage.'}</p>
      )}
    </div>
  );
}
