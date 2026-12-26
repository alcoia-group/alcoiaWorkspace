// The parts of this reading the reader left without settling them (extension: shared/left-open.js, kept on this device).
// The detection fills the list; the end of the reading shows it (components/LeftOpen.jsx).
let parts = [];
let goTo = null;
const listeners = new Set();

export function setLeftOpen(next) { parts = Array.isArray(next) ? next : []; for (const fn of listeners) fn(parts); }
export function registerGoTo(fn) { goTo = fn; return () => { if (goTo === fn) goTo = null; }; }
export function subscribeLeftOpen(fn) { listeners.add(fn); fn(parts); return () => { listeners.delete(fn); }; }
// Scrolls to the part and puts the small "?" beside it. False when it is not on the page now (another slide).
let ask = null;
export function registerAsk(fn) { ask = fn; return () => { if (ask === fn) ask = null; }; }
// One question about that part, on a card. False when none could be asked.
export const askPart = async (part) => { try { return (await ask?.(part)) === true; } catch { return false; } };
export const goToPart = (part) => goTo?.(part) === true;
