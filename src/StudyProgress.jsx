import { Check, ChevronDown } from 'lucide-react';
import { isMastered } from '../shared/tutoring.js';
import { learningMilestone, topicEvidence } from './learning-status.js';

export default function StudyProgress({ course }) {
  const topics = course.exam
    ? course.concepts.filter((c) =>
        course.exam.objectives.some((o) => o.conceptId === c.id),
      )
    : course.concepts;
  if (!topics.length) return null;
  const mastered = topics.filter(isMastered).length;
  const currentId =
    course.question?.conceptId || course.attempts.at(-1)?.conceptId;
  function status(topic) {
    if (isMastered(topic)) return 'Mastered';
    if (!topic.attempts) return 'Not started';
    if (topic.needsRepair) return 'Guided practice';
    if (topic.pendingTransfer) return 'New application next';
    return 'In progress';
  }
  return (
    <details className="study-progress" key={course.id}>
      <summary>
        <div className="study-progress-heading">
          <strong aria-live="polite">{learningMilestone(course)}</strong>
          <span>
            {mastered} / {topics.length} topics mastered{' '}
            <ChevronDown size={15} />
          </span>
        </div>
        <div
          className="study-progress-track"
          role="progressbar"
          aria-label="Topics mastered"
          aria-valuemin={0}
          aria-valuemax={topics.length}
          aria-valuenow={mastered}
          aria-valuetext={`${mastered} of ${topics.length} topics mastered. ${topics.find((t) => t.id === currentId) ? topicEvidence(topics.find((t) => t.id === currentId)) : 'No topic assessed yet.'}`}
        >
          {topics.map((topic) => (
            <span
              key={topic.id}
              className={`${isMastered(topic) ? 'done' : ''} ${topic.id === currentId ? 'current' : ''}`}
              title={`${topic.name}: ${status(topic)}. ${topicEvidence(topic)}`}
            >
              <i
                style={{
                  width: `${isMastered(topic) ? 100 : (Math.min(2, topic.streak || 0) / 3) * 100}%`,
                }}
              />
            </span>
          ))}
        </div>
      </summary>
      <ul className="study-progress-topics">
        {topics.map((topic) => (
          <li
            key={topic.id}
            aria-current={topic.id === currentId ? 'step' : undefined}
          >
            <span className="study-topic-mark">
              {isMastered(topic) ? (
                <Check size={14} />
              ) : topic.id === currentId ? (
                '•'
              ) : (
                ''
              )}
            </span>
            <span>{topic.name}</span>
            <small>
              {status(topic)}
              <span className="topic-evidence">{topicEvidence(topic)}</span>
            </small>
          </li>
        ))}
      </ul>
      <p>
        Each segment is a topic. Its fill tracks consecutive independent correct
        answers; a successful new application is also required for mastery.
        Guided and hinted work help you practice.
      </p>
    </details>
  );
}
