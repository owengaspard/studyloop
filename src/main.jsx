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
  FolderOpen,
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
import { MAX_SOURCES } from '../shared/limits.js';
import { submitWithRecovery } from './study-api.js';
import MaterialInputs from './MaterialInputs.jsx';
import Dashboard from './Dashboard.jsx';
import CourseTopics from './CourseTopics.jsx';
import {
  ExamScope,
  ExamProgress,
  ExamRecommendation,
  ExamFeedback,
  OtherCourseTopics,
} from './ExamReadiness.jsx';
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
import {
  browserStorage,
  readWorkspace,
  saveWorkspace,
  restoredWorkspace,
  savedFeedback,
  readDarkMode,
  saveDarkMode,
} from './workspace-state.js';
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
    [activeCourse, setActiveCourse] = useState(null),
    [study, setStudy] = useState(null),
    [status, setStatus] = useState(null),
    [busy, setBusy] = useState(''),
    [error, setError] = useState(''),
    [tab, setTab] = useState('home'),
    [creating, setCreating] = useState(false),
    [name, setName] = useState(''),
    [feedback, setFeedback] = useState(null),
    [showHint, setShowHint] = useState(false),
    [indexProgress, setIndexProgress] = useState(null),
    [darkMode, setDarkMode] = useState(() =>
      readDarkMode(
        browserStorage,
        window.matchMedia('(prefers-color-scheme: dark)').matches,
      ),
    );
  const course = study || activeCourse;
  const coursePath = activeCourse ? `/courses/${activeCourse.id}` : '';
  const studyPath = study ? `${coursePath}/study/${study.scope}` : coursePath;
  const readOnlyMaterials = study && study.studyKind !== 'topic';
  const { answer, work, setAnswer, setWork, draftStatus, clearCourseDrafts } =
    useAnswerDraft(course?.id, course?.question?.id);
  const answerRef = useRef(null),
    feedbackHeadingRef = useRef(null),
    modalRef = useRef(null);
  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
    saveDarkMode(browserStorage, darkMode);
  }, [darkMode]);
  useEffect(() => {
    if (activeCourse)
      saveWorkspace(browserStorage, activeCourse.id, tab, study?.scope);
  }, [activeCourse?.id, study?.scope, tab]);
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
    if (c.scope) {
      setStudy(c);
    } else {
      setActiveCourse(c);
      setCourses((old) => old.map((item) => (item.id === c.id ? c : item)));
    }
  }
  function showStudy(value, fallback = activeCourse) {
    setStudy(value);
    setFeedback(savedFeedback(value || fallback));
    setShowHint(false);
  }
  async function load() {
    await run('Loading', async () => {
      const [data, s] = await Promise.all([api('/courses'), api('/status')]);
      const saved = readWorkspace(browserStorage);
      const restored = restoredWorkspace(data.courses, saved);
      let destination = restored.tab;
      let scope = null;
      if (
        restored.course?.id === saved?.courseId &&
        saved?.scope &&
        ['practice', 'materials', 'history', 'knowledge'].includes(destination)
      ) {
        try {
          scope = await api(
            `/courses/${restored.course.id}/study/${saved.scope}`,
          );
        } catch (error) {
          destination = 'topics';
          setError(error.message);
        }
      }
      setCourses(data.courses);
      setStatus(s);
      setActiveCourse(restored.course);
      showStudy(scope, restored.course);
      setTab(destination);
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
        const data = await api(studyPath);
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
  }, [busy, studyPath]);
  const busyText =
    busy === 'Preparing practice' && indexProgress?.status === 'running'
      ? `${indexProgress.phase === 'reading' ? 'Reading lecture sections' : 'Organizing topics'}: ${indexProgress.completed} / ${indexProgress.total}`
      : busy;
  async function openCourse(id) {
    if (busy) return;
    await run('Loading course', async () => {
      const selected = await api(`/courses/${id}`);
      accept(selected);
      showStudy(null, selected);
      setTab('topics');
    });
  }
  async function navigate(destination) {
    if (busy) return;
    if (!study || !['home', 'topics', 'manage'].includes(destination)) {
      setTab(destination);
      return;
    }
    await run('Opening course', async () => {
      // Reload counts after editing topic materials before returning to the course.
      const updated = await api(coursePath);
      accept(updated);
      showStudy(null, updated);
      setTab(destination);
    });
  }
  async function openStudy(scope, destination) {
    if (busy) return;
    await run('Opening study topic', async () => {
      showStudy(await api(`${coursePath}/study/${scope}`));
      setTab(destination);
    });
  }
  async function createStudyTopic(name, topicIds) {
    let saved = false;
    await run('Saving topic', async () => {
      const data = await api(`${coursePath}/topics`, { name, topicIds });
      accept(data.course);
      saved = true;
      if (data.topic.kind === 'topic') {
        showStudy(await api(`${coursePath}/study/${data.topic.id}`));
        setTab('materials');
      }
    });
    return saved;
  }
  async function next(options = {}) {
    let saved = false;
    await run('Preparing practice', async () => {
      const data = await api(`${studyPath}/next`, {
        review: Boolean(options?.review),
        ...(options?.objectiveId ? { objectiveId: options.objectiveId } : {}),
      });
      accept(data.course);
      setFeedback(null);
      setShowHint(false);
      setTimeout(() => answerRef.current?.focus({ preventScroll: true }), 50);
      saved = true;
    });
    return saved;
  }
  async function startExamPractice(options) {
    if (await next(options)) setTab('practice');
  }
  async function examAction(action, body) {
    let saved = false;
    await run(
      action === 'propose' ? 'Proposing exam checklist' : 'Saving exam scope',
      async () => {
        accept(await api(`${coursePath}/exam/${action}`, body));
        saved = true;
      },
    );
    return saved;
  }
  function continueLearning() {
    const r = course.readiness?.recommendation;
    if (r && ['materials', 'coverage'].includes(r.action)) setTab('materials');
    else
      next(
        r ? { objectiveId: r.objectiveId, review: r.action === 'review' } : {},
      );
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
      const data = await api(`${studyPath}/hint`, {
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
            ? `${studyPath}/materials/${body.materialId}/remove`
            : `${studyPath}/${action}`;
        const data = await api(path, body);
        if (action === 'delete' || action === 'reset') {
          for (const id of [
            course.id,
            `${course.id}-review`,
            ...course.studyTopics.map((topic) => topic.id),
          ])
            clearCourseDrafts(id);
        }
        if (action === 'delete') {
          const list = await api('/courses');
          setCourses(list.courses);
          setActiveCourse(list.courses[0] || null);
          setTab(list.courses.length ? 'topics' : 'home');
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
      const data = await submitWithRecovery(
        api,
        activeCourse.id,
        {
          questionId: course.question.id,
          answer: response?.answer ?? answer,
          work: response?.work ?? work,
        },
        study?.scope,
      );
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
      setActiveCourse(c);
      showStudy(null, c);
      setCreating(false);
      setName('');
      setTab('topics');
    });
  }
  async function upload(event) {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    event.target.value = '';
    await run('Reading files', async () => {
      const form = new FormData();
      for (const file of files) form.append('file', file);
      accept(await api(`${studyPath}/materials`, form));
    });
  }
  async function addSource(kind, body) {
    let saved = false;
    await run(
      kind === 'youtube' ? 'Importing transcript' : 'Saving notes',
      async () => {
        accept(await api(`${studyPath}/materials/${kind}`, body));
        saved = true;
      },
    );
    return saved;
  }
  const concepts = course?.concepts || [],
    progressConcepts = course?.exam
      ? concepts.filter((c) =>
          course.exam.objectives.some((o) => o.conceptId === c.id),
        )
      : concepts,
    mastered = progressConcepts.filter(isMastered).length,
    accuracy = course?.attempts.length
      ? Math.round(
          (course.attempts.filter((a) => a.feedback.correct).length /
            course.attempts.length) *
            100,
        )
      : null;
  const logs = course?.logs || [],
    latestPlan = [...logs].reverse().find((l) => l.stage === 'Plan');
  const complete = course?.readiness
    ? course.readiness.covered === course.readiness.total &&
      course.readiness.demonstrated === course.readiness.total
    : concepts.length > 0 && mastered === concepts.length;
  return (
    <div
      className={`app-shell ${tab === 'practice' ? 'practice-mode' : tab === 'home' ? 'home-mode' : ''}`}
    >
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="sidebar sidebar-utility">
        <a
          href="#"
          className="brand"
          aria-label="Studyloop home"
          onClick={(e) => {
            e.preventDefault();
            navigate('home');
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
            ['topics', FolderOpen, 'Topics'],
            ['practice', BookOpen, study ? 'Practice' : 'General practice'],
            ['knowledge', Activity, 'Progress'],
            ['materials', FileText, 'Materials'],
            ['history', RotateCw, 'History'],
            ['manage', Settings2, 'Course settings'],
          ]
            .filter(([id]) => id === 'home' || (course && tab !== 'home'))
            .map(([id, Icon, label]) => (
              <button
                key={id}
                className={`nav-item${tab === id ? ' active' : ''}${id === 'history' ? ' sidebar-utility-start' : ''}`}
                aria-current={tab === id ? 'page' : undefined}
                disabled={!!busy}
                onClick={() => navigate(id)}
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
            {study ? (
              <div className="study-scope-heading">
                <p className="scope-course-name" id="study-scope-course">
                  {activeCourse.name}
                </p>
                <h1
                  className="header-welcome"
                  aria-describedby="study-scope-course"
                >
                  {study.name}
                </h1>
              </div>
            ) : (
              <h1 className="header-welcome">
                {tab === 'home'
                  ? 'Your study space'
                  : activeCourse?.name || 'Your study space'}
              </h1>
            )}
            {course &&
              !study &&
              !['home', 'topics', 'practice'].includes(tab) && (
                <div className="header-actions">
                  <button
                    className="header-create"
                    aria-label="Create a course"
                    onClick={() => setCreating(true)}
                    disabled={!!busy}
                  >
                    <Plus size={19} />
                    <span>New course</span>
                  </button>
                </div>
              )}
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
                {busy
                  ? 'Opening your workspace…'
                  : 'Practice with your course materials'}
              </h2>
              {!busy && !error && (
                <p>
                  Create a course, add notes or readings, and answer practice
                  questions based on those materials.
                </p>
              )}
              <button
                className="primary"
                onClick={error ? load : () => setCreating(true)}
                disabled={!!busy}
              >
                {error ? 'Retry connection' : 'Create a course'}
              </button>
            </div>
          )}
          {tab === 'home' && activeCourse && (
            <Dashboard
              courses={courses}
              busy={Boolean(busy)}
              onCreate={() => setCreating(true)}
              onOpen={openCourse}
            />
          )}
          {tab === 'topics' && activeCourse && (
            <CourseTopics
              key={activeCourse.id}
              course={activeCourse}
              busy={busy}
              onCreate={createStudyTopic}
              onOpen={openStudy}
              onGeneral={navigate}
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
                        <span> / {progressConcepts.length || '—'}</span>
                      </strong>
                      <small>
                        {course.exam
                          ? 'Objectives demonstrated'
                          : 'Concepts mastered'}
                      </small>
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
              {!study &&
                course.sourcesChanged &&
                tab !== 'topics' &&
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
                            (feedback
                              ? course.attempts.at(-1)?.conceptName
                              : null) ||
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
                            {course.readiness
                              ? `Next: ${course.readiness.recommendation.title}. ${course.readiness.recommendation.reason}`
                              : nextLearningStep(
                                  course.attempts.at(-1),
                                  concepts.find(
                                    (c) =>
                                      c.id ===
                                      course.attempts.at(-1)?.conceptId,
                                  ),
                                )}
                          </p>
                          <ExamFeedback course={course} />
                          <button
                            className="primary"
                            disabled={!!busy}
                            onClick={continueLearning}
                          >
                            {busy ? (
                              <LoaderCircle className="spin" size={17} />
                            ) : (
                              <>
                                {course.readiness &&
                                ['materials', 'coverage'].includes(
                                  course.readiness.recommendation.action,
                                )
                                  ? 'Check exam materials'
                                  : 'Continue learning'}{' '}
                                <ArrowRight size={16} />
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
                      ) : study && !study.materials.length ? (
                        <div className="start-state">
                          <h2>Add materials to start practicing</h2>
                          <button
                            className="primary"
                            onClick={() =>
                              navigate(
                                study.studyKind === 'topic'
                                  ? 'materials'
                                  : 'topics',
                              )
                            }
                          >
                            {study.studyKind === 'topic'
                              ? 'Open materials'
                              : 'View topics'}
                          </button>
                        </div>
                      ) : course.readiness ? (
                        <ExamRecommendation
                          course={course}
                          busy={busy}
                          onNavigate={setTab}
                          onPractice={startExamPractice}
                        />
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
                  <ExamProgress
                    course={course}
                    busy={busy}
                    onNavigate={setTab}
                    onPractice={startExamPractice}
                  />
                  <OtherCourseTopics exam={course.exam}>
                    <div className="section-title">
                      <h2>
                        {course.exam ? 'Other course topics' : 'Your progress'}
                      </h2>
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
                      concepts
                        .filter((c) => !course.exam || !c.examObjective)
                        .map((c) => (
                          <article className="model-row" key={c.id}>
                            <div>
                              <h3>{c.name}</h3>
                              <p>{c.description}</p>
                              {c.attempts > 0 ? (
                                <>
                                  <div className="progress-track">
                                    <span
                                      style={{
                                        width: `${c.mastery * 100}%`,
                                      }}
                                    />
                                  </div>
                                  <small>
                                    {Math.round(c.mastery * 100)}% estimated
                                    mastery · {c.streak}/3 independent correct ·
                                    new application{' '}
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
                  </OtherCourseTopics>
                </section>
              )}
              {tab === 'materials' && (
                <section className="wide-panel">
                  <div className="section-title">
                    <h2>
                      {study ? `${study.name} materials` : 'Course materials'}
                    </h2>
                    <span>
                      {course.materials.length}
                      {readOnlyMaterials ? '' : ` / ${MAX_SOURCES}`} sources
                    </span>
                  </div>
                  {readOnlyMaterials ? (
                    <>
                      <p className="panel-intro">
                        {study.studyKind === 'review'
                          ? 'Review uses materials from every topic and General materials.'
                          : 'These materials come from the topics in this combination. Edit them in the original topics.'}
                      </p>
                      {course.materials.length ? (
                        <ul className="topic-source-list">
                          {course.materials.map((material) => (
                            <li key={material.id}>{material.name}</li>
                          ))}
                        </ul>
                      ) : (
                        <Empty text="Add materials to a topic to start studying." />
                      )}
                    </>
                  ) : (
                    <>
                      <p className="panel-intro">
                        Upload a file, paste your notes, or import a YouTube
                        transcript. The tutor uses these materials to ground
                        your practice.
                      </p>
                      <MaterialInputs
                        key={course.id}
                        busy={busy}
                        full={course.materials.length >= MAX_SOURCES}
                        onUpload={upload}
                        onAdd={addSource}
                        scopeLabel={study ? 'topic' : 'course'}
                      />
                      <CourseManager
                        key={course.id}
                        course={course}
                        busy={busy}
                        onAction={manageCourse}
                        mode="sources"
                      />
                      {!study && (
                        <ExamScope
                          key={course.id}
                          course={course}
                          busy={busy}
                          onAction={examAction}
                        />
                      )}
                    </>
                  )}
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
                        : study
                          ? 'Study concepts update when you next practice after changing the materials.'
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
              {status?.ephemeral
                ? 'Presentation demo · Resets when closed · No AI requests'
                : status?.mode === 'demo'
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
