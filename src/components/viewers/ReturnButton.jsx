// The "Back to where you were" pill after following a link inside a document.
// On a phone there is no margin beside the page, so the long text gives way to the word "Back"; the full text stays as its label.
export default function ReturnButton({ label, onClick }) {
  return (
    <button type="button" className="link-return" onClick={onClick} aria-label={label} title={label}>
      <span className="link-return-text">{label}</span>
      <span className="link-return-short" aria-hidden="true">Back</span>
    </button>
  );
}
