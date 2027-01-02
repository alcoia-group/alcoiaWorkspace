// Starts the extension's own reading detection on a workspace reading page. This mirrors the detection part of
// the extension's content script (alcoia/src/content/content.js: ui controller, host, orchestrator, settings)
// and nothing else: no text highlights (the workspace has its own marks), no reading map, no
// keyboard test shortcuts. The modules are the vendored copies in public/detection/src; this file only wires them.
//
// assignmentId set (an assigned reading, /a/:id): outcomes, interventions, the review due-list, learner
// estimates, teaching focus and exposure are reported for that assignment, as the extension does on /a/:id.
// assignmentId null (the user's own file, /f/:id): questions, explanations and the policy profile only; nothing
// is reported against a class.
import { API_BASE_URL } from '../lib/api.js';
import { getSession } from '../lib/session.js';
import { createPlatform, installPlatform } from './platform.js';

const DETECTION_BASE = '/detection';
let active = null; // one detector per page

import { markSeen, readSeen } from '../lib/proveSkip.js';
import { documentBlocks } from './documentBlocks.js';
import { passageIndexOf, pdfPassageOf } from '../lib/pdfPassages.js';
import { registerAsk, registerGoTo, setLeftOpen } from './leftOpenBridge.js';
import { registerSelfReportAt, setSelfReportEnabled } from './selfReportBridge.js';

const loadModule = (p) => import(/* @vite-ignore */ `${DETECTION_BASE}/${p}`);

function storageGet(chrome, defaults) {
  return new Promise((resolve) => chrome.storage.local.get(defaults, resolve));
}

// observers (optional): { onStruggle(text, paragraphIndex, substate), onParagraphRead(text, dwellMs, paragraphIndex) } are told
// what the detection decides, before the host handles it, so the workspace can keep a document's own record of
// where it was hard (src/lib/documentIdentity.js). They only watch: a throw in one is ignored and nothing they
// do changes the detection.
function observeHost(host, observers) {
  const watch = (name) => (...args) => {
    try { observers[name]?.(...args); } catch { /* an observer never affects the detection */ }
    return host[name]?.(...args);
  };
  return { ...host, onStruggle: watch('onStruggle'), onParagraphRead: watch('onParagraphRead'), setCurrentParagraph: watch('setCurrentParagraph') };
}

// Which paragraph of a PDF is being read, for the reading time left on the page (lib/wordsAhead.js). Stays in this tab.
function tellPlace({ data } = {}) {
  const paragraph = passageIndexOf(data);
  if (paragraph !== null) window.dispatchEvent(new CustomEvent('alcoia:place', { detail: { paragraph } }));
}

