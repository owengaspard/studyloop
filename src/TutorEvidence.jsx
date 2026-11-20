import './tutoring.css';
export function TeachingPanel({ question }) {
  if (question.kind !== 'guided' || !question.teaching) return null;
  return (
    <section className="teaching-panel" aria-label="Guided teaching">
      <h3>{question.teaching.title}</h3>
      <p>{question.teaching.explanation}</p>
      <div className="teaching-example">
        <strong>Worked example</strong>
        <p>{question.teaching.example}</p>
      </div>
      <small>Use the example to help answer the question below.</small>
    </section>
  );
}
export default function TutorEvidence({ course }) {
  const topicId =
    course.question?.conceptId || course.attempts.at(-1)?.conceptId;
  const attempts = course.attempts.filter((a) => a.conceptId === topicId);
  const errorIndex = attempts.findLastIndex((a) => !a.feedback.correct);
  const error = attempts[errorIndex];
  const following = errorIndex >= 0 ? attempts.slice(errorIndex + 1) : attempts;
  const repair = following.find((a) => a.kind === 'guided');
  const transfer = following.find((a) => a.kind === 'transfer');
  const q = course.question;
  const stage =
    q?.kind === 'guided'
      ? 1
      : q?.kind === 'transfer'
        ? 2
        : transfer
          ? 2
          : error
            ? 0
            : -1;
  return (
    <section className="tutor-evidence" aria-label="Tutoring trail">
      <div className="tutor-trail-header">
        <h3>Your tutoring trail</h3>
        <span>
          {q?.mode === 'demo' || course.attempts.at(-1)?.mode === 'demo'
            ? 'Offline demonstration'
            : 'Evidence, action, outcome'}
        </span>
      </div>
      <ol className="tutor-stages">
        {['Diagnose', 'Repair', 'Transfer'].map((label, i) => (
          <li
            key={label}
            className={
              stage === i
                ? 'current'
                : (i === 0 && error) ||
                    (i === 1 && repair?.feedback.correct) ||
                    (i === 2 && transfer?.independentEvidence)
                  ? 'done'
                  : ''
            }
          >
            <span>{i + 1}</span>
            {label}
          </li>
        ))}
      </ol>
      <div className="tutor-trail-details">
        <div>
          <strong>Observed difficulty</strong>
          <p>
            {error?.feedback.evidence ||
              'Show your working so the tutor can distinguish a misconception from a calculation slip.'}
          </p>
        </div>
        <div>
          <strong>Chosen intervention</strong>
          <p>
            {q?.kind === 'guided'
              ? q.plan.summary
              : repair?.planSummary ||
                'After an error, the tutor chooses a worked example, a guided corrective step, or error analysis.'}
          </p>
        </div>
        <div>
          <strong>Independent transfer</strong>
          <p>
            {transfer
              ? `${transfer.feedback.correct ? 'Correct' : 'Needs more work'}${transfer.hintUsed ? ' with a hint' : ''}: ${transfer.feedback.evidence}`
              : q?.kind === 'transfer'
                ? 'Apply the same idea in a new situation without scaffolding. A hint makes this assisted evidence.'
                : 'A correct guided step is followed by a new transfer task; repeating the example alone is not enough.'}
          </p>
        </div>
      </div>
    </section>
  );
}
export function Diagnosis({ feedback, mode }) {
  if (feedback.correct) return null;
  return (
    <p className="diagnosis-label">
      {{
        conceptual: 'Conceptual gap',
        procedural: 'Procedural error',
        slip: 'Possible calculation slip',
        uncertain: 'Error type not yet confirmed',
        none: 'No specific diagnosis',
      }[feedback.errorType] || 'Error type not yet confirmed'}{' '}
      ·{' '}
      {mode === 'demo'
        ? 'rule-based hypothesis'
        : feedback.confidence === 'supported'
          ? 'supported by the submitted work (model assessment)'
          : 'tentative model assessment'}
    </p>
  );
}
