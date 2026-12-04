# Finalization progress — docs/finalization-plan.md
Baseline: 41 tests pass on November 20. User selected tutoring-agent approach and requested course management, learning flow, clarity and presentation readiness. Preserve previous operating preferences. Execute the authorized finishing scope inline.
Pre-flight: tutor policy feeds agent task restrictions, API evaluation and UI mastery display; shared action names and task.kind must stay consistent. Existing API helper is POST-oriented, so management mutations use explicit POST action routes. No runtime dependencies required.
Tasks 1–3 implemented: tutor policy and agent constraints, management APIs, server-recorded hints, safe exports. 55 unit/API tests pass. CourseManager delegated as separate file ownership; main tutoring UI integration includes existing TutorEvidence component. Duplicate integration remnants found by build and removed. Browser dependency reinstalled for isolated tests; user's app processes untouched. No real paid calls.

Completed: 55 unit/API tests; production build; isolated browser rehearsal covering error→repair→transfer, lost response recovery, management, reset and export. Read-only review found no server defects. User additionally requested Academic-style dashboard and focused lesson reference: implemented with real data and responsive teal visual system. No real paid provider calls or running-app management.

Latest verification: UI build and browser pass. Concurrent provider-client changes detected in server/agent.js; current suite 50/55, five older provider error/pricing contract tests fail. Preserve those edits rather than overwrite them as part of UI work. Full finalization remains pending provider-contract reconciliation.


## November 24 release acceptance
- All remaining question/help/provider/accessibility fixes are integrated.
- Resume now retains course/tab, saved feedback and pending drafts; failed course navigation preserves context.
- Browser storage denial no longer crashes theme/bootstrap code.
- Added verified SQLite snapshots, isolated no-credit presentation demo, loopback-only runtime and startup guidance.
- Added finals-week, presentation and architecture guides, favicon, portable test artifacts and a one-command release check.
- npm run check passed: formatting, 75 unit/API tests, production build and browser regression.
- Native browser rehearsal verified wrong answer -> guided repair -> independent application, then mobile refresh recovery.
- Real course/spending backup verified; no keys, student databases or backups included in source archive.
- Real API service not started/stopped, no paid verification calls. Isolated presentation rehearsal server stopped.

## December 1 — exam readiness

Completed approved objective entry/confirmation, source previews, coverage/evidence checklist, isolated objective practice, recommendations, after-answer evidence, source-change rechecking, checkpointed long-guide extraction, and manual entry without AI calls. Full check passed (87 unit/API tests plus both browser flows); see work/exam-readiness-check.log. Independent review fixes are recorded in the implementation plan. No real API calls or intentional regular-app restarts.
