// Drawings from the Vadivam icon set, only the ones used here. MIT License, Copyright (c) Praveen Juge
// (https://github.com/praveenjuge/vadivam); full text in THIRD-PARTY-ICONS.md.
// An icon always stands beside its word and never replaces it, so it is hidden from screen readers.
const D = {
  stuck: 'M8 11V4a2 2 0 1 1 4 0v7M8 6a2 2 0 1 0-4 0v10c0 3.3 2.7 6 7 6h.2c3.08 0 4.62 0 5.797-.6a5.5 5.5 0 0 0 2.404-2.403C20 17.82 20 16.28 20 13.2V8a2 2 0 1 0-4 0m-4-3a2 2 0 1 1 4 0v6', // hand
  much: 'M2 11v1c3.601.9 6.9 2.485 10 4.5c3.1-2.015 6.399-3.6 10-4.5v-1M2 15.5v1c3.601.9 6.9 2.485 10 4.5c3.1-2.015 6.399-3.6 10-4.5v-1M12 12C8.9 9.985 5.601 8.4 2 7.5C5.1 5.485 8.399 3.9 12 3c3.601.9 6.9 2.485 10 4.5c-3.601.9-6.9 2.485-10 4.5', // layers
  away: 'M19.3 8.6l2.6-1.3l-2.964-1.186c-.2-.677-.48-1.281-.836-1.714c-.767-.933-2.3-1.45-3.4-1.4s-2.317.767-3.2 1.7s-1.25 2.25-2.1 3.9s-1.933 4.1-3 6S3.567 19.1 3 20c.933-.217 3.733-.833 5.6-1.3s4-.65 5.6-1.5q.405-.216.8-.467c1.302-.829 2.493-1.941 3.2-3.133c.85-1.433 1.117-3.467 1.1-5a9.4 9.4 0 0 0-.364-2.486M15 16.733V21m-4-2.5V22m4.5-14.5v.01', // bird
  again: 'M3.278 7.5C4.858 3.968 7.873 2 12.074 2c13.406 0 13.063 20 0 20C6.76 22 2.514 18.053 2 13M2 3a6.6 6.6 0 0 1 0 5a7.05 7.05 0 0 1 5.123 0M12 6.75v6l4 2', // rotate-ccw-clock
  kept: 'M6 20.835V5.2c0-1.12 0-1.68.218-2.108a2 2 0 0 1 .874-.874C7.52 2 8.08 2 9.2 2h5.6c1.12 0 1.68 0 2.108.218a2 2 0 0 1 .874.874C18 3.52 18 4.08 18 5.2v15.635c0 3-4.73-1.321-5.473-1.858a.9.9 0 0 0-1.054 0C10.729 19.514 6 23.834 6 20.835M9.5 10.143L11 11.5s1.77-2.5 3.5-3.25', // bookmark-check
};

export default function Glyph({ name, size = 18 }) {
  return D[name] ? (
    <svg className="glyph" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={D[name]} /></svg>
  ) : null;
}