export async function startDetection({ assignmentId = null, observers = null, log = () => {}, warn = (...a) => console.warn('[alcoia]', ...a) } = {}) {
  if (active) await active.stop();
  const controller = new AbortController();
  const { signal } = controller;
  const cleanups = [];
  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    controller.abort();
    for (const fn of cleanups.reverse()) { try { fn(); } catch { /* best effort */ } }
    if (active?.stop === stop) active = null;
  };
  active = { stop };
  // A teardown registered after stop() already ran (the reader was left while detection was still starting)
  // runs at once, so nothing it would have removed, such as the "?" button, outlives the reader.
  const onStop = (fn) => { if (stopped) { try { fn(); } catch { /* best effort */ } } else cleanups.push(fn); };

  const platform = createPlatform({ apiBase: API_BASE_URL, getSession, detectionBase: DETECTION_BASE });
  onStop(installPlatform(platform));
  const { chrome } = platform;
  globalThis.__ALCOIA_PLATFORM__ = { backendOrigin: new URL(API_BASE_URL).origin, readerOrigin: window.location.origin, noQuizOffer: true };
  globalThis.__ALCOIA_OPEN_SHADOW__ = true; // this page is ours; on other sites the extension seals what it draws
  // config.js reads __ALCOIA_PLATFORM__ once, when it first runs; the origins do not change within a page.
  await import(/* @vite-ignore */ `${DETECTION_BASE}/src/shared/config.js`);
  if (stopped) return stop;

  // Settings and the reading-speed baseline follow the account (the extension's own account-sync).
  await import(/* @vite-ignore */ `${DETECTION_BASE}/src/shared/account-sync.js`);
  const sync = globalThis.AlcoiaAccountSync?.create({
    storage: chrome.storage.local,
    fetchImpl: (...a) => fetch(...a),
    backendOrigin: new URL(API_BASE_URL).origin,
    sessionKey: 'sra_session',
  });
  if (sync) {
    const onChange = (changes, area) => { sync.onStorageChanged(changes, area); };
    chrome.storage.onChanged.addListener(onChange);
    onStop(() => chrome.storage.onChanged.removeListener(onChange));
    await Promise.race([sync.pull({ force: true }).catch(() => {}), new Promise((r) => setTimeout(r, 2500))]);
  }
  if (stopped) return stop;

  const s = await storageGet(chrome, {
    sra_enabled: true, sra_show_interventions: true, sra_show_self_report: true,
    sra_dyslexia: false, sra_dyslexia_color: 'rgba(255,243,180,0.12)', sra_dark_mode: false,
    sra_autohide: false, sra_autohide_timeout: 12, sra_comprehension: true, sra_baseline_wpm: null,
  });
  if (s.sra_enabled === false) { log('detection is switched off in settings'); return stop; }

  // The overlay stylesheet and its fonts go in the page head too, as the extension's content script does: the
  // cards read their colour variables from there.
  for (const [attr, file] of [['sraFont', 'src/styles/fonts.css'], ['sraCss', 'src/styles/overlay.css']]) {
    if (document.querySelector(`link[data-${attr === 'sraFont' ? 'sra-font' : 'sra-css'}]`)) continue;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.dataset[attr] = '1';
    link.href = chrome.runtime.getURL(file);
    document.head.appendChild(link);
  }
  const shadowHostModule = await loadModule('src/content/shadow-host.js');
  const sharedStyles = await shadowHostModule.loadSharedStyles();
  const uiModule = await loadModule('src/content/ui-controller.js');
  const dyslexiaUtils = await loadModule('src/content/dyslexia-utils.js');
  let hostApi = null;
  const settingsNow = {
    assistantEnabled: true,
    showInterventions: s.sra_show_interventions !== false,
    autoKeyTerms: s.sra_auto_key_terms !== false,
    autohideEnabled: !!s.sra_autohide,
    autohideTimeoutSec: Number(s.sra_autohide_timeout) || 12,
    comprehensionCheckEnabled: s.sra_comprehension !== false,
  };
  const ui = uiModule.createUIController({
    getSettings: () => ({ highlightEnabled: true, pinDefault: false, autohideEnabled: settingsNow.autohideEnabled, autohideTimeoutSec: settingsNow.autohideTimeoutSec }),
    fetchSummary: (...a) => hostApi.fetchSummary(...a),
    sharedStyles,
  });
  onStop(() => {
    try { ui.removeSelfReportTrigger?.(); } catch { /* none */ }
    try { shadowHostModule.removeAllShadowHosts(); } catch { /* none */ }
  });

  let readerBlockSource = null;
  const blocksModule = await loadModule('src/content/reader-blocks.js');
  const pdfBlockSource = blocksModule.createReaderBlockSource(document);
  const segmentation = await loadModule('src/content/signals/segmentation.js');
  // Only the document itself is reading material. Without this the tracker scans every <p>/<li> on the page, so the
  // app's own text (the file's record card, notices, prompts) could become "the paragraph being read" and get a
  // question or an explanation. PDFs come from the text layer; Word pages and the current slide are the elements
  // the viewers mark with data-anno-scope. Nothing on screen yet means no paragraphs, never the whole page.
  readerBlockSource = () => documentBlocks(document, pdfBlockSource, segmentation);
  let getSessionFn = null;
  if (assignmentId) {
    const sessionModule = await loadModule('src/shared/session.js');
    getSessionFn = sessionModule.createSessionManager().getSession;
  }

  const hostModule = await loadModule('src/content/host.js');
  hostApi = await hostModule.createHost({
    loadModule,
    assignmentId,
    // No question twice, in either direction: the cards leave out what the check before reading and prove-it-to-skip
    // asked ('h' is a section known without asking), and those leave out what a card asked.
    askedElsewhere: () => (assignmentId ? Object.entries(readSeen(assignmentId)).filter(([, mark]) => mark !== 'h').map(([id]) => id) : []),
    onAsked: (id) => { if (assignmentId && !readSeen(assignmentId)[id]) markSeen(assignmentId, id, 'a'); },
    getSession: getSessionFn,
    // No card on top of the page's own questions, or of the end of the reading while the reader is looking at it.
    readerBusy: () => {
      if (document.querySelector('.skip-panel, .prep fieldset')) return true;
      const end = document.querySelector('.part-end, .end-of-reading, .explain-back')?.getBoundingClientRect();
      return Boolean(end && end.top < window.innerHeight * 0.6 && end.bottom > 0);
    },
    onGrowth: () => { window.dispatchEvent(new CustomEvent('alcoia:growth')); },
    surface: 'workspace', // BETA-FEEDBACK: beta answers say which product asked
    ui,
    esc: uiModule.esc,
    log,
    warn,
    settings: () => ({
      assistantEnabled: settingsNow.assistantEnabled,
      backendUrl: globalThis.ALCOIA_CONFIG.SUMMARIZE_URL,
      showInterventions: settingsNow.showInterventions,
      autoKeyTerms: settingsNow.autoKeyTerms,
      showConnections: false,
    }),
  });
  if (stopped) { try { hostApi.stopAdaptationSync?.(); } catch { /* not started */ } return stop; }
  const orchModule = await loadModule('src/content/orchestrator.js');
  const orchestrator = await orchModule.createOrchestrator({
    loadModule,
    comprehensionMonitor: hostApi.comprehensionMonitor,
    settings: () => ({ assistantEnabled: settingsNow.assistantEnabled, comprehensionCheckEnabled: settingsNow.comprehensionCheckEnabled, debugEnabled: false }),
    host: observeHost(hostApi.host, { ...observers, setCurrentParagraph: tellPlace }),
    paragraphTrackerOpts: { blockSource: readerBlockSource, ownerOf: pdfPassageOf },
    // Full screen for Word and PDF makes the reading area (.annotator) a fixed box that scrolls on its own, so the
    // window never fires 'scroll'. Name it so the tracker follows scrolling there too (lib/fullscreen.js, index.css).
    scrollRoot: () => (document.documentElement.classList.contains('is-fullscreen') ? document.querySelector('.annotator') : null),
  });
  hostApi.setOrchestrator(orchestrator);

  if (s.sra_baseline_wpm) hostApi.comprehensionMonitor.seedWpmFromCalibration?.(s.sra_baseline_wpm);
  if (s.sra_dyslexia) { dyslexiaUtils.applyDyslexiaCSS(s.sra_dyslexia_color); onStop(() => dyslexiaUtils.removeDyslexiaCSS()); }
  if (s.sra_dark_mode) { uiModule.applyDarkMode(true); onStop(() => uiModule.applyDarkMode(false)); }
  if (s.sra_show_self_report === false) hostApi.setShowSelfReportButton(false);

  // Settings changed in another tab (the workspace Settings page or a pull from the account) apply here too.
  const onLive = (changes) => {
    if (changes.sra_auto_key_terms) settingsNow.autoKeyTerms = changes.sra_auto_key_terms.newValue !== false;
    if (changes.sra_show_interventions) settingsNow.showInterventions = changes.sra_show_interventions.newValue !== false;
    if (changes.sra_autohide) settingsNow.autohideEnabled = !!changes.sra_autohide.newValue;
    if (changes.sra_autohide_timeout) settingsNow.autohideTimeoutSec = Number(changes.sra_autohide_timeout.newValue) || 12;
    if (changes.sra_enabled) settingsNow.assistantEnabled = changes.sra_enabled.newValue !== false;
    if (changes.sra_enabled || changes.sra_show_interventions) syncSelfReportEnabled?.();
    if (changes.sra_show_self_report) hostApi.setShowSelfReportButton(changes.sra_show_self_report.newValue !== false);
    if (changes.sra_dark_mode) uiModule.applyDarkMode(!!changes.sra_dark_mode.newValue);
  };
  chrome.storage.onChanged.addListener(onLive);
  onStop(() => chrome.storage.onChanged.removeListener(onLive));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { ui.hidePopup(); return; }
    if (e.altKey && (e.key === 'c' || e.key === 'C') && settingsNow.assistantEnabled) { e.preventDefault(); hostApi.showSelfReportCard(); }
  }, { signal });

  ui.installResizeWatcher?.();
  // Time on the check before the reading, the plants or the outline is not time on the first paragraph. It counts until
  // the reader scrolls again: someone reading the result of the check is still not reading.
  let elsewhere = Date.now();
  let above = false;
  const notYet = () => { orchestrator.notReading?.(elsewhere); elsewhere = Date.now(); };
  document.addEventListener('click', (e) => {
    above = Boolean(e.target?.closest?.('.prep, .plants, .skip-panel, .viewer-controls, .prep-closed'));
    if (above) notYet();
  }, { signal, capture: true });
  document.addEventListener('scroll', () => { if (above) { notYet(); above = false; } }, { signal, capture: true });
  // The check before reading said what they know: ask about it less from now on, not from the next visit on.
  window.addEventListener('alcoia:prior-check', () => { hostApi.refreshEstimates?.(); }, { signal });
  orchestrator.installListeners(signal);
  orchestrator.primeParagraph();

  // What the reader left open, for the end of the reading; and the way back to one of those parts.
  if (hostApi.leftOpen) {
    onStop(hostApi.leftOpen.subscribe(setLeftOpen));
    onStop(() => setLeftOpen([]));
    const plain = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    // part.text: the first words of a paragraph, or any sentence in it.
    const blockOf = (part) => {
      const start = plain(part.text).slice(0, 60);
      return start ? (readerBlockSource() || []).find((b) => plain(b.el?.innerText || b.el?.textContent).includes(start)) : null;
    };
    onStop(registerAsk(async (part) => { const b = blockOf(part); return b ? hostApi.askAbout(b.el, part.index ?? null) : false; }));
    onStop(registerGoTo((part) => {
      const block = blockOf(part);
      if (!block) return false;
      const box = document.documentElement.classList.contains('is-fullscreen') ? document.querySelector('.annotator') : window;
      const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      box.scrollBy({ top: block.el.getBoundingClientRect().top - window.innerHeight * 0.28, behavior: calm ? 'auto' : 'smooth' });
      if (part.unitId) hostApi.offerHelpAt?.(block.el, part.unitId, part.index);
      try { ui.highlightElement(block.el, 3500); } catch { /* a PDF part has no element to mark */ }
      return true;
    }));
  }

  // The selection toolbar's "I'm stuck here" buttons: the same self-report as the bottom-right card, with the paragraph known.
  const syncSelfReportEnabled = () => setSelfReportEnabled(settingsNow.assistantEnabled && settingsNow.showInterventions);
  syncSelfReportEnabled();
  onStop(registerSelfReportAt((node, subtype, words) => hostApi.reportSelfStateAt?.(node, subtype, words) === true));
  onStop(() => setSelfReportEnabled(true));

  onStop(() => {
    try { orchestrator.stop(); } catch { /* already stopped */ }
    try { ui.hidePopup(true); } catch { /* nothing open */ }
    try { ui.clearHighlight(); } catch { /* nothing highlighted */ }
    try { ui.removeSelfReportTrigger?.(); } catch { /* none */ }
    try { shadowHostModule.removeAllShadowHosts(); } catch { /* none */ }
  });
  log('detection started');
  return stop;
}
