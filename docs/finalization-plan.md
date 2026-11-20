# Studyloop Tutoring Finalization Implementation Plan

> Implement inline using executing-plans and tests first; keep a progress record in work/finalization-progress.md.

**Goal:** Finish the selected tutor experience, course management, and presentation evidence.
**Architecture:** Additive tutor state on concepts/tasks/attempts; bounded agent chooses within allowed actions. Existing persistence, source indexing and spending guards remain.
**Spec:** docs/finalization-design.md.
**Constraints:** no running-app management, no real paid calls, no student-data mutation outside tests; no public hosting or new dependencies.

## Review focus

Legacy saved records; assistance falsely advancing mastery; source edits leaving stale exercises; provider failure during rebuild; deletion/reset safety; export leaking pending answers.

- [x] 1. Tutor policy: tests for error→repair→transfer, guided/hinted evidence, old scores needing transfer, and review. Implement focused server/tutoring.js and update learning.js.
- [x] 2. Agent contracts: extend plans and evaluation classification, generate teaching content, enforce task roles and valid candidates. Keep demo rule-based and useful. Tests use fake responses.
- [x] 3. Course APIs: rename/delete, remove source, rebuild preserving matched concepts/history, confirmed reset, safe report export, persisted hint requests. Test isolation, stale questions and failures.
- [x] 4. UI: course management view; teaching panel, hint request, evidence trail, stronger mastery wording and review. Keep design responsive, accessible and clear about tentative diagnoses.
- [x] 5. Verify and deliver: isolated browser rehearsal of incorrect answer→guided repair→transfer, management and export; full suite/build; fresh read-only review. Update setup, demo guide and source bundle.

## Verification

Run npm test after each server task. Watch new behavior fail before implementation. Run npm run test:e2e after UI changes. No real OpenRouter or YouTube calls are needed. Git bookkeeping is unavailable because an unrelated ancestor .git file is invalid; do not alter it.
