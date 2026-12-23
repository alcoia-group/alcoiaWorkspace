import { useState } from 'react';
import ToolMenu from './ToolMenu.jsx';
import { COLORS, COLOR_KEYS, HEX_RE, resolveColor } from '../lib/annotations.js';

// The colour control of the reading tools: a highlighter that shows the current colour, and a
// menu beside it with the preset colours, the custom colours made recently, and a way to make a
// new one (like Word's "More colours"). The choice is kept on this device by the caller.

function HighlighterIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="m9 11-6 6v3h9l3-3" />
      <path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4" />
    </svg>
  );
}

// Preset colours and recent custom colours as round buttons.
export function Swatches({ value, onPick, recent = [], presets = true, label = (name) => name, className = '' }) {
  const all = [...(presets ? COLOR_KEYS : []), ...recent];
  return (
    <>
      {all.map((c) => {
        const col = resolveColor(c);
        const on = c.toLowerCase() === String(value).toLowerCase();
        return (
          <button key={c} type="button" className={`swatch${on ? ' on' : ''} ${className}`.trim()} style={{ background: col.solid }} onClick={() => onPick(c)} aria-label={label(COLORS[c]?.name ?? col.name)} aria-pressed={on} />
        );
      })}
    </>
  );
}

// The colour choices themselves, shown in the menu beside every tool that uses a colour.
export function ColorChoices({ value, onChange, onRemember, recent, close }) {
  const [draft, setDraft] = useState('#ff8a65');
  const [hexText, setHexText] = useState('#ff8a65');
  const pick = (c) => { onChange(c); close(); };
  const setDraftBoth = (v) => { setDraft(v); setHexText(v); };
  const typed = (v) => {
    const t = v.startsWith('#') ? v : `#${v}`;
    setHexText(v);
    if (HEX_RE.test(t)) setDraft(t.toLowerCase());
  };
  const useCustom = () => { onRemember(draft); onChange(draft.toLowerCase()); close(); };
  return (
    <>
      <p className="color-pop-h">Colour</p>
      <div className="pop-row color-grid"><Swatches value={value} onPick={pick} label={(n) => n} /></div>
      {recent.length > 0 && (
        <>
          <p className="color-pop-h">Your colours</p>
          <div className="pop-row color-grid"><Swatches value={value} onPick={pick} recent={recent} presets={false} label={(n) => n} /></div>
        </>
      )}
      <details className="color-more">
        <summary>More colours</summary>
        <div className="color-custom">
          <input type="color" value={draft} onChange={(e) => setDraftBoth(e.target.value)} aria-label="Pick a colour" />
          <input type="text" className="color-hex" value={hexText} onChange={(e) => typed(e.target.value)} maxLength={7} spellCheck={false} aria-label="Colour as a hex code, for example #ff8a65" />
          <button type="button" className="secondary" onClick={useCustom}>Use</button>
        </div>
      </details>
    </>
  );
}

export default function ColorMenu({ value, onChange, onRemember, recent, active, onToggleTool }) {
  const current = resolveColor(value);
  return (
    <ToolMenu
      icon={<span className="hl-icon"><HighlighterIcon /><span className="hl-strip" style={{ background: current.solid }} /></span>}
      label="Highlight"
      title={`Highlight in ${current.name}: select text to mark it`}
      menuLabel={`Colour: ${current.name}. Change colour`}
      active={active}
      onToggleTool={onToggleTool}
    >
      {(close) => <ColorChoices value={value} onChange={onChange} onRemember={onRemember} recent={recent} close={close} />}
    </ToolMenu>
  );
}
