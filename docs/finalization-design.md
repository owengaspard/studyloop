# Studyloop finalization — November 20

## Intent and chosen approach
The user selected a tutoring agent: diagnose worked mistakes, teach or guide a correction, then test transfer to a new problem. This directly addresses feedback that the project must extend beyond flashcards and completion/mastery tracking. A study-planning/scheduling agent was the alternative considered; it is not this finishing scope.

## Learning experience
Keep the existing look. Each task has an explicit role: independent diagnostic/practice, guided repair (worked example, next-step scaffold, or error analysis), or transfer check. After an error, prioritize repairing that concept before moving to unrelated unseen topics. A successful guided repair leads to a new independent transfer problem. The LLM chooses the teaching format within server-enforced allowed actions and supplies a concise evidence-based explanation. Offline algebra demonstrates this sequence with honest rule-based labels; it does not claim to interpret written reasoning.

Evaluation includes a tentative/supported error classification. Save the intervention, evidence, hint use, and before/after mastery for every attempt. Guided or hinted answers do not count as independent mastery evidence. Initial mastery requires three consecutive independent correct answers including a successful transfer check. Preserve existing course IDs, history and scores; previously high scores need a transfer check before the stronger label applies. Allow a review of a mastered topic. This is still a prototype estimate, not validated educational mastery.

## Course management
Rename/delete courses; remove sources; reset practice while retaining sources; explicitly rebuild the concept map after source changes. Rebuild preserves matching named concepts and answer history, archives removed concepts, and requests fresh transfer evidence. Source changes discard unanswered exercises and show that the map is stale. Deleting/resetting require an in-app confirmation; no existing student data is changed by development work. Removing a source affects future retrieval, while past answer evidence retains its saved excerpts. Export a presentation-ready JSON learning record without credentials or raw source bodies.

## Demo clarity and delivery
Show Diagnose → Repair → Transfer, the actual observed error, chosen teaching action and its outcome. Keep sources, full history and the knowledge model inspectable. Update the presentation guide with a repeatable offline rehearsal and live evaluation cases; clearly distinguish demonstrated behavior from claims of learning efficacy. Local single-student app only; no accounts/public deployment in this scope.

## Constraints
Do not start/stop the user's app, alter .env or budget, spend paid API credits during verification, wipe data, or redesign the visual identity. Preserve long-material checkpoints and the $0.50 local guard. New fields must tolerate old saved records. Use isolated databases and fake providers for tests. Export/history must not reveal pending reference answers.

## Implementation choices
Use existing React/Vite, Express and SQLite JSON state. Keep schema extensions additive. No new runtime dependencies. Use deterministic pedagogical state transitions around bounded LLM decisions; error classification is part of the existing evaluation call, not an extra paid call. The UI requests hints from the server so assistance is recorded before grading.
