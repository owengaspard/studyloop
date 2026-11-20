# Studyloop Implementation Plan

> **For agentic workers:** Use executing-plans to implement inline, with tests for the learning loop and API.

**Goal:** Build a local, single-student study app demonstrating qualitative adaptation.
**Architecture:** React/Vite calls an Express API. SQLite stores course documents, concepts, questions, attempts, and concise evidence-based decisions. OpenRouter runs only on the server; explicit deterministic algebra demo works without credentials.
**Tech Stack:** React, Vite, Express, Node built-in SQLite, Zod, OpenRouter.
**Spec:** The proposal and agreed React/Vite + Express + SQLite stack in this conversation.

## Constraints

Keep keys server-side. Bind to localhost. Never present demo rules as AI. Show decision summaries, not private chain of thought. Mastery is a heuristic, not a validated educational assessment. No accounts or public hosting in this local prototype.

## Review focus

Empty or unsupported uploads; malformed provider responses; duplicate submissions; cross-course question access; provider failures preserving saved answers and progress.

## Tasks

- [x] 1. Learning engine: tests first for selecting weak concepts, mastery requiring repeated evidence, misconception persistence, and algebra correctness. Implement server/learning.js with selectConcept, updateConcept, demoQuestion, demoEvaluate.
- [x] 2. Persistent API: tests first for create/list, upload, course isolation, question answer deduplication, restart persistence, and malformed input. Implement server/db.js, agent.js, app.js, index.js. Use transactions for evaluation updates; do not hold transactions across network calls. Provider failure must leave state retryable.
- [x] 3. React workspace: implement course picker/creation, document uploader, practice and feedback, concept model, evidence history and agent log. Mutations show pending/error states. Use a cool paper palette, navy ink, cobalt controls and mint success; system sans for navigation, Georgia for mathematical prompts. Left-align a three-panel workspace; reserve visual emphasis for the active question.
- [x] 4. Verify: run node tests, production build, browser flow, responsive inspection. Write setup guide, architecture and demo script. Do not claim live AI verified without the user's key.

## Decisions

User requested building now; proceed inline without another planning approval. Project is in a new directory, so no worktree is needed. Use JavaScript throughout to reduce beginner setup friction. Configurable model ID is required for live mode rather than assuming professor key model access. Limit uploaded sources to TXT, Markdown and text-based PDF, 5 MB and 60,000 extracted characters. Replacing a course's concept graph requires an empty graph; new sources remain available to retrieval after setup.

Ruling: native better-sqlite3 crashes on installed Node 23; use node:sqlite (verified independently). Requires Node >=22.13, recommended Node 24 LTS.

## Verification record

Unit/API/provider tests and isolated browser flow pass. Production build passes. Browser inspection found and fixed mobile navigation overflow. Review found and fixed lost-answer-response recovery and an unverified connection label. Real OpenRouter access remains unverified without credentials.
