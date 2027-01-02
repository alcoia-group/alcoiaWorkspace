import KeptAndReviews from '../components/KeptAndReviews.jsx';
import Plants from '../components/Plants.jsx';
import { live } from '../lib/live.js';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useSession } from '../context/SessionContext.jsx';
import { formatDue, formatLabel } from '../lib/format.js';
import { fetchDocument, fetchDownloadUrl, fetchMyAssignments, fetchParts } from '../lib/assignments.js';
import DocxViewer from '../components/viewers/DocxViewer.jsx';
import SlideViewer from '../components/viewers/SlideViewer.jsx';
import BeforeYouRead from '../components/BeforeYouRead.jsx';
import Annotator from '../components/Annotator.jsx';
import Detection from '../detection/Detection.jsx';
import ExplainBack from '../components/ExplainBack.jsx';
import FoundQuestions from '../components/FoundQuestions.jsx';
import { fetchDocQuestions, placeGroups } from '../lib/docQuestions.js';
import EndOfReading from '../components/LeftOpen.jsx';
import Connections from '../components/Connections.jsx';
import { fetchSectionMarks, saveSectionMarks } from '../lib/sectionMarks.js';
import { wordLayout } from '../lib/proveSkip.js';
import { estimateMinutes, minutesLeft, formatMinutes } from '../lib/readingTime.js';
import { wordsAhead } from '../lib/wordsAhead.js';
import { fractionLeft, loadPosition, savePosition } from '../lib/resume.js';
import { LastTime, PartEnd, PartsBar } from '../components/Parts.jsx';
import { lastTimeLine, partAt } from '../lib/parts.js';
import { saveSettings } from '../lib/settings.js';
import { useReadingEstimate } from '../lib/useReadingEstimate.js';
// pdf.js is large; only load it for a PDF.
const PdfViewer = lazy(() => import('../components/viewers/PdfViewer.jsx'));

