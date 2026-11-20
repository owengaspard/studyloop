import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  GraduationCap,
  Layers,
  Lightbulb,
  LoaderCircle,
  Plus,
  RotateCw,
  X,
  Activity,
  Settings2,
  Moon,
} from 'lucide-react';
import './styles.css';
import { submitWithRecovery } from './study-api.js';
import MaterialInputs from './MaterialInputs.jsx';
import Dashboard from './Dashboard.jsx';
import CourseManager from './CourseManager.jsx';
import { isMastered, taskLabel } from '../shared/tutoring.js';
import TutorEvidence, { TeachingPanel, Diagnosis } from './TutorEvidence.jsx';
import './simplicity.css';
import './practice.css';
import StudyProgress from './StudyProgress.jsx';
import useAnswerDraft from './useAnswerDraft.js';
import { nextLearningStep } from './learning-status.js';
import { questionText } from '../shared/question-copy.js';
import './accessibility.css';
async function api(path, body) {
  const response = await fetch(
    `/api${path}`,
    body === undefined
      ? {}
      : body instanceof FormData
        ? { method: 'POST', body }
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
  );
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(
      'Cannot read the server response. Check that the API is running.',
    );
  }
  if (!response.ok) throw new Error(data.error || 'Request failed. Try again.');
  return data;
}
function App() {
  const [courses, setCourses] = useState([]),
    [course, setCourse] = useState(null),
    [status, setStatus] = useState(null),
    [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [tab, setTab] = useState('home'),
    [creating, setCreating] = useState(false),
    [name, setName] = useState(''),
    [feedback, setFeedback] = useState(null),
    [showHint, setShowHint] = useState(false),
    [indexProgress, setIndexProgress] = useState(null),
    [darkMode, setDarkMode] = useState(
      () =>
        localStorage.getItem('studyloop-theme') === 'dark' ||
        (!localStorage.getItem('studyloop-theme') &&
          window.matchMedia('(prefers-color-scheme: dark)').matches),
    );
  const { answer, work, setAnswer, setWork, draftStatus, clearCourseDrafts } =
    useAnswerDraft(course?.id, course?.question?.id);
  const answerRef = useRef(null),
    feedbackHeadingRef = useRef(null),
    modalRef = useRef(null);
  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
    localStorage.setItem('studyloop-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);
  useEffect(() => {
    if (!creating) return;
    const previous = document.activeElement;
    function keydown(e) {
      if (e.key === 'Escape' && !busy) setCreating(false);
      if (e.key === 'Tab') {
        const nodes = modalRef.current?.querySelectorAll(
          'button:not(:disabled),input:not(:disabled)',
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('keydown', keydown);
      previous?.focus();
    };
  }, [creating, busy]);
  useEffect(() => {
    if (tab === 'practice') {
      if (window.matchMedia('(max-width: 750px)').matches) {
        document
          .querySelector('.practice-column')
          ?.scrollIntoView({ block: 'start', behavior: 'instant' });
      } else {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      if (feedback) feedbackHeadingRef.current?.focus({ preventScroll: true });
    }
  }, [tab, course?.id, course?.question?.id, feedback]);
  async function run(label, fn) {
    setBusy(label);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      try {
        setStatus(await api('/status'));
      } catch {}
      setBusy('');
    }
  }
  function accept(c) {
    setCourse(c);
    setCourses((old) => old.map((x) => (x.id === c.id ? c : x)));
  }
  async function load() {
    await run('Loading', async () => {
      const [data, s] = await Promise.all([api('/courses'), api('/status')]);
      setCourses(data.courses);
      setStatus(s);
      setCourse(data.courses[0] || null);
    });
  }
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (busy !== 'Preparing practice' || !course?.id) {
      setIndexProgress(null);
      return;
    }
    let stopped = false,
      inFlight = false;
    async function poll() {
      if (inFlight) return;
      inFlight = true;
      try {
        const data = await api(`/courses/${course.id}`);
        if (!stopped) setIndexProgress(data.indexing);
      } catch {
      } finally {
        inFlight = false;
      }
    }
    poll();
    const timer = setInterval(poll, 1500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [busy, course?.id]);
  const busyText =
    busy === 'Preparing practice' && indexProgress?.status === 'running'
      ? `${indexProgress.phase === 'reading' ? 'Reading lecture sections' : 'Organizing topics'}: ${indexProgress.completed} / ${indexProgress.total}`
      : busy;
  async function changeCourse(id) {
    await run('Loading course', async () => {
      const c = await api(`/courses/${id}`);
      setCourse(c);
      setFeedback(null);
      setShowHint(false);
    });
  }
  async function next(options = {}) {
    await run('Preparing practice', async () => {
      const data = await api(`/courses/${course.id}/next`, {
        review: Boolean(options?.review),
      });
      accept(data.course);
      setFeedback(null);
      setShowHint(false);
      setTimeout(() => answerRef.current?.focus({ preventScroll: true }), 50);
    });
  }
  async function revealHint() {
    if (showHint) {
      setShowHint(false);
      return;
    }
    if (course.question.hintUsed) {
      setShowHint(true);
      return;
    }
    await run('Opening hint', async () => {
      const data = await api(`/courses/${course.id}/hint`, {
        questionId: course.question.id,
      });
      accept(data.course);
      setShowHint(true);
    });
  }
  async function manageCourse(action, body) {
    let saved = false;
    await run(
      action === 'rebuild' ? 'Updating topic map' : 'Saving course',
      async () => {
        const path =
          action === 'remove-source'
            ? `/courses/${course.id}/materials/${body.materialId}/remove`
            : `/courses/${course.id}/${action}`;
        const data = await api(path, body);
        if (action === 'delete') {
          clearCourseDrafts(course.id);
          const list = await api('/courses');
          setCourses(list.courses);
          setCourse(list.courses[0] || null);
        } else accept(data);
        setFeedback(null);
        setShowHint(false);
        saved = true;
      },
    );
    return saved;
  }
  async function submit(e, response) {
    e?.preventDefault();
    await run('Evaluating your answer', async () => {
      const data = await submitWithRecovery(api, course.id, {
        questionId: course.question.id,
        answer: response?.answer ?? answer,
        work: response?.work ?? work,
      });
      clearCourseDrafts(course.id);
      accept(data.course);
      setFeedback(data.feedback);
    });
  }
  async function create(e) {
    e.preventDefault();
    await run('Creating course', async () => {
      const c = await api('/courses', { name });
      setCourses((old) => [...old, c]);
      setCourse(c);
      setCreating(false);
      setName('');
      setFeedback(null);
      setTab('materials');
    });
  }
  async function upload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    await run('Reading document', async () => {
      const form = new FormData();
      form.append('file', file);
      accept(await api(`/courses/${course.id}/materials`, form));
    });
    e.target.value = '';
  }
  async function addSource(kind, body) {
    let saved = false;
    await run(
      kind === 'youtube' ? 'Importing transcript' : 'Saving notes',
      async () => {
        accept(await api(`/courses/${course.id}/materials/${kind}`, body));
        saved = true;
      },
    );
    return saved;
  }
  const concepts = course?.concepts || [],
    mastered = concepts.filter(isMastered).length,
    accuracy = course?.attempts.length
      ? Math.round(
          (course.attempts.filter((a) => a.feedback.correct).length /
            course.attempts.length) *
            100,
        )
      : null;
  const logs = course?.logs || [],
    latestPlan = [...logs].reverse().find((l) => l.stage === 'Plan');
  const complete = concepts.length > 0 && mastered === concepts.length;
  return (
    <div
      className={`app-shell ${tab === 'practice' ? 'practice-mode' : tab === 'home' ? 'home-mode' : ''}`}
    >
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="sidebar">
        <a
          href="#"
          className="brand"
          aria-label="Studyloop home"
          onClick={(e) => {
            e.preventDefault();
            setTab('home');
          }}
        >
          <span className="brand-mark">
            <Layers size={22} />
          </span>
          studyloop<span className="brand-dot">.</span>
        </a>
        <nav aria-label="Workspace navigation">
          {[
            ['home', GraduationCap, 'Home'],
            ['practice', BookOpen, 'Practice'],
            ['knowledge', Activity, 'Progress'],
            ['materials', FileText, 'Materials'],
            ['history', RotateCw, 'History'],
            ['manage', Settings2, 'Course settings'],
          ].map(([id, Icon, label]) => (
            <button
              key={id}
              className={tab === id ? 'nav-item active' : 'nav-item'}
              onClick={() => setTab(id)}
            >
              <Icon size={18} />
              {label}
              {id === 'materials' && (
                <span className="nav-count">
                  {course?.materials.length || 0}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            className="sidebar-theme"
            role="switch"
            aria-label="Dark mode"
            aria-checked={darkMode}
            onClick={() => setDarkMode((v) => !v)}
          >
            <Moon size={18} />
            <span>Dark mode</span>
            <i className={darkMode ? 'on' : ''} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <>
            <h1 className="header-welcome">
              {tab === 'home'
                ? 'Your study space'
                : tab === 'manage'
                  ? 'Course settings'
                  : course?.name || 'Your learning space'}
            </h1>
            <div className="header-actions">
              <div className="course-select">
                <BookOpen size={17} />
                <select
                  aria-label="Select course"
                  value={course?.id || ''}
                  disabled={!!busy}
                  onChange={(e) => changeCourse(e.target.value)}
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <ChevronDown size={14} />
              </div>
              {tab !== 'practice' && (
                <button
                  className="header-create"
                  aria-label="Create a course"
                  onClick={() => setCreating(true)}
                  disabled={!!busy}
                >
                  <Plus size={19} />
                  <span>New course</span>
                </button>
              )}
            </div>
          </>
        </header>
        <main id="main-content" tabIndex={-1}>
          {error && (
            <div role="alert" className="error">
              <span>{error}</span>
              <button aria-label="Dismiss error" onClick={() => setError('')}>
                <X size={16} />
              </button>
            </div>
          )}
          {!course && (
            <div className="empty-panel">
              <BookOpen size={30} />
              <h2>
                {busy ? 'Opening your workspace…' : 'Your workspace is waiting'}
              </h2>
              <button
                className="primary"
                onClick={error ? load : () => setCreating(true)}
                disabled={!!busy}
              >
                {error ? 'Retry connection' : 'Create a course'}
              </button>
            </div>
          )}
          {tab === 'home' && course && (
            <Dashboard
              courses={courses}
              onOpen={async (id, destination) => {
                if (course?.id !== id) await changeCourse(id);
                setTab(destination);
              }}
            />
          )}
          {course && tab !== 'home' && (
            <>
              {tab === 'knowledge' && (
                <div className="stats-strip">
                  <div>
                    <span className="stat-icon blue">
                      <BookOpen size={19} />
                    </span>
                    <div>
                      <strong>
                        {mastered}
                        <span> / {concepts.length || '—'}</span>
                      </strong>
                      <small>Concepts mastered</small>
                    </div>
                  </div>
                  <div>
                    <span className="stat-icon green">
                      <CheckCircle2 size={19} />
                    </span>
                    <div>
                      <strong>
                        {accuracy === null ? '—' : accuracy + '%'}
                      </strong>
                      <small>Answer accuracy</small>
                    </div>
                  </div>
                  <div>
                    <span className="stat-icon lavender">
                      <Layers size={19} />
                    </span>
                    <div>
                      <strong>{course.attempts.length}</strong>
                      <small>Answers checked</small>
                    </div>
                  </div>
                  <div className="stats-note">
                    <span className="status-dot" />{' '}
                    {complete
                      ? 'Ready for a review'
                      : course.question
                        ? 'Learning in progress'
                        : 'Ready when you are'}
                  </div>
                </div>
              )}
              {course.sourcesChanged &&
                tab !== 'materials' &&
                tab !== 'practice' && (
                  <div className="source-stale-banner" role="status">
                    <span>
                      New materials are ready. Update topics to include these
                      changes.
                    </span>
                    <button onClick={() => setTab('materials')}>
                      Update topics
                    </button>
                  </div>
                )}
              {tab === 'manage' && (
                <CourseManager
                  key={course.id}
                  course={course}
                  busy={busy}
                  onAction={manageCourse}
                />
              )}
              {tab === 'practice' && (
                <div className="learning-layout">
                  <section className="practice-column">
                    <StudyProgress course={course} />
                    <div className="question-card">
                      <div className="question-top">
                        <span className="topic-pill">
                          <span />
                          {course.question?.conceptName ||
                            (complete
                              ? 'Review complete'
                              : status?.mode === 'demo'
                                ? 'Algebra lab'
                                : 'Course diagnostic')}
                        </span>
                        <span className="question-number">
                          {course.question ? (
                            <>
                              Question {course.attempts.length + 1} ·{' '}
                              <span>{taskLabel(course.question)}</span>
                            </>
                          ) : (
                            'Your next step'
                          )}
                        </span>
                      </div>
                      {course.question ? (
                        <>
                          {course.question.context && (
                            <p
                              id="question-context"
                              className="question-context"
                            >
                              <PromptText text={course.question.context} />
                            </p>
                          )}
                          <h2 className="prompt" id="practice-prompt">
                            <PromptText
                              text={questionText(course.question.prompt)}
                            />
                          </h2>
                          {course.question.kind === 'guided' &&
                            course.question.teaching && (
                              <details
                                className="lesson-help"
                                key={course.question.id}
                              >
                                <summary>
                                  Review the explanation and worked example
                                </summary>
                                <TeachingPanel question={course.question} />
                              </details>
                            )}
                          <form onSubmit={submit}>
                            <div className="answer-label-row">
                              <label htmlFor="answer">Your answer</label>
                              <small className="draft-status" role="status">
                                {draftStatus === 'restored'
                                  ? 'Draft restored'
                                  : draftStatus === 'saved'
                                    ? 'Draft saved on this device'
                                    : draftStatus === 'unavailable'
                                      ? 'Draft saving unavailable — keep this tab open'
                                      : ''}
                              </small>
                            </div>
                            <textarea
                              rows={2}
                              ref={answerRef}
                              id="answer"
                              aria-describedby={
                                course.question.context
                                  ? 'question-context practice-prompt'
                                  : 'practice-prompt'
                              }
                              value={answer}
                              onChange={(e) => setAnswer(e.target.value)}
                              placeholder="Write your answer…"
                              maxLength={4000}
                              required
                              disabled={!!busy}
                            />
                            <details
                              className="work-details"
                              key={course.question.id}
                            >
                              <summary>
                                {work
                                  ? 'Review your reasoning'
                                  : 'Add your reasoning'}{' '}
                                <span>(optional)</span>
                              </summary>
                              <label className="work-label" htmlFor="work">
                                Show your working{' '}
                                <span>
                                  Optional · explain how you reached your answer
                                </span>
                              </label>
                              <textarea
                                id="work"
                                value={work}
                                onChange={(e) => setWork(e.target.value)}
                                placeholder="Walk through how you got there…"
                                rows={2}
                                maxLength={8000}
                                disabled={!!busy}
                              />
                            </details>
                            <div className="answer-actions">
                              <button
                                type="button"
                                className="hint-button"
                                onClick={revealHint}
                                disabled={!!busy}
                                aria-expanded={showHint}
                                aria-describedby="hint-effect"
                              >
                                <Lightbulb size={16} />
                                {showHint
                                  ? 'Hide hint'
                                  : course.question.hintUsed
                                    ? 'Show hint again'
                                    : 'Get a hint'}
                              </button>
                              <button
                                type="button"
                                className="dont-know"
                                onClick={() => {
                                  submit(null, {
                                    answer: 'I do not know the answer',
                                    work,
                                  });
                                }}
                                disabled={!!busy}
                              >
                                Skip answer and get help
                              </button>
                              <button
                                className="primary"
                                disabled={!!busy || !answer.trim()}
                              >
                                {busy ? (
                                  <LoaderCircle className="spin" size={17} />
                                ) : (
                                  <>
                                    Check my answer <ArrowRight size={16} />
                                  </>
                                )}
                              </button>
                            </div>
                            <p id="hint-effect" className="assistance-help">
                              {course.question.kind === 'guided'
                                ? 'This is guided practice. A new independent check follows.'
                                : course.question.hintUsed
                                  ? 'Hint used · this answer is assisted practice.'
                                  : 'Using a hint makes this assisted practice; it won’t count toward independent mastery.'}
                            </p>
                          </form>
                          {showHint && (
                            <div className="hint">
                              {course.question.hint}
                              <small>
                                After a hint, you’ll try a new problem
                                independently.
                              </small>
                            </div>
                          )}
                          {course.question.sources.length > 0 && (
                            <details className="question-sources">
                              <summary>Based on your course materials</summary>
                              {course.question.sources.map((s, i) => (
                                <blockquote key={i}>
                                  <strong>{s.name}</strong>
                                  {s.excerpt}
                                </blockquote>
                              ))}
                            </details>
                          )}
                        </>
                      ) : feedback ? (
                        <div className="feedback-wrap">
                          <span
                            className={`feedback-symbol ${feedback.correct ? 'correct' : ''}`}
                          >
                            {feedback.correct ? (
                              <CheckCircle2 size={33} />
                            ) : (
                              <Lightbulb size={33} />
                            )}
                          </span>
                          <h2 ref={feedbackHeadingRef} tabIndex={-1}>
                            {feedback.correct
                              ? course.attempts.at(-1)?.kind === 'guided'
                                ? 'Correction understood.'
                                : 'That’s a step forward.'
                              : 'Let’s learn from this one.'}
                          </h2>
                          <p className="feedback-essential">
                            {!feedback.correct &&
                            feedback.misconception &&
                            feedback.misconception.trim().toLowerCase() !==
                              'uncertain'
                              ? feedback.misconception
                              : feedback.feedback}
                          </p>
                          <p className="feedback-next">
                            {nextLearningStep(
                              course.attempts.at(-1),
                              concepts.find(
                                (c) =>
                                  c.id === course.attempts.at(-1)?.conceptId,
                              ),
                            )}
                          </p>
                          <button
                            className="primary"
                            disabled={!!busy}
                            onClick={next}
                          >
                            {busy ? (
                              <LoaderCircle className="spin" size={17} />
                            ) : (
                              <>
                                Continue learning <ArrowRight size={16} />
                              </>
                            )}
                          </button>
                          <details
                            className="lesson-help feedback-details"
                            key={course.attempts.at(-1)?.id}
                          >
                            <summary>See worked solution and diagnosis</summary>
                            <Diagnosis
                              feedback={feedback}
                              mode={course.attempts.at(-1)?.mode}
                            />
                            {!feedback.correct && feedback.misconception && (
                              <p>{feedback.feedback}</p>
                            )}
                            <div className="solution">
                              <strong>Worked solution</strong>
                              <p>{feedback.solution}</p>
                            </div>
                          </details>
                        </div>
                      ) : (
                        <div className="start-state">
                          <h2>
                            {complete
                              ? 'You’ve met the practice threshold.'
                              : 'Ready to practice?'}
                          </h2>
                          <p>
                            {complete
                              ? 'Every topic has three consecutive independent correct answers, including a transfer check. This is an initial estimate; review later to test retention.'
                              : 'Start with a short diagnostic. Your answers help the tutor find what to practice next.'}
                          </p>
                          {complete && (
                            <button
                              className="primary review-button"
                              onClick={() => next({ review: true })}
                              disabled={!!busy}
                            >
                              Review a mastered topic
                            </button>
                          )}
                          {!complete && (
                            <button
                              className="primary"
                              onClick={next}
                              disabled={!!busy}
                            >
                              {busy ? (
                                <>
                                  <LoaderCircle className="spin" size={17} />
                                  {busyText}
                                </>
                              ) : (
                                <>
                                  Start practicing <ArrowRight size={17} />
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    <details className="tutor-details">
                      <summary>Why this practice?</summary>
                      <p>
                        {latestPlan?.summary ||
                          'The tutor starts with a diagnostic, then uses your answers to choose the next exercise.'}
                      </p>
                      <TutorEvidence course={course} />
                      <details className="activity-log">
                        <summary>
                          View agent activity <span>{logs.length} events</span>
                        </summary>
                        <LogList logs={logs} />
                      </details>
                    </details>
                  </section>
                </div>
              )}
              {tab === 'knowledge' && (
                <section className="wide-panel">
                  <div className="section-title">
                    <h2>Your progress</h2>
                    <span>Based on your answers</span>
                  </div>
                  <p className="panel-intro">
                    Master a topic with three consecutive independent correct
                    answers, including a new application. Expand a topic’s
                    evidence to see what the tutor observed.
                  </p>
                  {!concepts.length ? (
                    <Empty text="Start a practice session to identify concepts." />
                  ) : (
                    concepts.map((c) => (
                      <article className="model-row" key={c.id}>
                        <div>
                          <h3>{c.name}</h3>
                          <p>{c.description}</p>
                          {c.attempts > 0 ? (
                            <>
                              <div className="progress-track">
                                <span
                                  style={{ width: `${c.mastery * 100}%` }}
                                />
                              </div>
                              <small>
                                {Math.round(c.mastery * 100)}% estimated mastery
                                · {c.streak}/3 independent correct · new
                                application{' '}
                                {c.transferPassed ? 'passed' : 'pending'} ·{' '}
                                {c.attempts} answers
                              </small>
                            </>
                          ) : (
                            <small>Not assessed yet</small>
                          )}
                        </div>
                        <div>
                          <strong>What to work on</strong>
                          {c.misconceptions.length ? (
                            <ul>
                              {c.misconceptions.map((m) => (
                                <li key={m}>
                                  {m.trim().toLowerCase() === 'uncertain'
                                    ? 'Another answer is needed to confirm the difficulty.'
                                    : m}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p>No specific difficulty recorded.</p>
                          )}
                          {c.attempts > 0 && (
                            <details>
                              <summary>View answer evidence</summary>
                              {course.attempts
                                .filter((a) => a.conceptId === c.id)
                                .map((a) => (
                                  <div className="evidence" key={a.id}>
                                    <strong>{a.prompt}</strong>
                                    <p>{a.feedback.evidence}</p>
                                  </div>
                                ))}
                            </details>
                          )}
                        </div>
                      </article>
                    ))
                  )}
                </section>
              )}
              {tab === 'materials' && (
                <section className="wide-panel">
                  <div className="section-title">
                    <h2>Course materials</h2>
                    <span>{course.materials.length} / 10 sources</span>
                  </div>
                  <p className="panel-intro">
                    Upload a file, paste your notes, or import a YouTube
                    transcript. The tutor uses these materials to ground your
                    practice.
                  </p>
                  <MaterialInputs
                    key={course.id}
                    busy={busy}
                    full={course.materials.length >= 10}
                    onUpload={upload}
                    onAdd={addSource}
                  />
                  <CourseManager
                    key={course.id}
                    course={course}
                    busy={busy}
                    onAction={manageCourse}
                    mode="sources"
                  />
                  {course.materials.length > 0 && (
                    <button
                      className="primary materials-practice"
                      onClick={() => setTab('practice')}
                    >
                      Go to practice <ArrowRight size={16} />
                    </button>
                  )}
                  {course.materials.some((m) => m.characters > 60000) && (
                    <p className="source-help long-source-note">
                      Long materials are mapped in sections the first time you
                      practice. Completed sections are saved, and later
                      questions use only relevant passages.
                    </p>
                  )}
                  <div className="info-note">
                    <Lightbulb size={18} />
                    <p>
                      {status?.mode === 'demo'
                        ? 'Offline demo uses a fixed algebra syllabus. Your materials are saved and excerpts are displayed, but custom concept extraction and question generation require OpenRouter.'
                        : 'Start practicing to identify topics from your materials. If you change materials later, use Update topics below your saved materials.'}
                    </p>
                  </div>
                </section>
              )}
              {tab === 'history' && (
                <section className="wide-panel">
                  <div className="section-title">
                    <h2>Practice history</h2>
                    <span>{course.attempts.length} evaluated answers</span>
                  </div>
                  {!course.attempts.length ? (
                    <Empty text="Your evaluated answers will appear here. Start practicing to build your learning trail." />
                  ) : (
                    [...course.attempts].reverse().map((a) => (
                      <details className="attempt" key={a.id}>
                        <summary>
                          <span
                            className={
                              a.feedback.correct
                                ? 'result-dot correct'
                                : 'result-dot'
                            }
                          >
                            {a.feedback.correct ? (
                              <Check size={15} />
                            ) : (
                              <RotateCw size={14} />
                            )}
                          </span>
                          <span>
                            <strong>{a.prompt}</strong>
                            <small>
                              {a.conceptName} ·{' '}
                              {new Date(a.at).toLocaleString()}
                            </small>
                          </span>
                          <ChevronDown size={16} />
                        </summary>
                        <div className="attempt-detail">
                          {a.context && <p>{a.context}</p>}
                          <p>
                            <strong>Your answer:</strong> {a.answer}
                          </p>
                          <p>
                            <strong>Your working:</strong>{' '}
                            {a.work || 'Not provided'}
                          </p>
                          <p className="record-meta">
                            {taskLabel({ action: a.action })}
                            {a.hintUsed ? ' · Hint used' : ''}
                            {typeof a.masteryBefore === 'number'
                              ? ` · Estimate ${Math.round(a.masteryBefore * 100)}% → ${Math.round(a.masteryAfter * 100)}%`
                              : ''}
                          </p>
                          <p>{a.feedback.feedback}</p>
                          <Diagnosis feedback={a.feedback} mode={a.mode} />
                          {a.planSummary && (
                            <p>
                              <strong>Why this task:</strong> {a.planSummary}
                            </p>
                          )}
                          <p>
                            <strong>Evidence:</strong> {a.feedback.evidence}
                          </p>
                          <p>
                            <strong>Solution:</strong> {a.feedback.solution}
                          </p>
                          <small>
                            {a.mode === 'demo'
                              ? 'Offline deterministic evaluation'
                              : 'OpenRouter evaluation'}
                          </small>
                        </div>
                      </details>
                    ))
                  )}
                  <details className="tutor-details">
                    <summary>How the tutor adapted</summary>
                    <TutorEvidence course={course} />
                    <details className="activity-log">
                      <summary>View agent activity</summary>
                      <LogList logs={logs} />
                    </details>
                  </details>
                </section>
              )}
            </>
          )}
          <footer>
            <span title="App-local usage includes conservative reservations for uncertain requests; other use of your key is not included.">
              {status?.mode === 'demo'
                ? 'Offline demo · No AI requests'
                : status?.budget
                  ? `App budget: $${status.budget.accountedUsd.toFixed(4)} / $${status.budget.limitUsd.toFixed(2)}`
                  : 'OpenRouter · ' + status?.model}
            </span>
          </footer>
        </main>
      </div>
      {creating && (
        <div
          className="modal-backdrop"
          onClick={() => !busy && setCreating(false)}
        >
          <section
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-title"
            className="modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="modal-close"
              aria-label="Close dialog"
              onClick={() => setCreating(false)}
              disabled={!!busy}
            >
              <X size={20} />
            </button>
            <BookOpen size={29} />
            <h2 id="create-title">Create a course</h2>
            <p>Give your course a name, then add your notes.</p>
            <form onSubmit={create}>
              <label htmlFor="course-name">Course name</label>
              <input
                id="course-name"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Biology 101"
                maxLength={100}
                required
              />
              <button className="primary" disabled={!!busy || !name.trim()}>
                {busy ? (
                  <LoaderCircle className="spin" size={16} />
                ) : (
                  <>
                    Create course <Plus size={16} />
                  </>
                )}
              </button>
            </form>
          </section>
        </div>
      )}
      {busy && (
        <div className="busy-announcement" role="status">
          <LoaderCircle className="spin" size={16} />
          {busyText}…
        </div>
      )}
    </div>
  );
}
function PromptText({ text }) {
  return text
    .split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g)
    .map((part, i) =>
      part.startsWith('**') ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : part.startsWith('*') ? (
        <em key={i}>{part.slice(1, -1)}</em>
      ) : part.startsWith('`') ? (
        <code key={i}>{part.slice(1, -1)}</code>
      ) : (
        part
      ),
    );
}
function Empty({ text }) {
  return (
    <div className="empty-panel">
      <BookOpen size={27} />
      <p>{text}</p>
    </div>
  );
}
function LogList({ logs }) {
  return (
    <ol className="log-list">
      {[...logs].reverse().map((l) => (
        <li key={l.id}>
          <span className="log-node" />
          <div>
            <div className="log-meta">
              <strong>{l.stage}</strong>
              <time>
                {new Date(l.at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </time>
            </div>
            <p>{l.summary}</p>
            {l.sources?.map((s, i) => (
              <details className="log-source" key={i}>
                <summary>{s.name}</summary>
                <blockquote>{s.excerpt}</blockquote>
              </details>
            ))}
          </div>
        </li>
      ))}
    </ol>
  );
}
createRoot(document.getElementById('root')).render(<App />);
