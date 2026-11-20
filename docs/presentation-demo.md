# Presentation demo: November 23

## The claim to demonstrate

The agent can use the nature of a student’s error to choose the next learning task, while retaining inspectable evidence of that decision.

## Preparation

Configure the professor-approved OpenRouter model and verify it before presentation day. Create a fresh course named “Algebra: linear equations” and upload the included sample-algebra.md. Use fake student work. Keep the offline demo available as a clearly identified fallback; do not present deterministic labels as AI analysis.

## Suggested live sequence (five minutes)

1. Show the course materials and explain that these ground the tutor’s questions.
2. Start practice. Open the retrieved source passage and agent activity. Point out the selected concept and teaching action.
3. Submit an intentionally wrong answer with a specific faulty step. For an equation like 2x + 4 = 10, a useful example is “Subtract 4 from the left only: 2x = 10, so x = 5.” Adapt the numbers to the actual generated question.
4. Show the feedback and recorded misconception. Emphasize that diagnosis is tentative and inspectable, not an objective fact simply because an LLM wrote it.
5. Continue. Explain the agent’s chosen next action using the displayed summary and the actual preceding error. The agent may diagnose an unassessed concept before returning to remediation; do not promise a particular sequence.
6. Submit a correct answer with correct working. Show the updated concept evidence and streak.
7. Open the knowledge model and history, then reload to demonstrate persistence.
8. Explain the three-consecutive-correct threshold and its limitations. A longer recording can show an entire session reaching the threshold.

## What to say about the architecture

“React handles the workspace. Express stores each course’s knowledge model in SQLite and calls an LLM through OpenRouter. The model selects a concept and teaching action using recent errors. The server retrieves relevant text, generates an exercise, evaluates the response, and updates evidence. These decisions repeat in a bounded loop.”

## Evidence worth collecting before the presentation

Prepare three worked-error examples: applying an operation to only one side, distributing to only the first term, and mishandling a negative sign. Record whether the live model identifies each error and whether the chosen exercise addresses it. Compare with a fixed question order. Report failures as well as successes; this distinguishes a working prototype from a claim of proven learning efficacy.

## Final tutoring-agent rehearsal

The November finishing pass adds an explicit Diagnose → Repair → Transfer sequence. In the offline algebra course, reset practice through Course settings (type the course name). Start practice and answer the first balancing equation incorrectly. Continue: the next task is a guided correction with a different worked example. Answer the corrective step with `6`. Continue: a club-fee word problem checks transfer; after the first error and guided answer, its expected answer is `5`. Show the tutoring trail and history. Guided work does not advance the independent streak. Hint use is recorded before evaluation and also does not count as independent evidence.

The offline sequence proves the controller and UI behavior; its numeric grading does not analyze written reasoning. For the live demonstration, create a short course, use the intentionally wrong one-sided-operation working from the earlier script, and inspect whether the live model identifies the error and chooses a relevant teaching intervention. Do not promise identical generated numbers or tasks.

### Responding to the flashcard feedback

Explain the mechanism rather than claiming other platforms cannot do it: a fixed question generator presents another question after grading. Studyloop stores qualitative error evidence, chooses a corrective teaching action, guides a repair, and requires independent transfer evidence. Show the actual saved observations, decision, teaching content and outcome. The LLM chooses the intervention within server-enforced learning constraints. This is an agentic tutoring prototype, not a claim of proven educational superiority.

### Final demo controls

Course settings supports renaming, exporting, confirmed practice reset and confirmed course deletion. Materials supports adding/removing sources and Update topics. Open “Why this practice?” during practice or “How the tutor adapted” in History to show the tutoring trail. Rebuild preserves progress for matching names and requests new transfer evidence; removed topics remain in historical evidence. Export record downloads the learning record as JSON without full source bodies, pending reference answers, credentials or budget files. Resetting practice never resets spending.

### Presentation evidence and limits

Prepare conceptual, procedural and arithmetic-slip worked-error cases. Record the submitted work, model diagnosis, selected intervention, repair outcome and independent transfer outcome. Compare a fixed-question baseline with the tutoring sequence using the same initial errors. A few successful examples demonstrate behavior, not causal improvement in learning. Diagnosis can be wrong; the three-independent-answer-plus-transfer rule is still a prototype heuristic, and no delayed retention study has been performed.