// The reader. Word documents (DocxViewer), PowerPoint decks (SlideViewer) and
// PDFs (PdfViewer) render in the page; a document the server cannot read (a
// scanned PDF, a failed conversion) falls back to the original download, said plainly.
// A 401 means the session ended (reader sessions are time-limited): the
// student is sent to sign in and brought straight back here.
export default function ReaderPage() {
  const { assignmentId } = useParams();
  const { session, signOut } = useSession();
  const location = useLocation();
  const [state, setState] = useState({ status: 'loading' });
  const [slideAtEnd, setSlideAtEnd] = useState(false);
  const onSlide = useCallback((i, n) => setSlideAtEnd(i >= n - 2), []);
  const [downloadError, setDownloadError] = useState(false);
  const [markState, setMarkState] = useState(null); // { optional: Set, canEdit } once loaded
  const [markError, setMarkError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mine = async () => (await fetchMyAssignments(session.sessionToken)).find((a) => a.assignmentId === assignmentId) ?? null;
        let assignment = await mine();
        // The list may be the copy from before this reading was added or this class joined. Ask the server before saying no.
        if (!assignment) {
          live.clear();
          assignment = await mine();
        }
        if (!assignment) {
          if (!cancelled) setState({ status: 'missing' });
          return;
        }
        let doc = null;
        try {
          doc = await fetchDocument(assignmentId, session.sessionToken);
        } catch (err) {
          if (err.status === 401) throw err;
          // 404 (no document yet) and anything else: show the assignment without one.
        }
        if (!cancelled) setState({ status: 'ready', assignment, doc });
      } catch (err) {
        if (cancelled) return;
        if (err.status === 401) setState({ status: 'expired' });
        else setState({ status: 'error' });
      }
    })();
    return () => { cancelled = true; };
  }, [assignmentId, session.sessionToken]);

  // Core / optional marks. A failure just means no marks are shown; the reading still opens.
  useEffect(() => {
    let cancelled = false;
    fetchSectionMarks(assignmentId, session.sessionToken)
      .then((m) => { if (!cancelled) setMarkState(m); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [assignmentId, session.sessionToken]);

  async function toggleMark(unit) {
    if (!markState) return;
    const next = new Set(markState.optional);
    if (next.has(unit)) next.delete(unit); else next.add(unit);
    setMarkError(false);
    setMarkState({ ...markState, optional: next }); // shown at once, undone if the save fails
    try {
      const saved = await saveSectionMarks(assignmentId, next, session.sessionToken);
      setMarkState((m) => (m ? { ...m, optional: saved } : m));
    } catch {
      setMarkState(markState);
      setMarkError(true);
    }
  }

  // Where the reader had got to, kept in this browser (see lib/resume.js), and the time left from there.
  const account = session.email ?? null;
  const pace = useReadingEstimate(session.sessionToken);
  const content = state.status === 'ready' ? state.doc?.content ?? null : null;
  const total = !content ? 0 : content.format === 'pptx' ? content.slides.length : content.format === 'pdf' ? content.pageCount : wordLayout(content).total;
  const saved = useRef(null);
  if (saved.current === null || saved.current.key !== `${account}:${assignmentId}`) {
    saved.current = { key: `${account}:${assignmentId}`, place: loadPosition(account, assignmentId) };
  }
  const startIndex = saved.current.place && saved.current.place.total === total ? saved.current.place.index : 0;
  const [here, setHere] = useState(null); // index once the viewer reports
  const words = useMemo(() => wordsAhead(content), [content]);
  const onPosition = useCallback((index) => {
    setHere(index);
    savePosition(account, assignmentId, index, total, words?.ahead(index));
  }, [account, assignmentId, total, words]);
  // In a PDF, the paragraph being read: the time left goes down within a page, one column after the other.
  const [paragraph, setParagraph] = useState(null);
  useEffect(() => {
    const on = (e) => setParagraph(e.detail.paragraph);
    window.addEventListener('alcoia:place', on);
    return () => window.removeEventListener('alcoia:place', on);
  }, []);
  useEffect(() => {
    if (here !== null && paragraph !== null && words) savePosition(account, assignmentId, here, total, words.ahead(here, paragraph));
  }, [account, assignmentId, here, paragraph, total, words]);
  const resume = useMemo(() => (total > 0 ? { initial: startIndex, onPosition } : undefined), [total, startIndex, onPosition]);

  // One part at a time (lib/parts.js): what comes after the current part is not shown until they go on. Which part they are
  // in follows from their saved place, so nothing new is kept but the choice itself, a setting on the account.
  const navigate = useNavigate();
  const wordCount = state.status === 'ready' ? state.assignment.documents[0]?.wordCount ?? null : null;
  const [cut, setCut] = useState({ parts: [] });
  const { parts } = cut;
  const hasContent = Boolean(content);
  useEffect(() => {
    if (!hasContent) return undefined;
    let cancelled = false;
    fetchParts(assignmentId, session.sessionToken, account).then((c) => { if (!cancelled) setCut(c); });
    return () => { cancelled = true; };
  }, [hasContent, assignmentId, session.sessionToken, account]);
  const [chosen, setChosen] = useState(null); // what they picked on this page; until then, their setting
  const inParts = chosen ?? pace.inParts;
  const offeredOpen = useRef(new Set());
  const [reached, setReached] = useState(null); // the part they have opened up to
  const partOn = inParts && parts.length > 0;
  const partNow = partOn ? Math.min(parts.length - 1, reached ?? partAt(parts, startIndex)) : 0;
  function chooseParts(on) {
    saveSettings({ read_in_parts: on }, session.sessionToken).catch(() => {}); // not saved: this page still does as asked
    setReached(partAt(parts, here ?? startIndex));
    setChosen(on);
  }
  // Another size: cut again from the place they are at. Only the latest choice counts.
  const sizeAsk = useRef(0);
  async function chooseSize(size) {
    const ask = ++sizeAsk.current;
    saveSettings({ part_size: size }, session.sessionToken).catch(() => {});
    const next = await fetchParts(assignmentId, session.sessionToken, account, size);
    if (ask !== sizeAsk.current || next.parts.length === 0) return;
    setReached(partAt(next.parts, here ?? startIndex));
    setCut(next);
  }
  // Going somewhere later in the reading (a link, a skipped stretch) opens the parts up to there, at once.
  const openTo = (index) => flushSync(() => setReached(partAt(parts, index)));
  function nextPart() {
    const { start } = parts[partNow + 1];
    openTo(start);
    document.querySelector(content.format === 'pdf' ? `[data-page="${start + 1}"]` : `[data-block="${start}"]`)?.scrollIntoView?.({ block: 'start' });
  }
  function stopHere() {
    savePosition(account, assignmentId, parts[partNow + 1].start, total, words?.ahead(parts[partNow + 1].start));
    navigate('/');
  }

  // The reading's own questions are offered where they are in the document (a slot the viewer renders), not as a banner.
  const [foundGroups, setFoundGroups] = useState([]);
  // QUESTIONS FOUND IN THE DOCUMENT CLOSED FOR NOW (owner decision, 26 November 2026): built and kept, switched off.
  // VITE_FOUND_QUESTIONS=on at build time (and FEATURE_DOCUMENT_QUESTIONS=on on the server) brings it back.
  const docReady = import.meta.env.VITE_FOUND_QUESTIONS === 'on' && state.status === 'ready' && Boolean(state.doc?.content);
  useEffect(() => {
    if (!docReady) return undefined;
    let cancelled = false;
    fetchDocQuestions(assignmentId, session?.sessionToken).then((g) => { if (!cancelled) setFoundGroups(g); });
    return () => { cancelled = true; };
  }, [docReady, assignmentId, session?.sessionToken]);
  const slots = useMemo(() => {
    if (!docReady || foundGroups.length === 0) return undefined;
    const placed = placeGroups(state.doc.content, foundGroups);
    const node = (g) => <FoundQuestions key={g.questions[0].id} assignmentId={assignmentId} group={g} />;
    return {
      block: Object.fromEntries(Object.entries(placed.block).map(([k, g]) => [k, node(g)])),
      page: Object.fromEntries(Object.entries(placed.page).map(([k, g]) => [k, node(g)])),
    };
  }, [docReady, foundGroups, state.doc, assignmentId]);

  useEffect(() => {
    if (state.status === 'expired') signOut();
  }, [state.status, signOut]);

  async function handleDownload(documentId) {
    setDownloadError(false);
    try {
      window.open(await fetchDownloadUrl(documentId, session.sessionToken), '_blank', 'noopener');
    } catch {
      setDownloadError(true);
    }
  }

  if (state.status === 'expired') {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />;
  }
  if (state.status === 'ready' && state.doc?.content) {
    const { assignment, doc } = state;
    const lastPart = !partOn || partNow === parts.length - 1;
    const lastTime = startIndex > 0 ? lastTimeLine(parts, partAt(parts, startIndex), saved.current.place?.at) : null;
    const Viewer = { pptx: SlideViewer, pdf: PdfViewer }[doc.content.format] ?? DocxViewer;
    return (
      <section className="reader">
        <div className="crumbs">
          <nav aria-label="Breadcrumb">
            <Link to="/assignments">Materials</Link>
            <span className="crumb-sep" aria-hidden="true">/</span>
            <span>{assignment.className}{assignment.name ? ` / ${assignment.name}` : ''}</span>
          </nav>
          <span className="crumb-due">
            Due {formatDue(assignment.closesAt)}
            {(() => {
              if (!pace.ready || total === 0) return null;
              const est = estimateMinutes({ wordCount: assignment.documents[0]?.wordCount, baseline: pace.baseline, help: pace.help });
              const left = est ? minutesLeft(est.minutes, words ? words.ahead(here ?? startIndex, paragraph) : fractionLeft(here ?? startIndex, total)) : null;
              if (left == null) return null;
              const note = est.basis === 'yours' ? 'at your pace' : 'at a typical pace';
              return <span className="crumb-left" title={`${note}${est.help ? ', with help cards' : ''}`}>{left < 1 ? 'Nearly done' : `About ${formatMinutes(left)} of reading left`}</span>;
            })()}
          </span>
        </div>
        <KeptAndReviews sessionToken={session.sessionToken} assignmentId={assignmentId} />
        <Plants assignmentId={assignmentId} sessionToken={session.sessionToken} />
        <BeforeYouRead assignmentId={assignmentId} content={doc.content} sessionToken={session.sessionToken} />
        {parts.length > 0 && (
          <PartsBar cut={cut} at={partOn ? partNow : partAt(parts, here ?? startIndex)} on={partOn} onChange={chooseParts} onSize={chooseSize}
            total={estimateMinutes({ wordCount, baseline: pace.baseline, help: pace.help })?.minutes ?? null} />
        )}
        <Annotator docKey={`a:${assignmentId}`} title={assignment.name || assignment.className}>
        <Suspense fallback={<p className="muted pad">Loading.</p>}>
          <Viewer
            onIndex={onSlide}
            content={doc.content}
            title={assignment.name || assignment.className}
            asset={{ assignmentId, sessionToken: session.sessionToken }}
            onDownload={() => handleDownload(doc.documentId)}
            marks={markState ? { ...markState, toggle: toggleMark } : null}
            resume={resume}
            slots={slots}
            {...(partOn ? { limit: parts[partNow].end, onBeyond: openTo, partLabel: `Part ${partNow + 1} of ${parts.length}` } : {})}
          />
        </Suspense>
        {partOn && !lastPart && (
          <PartEnd at={partNow} parts={parts} offered={offeredOpen} onNext={nextPart} onStop={stopHere} />
        )}
        </Annotator>
        {partOn && lastTime && <LastTime text={lastTime} />}
        <Detection assignmentId={assignmentId} />
        {lastPart && (
          <>
            <EndOfReading assignmentId={assignmentId} sessionToken={session.sessionToken} />
            <Connections assignmentId={assignmentId} sessionToken={session.sessionToken} />
            <ExplainBack assignmentId={assignmentId} sessionToken={session.sessionToken} format={doc.content.format} slideAtEnd={slideAtEnd} />
          </>
        )}
        {downloadError && <p className="alert alert-error">The download link could not be created.</p>}
        {markError && <p className="alert alert-error">That change could not be saved. Try again.</p>}
      </section>
    );
  }

  const { status, assignment } = state;
  return (
    <section className="page">
      <p><Link to="/assignments">Back to materials</Link></p>
      {status === 'loading' && <p className="muted">Loading.</p>}
      {status === 'error' && <p className="alert alert-error">This material could not be loaded.</p>}
      {status === 'missing' && (
        <>
          <h1 className="page-title">Material not available</h1>
          <p>It may have closed, or it may belong to a class you haven’t joined.</p>
        </>
      )}
      {status === 'ready' && (
        <>
          <h1 className="page-title">{assignment.className}</h1>
          <p className="muted">Due {formatDue(assignment.closesAt)}</p>
          <p className="alert">This file cannot be shown here. If it is a scan with no selectable text, ask your instructor for a text version. You can download the original.</p>
          {assignment.documents.length === 0 && <p>No document has been attached yet.</p>}
          {assignment.documents.map((d) => (
            <div className="file-row" key={d.documentId}>
              <span>{formatLabel(d.format)}</span>
              <button type="button" className="secondary" onClick={() => handleDownload(d.documentId)}>
                Download
              </button>
            </div>
          ))}
          {downloadError && <p className="alert alert-error">The download link could not be created.</p>}
        </>
      )}
    </section>
  );
}
