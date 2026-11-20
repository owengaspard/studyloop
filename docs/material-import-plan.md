# Paste notes and import YouTube captions

Keep the existing materials screen and file uploader. Add a three-option source picker: Upload file, Paste text, YouTube video. Pasted notes require a title and readable text. A YouTube import validates a single video URL, fetches its available captions without an LLM call or extra API key, and saves the transcript as a normal retrievable source with its canonical video link. A link alone is never treated as learning content.

Use the existing limits: 10 sources, 60,000 characters per source, 120,000 per course. Do not silently truncate transcripts or spend credits transcribing audio. If captions are unavailable, access is blocked, or the fetch times out, keep the form contents and offer pasting the transcript instead. Existing concept lists and student progress remain intact.

- [x] Add shared source validation and YouTube URL/import service, with timeout and readable errors.
- [x] Add tested text/YouTube API endpoints and preserve upload behavior.
- [x] Extend the current UI with accessible forms, pending/error states, source types and video links.
- [x] Run unit/API tests, build, and an isolated browser check without starting/stopping the user's app or spending OpenRouter credits. Make one real caption-fetch check and state its outcome honestly.

Verification: 35 tests pass; production build and isolated browser checks pass. Real YouTube import fetched an English transcript (18,430 characters). Independent review found no actionable issues. No app processes were started/stopped and no OpenRouter calls were made.
