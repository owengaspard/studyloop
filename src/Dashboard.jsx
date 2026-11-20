import {
  BookOpen,
  Layers,
  CheckCircle2,
  ChevronRight,
  GraduationCap,
} from 'lucide-react';
import { isMastered } from '../shared/tutoring.js';
import './academic.css';
export default function Dashboard({ courses, onOpen }) {
  const concepts = courses.flatMap((c) => c.concepts),
    attempts = courses.flatMap((c) => c.attempts);
  const mastered = concepts.filter(isMastered).length;
  const days = Array.from({ length: 7 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() - 6 + i);
    return {
      label: day.toLocaleDateString(undefined, { weekday: 'narrow' }),
      count: attempts.filter(
        (a) => new Date(a.at).toDateString() === day.toDateString(),
      ).length,
    };
  });
  const peak = Math.max(1, ...days.map((d) => d.count));
  return (
    <div className="academic-dashboard">
      <div className="dashboard-main">
        <div className="dashboard-metrics">
          {[
            [BookOpen, courses.length, 'Your courses', 'teal'],
            [Layers, attempts.length, 'Learning tasks', 'purple'],
            [CheckCircle2, mastered, 'Topics mastered', 'orange'],
          ].map(([Icon, value, label, color]) => (
            <div className="metric-card" key={label}>
              <div>
                <span className={`metric-symbol ${color}`}>
                  <Icon size={23} />
                </span>
                <p>
                  <strong>{value}</strong>
                  <span>{label}</span>
                </p>
              </div>
            </div>
          ))}
        </div>
        <section className="dashboard-card">
          <div className="dashboard-title">
            <h2>Continue learning</h2>
          </div>
          <div className="course-table-head">
            <span>Course name</span>
            <span>Progress</span>
          </div>
          {courses.map((c, i) => {
            const done = c.concepts.filter(isMastered).length,
              total = c.concepts.length,
              percent = total ? Math.round((done / total) * 100) : 0;
            return (
              <button
                className="dashboard-course"
                key={c.id}
                onClick={() =>
                  onOpen(c.id, c.materials.length ? 'practice' : 'materials')
                }
              >
                <span className={`course-glyph tone-${i % 3}`}>
                  <GraduationCap size={24} />
                </span>
                <span className="dashboard-course-name">
                  <strong>{c.name}</strong>
                  <small>
                    {c.materials.length
                      ? `${total} topics · ${c.materials.length} sources`
                      : 'Add materials to begin'}
                  </small>
                </span>
                <span className="dashboard-course-progress">
                  <i>
                    <b style={{ width: `${percent}%` }} />
                  </i>
                  <small>{percent}%</small>
                </span>
                <ChevronRight size={18} />
              </button>
            );
          })}
          {!courses.length && (
            <p>Create a course and add materials to start learning.</p>
          )}
        </section>
      </div>
      <aside className="dashboard-card dashboard-profile">
        <h2>Your progress</h2>
        <div
          className="progress-orbit"
          style={{
            '--progress': `${concepts.length ? (mastered / concepts.length) * 100 : 0}%`,
          }}
        >
          <span>
            <strong>
              {mastered} / {concepts.length}
            </strong>
          </span>
        </div>
        <h3>Topics mastered</h3>
        <div className="dashboard-activity">
          <strong>{days.reduce((sum, d) => sum + d.count, 0)}</strong>
          <span>Tasks in the last 7 days</span>
          {attempts.length > 0 && (
            <div className="activity-bars">
              {days.map((d, i) => (
                <div key={i} title={`${d.count} tasks`}>
                  <i
                    style={{
                      height: `${Math.max(3, (d.count / peak) * 90)}px`,
                    }}
                  />
                  <small>{d.label}</small>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="dashboard-evidence">
          <CheckCircle2 size={18} />
          <p>
            Build understanding with a diagnostic, guided practice, and a new
            application.
            <small>See Progress for the evidence behind each topic.</small>
          </p>
        </div>
      </aside>
    </div>
  );
}
