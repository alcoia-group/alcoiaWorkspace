// The drawings on the reading tools. One set, one line weight, taking the button's own colour.
const P = {
  select: <path d="M5 3l6.5 16 2.3-6.7L20.5 10z" />,
  undo: <><path d="M8 5L4 9l4 4" /><path d="M4 9h9.5a5.5 5.5 0 010 11H10" /></>,
  redo: <><path d="M16 5l4 4-4 4" /><path d="M20 9h-9.500a5.5 5.5 0 000 11H14" /></>,
  pen: <><path d="M4 20l1-4.500L16.5 4l3.5 3.500L8.5 19z" /><path d="M14 6.500l3.5 3.5" /></>,
  marker: <><path d="M9 14.500L17 4l4 3.5-8.5 10z" /><path d="M9 14.500l3.5 3-2 2.500H6z" /></>,
  line: <path d="M5 19L19 5" />,
  arrow: <><path d="M5 19L19 5" /><path d="M10 5h9v9" /></>,
  box: <path d="M4 6h16v12H4z" />,
  ellipse: <ellipse cx="12" cy="12" rx="8.5" ry="6.5" />,
  eraser: <><path d="M9 19l-5-5L14 4l6 6-9 9z" /><path d="M9 9l6 6M9 19h11" /></>,
  text: <><path d="M4 5h16v14H4z" strokeDasharray="2.5 2.5" /><path d="M8.5 9h7M12 9v7" /></>,
  sticky: <><path d="M4 4h16v10l-6 6H4z" /><path d="M20 14h-6v6" /></>,
  note: <><path d="M6 3h12v18H6z" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
  bookmark: <path d="M7 3h10v18l-5-4-5 4z" />,
  marks: <><path d="M4 6h2M4 12h2M4 18h2M9 6h11M9 12h11M9 18h11" /></>,
  fold: <path d="M6 15l6-6 6 6" />,
  unfold: <path d="M6 9l6 6 6-6" />,
  home: <path d="M4 11l8-7 8 7v9h-5.500v-6h-5v6H4z" />,
  book: <><path d="M12 6c-2-1.500-4.500-2-8-2v14c3.500 0 6 .5 8 2 2-1.500 4.500-2 8-2V4c-3.500 0-6 .5-8 2z" /><path d="M12 6v14" /></>,
  folder: <path d="M3 6h6l2 2.500h10V19H3z" />,
  chart: <path d="M5 20v-7M12 20V5M19 20v-10" />,
  sliders: <><path d="M4 7h8M16 7h4M4 17h4M12 17h8" /><circle cx="14" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></>,
  trash: <><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></>,
};

export default function ToolIcon({ name }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{P[name]}</svg>
  );
}

// Text tools show what they do: a letter with the line in the current colour.
export function LetterIcon({ kind, color }) {
  return <span className={`letter-icon letter-${kind}`} style={{ '--c': color }} aria-hidden="true">{kind === 'strike' ? 'ab' : 'U'}</span>;
}
