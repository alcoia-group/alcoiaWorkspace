import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  KIND_LABEL, NOTE_MAX, clamp01, countMarks, noMarks, anchorFromSelection, caretAtPoint, highlightNames, highlightsSupported, loadColorChoice, loadInkChoice, saveInkChoice,
  loadMarks, loadRecentColors, marksToMarkdown, newId, rangeFromOffsets, registerColor, rememberColor, resolveAnchor, resolveColor,
  saveColorChoice, saveMarks, scopeLabel, scopeOrder, scopeText,
} from '../lib/annotations.js';
import ColorMenu, { ColorChoices, Swatches } from './ColorMenu.jsx';
import ToolIcon, { LetterIcon } from './ToolIcon.jsx';
import ToolMenu from './ToolMenu.jsx';
import { DRAW_TOOLS, SHAPES, strokePath, worthKeeping } from '../lib/shapes.js';
import { historyReducer, startHistory } from '../lib/markHistory.js';
import { useEditingTools } from '../lib/useEditingTools.js';
import PassageHelp from './PassageHelp.jsx';
import Glyph from './Glyph.jsx';
import { HELP_GLYPH, SELF_REPORT_CHOICES, selfReportAt, selfReportAvailable, subscribeSelfReportAvailable } from '../detection/selfReportBridge.js';

// Reading tools around any viewer: highlighter, underlines, strike-through, a pen, a marker, shapes,
// text boxes, sticky notes, bookmarks and an eraser, with undo and redo. Marks stay on this device. Text marks are drawn with the browser's CSS Custom Highlight
// API, so the document's own text is never touched (the alcoia extension reads it as before).
// Each viewer marks the parts it draws with data-anno-scope (a Word page, a PDF page, a slide).

const TEXT_TOOLS = { highlight: 'hl', underline: 'ul', wavy: 'wv', strike: 'st' };
const PEN_WIDTHS = { thin: 2, medium: 4, thick: 8 };
const MARKER_WIDTHS = { thin: 10, medium: 16, thick: 26 };
const WIDTH_NAME = { thin: 'Thin', medium: 'Medium', thick: 'Thick' };
const COLLAPSE_KEY = 'alcoia_reading_tools_collapsed';

function useScopes(rootRef) {
  const [scopes, setScopes] = useState([]);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    let timer = null;
    const scan = () => {
      const found = [...root.querySelectorAll('[data-anno-scope]')].map((el) => ({ id: el.dataset.annoScope, el }));
      setScopes((prev) => (prev.length === found.length && prev.every((p, i) => p.id === found[i].id && p.el === found[i].el) ? prev : found));
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(scan, 120); };
    scan();
    const mo = new MutationObserver(later);
    mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-anno-scope'] });
    return () => { mo.disconnect(); clearTimeout(timer); };
  }, [rootRef]);
  return scopes;
}

function StrokeLayer({ scopeId, strokes, drawing, color, width, onAdd, onErase }) {
  const svgRef = useRef(null);
  const [live, setLive] = useState(null);
  const mine = strokes.filter((s) => s.scope === scopeId);
  const pt = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  const down = (e) => {
    if (!DRAW_TOOLS.includes(drawing) || e.button > 0) return;
    e.preventDefault();
    svgRef.current.setPointerCapture?.(e.pointerId);
    const r = svgRef.current.getBoundingClientRect();
    setLive({ points: [pt(e)], ...(SHAPES[drawing] ? { shape: drawing, ratio: r.width / r.height } : {}), ...(drawing === 'marker' ? { marker: true } : {}) });
  };
  const move = (e) => {
    if (!live) return;
    const p = pt(e);
    const last = live.points[live.points.length - 1];
    if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 0.002) return;
    setLive({ ...live, points: live.shape ? [live.points[0], p] : [...live.points, p] });
  };
  const up = () => {
    if (live && worthKeeping(live)) onAdd({ id: newId(), scope: scopeId, color, width, ...live });
    setLive(null);
  };
  const active = DRAW_TOOLS.includes(drawing) ? 'draw' : drawing === 'eraser' ? 'eraser' : undefined;
  return (
    <svg
      ref={svgRef}
      className="stroke-layer"
      data-active={active}
      viewBox="0 0 1 1"
      preserveAspectRatio="none"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      aria-hidden="true"
    >
      {mine.map((s) => (
        <path
          key={s.id}
          className={s.marker ? 'marker-stroke' : undefined}
          d={strokePath(s)}
          stroke={resolveColor(s.color).solid}
          strokeWidth={s.width}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
          onClick={drawing === 'eraser' ? () => onErase(s.id) : undefined}
          style={{ pointerEvents: drawing === 'eraser' ? 'stroke' : 'none' }}
        />
      ))}
      {live && (
        <path className={live.marker ? 'marker-stroke' : undefined} d={strokePath(live)} stroke={resolveColor(color).solid} strokeWidth={width} fill="none" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      )}
    </svg>
  );
}

