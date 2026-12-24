// The reporting-mode notice is the promise made to the student, and it cannot
// be changed after they join. It is shown, in full, before there is any way to
// join (the join button is rendered inside this component's ready state only).
export default function ReportingNotice({ className = 'this class', reportingMode, completionVisible = false }) {
  return (
    <div className="notice" role="region" aria-label="What your instructor can see">
      <h2>What your instructor can see</h2>
      {reportingMode === 'identified' ? (
        <>
          <p>
            In <strong>{className}</strong>, your instructor sees <strong>individual results</strong>:
            which parts of a reading you found hard and how you answered the questions, with your name
            on them.
          </p>
          <p>
            This was set when the class was created and cannot be changed after you join. If you would
            rather not be seen individually, do not join this class.
          </p>
        </>
      ) : (
        <>
          <p>
            In <strong>{className}</strong>, your instructor sees <strong>aggregate results only</strong>,
            such as “most of the class found section 2 hard.”
          </p>
        </>
      )}
      <p>
        Questions and explanations are written by AI from the reading and can be wrong. The text and what you
        type go to the AI without your name, email or class. You can see, export or delete your data at any time.
      </p>
      {completionVisible && (
        <p>
          <strong>Your instructor also sees whether you finished each reading, with your email address and the name you give.</strong>{' '}
          They see how far through you were recorded as reading (finished, started or not started), not your
          answers, scores or what you found hard. This was chosen when the class was created and cannot be
          changed after you join. If you would rather not be seen this way, do not join this class.
        </p>
      )}
    </div>
  );
}
