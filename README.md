# Studyloop

A local adaptive study prototype built with React/Vite, Express, and SQLite. Start without a key using the labeled algebra demo, then connect OpenRouter to extract course concepts, interpret student working, and generate targeted practice from uploaded notes.

## Ready for study and demonstration

- [Finals-week guide](docs/finals-week.md): start/resume, study flow, backups and recovery.
- [Five-minute demo](docs/presentation-demo.md): isolated no-credit rehearsal and honest live-LLM demonstration.
- [Architecture](docs/architecture.md): the bounded agent loop, learner model and safeguards.
- `npm run check`: formatting, unit/API tests, production build and isolated browser rehearsal.
- `npm run backup`: verified snapshots of saved course data and the spending ledger.
- `npm run demo`: temporary algebra demonstration on port 3002; your real courses and key are not loaded.

## Run it

Use **Node 24 LTS** (minimum 22.13) and npm. Run these commands in this project folder:

```sh
npm ci
npm run dev
```

Open the **Local** URL Vite prints in your terminal, usually `http://127.0.0.1:5173`. If that port is occupied, Vite chooses another. The API runs on `http://127.0.0.1:3001`. Keep the terminal running; press Ctrl+C to stop both processes.

On Node 22/23, a SQLite experimental-feature warning is expected; it does not prevent the app from running.

No key is needed for the offline demo. The starter algebra course includes sample notes and three concepts. Select **Start practicing**, give an answer and optional working, then inspect the feedback, knowledge map, and agent activity.

### Connect your professor’s OpenRouter key

1. For a fresh installation, copy `.env.example` to `.env` in the project root. If `.env` already exists, keep it and edit it instead:

   ```sh
   cp -n .env.example .env
   ```