// Sticky notes: a small pin per note, drawn inside the page or slide it belongs to and placed as
// fractions of that scope, so it follows zoom. The pin holds no text (its name is an attribute and
// its look comes from CSS), so nothing is added to the passage text the detection code reads. The
// note body opens in a popup outside the document.
function StickyLayer({ scopeId, stickies, openId, onToggle, onMove }) {
  const layerRef = useRef(null);
  const drag = useRef(null);
  const mine = stickies.filter((s) => s.scope === scopeId);
  if (mine.length === 0) return null;
  const frac = (e) => {
    const r = layerRef.current.getBoundingClientRect();
    return [clamp01((e.clientX - r.left) / r.width), clamp01((e.clientY - r.top) / r.height)];
  };
  const down = (e, s) => {
    if (e.button > 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { id: s.id, x0: e.clientX, y0: e.clientY, moved: false };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.abs(e.clientX - d.x0) + Math.abs(e.clientY - d.y0) < 5) return;
    d.moved = true;
    const [x, y] = frac(e);
    onMove(d.id, x, y);
  };
  const up = (e, s) => {
    const d = drag.current;
    drag.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
    if (d && !d.moved) onToggle(s.id);
  };
  const key = (e, s) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', ' '].includes(e.key)) return;
    e.stopPropagation(); // the viewer must not also turn the slide or page
    const step = e.shiftKey ? 0.05 : 0.01;
    const dx = { ArrowLeft: -step, ArrowRight: step }[e.key] ?? 0;
    const dy = { ArrowUp: -step, ArrowDown: step }[e.key] ?? 0;
    if (dx || dy) { e.preventDefault(); onMove(s.id, clamp01(s.x + dx), clamp01(s.y + dy)); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(s.id); }
  };
  return (
    <div className="sticky-layer annotator-ui" ref={layerRef}>
      {mine.map((s, i) => (
        <button
          key={s.id}
          type="button"
          className={s.id === openId ? 'sticky-pin open' : 'sticky-pin'}
          data-sticky-id={s.id}
          style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, '--c': resolveColor(s.color).solid }}
          aria-label={`Sticky note ${i + 1}${s.text ? `: ${s.text.slice(0, 60)}` : ' (empty)'}. Enter opens it, arrow keys move it.`}
          aria-expanded={s.id === openId}
          onPointerDown={(e) => down(e, s)}
          onPointerMove={move}
          onPointerUp={(e) => up(e, s)}
          onPointerCancel={() => { drag.current = null; }}
          onKeyDown={(e) => key(e, s)}
        />
      ))}
    </div>
  );
}

// Text typed straight onto the page. Each one is a field, so its words are never part of the
// document's own text (the layer is skipped by the marks and by the detection code).
function TextLayer({ scopeId, texts, editable, tool, focusId, onFocused, onChange, onMove, onRemove }) {
  const layerRef = useRef(null);
  const drag = useRef(null);
  const mine = texts.filter((t) => t.scope === scopeId);
  if (mine.length === 0) return null;
  const down = (e, t) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, x0: t.x, y0: t.y };
  };
  const move = (e, t) => {
    const d = drag.current;
    if (!d) return;
    const r = layerRef.current.getBoundingClientRect();
    onMove(t.id, clamp01(d.x0 + (e.clientX - d.x) / r.width), clamp01(d.y0 + (e.clientY - d.y) / r.height));
  };
  return (
    <div className="text-layer annotator-ui" data-anno-skip ref={layerRef}>
      {mine.map((t) => (
        <div key={t.id} className="page-text" style={{ left: `${t.x * 100}%`, top: `${t.y * 100}%`, '--c': resolveColor(t.color).solid }} onClick={tool === 'eraser' ? () => onRemove(t.id) : undefined}>
          {editable && <span className="page-text-grip" title="Drag to move" aria-hidden="true" onPointerDown={(e) => down(e, t)} onPointerMove={(e) => move(e, t)} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />}
          <textarea
            value={t.text}
            rows={Math.max(1, t.text.split('\n').length)}
            cols={Math.min(34, Math.max(8, ...t.text.split('\n').map((l) => l.length + 1)))}
            readOnly={!editable || tool === 'eraser'}
            ref={(el) => { if (el && focusId === t.id) { el.focus({ preventScroll: true }); onFocused(); } }}
            onChange={(e) => onChange(t.id, e.target.value.slice(0, NOTE_MAX))}
            onBlur={() => { if (!t.text.trim()) onRemove(t.id); }}
            onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') e.currentTarget.blur(); }}
            placeholder="Type here"
            aria-label="Text on the page"
          />
          {editable && <button type="button" className="page-text-del" onMouseDown={(e) => e.preventDefault()} onClick={() => onRemove(t.id)} aria-label="Delete this text">×</button>}
        </div>
      ))}
    </div>
  );
}

function BookmarkLayer({ scopeId, bookmarks, onOpen }) {
  const mine = bookmarks.filter((b) => b.scope === scopeId);
  if (mine.length === 0) return null;
  return (
    <div className="sticky-layer annotator-ui" data-anno-skip>
      {mine.map((b) => (
        <button key={b.id} type="button" className="bookmark-flag" style={{ top: `${b.y * 100}%` }} onClick={onOpen} title={b.label ? `Bookmark: ${b.label}` : 'Bookmark'} aria-label={`Bookmark${b.label ? `: ${b.label}` : ''}. Opens My marks.`}>
          <ToolIcon name="bookmark" />
        </button>
      ))}
    </div>
  );
}

const isTyping = (el) => !!el?.closest?.('input, textarea, select, [contenteditable="true"]');

