# Lecture-length material support

The failure has two causes: the old 60,000-character source cap and whole-course concept extraction. Raise source capacity to 1,000,000 characters and course capacity to 5,000,000, retaining 10 source slots. Share limits between API and forms. Allow up to 10 MB file uploads and bounded 32 MB YouTube responses.

Map the full text in overlapping UTF-8-safe sections, pack bounded AI requests, and merge the section topic outlines into the existing overview (at most eight concepts). Never sample only the beginning or silently truncate. Keep the full source available to retrieval; practice still sends at most three excerpts. Existing student models are preserved.

Cache successful section/merge outputs by model and content hash in the course row. Save checkpoints immediately; retry after a failure or restart uses the completed work. Existing request-price, response-token and cumulative-budget controls remain in force. A long first mapping uses more calls; no automatic background work or retries.

Expose mapping progress through the existing read-only course endpoint while the initial practice request runs. Verify full late-section coverage, Unicode bounds, cached resume, source limits, and the complete long-source-to-practice flow using fake providers and isolated servers. Do not manage the user's running app or spend paid API credits.

Verification: 41 unit/API tests pass, including checkpoint resume and repeated-name subtopic preservation. Production build and isolated desktop/mobile browser checks pass, including long pasted text, long video captions, and mapping progress. Read-only review found and verified the fix for subtopic deduplication. No paid requests or running-app process changes.
