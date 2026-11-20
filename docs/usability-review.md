# Usability review — November 20, 2026

Goal: retain the Academic visual direction while making the student path obvious:
Home → choose a course → add materials → practice → feedback → next practice.

Reviewed the running app in a browser: dashboard, saved guided question, progress,
materials, history, settings, dark mode, and narrow layouts. Used an isolated
in-memory browser test for submissions and destructive operations; no API key.

Changes:
- Shortened navigation to Home, Practice, Progress, Materials, History, Course settings.
- Removed repeated page slogans, unrelated stats, hardcoded profile identity,
  duplicated export links, and decorative algebra from non-algebra courses.
- Removed dashboard topic cards because their click did not target the displayed
  topic, and generic View details links that opened the first course despite global totals.
- Materials owns adding/removing sources and updating topics; settings owns rename,
  export, reset and deletion. Keep destructive confirmation dialogs.
- Practice uses a readable multiline answer field, smaller left-aligned long prompts,
  and safe inline emphasis/code formatting. No HTML injection.
- I’m not sure submits directly for guidance rather than silently filling an answer
  that needs another click. Existing written reasoning is preserved.
- The tutor decision trail is collapsed by default; full evidence and activity remain
  available for the demo. Removed overlapping explanations and repeated stage strips.
- Progress sidebar is informational; it no longer offers topic buttons that only
  changed a hidden spotlight. Sidebar is omitted on narrow practice layouts.
- Fixed incomplete dark dashboard surfaces and improved secondary text sizes/contrast.

Preserved: course data, scoring/mastery rules, source limits, budget protections,
OpenRouter configuration and the diagnostic → guided correction → transfer loop.

Verification: production build passed. The browser regression covers diagnostic,
guided repair, transfer, saved-response recovery, multiline answers, direct
uncertainty submission with preserved working, source management, course rename,
export, reset, mobile overflow, keyboard dismissal and dark metric contrast.
The full unit suite is 50/55: the same five existing provider-contract mismatches
remain in agent.test.js (response/error wording and provider limit expectations).

## Practice layout follow-up

Practice now stays inside the shared sidebar and course header instead of
switching into a full-window lesson shell. One column holds the question and
answer. Removed the stage strip, repeated course heading, task-role block and
progress sidebar. Metadata is one compact row. Teaching and optional reasoning
expand only when needed. Feedback puts Continue learning before the detailed
solution/diagnosis. Each new step resets scrolling to the interaction (while
retaining the desktop header) and focuses the answer without scrolling again.

An additional browser regression uses a long guided prompt and a very long
teaching explanation at 1280 × 720, asserting that the submit button and course
header are visible before scrolling, and verifying the explanation can expand.
The full browser study loop and production build pass. No provider requests were
used to verify this change.

## Visible course progress

Added a compact Quizlet-inspired segmented strip immediately above the practice
card. One segment represents one course topic; the current topic is outlined.
Partial fills reflect consecutive independent correct answers, and full segments
require the existing mastery rule. The count shows mastered topics out of the
course total rather than implying a fixed-length adaptive quiz. Expand the strip
to inspect topic names and learning status. This does not add flashcard/game
modes or change tutoring, question generation, evaluation or mastery rules.

Verified in the running app on desktop/mobile. The isolated browser regression
checks segment count, active topic, mastery accessibility values, expanded topic
statuses, partial progress after an independent answer, and the existing 720px
long-question viewport check. Build and browser regression passed; no live AI
requests were needed.

## Top-three critique fixes — implemented

Scope selected by the user: learning milestones plus mastery; top three issues.

- Feedback shows a specific recorded misconception when available (otherwise the
  model feedback), plus the next learning step, above Continue. Full feedback,
  worked solution and diagnosis remain expandable. Next-step wording is scoped
  to the topic because the agent may prioritize another topic's repair first.
- Progress acknowledges correction, assisted practice, independent answers and
  new-application success separately from initial mastery. Expanded topic details
  and accessible progress text expose consecutive independent evidence and
  application status. Scores and mastery rules are unchanged.
- Answer and reasoning drafts save locally per course and pending question.
  Refresh/course switches restore them; failed requests preserve them. Successful
  saved answers, stale-question invalidation, reset and deletion clear obsolete
  drafts. Storage failures keep in-memory drafts for the open tab, and the UI
  reports when local persistence is unavailable. No draft is sent to a model
  until the student submits it.

Validation: production build, nine focused unit tests, complete isolated browser
regression, desktop dark/mobile observation and light-mode feedback screenshot.
The browser test now explicitly covers draft navigation/refresh, failed submission,
successful cleanup, visible corrective/next-step feedback, repair milestone with
zero mastered topics, and independent progress. Impeccable detector: no findings.
No paid requests were used for validation; running app/server left untouched.
The two deferred critique items (assistance wording and shorter generated prompts)
were not implemented as part of this scope.
