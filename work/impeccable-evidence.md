# Assessment B: detector and browser evidence

Target: `/Users/owengaspard/Documents/Codex/2026-10-22/hel/outputs/studyloop/src/main.jsx` (Practice interface), with supporting `src/StudyProgress.jsx` and `src/TutorEvidence.jsx`. Live URL: `http://127.0.0.1:3001/`.

## Deterministic scan

Executed exactly once from project root:

```text
/Users/owengaspard/.codex/plugins/cache/openai-curated-remote/impeccable/4.3.1/skills/impeccable/scripts/impeccable detect --json src/main.jsx src/StudyProgress.jsx src/TutorEvidence.jsx
```

Exit code: **0**. Full stdout: `[]`.

- Total findings: **0**.
- Rule names: none.
- File locations: none.
- False positives: none to adjudicate; empty results do not establish overall design or accessibility correctness. Scan scope was these three markup files, not CSS.

## Independent browser evidence

Fresh background IAB tab (local tab ID 1) created for B, separate from A. Navigated via visible Practice button. Current data: CSC 4101, question 4, worked-example repair on encapsulation, course progress 0/4 topics mastered. No answers entered, hint requested, answers submitted, courses modified, or provider/model APIs called.

Screenshots captured and visually inspected via native CUA screenshot output:

1. Desktop dark, 1280x720.
2. Mobile dark, 390x844.
3. Mobile light, 390x844.
4. Desktop light, 1280x720.

Screenshots were emitted by CUA in the assessment tool log; no standalone image files were created. Browser visibility read back **false**. A confirmed desktop review complete before B applied the temporary mobile viewport; B reset viewport after review and verified 1280x720. Original dark theme restored and verified `data-theme='dark'` after testing light.

### Manual DOM and screenshot observations

- Desktop: persistent 247px sidebar, 95px header, segmented course progress, question card with topic and exercise type, explanation disclosure, explicitly labeled answer field, optional reasoning disclosure, hint and uncertainty alternatives, disabled Check my answer action for blank input. DOM confirms answer label and disabled submit. Practice state clearly active in screenshot; native details expose expanded/collapsed state in AX tree.
- Mobile 390x844: no horizontal page overflow (document scrollWidth=clientWidth=390). Navigation occupies two rows of three items, with brand above; course heading and selector bring the top shell to y=300. Progress takes y=317 onward; question card starts around y=374. Current lengthy prompt occupies y=454–719. Answer textarea begins y=834, almost entirely below first viewport; submit begins around y=964. This is concrete evidence for delayed entry into answering on smaller screens, especially for long generated prompts.
- Desktop also had no horizontal page overflow (1280/1280).
- Answer textarea is 316x76 on mobile. Main submit is 316x42.5; hint and uncertainty buttons are 40px tall. Theme control is 32x38 on mobile, with accessible name. These are measurements, not detector findings; several targets are below the common 44px touch sizing guideline.
- Both light and dark screens retain visual separation between shell, card, textarea, active navigation and primary action. Light screenshot makes low-emphasis secondary text especially subdued; no numeric contrast ratio was computed, so do not claim a verified WCAG failure.
- One H2 is the entire current long question; no H1 was present in the inspected DOM. Hidden details contain H3s. This is manual structural evidence, not a detector violation.
- Native details are used for course progress, explanation, reasoning, materials grounding and tutor rationale. Their contents were not opened in B; task outcomes and error recovery states remain untested to avoid submitting answers/credit use.

## Browser overlay fallback

The CUA Playwright API documentation explicitly defines `evaluate` and locator `evaluate` as **read-only page scopes**. Mutable title/script preflight is unavailable; no mutation was attempted through evaluate. Therefore no script tag was injected, no `detect.js` ran in-page, no `[Human]` overlay was presented, and no browser detector console findings exist. A hidden read-only screenshot + DOM inspection is the fallback signal; it is not a user-visible overlay. `visibility.set(true)` was not called.

## Cleanup and limitations

- No Impeccable live-server started; no server process to stop. Existing application dev server left untouched.
- Temporary viewport override reset; original dark appearance restored.
- No product source edits. The only file created by B is this durable evidence note.
- No temporary body files or screenshot files created; none await cleanup. IAB tab was temporary and not marked deliverable or handoff.
- Assessment independence maintained: findings withheld from parent until A completes and parent explicitly releases B.

## Mobile entry clarification

The y834 answer / y964 submit measurements above were captured by resizing an **already-open desktop Practice view** to mobile, not by entering Practice afresh at mobile width. They establish resize/rotation behavior only. Source-informed parent review identified an entry-time scrollIntoView effect, so the original inference about normal mobile entry is withdrawn until confirmed. A single bounded follow-up browser confirmation was attempted, but the existing browser handle returned `Browser is not available: 2`; a fresh IAB tab attempt also returned `Browser is not available: iab`. No Home → Practice transition or scrollY measurement could be completed in the follow-up. Do not report y834/y964 as normal entry coordinates. Detector was not rerun.