2. Edit `.env` locally:

   ```dotenv
   OPENROUTER_API_KEY=your-key-here
   OPENROUTER_MODEL=openai/gpt-4.1-nano
   API_BUDGET_USD=0.50
   PORT=3001
   ```

   The configured low-cost model is `openai/gpt-4.1-nano`. It supports JSON responses and was tested through the full learning loop. Use a model your professor’s key permits. Your professor may have restricted available models or spending. See [OpenRouter’s model catalog](https://openrouter.ai/models) and [chat-completion API documentation](https://openrouter.ai/docs/api/api-reference/chat/send-chat-completion-request).

3. Stop and restart `npm run dev` after editing `.env`. Environment-file edits do not reliably trigger the Node watcher.
4. Create a fresh course, upload a short set of notes, and start practice. The first practice request extracts concepts; the agent then chooses a concept and an action, retrieves excerpts, and generates a question.

Keep the key in `.env`; never paste it into React code or a `VITE_` variable. The browser talks only to Express. `.env` is excluded from Git. No real key is included in this project.

“OpenRouter mode” means that a server key is configured, not that access or billing has been verified. Errors such as invalid credentials, exhausted credits, or inaccessible models appear in the interface. Provider failures are not silently converted into offline responses. Pending questions retain the mode they were generated in, even if you later change server configuration.

## What is implemented

- Create and select courses.
- Confirm an editable exam-objective checklist from pasted objectives or a saved guide, or add objectives manually.
- Separate confirmed material coverage from objective-specific practice evidence and follow a single recommended next step.
- Upload TXT, Markdown, text-based PDF, and PowerPoint (.pptx) files. PowerPoint imports use text from the slides.
- Paste titled plain-text notes directly into a course.
- Import available YouTube captions as a study source, with a link back to the video.
- Map concepts from documents in live mode.
- Generate short-answer questions and optional hints.
- Submit answers with written working; evaluate both in live mode.
- Persist concept mastery estimates, answer evidence, and misconceptions.
- Let the LLM choose the next concept and teaching action from eligible options.
- Retrieve relevant course passages using a small lexical ranking tool.
- Show decision summaries, source excerpts, answer history, and the student model.
- Restore progress across server restarts and recover from lost answer responses.

## How the agent works

```text
Course materials → concept extraction → student knowledge model
                                           ↓
                          Choose concept and teaching action
                                           ↓
                             Retrieve relevant passages
                                           ↓
                                Generate one exercise
                                           ↓
                          Evaluate answer and written working
                                           ↓
                        Save evidence and update knowledge model
                                           └── repeat until threshold
```

This is a **bounded agent**, implemented in `server/agent.js`. The LLM chooses `diagnose`, `remediate`, or `verify` and a valid, unmastered concept ID; the server executes retrieval and generation. Planning receives recent answers, written working, and misconception evidence. Zod validates provider output. The server applies mastery updates rather than trusting an LLM-supplied score.

The activity panel displays short **decision summaries and observations**, not private chain of thought. These summaries make the behavior inspectable; they do not prove that the model’s judgments are correct.

### Mastery rule

An unseen topic starts at 0%. Three consecutive independent correct answers, including a successful transfer check, are required for initial mastery. Guided or hinted correct answers do not advance that streak. Incorrect answers reset it and trigger guided repair. Successful repair leads to a new transfer context. Existing high scores retain their history but need transfer evidence before the stronger mastery label applies.

This is a transparent prototype evidence heuristic, not a calibrated probability or proof of long-term learning. Live diagnosis remains a model assessment; offline mode grades numeric answers with deterministic rules and does not interpret working.

### Offline demo versus live AI

| Behavior       | Offline demo                                      | OpenRouter mode                      |
| -------------- | ------------------------------------------------- | ------------------------------------ |
| Concepts       | Fixed three-concept algebra syllabus              | Extracted from uploaded text         |
| Next action    | Deterministic policy                              | LLM selects from eligible concepts   |
| Questions      | Generated algebra equation templates              | Generated from course excerpts       |
| Evaluation     | Numeric final-answer check                        | Answer and working evaluated by LLM  |
| Misconceptions | Tentative rule-based labels                       | Evidence-based model judgments       |
| Sources        | Saved and retrieved; not used to author questions | Retrieved passages ground generation |

Offline mode **does not interpret written working**, and its feedback says so. It is a reliable way to demonstrate app mechanics without spending credits, not evidence that the qualitative AI tutor works. Live-mode answers and solutions currently rely on the model and can be wrong; independent symbolic checking is a useful next improvement.

## Source layout

```text
src/main.jsx          React workspace and interaction state
src/styles.css        Responsive visual design
src/study-api.js      Saved-answer response recovery
src/MaterialInputs.jsx File, pasted-note, and YouTube material forms
server/index.js       Startup, configuration, local server
server/app.js         API, uploads, study orchestration
server/agent.js       OpenRouter prompts, schemas, retrieval
server/learning.js    Mastery policy and offline algebra engine
server/materials.js   Shared validation and source limits
server/youtube.js     Bounded YouTube caption import
server/db.js          SQLite persistence with optimistic revisions
tests/                Unit, API, provider-contract and browser tests
docs/                 Implementation plan and presentation script
```

The SQLite file is `data/studyloop.sqlite`, created automatically. Each course’s small state graph is stored as JSON in a SQLite row with a revision number, allowing atomic saves. A per-course request lock prevents overlapping local mutations, while revision checks guard against stale writes. This is intentionally simpler than a normalized multi-user schema.

## Verification

```sh
npm test                 # learning, API, provider-contract, recovery tests
npm run build            # production frontend
npx playwright install chromium  # once, for browser checks
npm run test:e2e          # isolated in-memory database and headless browser
```

Browser checks exercise wrong and correct answers, lost-response recovery, source upload, course switching, knowledge evidence, history, mobile width, and dialog dismissal. Provider-contract tests use controlled fake responses. On October 22, a full live loop using `openai/gpt-4.1-nano` passed: source extraction, question planning/generation, qualitative evaluation, and targeted follow-up. OpenRouter reported $0.0005155 for those six requests. This is one small synthetic test, not a guarantee of every session’s cost or tutoring quality.

For a local production run:

```sh
npm run build
npm start
```

Then open `http://127.0.0.1:3001`. In development, changing `PORT` also requires updating the proxy target in `vite.config.js`.

## Current limits and next steps

- Single local student; no authentication or public hosting. The app binds to localhost. Do not expose this server publicly without adding user isolation, authentication, and request controls.
- Up to 10 sources per course; uploaded files up to 10 MB each; 1,000,000 characters per source and 5,000,000 total characters per course. Scanned PDFs require OCR elsewhere. DOCX and images are not supported yet.
- The concept graph is created on first practice. Later documents inform retrieval but do not remap existing concepts. Use Manage course → Rebuild topic map to update concept discovery while retaining matching topic evidence.
- Live mode sends course text, submitted answers, and recent working to the selected model through OpenRouter. Use sample materials and omit personal information during the class demo.
- The first live session maps material in bounded sections, combines topic outlines, then plans and generates a question; subsequent exercises use planning and generation, with a separate call per evaluation. Costs depend on the chosen model. Requests time out after 60 seconds per call; a full next-question request can make multiple calls.
- Short-answer text only. No rich mathematical input, spaced repetition, or guaranteed difficulty calibration yet. Course management and JSON record export are available.
- Once all topics meet the threshold, an explicit review action is available. Scheduled spaced review is not implemented.

For the next iteration, evaluate qualitative adaptation with several intentionally wrong worked examples before adding more features.

## Keeping API spending low

The runtime uses `OPENROUTER_MODEL` from your server's `.env`; the example file supplies a sample model. Your key, model, cumulative allowance and saved usage ledger are not rewritten by UI changes. Actual model charges come from reported OpenRouter usage; price ceilings are limits, not advertised rates.

- `API_BUDGET_USD=0.50` in the example sets a persistent local app allowance across courses and restarts. It is not your professor's key balance. Zero prevents positive-cost reservations.
- Every attempt reserves a conservative estimate using all encoded messages, a framing allowance, and the output-token limit. Reported `usage.cost` replaces it when available. Network timeouts, unreadable responses and missing cost reports retain their reservations. Explicit non-success HTTP rejections release the reservation.
- `OPENROUTER_MAX_TOKENS` defaults to **2400**. Provider ceilings default to **$0.20/M input** and **$1.25/M output**, with **zero per-request fees**. `OPENROUTER_INPUT_PRICE` and `OPENROUTER_OUTPUT_PRICE` configure these ceilings; zero permits only zero-priced tokens. Requests require parameter support and stay on the selected model. See [OpenRouter provider price limits](https://openrouter.ai/docs/guides/routing/provider-selection#max-price).
- Every individual request is capped at **64 KB** of encoded messages and a **$0.02** estimated cost by default (`OPENROUTER_REQUEST_LIMIT`). Long materials are mapped in sections with checkpoints; question generation retrieves relevant excerpts.
- Network errors, rate limits and provider failures are **not automatically retried**. One bounded repair attempt is allowed for malformed/incomplete structured output, with its own reservation, size/price checks and usage accounting. Both attempts can incur charges.
- Rate limits include the provider's retry delay when available; authorization, insufficient credit, unavailable model, timeout and malformed-response errors provide specific recovery instructions without exposing upstream response bodies. See [OpenRouter errors](https://openrouter.ai/docs/api_reference/errors-and-debugging).
- The footer's **App budget** includes conservative reservations. It does not reconstruct usage before this ledger or include calls made elsewhere with the same key. An account-side key spending limit remains the account-wide control.

Budget changes do not alter or erase student progress. Offline mode sends no API requests.

## Adding pasted notes or YouTube videos

In **Course materials**, choose **Upload file**, **Paste text**, or **YouTube video**.

- **Paste text:** give the notes a title and paste at least 20 readable characters, then choose **Save notes**. Saved text participates in concept extraction and retrieval just like an uploaded document.
- **YouTube video:** paste a single-video link and optionally supply a title, then choose **Import transcript**. Standard watch links, youtu.be links, Shorts, embeds, and live-video links are accepted. Only a successfully retrieved transcript becomes course content. The video link, video ID, and caption language are retained with the source. An unnamed import uses its video ID as the title; it does not fetch the video title separately.

Caption import does not call an LLM, spend OpenRouter credits, or require another API key. Later study requests use the existing AI budget normally. English captions are preferred when available; otherwise the first available caption track is imported and its language is displayed. Automatic captions may contain errors.

Import uses the [youtube-transcript library](https://github.com/Kakulukian/youtube-transcript) and unofficial caption endpoints, so some videos or networks may block access. Imports time out after 20 seconds. If the video is unavailable, captions are absent, access is blocked, or the transcript exceeds the source limits, the app keeps your input and offers **paste the transcript instead**. It does not download or transcribe video/audio, bypass sign-in requirements, or silently save a URL as study text. A video already imported into the same course is rejected before another fetch.

All source types share the same limits and preserve existing student progress. As before, adding material after concept mapping informs retrieval but does not rebuild the concept list automatically. Long transcripts are mapped section by section, so they do not need to fit into a single AI request.

Verification on October 24: 35 unit/API tests and the isolated browser flow passed, covering pasted notes, YouTube import, duplicate prevention, timeout, caption-language fallback, source limits, mobile layout, and retained input after errors. A real English transcript import was also verified independently; no paid AI calls were made for this feature.

## Lecture-length videos and documents

The complete source is stored, up to **1,000,000 characters per source** and **5,000,000 per course**, across at most ten sources. These are character limits, not fixed video-duration limits. Caption responses are bounded to 32 MB during import. Pasted notes and uploaded documents share the same storage limits; file uploads allow up to 10 MB.

On the first practice session, the tutor reads overlapping sections of at most 20,000 UTF-8 bytes, combines their topic outlines in bounded requests, and builds the existing overview of up to eight concepts. Every section is processed, including the end of the lecture. The overview is a summary, not an exhaustive list of every fact or proof of mastery of the entire video. Full original text remains available to retrieval; each subsequent exercise uses at most three relevant excerpts rather than resending the entire transcript.

Initial mapping uses more calls for a long source and may take a while. The page displays section-reading and topic-organization progress. Valid section and merge outputs are cached by content and model and saved to SQLite as they complete. If a provider request, budget check, or restart interrupts mapping, press **Start practicing** again to resume using the saved work. An in-flight request whose result never reached the app can still have upstream charges; only confirmed, saved results are reusable. Mapping does not run automatically in the background or automatically retry failures.

The existing $0.50 local allowance, provider price ceilings, 1,200-token response cap and per-request estimate guard remain in force. Mapping pauses if the allowance is exhausted, retaining completed checkpoints; raising the allowance requires a deliberate configuration change. No extra budget is granted just because a source is long. Existing courses with an established concept list retain their student model; adding sources informs retrieval without automatically remapping those concepts.

Verified with long synthetic transcript fixtures, Unicode section coverage, a topic found near the end of a lecture, a simulated provider failure followed by cached resume, repeated topic names with different subtopics, enlarged storage limits, and isolated browser checks for long-source forms and mapping progress. These checks made no paid API requests and did not manage the running development server.

## November finalization: guided tutoring and course management

The tutor now prioritizes a corrective intervention after an error: a worked example, guided step or error-analysis task. A successful repair is followed by a new transfer task. Live evaluation classifies the error tentatively or as supported by the submitted working; these remain model assessments. The tutoring trail connects observed evidence, selected teaching action and transfer outcome.

Initial mastery now requires three consecutive **independent** correct answers including a successful transfer check. Guided answers and answers with a server-recorded hint do not advance the independent streak. Earlier course scores/history remain saved, but a high legacy score needs transfer evidence before the stronger mastery label applies. Mastered topics can be explicitly reviewed. This does not implement spaced repetition or establish long-term retention.

**Course settings** provides rename, reset, deletion and learning-record export. **Materials** provides source addition/removal and explicit topic updates. Reset and deletion require typing the exact course name. Removing or adding a source discards unanswered tasks and marks an existing topic map stale. Rebuild preserves matched topic IDs and evidence, archives removed topics and requests fresh transfer checks. Provider failure preserves the previous map and completed indexing checkpoints. Source removal affects future retrieval; historical saved excerpts remain. Deleting all courses remains an empty workspace after restart.

The JSON export omits credentials, raw source bodies and pending reference answers. It includes completed answer evidence and decisions. Offline mode demonstrates the tutoring sequence through numeric algebra rules and does not interpret written reasoning. See docs/presentation-demo.md for the rehearsal and live evaluation cases. No new runtime dependencies were introduced. See the spending section for bounded structured-response repair behavior.

## Dashboard and learning interface

The interface uses the supplied Academic dashboard reference as a visual direction: a full-window layout, teal controls, grouped navigation, course metrics, a continue-learning table and a progress sidebar. All numbers come from saved courses and attempts. There are no simulated hours, certificates, ratings or notifications. Practice stays within the shared workspace and puts the question and multiline answer first. A compact segmented strip tracks independent progress per topic, outlines the current topic, shows the mastered-topic count, and expands into topic statuses. Explanations and optional reasoning expand on demand; the detailed worked solution follows the main Continue action. “Why this practice?” exposes the tutor decision trail on demand; History keeps past answers and adaptation evidence. Materials owns adding/removing sources and updating topics, with a direct path into practice. Course settings owns rename, export and confirmed destructive actions. Light/dark and mobile layouts are covered by the browser walkthrough. See [the usability review](docs/usability-review.md).

Practice acknowledges learning milestones alongside mastery, with essential
correction and next-step guidance visible before Continue. Unsubmitted answers
and reasoning are saved on the current device per course/question and restored
after refresh or switching courses. Successful submissions clear their drafts.
If browser storage is unavailable, drafts remain in memory for the open tab and
the interface reports that limitation.