export default function Annotator({ docKey, title, children }) {
  const rootRef = useRef(null);
  const scopes = useScopes(rootRef);
  const supported = useMemo(highlightsSupported, []);
  const editable = useEditingTools(); // false on a phone: marks are drawn, nothing can be edited
  const [barH, setBarH] = useState(0);
  const [history, dispatch] = useReducer(historyReducer, docKey, (k) => startHistory(loadMarks(k)));
  const marks = history.now;
  const setMarks = useCallback((change) => dispatch({ type: 'change', change, at: Date.now() }), []);
  const [toolChoice, setTool] = useState('select'); // select | highlight | underline | wavy | strike | a DRAW_TOOLS name | text | eraser
  const [shape, setShape] = useState('arrow'); // the shape the Shapes button draws
  const tool = editable ? toolChoice : 'select';
  const [color, setColorState] = useState(() => { const c = loadColorChoice(); registerColor(c); return c; });
  const [recentColors, setRecentColors] = useState(loadRecentColors);
  const setColor = useCallback((c) => { registerColor(c); setColorState(c); saveColorChoice(c); }, []);
  const [inkColor, setInkState] = useState(() => { const c = loadInkChoice(); registerColor(c); return c; });
  const setInk = useCallback((c) => { registerColor(c); setInkState(c); saveInkChoice(c); }, []);
  const rememberCustom = useCallback((hex) => { registerColor(hex); setRecentColors((l) => rememberColor(l, hex)); }, []);
  const [penWidth, setPenWidth] = useState('medium');
  const [panelChoice, setPanel] = useState(false);
  // The tools bar can be folded to one slim row; the choice is kept in this browser.
  const [collapsed, setCollapsedState] = useState(() => {
    try { return localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; }
  });
  const setCollapsed = (v) => {
    setCollapsedState(v);
    try { localStorage.setItem(COLLAPSE_KEY, v ? '1' : '0'); } catch { /* storage blocked: the choice lasts this visit */ }
    if (v) { setTool('select'); setPopover(null); }
  };
  const panel = editable && panelChoice;
  const selectionNode = useRef(null);
  const selectionWords = useRef('');
  const [helpAvailable, setHelpAvailable] = useState(selfReportAvailable());
  const [helpSent, setHelpSent] = useState(false);
  useEffect(() => subscribeSelfReportAvailable(setHelpAvailable), []);
  const askHelp = (subtype) => {
    const sent = selfReportAt(selectionNode.current, subtype, selectionWords.current);
    setHelpSent(sent ? 'sent' : 'none');
    window.setTimeout(() => { setHelpSent(false); setPopover(null); }, 1100);
  };
  const [popover, setPopover] = useState(null); // { x, y, kind: 'new' | 'edit', pieces?, id? }
  const [saveFailed, setSaveFailed] = useState(false);
  const [focusNote, setFocusNote] = useState(null);
  const [focusText, setFocusText] = useState(null);
  const [openId, setOpenId] = useState(null); // open sticky note
  const [stickyPos, setStickyPos] = useState(null); // { x, y } of the open note's popup
  const barRef = useRef(null);
  const resolved = useRef(new Map()); // id -> { scopeEl, start, end }
  const pending = useRef(null);

  useEffect(() => { dispatch({ type: 'reset', marks: loadMarks(docKey) }); setOpenId(null); }, [docKey]);
  // Ctrl+Z and Ctrl+Y (or Ctrl+Shift+Z) as anywhere else. While typing, the field keeps its own undo.
  useEffect(() => {
    if (!editable) return undefined;
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || isTyping(e.target)) return;
      const k = e.key.toLowerCase();
      const type = k === 'z' ? (e.shiftKey ? 'redo' : 'undo') : k === 'y' && !e.metaKey ? 'redo' : null;
      if (!type) return;
      e.preventDefault();
      setPopover(null);
      dispatch({ type });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [editable]);
  useEffect(() => { if (!editable) { setPopover(null); setOpenId(null); } }, [editable]);
  // The reading tools bar is sticky; the viewer's own toolbar sticks just below it (CSS var --anno-h).
  useEffect(() => {
    const el = barRef.current;
    if (!el || !editable) { setBarH(0); return undefined; }
    const measure = () => setBarH(Math.round(el.getBoundingClientRect().height));
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [editable, collapsed]);
  useEffect(() => {
    const t = setTimeout(() => setSaveFailed(!saveMarks(docKey, marks)), 300);
    return () => clearTimeout(t);
  }, [docKey, marks]);

  // Draw the text marks: one named highlight per kind and colour, ranges rebuilt whenever the
  // marks or the drawn parts of the document change.
  useEffect(() => {
    if (!supported) return undefined;
    const groups = new Map();
    resolved.current = new Map();
    for (const { id: scopeId, el } of scopes) {
      const here = marks.items.filter((m) => m.scope === scopeId);
      if (here.length === 0) continue;
      const text = scopeText(el);
      for (const m of here) {
        const at = resolveAnchor(m, text);
        if (!at) continue;
        const range = rangeFromOffsets(el, at[0], at[1]);
        if (!range) continue;
        resolved.current.set(m.id, { scopeEl: el, start: at[0], end: at[1] });
        const name = `alc-${m.kind}-${registerColor(m.color)}`;
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(range);
      }
    }
    const names = highlightNames();
    // A browser with a partial Custom Highlight API must never break reading: drawing is best effort.
    const clear = () => { try { for (const n of names) CSS.highlights.delete(n); } catch { /* not supported */ } };
    clear();
    try {
      for (const [name, ranges] of groups) CSS.highlights.set(name, new Highlight(...ranges));
    } catch { /* marks stay stored; they are just not drawn here */ }
    return clear;
  }, [supported, scopes, marks.items]);

  const addItems = useCallback((pieces, kind, col) => {
    setMarks((m) => ({ ...m, items: [...m.items, ...pieces.map((p) => ({ id: newId(), kind, color: col, note: '', createdAt: Date.now(), ...p }))] }));
  }, [setMarks]);

  const piecesFromSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!rootRef.current?.contains(range.commonAncestorContainer)) return null;
    const out = [];
    for (const { id, el } of scopes) {
      const a = anchorFromSelection(range, el);
      if (a) out.push({ scope: id, ...a });
    }
    return out.length ? { pieces: out, rect: range.getBoundingClientRect(), node: range.startContainer } : null;
  };

  const onSelectionEnd = (e) => {
    if (!editable || !supported || e.target.closest?.('.annotator-ui')) return;
    setTimeout(() => {
      const got = piecesFromSelection();
      if (!got) return;
      if (TEXT_TOOLS[tool]) {
        addItems(got.pieces, TEXT_TOOLS[tool], tool === 'highlight' ? color : inkColor);
        window.getSelection().removeAllRanges();
        return;
      }
      if (tool !== 'select') return;
      pending.current = got.pieces;
      selectionNode.current = got.node;
      selectionWords.current = String(window.getSelection() || '');
      setPopover({ kind: 'new', x: Math.min(got.rect.left + got.rect.width / 2, window.innerWidth - 150), y: got.rect.bottom + 8, above: got.rect.top });
    }, 0);
  };

  const onClick = (e) => {
    if (!editable || e.target.closest?.('.annotator-ui, .stroke-layer, button, a')) return;
    if (!supported && tool !== 'text') return;
    if (!window.getSelection().isCollapsed) return;
    if (tool === 'text') {
      const page = e.target.closest?.('[data-anno-scope]');
      if (!page) return;
      const r = page.getBoundingClientRect();
      const t = { id: newId(), scope: page.dataset.annoScope, x: clamp01((e.clientX - r.left) / r.width), y: clamp01((e.clientY - r.top - 12) / r.height), text: '', color: inkColor, createdAt: Date.now() };
      setMarks((m) => ({ ...m, texts: [...m.texts, t] }));
      setFocusText(t.id);
      setTool('select');
      return;
    }
    if (tool !== 'select' && tool !== 'eraser') return;
    const at = caretAtPoint(e.clientX, e.clientY);
    if (!at) { setPopover(null); return; }
    const hit = [...resolved.current.entries()].filter(([, r]) => r.scopeEl === at.scopeEl && at.offset >= r.start && at.offset < r.end).map(([id]) => id);
    if (hit.length === 0) { setPopover(null); return; }
    if (tool === 'eraser') {
      setMarks((m) => ({ ...m, items: m.items.filter((it) => !hit.includes(it.id)) }));
      return;
    }
    setPopover({ kind: 'edit', id: hit[hit.length - 1], x: Math.min(e.clientX, window.innerWidth - 260), y: e.clientY + 12, above: e.clientY - 4 });
  };

  const applyNew = (kind, col, withNote) => {
    const pieces = pending.current;
    if (!pieces) return;
    const base = pieces.map((p) => ({ id: newId(), kind, color: col, note: '', createdAt: Date.now(), ...p }));
    setMarks((m) => ({ ...m, items: [...m.items, ...base] }));
    window.getSelection().removeAllRanges();
    pending.current = null;
    setPopover(withNote ? { kind: 'edit', id: base[0].id, x: popover.x, y: popover.y, above: popover.above } : null);
  };

  const update = (id, patch) => setMarks((m) => ({ ...m, items: m.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) }));
  const remove = (id) => { setMarks((m) => ({ ...m, items: m.items.filter((it) => it.id !== id) })); setPopover(null); };

  // Keep the open sticky note's popup beside its pin through scroll, zoom and slide changes.
  useEffect(() => {
    if (!openId) { setStickyPos(null); return undefined; }
    let raf = 0;
    const tick = () => {
      const pin = rootRef.current?.querySelector(`[data-sticky-id="${openId}"]`);
      if (pin) {
        const r = pin.getBoundingClientRect();
        const w = Math.min(250, window.innerWidth - 20);
        const x = Math.max(10, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 10));
        const below = r.bottom + 190 < window.innerHeight;
        const y = below ? r.bottom + 8 : Math.max(10, r.top - 190);
        setStickyPos((p) => (p && p.x === x && p.y === y ? p : { x, y }));
      } else setStickyPos((p) => (p === null ? p : null));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [openId]);

  useEffect(() => {
    if (!openId) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      const pin = rootRef.current?.querySelector(`[data-sticky-id="${openId}"]`);
      setOpenId(null);
      pin?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openId]);

  // The page or slide most in view, and how far down it a little below the top of the screen is.
  const inView = () => {
    let best = null; let bestOverlap = 0;
    for (const { id, el } of scopes) {
      const r = el.getBoundingClientRect();
      const overlap = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
      if (overlap > bestOverlap) { best = { id, r }; bestOverlap = overlap; }
    }
    if (!best) return null;
    const edge = Math.max(best.r.top, (barRef.current?.getBoundingClientRect().bottom ?? 0) + 50);
    return { scope: best.id, y: clamp01((edge + 60 - best.r.top) / best.r.height) };
  };
  // A menu beside the text it is about: below it when there is room, above it when there is not.
  const placePop = useCallback((el) => {
    if (!el) return;
    const h = el.getBoundingClientRect().height;
    const y = Number(el.dataset.y);
    const above = Number(el.dataset.above);
    el.style.top = `${y + h <= window.innerHeight - 8 ? y : Math.max(8, Math.min(above - h - 8, window.innerHeight - h - 8))}px`;
  }, []);
  const addSticky = () => {
    const at = inView();
    if (!at) return;
    const s = { id: newId(), scope: at.scope, x: 0.5, y: at.y, text: '', color, createdAt: Date.now() };
    setMarks((m) => ({ ...m, stickies: [...m.stickies, s] }));
    setPopover(null);
    setOpenId(s.id);
  };
  const addBookmark = () => {
    const at = inView();
    if (!at) return;
    const b = { id: newId(), scope: at.scope, y: at.y, label: '', createdAt: Date.now() };
    setMarks((m) => ({ ...m, bookmarks: [...m.bookmarks, b] }));
    setPanel(true);
    setFocusNote(b.id);
  };
  const updateBookmark = (id, label) => setMarks((m) => ({ ...m, bookmarks: m.bookmarks.map((b) => (b.id === id ? { ...b, label: label.slice(0, 80) } : b)) }));
  const removeBookmark = (id) => setMarks((m) => ({ ...m, bookmarks: m.bookmarks.filter((b) => b.id !== id) }));
  const updateText = (id, patch) => setMarks((m) => ({ ...m, texts: m.texts.map((t) => (t.id === id ? { ...t, ...patch } : t)) }));
  const removeText = (id) => setMarks((m) => ({ ...m, texts: m.texts.filter((t) => t.id !== id) }));
  const updateSticky = (id, patch) => setMarks((m) => ({ ...m, stickies: m.stickies.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const removeSticky = (id) => { setMarks((m) => ({ ...m, stickies: m.stickies.filter((s) => s.id !== id) })); setOpenId(null); };
  const moveSticky = useCallback((id, x, y) => updateSticky(id, { x, y }), []);
  const addNote = () => {
    const n = { id: newId(), text: '', createdAt: Date.now() };
    setMarks((m) => ({ ...m, notes: [...m.notes, n] }));
    setPanel(true);
    setFocusNote(n.id);
  };
  const updateNote = (id, text) => setMarks((m) => ({ ...m, notes: m.notes.map((n) => (n.id === id ? { ...n, text: text.slice(0, NOTE_MAX) } : n)) }));
  const removeNote = (id) => setMarks((m) => ({ ...m, notes: m.notes.filter((n) => n.id !== id) }));
  const toggleSticky = useCallback((id) => { setPopover(null); setOpenId((cur) => (cur === id ? null : id)); }, []);

  const goTo = (item) => {
    window.dispatchEvent(new CustomEvent('alcoia:goto-scope', { detail: { scope: item.scope } }));
    setTimeout(() => {
      const el = rootRef.current?.querySelector(`[data-anno-scope="${item.scope}"]`);
      if (!el) return;
      const spot = item.y != null ? el.getBoundingClientRect().height * item.y : resolved.current.has(item.id) ? null : 0;
      const range = resolved.current.get(item.id);
      const top = spot ?? (rangeFromOffsets(range.scopeEl, range.start, range.end)?.getBoundingClientRect().top - el.getBoundingClientRect().top);
      // A marker of no size at the exact spot: scrolling to it works in the window and in full screen alike.
      const at = document.createElement('span');
      at.style.cssText = `position:absolute;left:0;top:${top}px;width:1px;height:1px;pointer-events:none`;
      el.appendChild(at);
      at.scrollIntoView({ block: 'center', behavior: 'smooth' });
      at.remove();
    }, 60);
  };

  const download = () => {
    const blob = new Blob([marksToMarkdown(title ?? 'this reading', marks.items, marks)], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(title ?? 'notes').replace(/[^\w-]+/g, '-').slice(0, 60)}-notes.md`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const clearAll = () => {
    if (window.confirm('Remove every mark you made on this document? You can undo this until you leave the page.')) {
      setMarks(noMarks);
      setOpenId(null);
      setPopover(null);
    }
  };

  const editing = popover?.kind === 'edit' ? marks.items.find((i) => i.id === popover.id) : null;
  const sortedItems = [...marks.items].sort((a, b) => scopeOrder(a.scope) - scopeOrder(b.scope) || a.start - b.start);
  const textToolButtons = [['underline', 'Underline'], ['wavy', 'Wavy'], ['strike', 'Strike']];
  const count = countMarks(marks);
  const toggleTool = (k) => { setTool(tool === k ? 'select' : k); setPopover(null); };
  const ink = resolveColor(inkColor).solid;
  const places = [...marks.bookmarks].sort((a, b) => scopeOrder(a.scope) - scopeOrder(b.scope) || a.y - b.y);
  const textRows = [...marks.texts].sort((a, b) => scopeOrder(a.scope) - scopeOrder(b.scope) || a.y - b.y);
  const thickness = (close) => (
    <>
      <p className="color-pop-h">Thickness</p>
      <div className="width-row" role="group" aria-label="Thickness">
        {Object.keys(PEN_WIDTHS).map((w) => (
          <button key={w} type="button" className={w === penWidth ? 'tool on' : 'tool'} onClick={() => { setPenWidth(w); close(); }} aria-pressed={w === penWidth} aria-label={WIDTH_NAME[w]} title={WIDTH_NAME[w]}>
            <span className="width-line" style={{ height: PEN_WIDTHS[w], background: ink }} />
          </button>
        ))}
      </div>
      <ColorChoices value={inkColor} onChange={setInk} onRemember={rememberCustom} recent={recentColors} close={close} />
    </>
  );
  const openSticky = marks.stickies.find((s) => s.id === openId);
  const stickyRows = [...marks.stickies].sort((a, b) => scopeOrder(a.scope) - scopeOrder(b.scope) || a.y - b.y);

  return (
    <div className="annotator" data-tool={tool} data-editable={editable ? 'true' : 'false'} style={{ '--anno-h': `${barH}px` }} ref={rootRef} onMouseUp={onSelectionEnd} onTouchEnd={onSelectionEnd} onKeyUp={onSelectionEnd} onClick={onClick}>
      {editable && collapsed && (
      <div className="annotator-bar annotator-ui is-collapsed" role="toolbar" aria-label="Reading tools" ref={barRef}>
        <button type="button" className={panel ? 'tool on' : 'tool'} onClick={() => setPanel((v) => !v)} aria-expanded={panel}>My marks{count ? ` (${count})` : ''}</button>
        <button type="button" className="tool tools-toggle" onClick={() => setCollapsed(false)} aria-expanded="false">Show reading tools</button>
      </div>
      )}
      {editable && !collapsed && (
      <div className="annotator-bar ribbon annotator-ui" role="toolbar" aria-label="Reading tools" ref={barRef}>
        <span className="ribbon-group" role="group" aria-label="Undo">
          <button type="button" className="tool" onClick={() => { setPopover(null); dispatch({ type: 'undo' }); }} disabled={history.past.length === 0} title="Undo (Ctrl+Z)"><span className="tool-face"><ToolIcon name="undo" /></span><span className="tool-name">Undo</span></button>
          <button type="button" className="tool" onClick={() => { setPopover(null); dispatch({ type: 'redo' }); }} disabled={history.future.length === 0} title="Redo (Ctrl+Y)"><span className="tool-face"><ToolIcon name="redo" /></span><span className="tool-name">Redo</span></button>
        </span>
        <span className="ribbon-group" role="group" aria-label="Mark the text">
          <button type="button" className={tool === 'select' ? 'tool on' : 'tool'} onClick={() => { setTool('select'); setPopover(null); }} aria-pressed={tool === 'select'} title="Select text; a menu appears"><span className="tool-face"><ToolIcon name="select" /></span><span className="tool-name">Select</span></button>
          {supported && (
            <ColorMenu value={color} onChange={setColor} onRemember={rememberCustom} recent={recentColors} active={tool === 'highlight'} onToggleTool={() => toggleTool('highlight')} />
          )}
          {supported && textToolButtons.map(([k, label]) => (
            <button key={k} type="button" className={tool === k ? 'tool on' : 'tool'} onClick={() => toggleTool(k)} aria-pressed={tool === k} title={`${label}: select text to mark it`}>
              <span className="tool-face"><LetterIcon kind={k} color={ink} /></span><span className="tool-name">{label}</span>
            </button>
          ))}
        </span>
        <span className="ribbon-group" role="group" aria-label="Draw">
          <ToolMenu icon={<span className="hl-icon"><ToolIcon name="pen" /><span className="hl-strip" style={{ background: ink }} /></span>} label="Pen" title="Draw freehand on the page" menuLabel="Pen thickness and colour" active={tool === 'pen'} onToggleTool={() => toggleTool('pen')}>{thickness}</ToolMenu>
          <button type="button" className={tool === 'marker' ? 'tool on' : 'tool'} onClick={() => toggleTool('marker')} aria-pressed={tool === 'marker'} title="A wide see-through pen in the highlight colour, for figures and pictures"><span className="tool-face"><ToolIcon name="marker" /></span><span className="tool-name">Marker</span></button>
          <ToolMenu icon={<ToolIcon name={shape} />} label="Shapes" title={`${SHAPES[shape]}: drag on the page to draw it`} menuLabel="Choose a shape" active={!!SHAPES[tool]} onToggleTool={() => toggleTool(SHAPES[tool] ? tool : shape)}>
            {(close) => (
              <>
                <p className="color-pop-h">Shape</p>
                <div className="width-row" role="group" aria-label="Shape">
                  {Object.entries(SHAPES).map(([k, name]) => (
                    <button key={k} type="button" className={shape === k ? 'tool on' : 'tool'} onClick={() => { setShape(k); setTool(k); close(); }} aria-pressed={shape === k} aria-label={name} title={name}><ToolIcon name={k} /></button>
                  ))}
                </div>
                {thickness(close)}
              </>
            )}
          </ToolMenu>
          <button type="button" className={tool === 'eraser' ? 'tool on' : 'tool'} onClick={() => toggleTool('eraser')} aria-pressed={tool === 'eraser'} title="Click a mark, a drawing or a text to remove it"><span className="tool-face"><ToolIcon name="eraser" /></span><span className="tool-name">Eraser</span></button>
        </span>
        <span className="ribbon-group" role="group" aria-label="Write">
          <button type="button" className={tool === 'text' ? 'tool on' : 'tool'} onClick={() => toggleTool('text')} aria-pressed={tool === 'text'} title="Click on the page to type there"><span className="tool-face"><ToolIcon name="text" /></span><span className="tool-name">Text</span></button>
          <button type="button" className="tool" onClick={addSticky} disabled={scopes.length === 0} title="Pin a small note to the page or slide in view"><span className="tool-face"><ToolIcon name="sticky" /></span><span className="tool-name">Sticky note</span></button>
          <button type="button" className="tool" onClick={addNote} title="Write a note about this reading"><span className="tool-face"><ToolIcon name="note" /></span><span className="tool-name">Note</span></button>
          <button type="button" className="tool" onClick={addBookmark} disabled={scopes.length === 0} title="Mark this place so you can come back to it"><span className="tool-face"><ToolIcon name="bookmark" /></span><span className="tool-name">Bookmark</span></button>
        </span>
        <span className="ribbon-group ribbon-end">
          <button type="button" className={panel ? 'tool on' : 'tool'} onClick={() => setPanel((v) => !v)} aria-expanded={panel} title="Everything you marked in this reading"><span className="tool-face"><ToolIcon name="marks" /></span><span className="tool-name">My marks{count ? ` (${count})` : ''}</span></button>
          <button type="button" className="tool" onClick={() => setCollapsed(true)} aria-expanded="true" title="Fold the tools into one row"><span className="tool-face"><ToolIcon name="fold" /></span><span className="tool-name">Hide</span></button>
        </span>
      </div>
      )}
      {editable && !supported && <p className="annotator-note annotator-ui muted">Highlighting needs a newer browser. The pen still works.</p>}
      {editable && saveFailed && <p className="annotator-note annotator-ui alert alert-error">Your marks could not be saved on this device (storage is full or blocked).</p>}
      <div className="annotator-body">
        <div className="annotator-doc">{children}</div>
        {panel && (
          <aside className="annotator-panel annotator-ui" aria-label="My marks">
            <h2 className="panel-title">My marks</h2>
            <p className="muted small">Saved on this device only.</p>
            {count === 0 && <p className="muted">Nothing marked yet.</p>}
            {places.length > 0 && (
              <>
                <h3 className="panel-h">Bookmarks</h3>
                <ul>
                  {places.map((b) => (
                    <li key={b.id} className="place-item">
                      <button type="button" className="place-go" onClick={() => goTo(b)}>{scopeLabel(b.scope)}</button>
                      <input type="text" value={b.label} onChange={(e) => updateBookmark(b.id, e.target.value)} placeholder="Name this place" aria-label="Bookmark name" ref={(el) => { if (el && focusNote === b.id) { el.focus(); setFocusNote(null); } }} />
                      <button type="button" className="mark-del secondary" onClick={() => removeBookmark(b.id)} aria-label="Delete this bookmark" title="Delete"><ToolIcon name="trash" /></button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {sortedItems.length > 0 && <h3 className="panel-h">Marked text</h3>}
            <ul>
              {sortedItems.map((it) => (
                <li key={it.id}>
                  <button type="button" className="mark-row" onClick={() => goTo(it)}>
                    <span className={`mark-chip kind-${it.kind}`} style={{ '--c': resolveColor(it.color).solid, '--f': resolveColor(it.color).fill }} aria-hidden="true" />
                    <span className="mark-body">
                      <span className="mark-where">{scopeLabel(it.scope)} · {KIND_LABEL[it.kind]}{resolved.current.has(it.id) ? '' : ' · text moved'}</span>
                      <span className="mark-quote">{it.quote.length > 140 ? `${it.quote.slice(0, 140)}…` : it.quote}</span>
                      {it.note && <span className="mark-note">{it.note}</span>}
                    </span>
                  </button>
                  <button type="button" className="mark-del secondary" onClick={() => remove(it.id)} aria-label="Delete this mark" title="Delete"><ToolIcon name="trash" /></button>
                </li>
              ))}
            </ul>
            {textRows.length > 0 && (
              <>
                <h3 className="panel-h">Text on the page</h3>
                <ul>
                  {textRows.map((t) => (
                    <li key={t.id}>
                      <button type="button" className="mark-row" onClick={() => goTo(t)}>
                        <span className="mark-body">
                          <span className="mark-where">{scopeLabel(t.scope)}</span>
                          <span>{t.text ? t.text.slice(0, 140) : 'Empty'}</span>
                        </span>
                      </button>
                      <button type="button" className="mark-del secondary" onClick={() => removeText(t.id)} aria-label="Delete this text" title="Delete"><ToolIcon name="trash" /></button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {stickyRows.length > 0 && (
              <>
                <h3 className="panel-h">Sticky notes</h3>
                <ul>
                  {stickyRows.map((st) => (
                    <li key={st.id}>
                      <button type="button" className="mark-row" onClick={() => { goTo(st); setTimeout(() => setOpenId(st.id), 250); }}>
                        <span className="mark-chip sticky-chip" style={{ '--c': resolveColor(st.color).solid }} aria-hidden="true" />
                        <span className="mark-body">
                          <span className="mark-where">{scopeLabel(st.scope)} · Sticky note</span>
                          <span className="mark-note">{st.text ? (st.text.length > 140 ? `${st.text.slice(0, 140)}…` : st.text) : 'Empty'}</span>
                        </span>
                      </button>
                      <button type="button" className="mark-del secondary" onClick={() => removeSticky(st.id)} aria-label="Delete this sticky note" title="Delete"><ToolIcon name="trash" /></button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <h3 className="panel-h">Notes</h3>
            {marks.notes.length === 0 && <p className="muted small">Notes about the whole reading go here. Press Note to write one.</p>}
            <ul>
              {marks.notes.map((n) => (
                <li key={n.id} className="note-item">
                  <textarea
                    className="note-text"
                    rows={4}
                    value={n.text}
                    ref={(el) => { if (el && focusNote === n.id) { el.focus(); setFocusNote(null); } }}
                    onChange={(e) => updateNote(n.id, e.target.value)}
                    aria-label="Note about this reading"
                    placeholder="Write a note"
                  />
                  <button type="button" className="mark-del secondary" onClick={() => removeNote(n.id)} aria-label="Delete this note" title="Delete"><ToolIcon name="trash" /></button>
                </li>
              ))}
            </ul>
            {marks.strokes.length > 0 && <p className="muted small">{marks.strokes.length} drawing{marks.strokes.length === 1 ? '' : 's'}.</p>}
            <div className="panel-actions">
              <button type="button" className="secondary" onClick={download} disabled={count === marks.strokes.length}>Download notes (.md)</button>
              <button type="button" className="secondary" onClick={clearAll} disabled={count === 0}>Remove all</button>
            </div>
          </aside>
        )}
      </div>

      {scopes.map(({ id, el }) => createPortal(
        <StrokeLayer
          key={id}
          scopeId={id}
          strokes={marks.strokes}
          drawing={tool}
          color={tool === 'marker' ? color : inkColor}
          width={(tool === 'marker' ? MARKER_WIDTHS : PEN_WIDTHS)[penWidth]}
          onAdd={(s) => setMarks((m) => ({ ...m, strokes: [...m.strokes, s] }))}
          onErase={(sid) => setMarks((m) => ({ ...m, strokes: m.strokes.filter((x) => x.id !== sid) }))}
        />,
        el,
        id,
      ))}

      {scopes.map(({ id, el }) => createPortal(
        <>
          <TextLayer scopeId={id} texts={marks.texts} editable={editable} tool={tool} focusId={focusText} onFocused={() => setFocusText(null)} onChange={(tid, text) => updateText(tid, { text })} onMove={(tid, x, y) => updateText(tid, { x, y })} onRemove={removeText} />
          {editable && <BookmarkLayer scopeId={id} bookmarks={marks.bookmarks} onOpen={() => setPanel(true)} />}
        </>,
        el,
        `tx-${id}`,
      ))}

      {editable && scopes.map(({ id, el }) => createPortal(
        <StickyLayer key={id} scopeId={id} stickies={marks.stickies} openId={openId} onToggle={toggleSticky} onMove={moveSticky} />,
        el,
        `st-${id}`,
      ))}

      {editable && openSticky && stickyPos && (
        <div className="annotator-pop annotator-ui sticky-pop" style={{ left: stickyPos.x, top: stickyPos.y }} role="dialog" aria-label="Sticky note">
          <textarea
            autoFocus
            value={openSticky.text}
            onChange={(e) => updateSticky(openSticky.id, { text: e.target.value.slice(0, NOTE_MAX) })}
            placeholder="Write a note"
            rows={4}
            aria-label="Sticky note text"
          />
          <div className="pop-row">
            <Swatches value={openSticky.color} onPick={(c) => updateSticky(openSticky.id, { color: c })} recent={recentColors} />
          </div>
          <div className="pop-row">
            <button type="button" className="secondary" onClick={() => setOpenId(null)}>Done</button>
            <button type="button" className="secondary" onClick={() => removeSticky(openSticky.id)}>Delete</button>
          </div>
        </div>
      )}

      {!editable && <PassageHelp rootRef={rootRef} />}

      {editable && popover?.kind === 'new' && (
        <div className="annotator-pop annotator-ui" ref={placePop} data-y={popover.y} data-above={popover.above} style={{ left: Math.max(8, Math.min(popover.x, window.innerWidth - 372)), top: popover.y, width: 'min(364px, calc(100vw - 16px))' }} role="menu">
          <div className="pop-row">
            <Swatches value="" onPick={(c) => applyNew('hl', c, false)} recent={recentColors} label={(n) => `Highlight ${n}`} />
          </div>
          <div className="pop-row">
            {[['ul', 'underline', 'Underline'], ['wv', 'wavy', 'Wavy'], ['st', 'strike', 'Strike']].map(([k, icon, name]) => (
              <button key={k} type="button" className="tool" onClick={() => applyNew(k, inkColor, false)} aria-label={name} title={name}><LetterIcon kind={icon} color={ink} /></button>
            ))}
            <button type="button" className="tool" onClick={() => applyNew('hl', color, true)} title="Highlight it and write a note"><ToolIcon name="note" />Add a note</button>
          </div>
          {helpAvailable && (
            <>
            <div className="help-caption muted">Need help with this passage?</div>
            <div className="pop-row help-row" role="group" aria-label="Ask for help on this passage">
              {helpSent ? (
                <span className="muted" role="status">{helpSent === 'sent' ? 'Thanks. Help is on its way for this passage.' : 'Could not find that passage.'}</span>
              ) : SELF_REPORT_CHOICES.map((c) => (
                <button key={c.subtype} type="button" className="secondary" title={c.full} aria-label={c.full} onClick={() => askHelp(c.subtype)}><Glyph name={HELP_GLYPH[c.subtype]} />{c.label}</button>
              ))}
            </div>
            </>
          )}
        </div>
      )}

      {editable && editing && (
        <div key={editing.id} className="annotator-pop annotator-ui" ref={placePop} data-y={popover.y} data-above={popover.above} style={{ left: popover.x, top: popover.y }} role="dialog" aria-label="Edit mark">
          <div className="pop-row">
            <Swatches value={editing.color} onPick={(c) => { registerColor(c); update(editing.id, { color: c }); }} recent={recentColors} />
          </div>
          <div className="pop-row">
            {['hl', 'ul', 'wv', 'st'].map((k) => (
              <button key={k} type="button" className={editing.kind === k ? 'tool on' : 'tool'} onClick={() => update(editing.id, { kind: k })} aria-pressed={editing.kind === k}>{KIND_LABEL[k]}</button>
            ))}
          </div>
          <textarea
            value={editing.note}
            onChange={(e) => update(editing.id, { note: e.target.value.slice(0, 2000) })}
            placeholder="Add a note"
            rows={3}
            aria-label="Note"
          />
          <div className="pop-row">
            <button type="button" className="secondary" onClick={() => setPopover(null)}>Done</button>
            <button type="button" className="secondary" onClick={() => remove(editing.id)}>Delete</button>
          </div>
        </div>
      )}
    </div>
  );
}
