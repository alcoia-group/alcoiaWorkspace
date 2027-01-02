import { useFullscreen } from '../../lib/fullscreen.js';
import { Fragment, cloneElement, createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';

// Word-style viewer for the server's structured DOCX model. It renders real
// <h*>/<p>/<ul>/<table> elements inside page frames, so the alcoia extension
// reads it like any article, while it looks like a document, not a web page.
// Text goes through React only: nothing in the model is ever treated as markup.

import Equation from './Equation.jsx';
import AssetImage from './AssetImage.jsx';
import ExplainPicture from './ExplainPicture.jsx';
import { describePicture } from '../../lib/pictures.js';
import MarkToggle from '../MarkToggle.jsx';
import { wordUnit } from '../../lib/sectionMarks.js';
import { useResume } from '../../lib/resume.js';
import ProveSkip, { useBankItems } from '../ProveSkip.jsx';
import { wordConfig, wordLayout } from '../../lib/proveSkip.js';
import { anchorIndex, fontStack, readableColor, safeHref } from '../../lib/docLinks.js';
import { useReturnPoint } from '../../lib/returnPoint.js';
import ReturnButton from './ReturnButton.jsx';

// Moves the reader to a place in the document (a table of contents entry, "see chapter 3").
const AnchorContext = createContext(null);

function Runs({ runs }) {
  const goToAnchor = useContext(AnchorContext);
  const formula = runs.every((r) => r.math || !String(r.text ?? '').trim());
  return runs.map((run, i) => {
    let node = run.math ? <Equation tree={run.math} text={run.text} alone={formula} /> : run.text;
    if (run.sup) node = <sup>{node}</sup>;
    if (run.sub) node = <sub>{node}</sub>;
    if (run.bold) node = <strong>{node}</strong>;
    if (run.italic) node = <em>{node}</em>;
    if (run.underline) node = <u>{node}</u>;
    if (run.strike) node = <s>{node}</s>;
    if (safeHref(run.href)) {
      node = <a href={run.href} target="_blank" rel="noopener noreferrer">{node}</a>;
    } else if (run.anchor && goToAnchor) {
      node = <a href="#" className="docx-internal-link" onClick={(e) => { e.preventDefault(); goToAnchor(run.anchor); }}>{node}</a>;
    }
    const style = run.font || run.color ? { fontFamily: fontStack(run.font), color: readableColor(run.color) } : undefined;
    return <span key={i} className="docx-run" style={style}>{node}</span>;
  });
}

// `offset` (top-level blocks only) is the number of blocks before this page, so every top-level block
// carries `data-block`, its index through the whole document. "Prove it to skip" uses it to know
// where the reader is and where to go; it is an attribute only, no text is added to the page.
// `limit` (one part at a time): blocks after it are not shown yet. They stay in the page, so marks on them survive.
function Blocks({ blocks, asset, marks, page, offset, slots, limit = Infinity }) {
  return blocks.map((block, i) => {
    let node = renderBlock(block, i, asset);
    if (node === null) return node;
    const at = offset === undefined ? undefined : offset + i;
    const later = at !== undefined && at > limit ? true : undefined;
    const slot = at !== undefined && !later ? slots?.[at] : undefined;
    if (marks === undefined || page === undefined) {
      const plain = at !== undefined && typeof node.type === 'string' ? cloneElement(node, { 'data-block': at, hidden: later }) : node;
      return slot ? <Fragment key={i}>{plain}{slot}</Fragment> : plain;
    }
    const unit = wordUnit(page, i);
    const optional = marks.optional.has(unit);
    return (
      <div key={i} className={optional ? 'docx-unit is-optional' : 'docx-unit'} data-unit={unit} data-block={at} hidden={later}>
        {node}
        <MarkToggle marks={marks} unit={unit} className="mark-toggle secondary" />
        {slot}
      </div>
    );
  });
}

function renderBlock(block, i, asset) {
  {
    switch (block.type) {
      case 'heading': {
        const Tag = `h${Math.min(Math.max(block.level, 1), 6)}`;
        return <Tag key={i} className="docx-heading"><Runs runs={block.runs} /></Tag>;
      }
      case 'paragraph':
        return <p key={i} className={block.note ? 'docx-note' : undefined}><Runs runs={block.runs} /></p>;
      case 'code':
        return <pre key={i} className="docx-code"><code>{block.text}</code></pre>;
      case 'list': {
        const Tag = block.ordered ? 'ol' : 'ul';
        return (
          <Tag key={i} className="docx-list">
            {block.items.map((item, j) => (
              <li key={j} style={{ marginLeft: `${item.level * 1.5}em` }}><Runs runs={item.runs} /></li>
            ))}
          </Tag>
        );
      }
      case 'table':
        return (
          <table key={i} className="docx-table" data-passage={block.text}>
            <tbody>
              {block.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <td key={c} colSpan={cell.colSpan}><Blocks blocks={cell.blocks} asset={asset} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        );
      case 'image':
        if (!asset.assignmentId || asset.local) return <AssetImage key={i} asset={asset} path={block.assetId} alt={block.alt} className="docx-image" />;
        return (
          <div key={i} className="docx-figure">
            <AssetImage asset={asset} path={block.assetId} alt={block.alt} className="docx-image" />
            <ExplainPicture run={() => describePicture({ assignmentId: asset.assignmentId, path: block.assetId, sessionToken: asset.sessionToken })} />
          </div>
        );
      default:
        return null;
    }
  }
}

const ZOOM_STEPS = [0.75, 0.9, 1, 1.15, 1.3, 1.5];

export default function DocxViewer({ content, title, asset, onDownload, marks, resume, slots, limit = Infinity, onBeyond, partLabel }) {
  const place = useResume(resume);
  const pages = content.pages;
  // The file's own body font and colour (Word); headings then inherit them unless a run says otherwise.
  const ownLook = useMemo(() => {
    const d = content.defaults;
    const font = fontStack(d?.font);
    const color = readableColor(d?.color);
    return font || color ? { fontFamily: font, color } : undefined;
  }, [content.defaults]);
  const [zoomIndex, setZoomIndex] = useState(2);
  const [current, setCurrent] = useState(1);
  const pageRefs = useRef([]);
  const fs = useFullscreen();
  const stageRef = useRef(null);
  const [block, setBlock] = useState(0); // index (through the whole document) of the block at the top of the screen
  const layout = useMemo(() => wordLayout(content), [content]);
  const skipConfig = useMemo(() => wordConfig(layout), [layout]);
  // The question bank is built on the server from a stored file; a file kept on this device has none.
  const bankId = asset.local ? null : (asset.assignmentId ?? asset.personalId);
  const bankItems = useBankItems(bankId, asset.sessionToken, Boolean(bankId), Boolean(asset.personalId));

  useEffect(() => {
    // The block at the top of the screen: the first one whose bottom edge is below the toolbar.
    let frame = 0;
    const update = () => {
      frame = 0;
      const els = stageRef.current?.querySelectorAll('[data-block]:not([hidden])');
      if (!els || els.length === 0) return;
      let lo = 0;
      let hi = els.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (els[mid].getBoundingClientRect().bottom > 120) hi = mid; else lo = mid + 1;
      }
      setBlock(Number(els[lo].dataset.block));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [zoomIndex]);

  const scrollToBlock = (n) => {
    if (n > limit) onBeyond?.(n); // shown first, so there is something to scroll to
    stageRef.current?.querySelector(`[data-block="${n}"]`)?.scrollIntoView?.({ block: 'start' });
  };

  // Links inside the document: jump to the block holding the place, and offer a way back.
  const anchors = useMemo(() => anchorIndex(pages, layout.offsets), [pages, layout]);
  const back = useReturnPoint();
  const goToAnchor = (name) => {
    const at = anchors.get(name);
    if (!at) return;
    if (at.block > limit) onBeyond?.(at.block);
    const find = () => stageRef.current?.querySelector(`[data-block="${at.block}"]`) ?? stageRef.current?.querySelector(`[data-page="${at.page + 1}"]`);
    find()?.scrollIntoView?.({ block: 'start' });
    back.remember(block, find);
  };

  // Back to the saved block, then start saving once the page has settled (images above it can still shift things).
  useEffect(() => {
    if (place.initial > 0) stageRef.current?.querySelector(`[data-block="${place.initial}"]`)?.scrollIntoView?.({ block: 'start' });
    place.arm(900);
  }, [place]);
  useEffect(() => { place.report(block); }, [block, place]);

  useEffect(() => {
    // Track which page is most visible for "Page n of N".
    const visible = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible.set(Number(e.target.dataset.page), e.intersectionRatio);
        let best = 1;
        let bestRatio = -1;
        for (const [page, ratio] of visible) {
          if (ratio > bestRatio) { best = page; bestRatio = ratio; }
        }
        setCurrent(best);
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    pageRefs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [pages.length, zoomIndex]);

  return (
    <div className="viewer" style={{ '--z': ZOOM_STEPS[zoomIndex] }}>
      {back.point !== null && (
        <ReturnButton label="Back to where you were" onClick={() => { scrollToBlock(back.point); back.clear(); }} />
      )}
      <div className="viewer-toolbar" role="toolbar" aria-label="Document controls">
        <span className="viewer-title">{title}</span>
        <span className="viewer-pageno" aria-live="polite">{partLabel ? `${partLabel}, page ${current}` : `Page ${current} of ${pages.length}`}</span>
        <span className="viewer-controls">
          {bankId && bankItems && (
            <ProveSkip personal={Boolean(asset.personalId)} assignmentId={bankId} sessionToken={asset.sessionToken} items={bankItems} start={block} config={skipConfig} onSkip={scrollToBlock} />
          )}
          <button type="button" className="secondary" onClick={() => setZoomIndex((z) => Math.max(0, z - 1))} disabled={zoomIndex === 0} aria-label="Zoom out">−</button>
          <span className="viewer-zoom">{Math.round(ZOOM_STEPS[zoomIndex] * 100)}%</span>
          <button type="button" className="secondary" onClick={() => setZoomIndex((z) => Math.min(ZOOM_STEPS.length - 1, z + 1))} disabled={zoomIndex === ZOOM_STEPS.length - 1} aria-label="Zoom in">+</button>
          <button type="button" className="secondary" onClick={fs.toggle}>{fs.active ? 'Exit full screen' : 'Full screen'}</button>
          {onDownload && <button type="button" className="secondary" onClick={onDownload}>Download</button>}
        </span>
      </div>
      <AnchorContext.Provider value={anchors.size ? goToAnchor : null}>
      <div className="viewer-stage" ref={stageRef}>
        {pages.map((page, i) => (
          <article
            key={i}
            className={ownLook ? 'docx-page has-own-look' : 'docx-page'}
            style={ownLook}
            data-page={i + 1}
            data-anno-scope={`d:${i + 1}`}
            ref={(el) => { pageRefs.current[i] = el; }}
            aria-label={`Page ${i + 1} of ${pages.length}`}
            hidden={layout.offsets[i] > limit ? true : undefined}
          >
            <Blocks blocks={page.blocks} asset={asset} marks={marks ?? undefined} page={i} offset={layout.offsets[i]} slots={slots?.block} limit={limit} />
          </article>
        ))}
      </div>
      </AnchorContext.Provider>
    </div>
  );
}
