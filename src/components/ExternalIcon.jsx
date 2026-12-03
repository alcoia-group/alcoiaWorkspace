// The small arrow-in-a-square mark. It goes only on a link or button that takes the person out of the workspace
// (the marketing site, the console), so it always means "you are leaving".
export default function ExternalIcon() {
  return (
    <svg className="ext-icon" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false">
      <path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
