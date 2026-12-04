import { ArrowRight, Plus } from 'lucide-react';
import { isMastered } from '../shared/tutoring.js';
import './academic.css';

export default function Dashboard({ courses, onOpen, onCreate, busy }) {
  return (
    <div className="home-course-picker">
      <section className="home-courses" aria-label="Courses">
        <div className="home-section-heading">
          <h2>Your courses</h2>
          <p>Choose a course to study.</p>
          <button
            type="button"
            className="home-text-button"
            aria-label="Create a course"
            disabled={!!busy}
            onClick={onCreate}
          >
            <Plus size={17} /> New course
          </button>
        </div>
        <ul>
          {courses.map((item) => {
            const concepts = item.exam
              ? item.concepts.filter((topic) =>
                  item.exam.objectives.some(
                    (objective) => objective.conceptId === topic.id,
                  ),
                )
              : item.concepts;
            const completed = concepts.filter(isMastered).length;
            const sourceCount = item.reviewSourceCount;
            const topicCount = item.studyTopics.filter(
              (topic) => topic.kind === 'topic',
            ).length;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className="home-open-course"
                  aria-label={`Open course: ${item.name}`}
                  aria-describedby={
                    concepts.length ? `course-progress-${item.id}` : undefined
                  }
                  disabled={!!busy}
                  onClick={() => onOpen(item.id)}
                >
                  <span className="home-course-name">
                    <strong>{item.name}</strong>
                    <small>
                      {topicCount} {topicCount === 1 ? 'topic' : 'topics'} ·{' '}
                      {sourceCount} {sourceCount === 1 ? 'source' : 'sources'}
                    </small>
                  </span>
                  {concepts.length > 0 && (
                    <span
                      className="home-course-progress"
                      id={`course-progress-${item.id}`}
                    >
                      <small>
                        {completed} of {concepts.length} general concepts
                        mastered
                      </small>
                      <progress
                        aria-hidden="true"
                        max={concepts.length}
                        value={completed}
                      />
                    </span>
                  )}

                  <span className="home-course-next">
                    Open course
                    <ArrowRight size={16} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <details className="home-context">
        <summary>How Studyloop works</summary>
        <p>
          Add course materials, answer practice questions, and track the topics
          you’ve mastered.
        </p>
      </details>
    </div>
  );
}
