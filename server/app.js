import express from 'express';
import multer from 'multer';
import { z, ZodError } from 'zod';
import { randomUUID } from 'node:crypto';
import { PDFParse } from 'pdf-parse';
import { updateConcept, algebraConcepts } from './learning.js';
import { appendSource, requireSourceRoom } from './materials.js';
import { createYoutubeImporter, parseYoutubeUrl } from './youtube.js';
import { MAX_SOURCE_CHARACTERS, MAX_UPLOAD_BYTES } from '../shared/limits.js';
import { isMastered } from '../shared/tutoring.js';
import {
  discardPending,
  markSourcesChanged,
  reconcileConcepts,
  resetStudy,
  learningRecord,
} from './course-management.js';
const fail = (status, message) => Object.assign(new Error(message), { status });
const log = (stage, summary, extra = {}) => ({
  id: randomUUID(),
  stage,
  summary,
  at: new Date().toISOString(),
  ...extra,
});
export function publicCourse(c) {
  const pending = c.questions.find(
    (q) => !c.attempts.some((a) => a.questionId === q.id),
  );
  return {
    id: c.id,
    name: c.name,
    createdAt: c.createdAt,
    concepts: c.concepts,
    indexing: c.indexing || null,
    sourcesChanged:
      c.concepts.length > 0 &&
      (c.materialRevision || 0) !== (c.conceptRevision || 0),
    materials: c.materials.map(({ text, ...m }) => ({
      ...m,
      characters: text.length,
    })),
    attempts: c.attempts,
    logs: c.logs,
    question: pending
      ? {
          id: pending.id,
          prompt: pending.prompt,
          context: pending.context,
          conceptId: pending.conceptId,
          conceptName: pending.conceptName,
          ...(pending.hintUsed ? { hint: pending.hint } : {}),
          hintUsed: Boolean(pending.hintUsed),
          kind: pending.kind || 'independent',
          teaching: pending.teaching,
          plan: pending.plan,
          triggerAttemptId: pending.triggerAttemptId || null,
          mode: pending.mode,
          sources: pending.sources,
        }
      : null,
  };
}
export function createApp({
  db,
  agent,
  importYoutube = createYoutubeImporter(),
}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));
  // This prototype is local-only. Block cross-origin browser writes to the local API.
  app.use('/api', (req, res, next) => {
    const origin = req.get('origin');
    if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))
      return next(fail(403, 'Only the local study app can access this API.'));
    next();
  });
  if (!db.initialized()) {
    if (!db.list().length) {
      const c = db.create('Introductory algebra');
      c.materials = [
        {
          id: randomUUID(),
          name: 'Algebra field notes.md',
          text: 'Balancing equations: equality must be preserved. Apply the same inverse operation to both sides. For ax + b = c, subtract b and divide by a. Distributive property: a(x + b) = ax + ab. The multiplier applies to every term inside parentheses. Negative signs: subtracting a negative adds its opposite. Dividing two negative numbers produces a positive number.',
          createdAt: new Date().toISOString(),
        },
      ];
      if (agent.mode === 'demo')
        c.concepts = algebraConcepts.map((name) => ({
          id: randomUUID(),
          name,
          description: 'Solve linear equations using this skill.',
          mastery: 0,
          streak: 0,
          attempts: 0,
          misconceptions: [],
        }));
      c.logs.push(
        log(
          'Ready',
          'Course created with sample algebra notes. No student performance has been assumed.',
        ),
      );
      c.materialRevision = 1;
      c.conceptRevision = 1;
      db.save(c);
    }
    db.markInitialized();
  }
  const load = (id) => {
    const c = db.get(id);
    if (!c) throw fail(404, 'Course not found.');
    return c;
  };
  const locks = new Set();
  const locked = (handler) => async (req, res, next) => {
    const id = req.params.id;
    if (locks.has(id))
      return next(
        fail(409, 'This course is already processing a request. Please wait.'),
      );
    locks.add(id);
    try {
      await handler(req, res);
    } catch (e) {
      next(e);
    } finally {
      locks.delete(id);
    }
  };
  async function mapCourse(c, rebuild = false) {
    if ((rebuild || agent.mode === 'live') && !c.materials.length)
      throw fail(400, 'Add course materials before mapping topics.');
    try {
      c.materialIndex ??= {};
      const fresh = await agent.concepts(c, {
        cache: c.materialIndex,
        onProgress: async (progress) => {
          c.indexing = {
            ...progress,
            status: progress.phase === 'ready' ? 'ready' : 'running',
          };
          db.save(c);
        },
      });
      if (rebuild) reconcileConcepts(c, fresh);
      else c.concepts = fresh;
      c.conceptRevision = c.materialRevision || 0;
      c.indexing = { ...(c.indexing || {}), status: 'ready', phase: 'ready' };
      c.logs.push(
        log(
          rebuild ? 'Topics rebuilt' : 'Concepts mapped',
          `${c.concepts.length} topics mapped. ${rebuild ? 'Matching topics retain progress and require a fresh transfer check.' : 'Independent evidence and transfer checks are required for initial mastery.'}`,
        ),
      );
      db.save(c);
    } catch (e) {
      c.indexing = {
        ...(c.indexing || {}),
        status: 'paused',
        error: e.message,
      };
      db.save(c);
      throw fail(502, e.message);
    }
  }
  app.post(
    '/api/courses/:id/rename',
    locked(async (req, res) => {
      const c = load(req.params.id);
      c.name = z
        .object({ name: z.string().trim().min(1).max(100) })
        .parse(req.body).name;
      db.save(c);
      res.json(publicCourse(c));
    }),
  );
  app.post(
    '/api/courses/:id/delete',
    locked(async (req, res) => {
      const c = load(req.params.id);
      if (req.body?.confirmation !== c.name)
        throw fail(400, 'Type the exact course name to confirm deletion.');
      db.remove(c.id, c.revision);
      res.json({ deleted: true });
    }),
  );
  app.post(
    '/api/courses/:id/reset',
    locked(async (req, res) => {
      const c = load(req.params.id);
      if (req.body?.confirmation !== c.name)
        throw fail(
          400,
          'Type the exact course name to confirm resetting practice.',
        );
      resetStudy(c);
      c.logs = [
        log(
          'Practice reset',
          'Practice history cleared. Sources and the API spending budget were retained.',
        ),
      ];
      db.save(c);
      res.json(publicCourse(c));
    }),
  );
  app.post(
    '/api/courses/:id/materials/:materialId/remove',
    locked(async (req, res) => {
      const c = load(req.params.id),
        source = c.materials.find((m) => m.id === req.params.materialId);
      if (!source) throw fail(404, 'Source not found in this course.');
      c.materials = c.materials.filter((m) => m.id !== source.id);
      markSourcesChanged(c);
      c.logs.push(
        log(
          'Source removed',
          `${source.name} removed from future retrieval. Historical answer excerpts remain.`,
        ),
      );
      db.save(c);
      res.json(publicCourse(c));
    }),
  );
  app.post(
    '/api/courses/:id/rebuild',
    locked(async (req, res) => {
      const c = load(req.params.id);
      await mapCourse(c, true);
      res.json(publicCourse(c));
    }),
  );
  app.get('/api/courses/:id/export', (req, res, next) => {
    try {
      const c = load(req.params.id);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="studyloop-${c.id}.json"`,
      );
      res.json(learningRecord(c));
    } catch (e) {
      next(e);
    }
  });
  app.post(
    '/api/courses/:id/hint',
    locked(async (req, res) => {
      const c = load(req.params.id);
      const { questionId } = z
        .object({ questionId: z.string().uuid() })
        .parse(req.body);
      const q = c.questions.find((q) => q.id === questionId);
      if (!q) throw fail(404, 'Question not found in this course.');
      if (c.attempts.some((a) => a.questionId === q.id))
        throw fail(409, 'This task has already been evaluated.');
      if (!q.hintUsed) {
        q.hintUsed = true;
        c.logs.push(
          log(
            'Assistance used',
            'Hint opened. This answer will not count as independent mastery evidence.',
            { conceptName: q.conceptName },
          ),
        );
        db.save(c);
      }
      res.json({ hint: q.hint, course: publicCourse(c) });
    }),
  );
  app.get('/api/status', (_req, res) =>
    res.json({
      mode: agent.mode,
      model: agent.model,
      budget: agent.budgetStatus?.(),
    }),
  );
  app.get('/api/courses', (_req, res) =>
    res.json({ courses: db.list().map(publicCourse) }),
  );
  app.post('/api/courses', (req, res, next) => {
    try {
      const { name } = z
        .object({ name: z.string().trim().min(1).max(100) })
        .parse(req.body);
      res.status(201).json(publicCourse(db.create(name)));
    } catch (e) {
      next(e);
    }
  });
  app.get('/api/courses/:id', (req, res, next) => {
    try {
      res.json(publicCourse(load(req.params.id)));
    } catch (e) {
      next(e);
    }
  });
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  });
  app.post(
    '/api/courses/:id/materials',
    upload.single('file'),
    locked(async (req, res) => {
      const c = load(req.params.id);
      requireSourceRoom(c);
      if (!req.file)
        throw fail(400, 'Choose a TXT, Markdown, or text-based PDF file.');
      const name = req.file.originalname.slice(0, 160);
      let text = '';
      if (/\.(txt|md)$/i.test(name)) text = req.file.buffer.toString('utf8');
      else if (/\.pdf$/i.test(name)) {
        let parser;
        try {
          parser = new PDFParse({ data: new Uint8Array(req.file.buffer) });
          text = (await parser.getText()).text;
        } catch {
          throw fail(
            400,
            'Could not read this PDF. Use a text-based PDF or export your notes as TXT.',
          );
        } finally {
          if (parser) await parser.destroy();
        }
      } else
        throw fail(
          400,
          'Unsupported file. Use TXT, Markdown, or a text-based PDF.',
        );
      appendSource(c, { name, text, kind: 'file' });
      db.save(c);
      res.status(201).json(publicCourse(c));
    }),
  );
  app.post(
    '/api/courses/:id/materials/text',
    locked(async (req, res) => {
      const c = load(req.params.id);
      const input = z
        .object({
          title: z.string().trim().min(1).max(160),
          text: z.string().trim().min(20).max(MAX_SOURCE_CHARACTERS),
        })
        .parse(req.body);
      appendSource(c, { name: input.title, text: input.text, kind: 'text' });
      db.save(c);
      res.status(201).json(publicCourse(c));
    }),
  );
  app.post(
    '/api/courses/:id/materials/youtube',
    locked(async (req, res) => {
      const c = load(req.params.id);
      requireSourceRoom(c);
      const input = z
        .object({
          url: z.string().trim().min(1).max(2048),
          title: z.string().trim().max(160).default(''),
        })
        .parse(req.body);
      const { videoId } = parseYoutubeUrl(input.url);
      if (c.materials.some((m) => m.videoId === videoId))
        throw fail(409, 'This video is already in this course.');
      const source = await importYoutube(input);
      appendSource(c, source);
      db.save(c);
      res.status(201).json(publicCourse(c));
    }),
  );
  app.post(
    '/api/courses/:id/next',
    locked(async (req, res) => {
      const c = load(req.params.id);
      const pending = publicCourse(c).question;
      if (pending)
        return res.json({ course: publicCourse(c), question: pending });
      const { review = false } = z
        .object({ review: z.boolean().optional() })
        .parse(req.body || {});
      if (agent.mode === 'live' && !c.materials.length)
        throw fail(400, 'Add course materials before starting practice.');
      if (!c.concepts.length) await mapCourse(c);
      if (review && !c.concepts.some(isMastered))
        throw fail(
          400,
          'No topics have independent transfer evidence to review yet.',
        );
      let q;
      try {
        q = await agent.next(c, { review });
      } catch (e) {
        throw fail(502, e.message);
      }
      if (q) {
        c.questions.push(q);
        c.logs.push(
          log('Plan', q.plan.summary, {
            action: q.plan.action,
            kind: q.kind,
            triggerAttemptId: q.triggerAttemptId,
            conceptName: q.conceptName,
          }),
        );
        if (q.kind === 'guided')
          c.logs.push(
            log('Teach', q.teaching?.explanation || q.plan.summary, {
              conceptName: q.conceptName,
              action: q.plan.action,
            }),
          );
        c.logs.push(
          log(
            'Retrieve',
            q.sources.length
              ? `Selected ${q.sources.length} course excerpt(s) for ${q.conceptName.toLowerCase()}.`
              : 'No source excerpts available; using the offline algebra syllabus.',
            { sources: q.sources },
          ),
        );
        c.logs.push(
          log(
            'Practice',
            `Prepared a ${q.plan.action} exercise for ${q.conceptName.toLowerCase()}.`,
            { mode: q.mode },
          ),
        );
      } else
        c.logs.push(
          log(
            'Review complete',
            'Every topic has three consecutive independent correct answers including a transfer check. This is an initial evidence threshold; review later to test retention.',
          ),
        );
      db.save(c);
      res.json({
        course: publicCourse(c),
        question: publicCourse(c).question,
        complete: !q,
      });
    }),
  );
  app.post(
    '/api/courses/:id/answer',
    locked(async (req, res) => {
      const input = z
        .object({
          questionId: z.string().uuid(),
          answer: z.string().trim().min(1).max(4000),
          work: z.string().trim().max(8000).default(''),
        })
        .parse(req.body);
      const c = load(req.params.id);
      const q = c.questions.find((q) => q.id === input.questionId);
      if (!q) throw fail(404, 'Question not found in this course.');
      if (c.attempts.some((a) => a.questionId === q.id))
        throw fail(
          409,
          'This answer has already been evaluated. Continue to the next question.',
        );
      let feedback;
      try {
        feedback = await agent.evaluate(q, input.answer, input.work);
      } catch (e) {
        throw fail(502, e.message);
      }
      feedback = {
        ...feedback,
        errorType: feedback.correct
          ? 'none'
          : feedback.errorType || 'uncertain',
        confidence: feedback.confidence || 'tentative',
      };
      const index = c.concepts.findIndex((c) => c.id === q.conceptId);
      if (index < 0)
        throw fail(409, 'This topic changed. Refresh and start a new task.');
      const masteryBefore = c.concepts[index].mastery;
      c.concepts[index] = updateConcept(c.concepts[index], feedback, {
        kind: q.kind || 'independent',
        hintUsed: Boolean(q.hintUsed),
      });
      c.attempts.push({
        id: randomUUID(),
        questionId: q.id,
        conceptId: q.conceptId,
        conceptName: q.conceptName,
        prompt: q.prompt,
        context: q.context,
        answer: input.answer,
        work: input.work,
        feedback,
        kind: q.kind || 'independent',
        action: q.plan?.action || 'diagnose',
        hintUsed: Boolean(q.hintUsed),
        planSummary: q.plan?.summary || '',
        triggerAttemptId: q.triggerAttemptId || null,
        masteryBefore,
        masteryAfter: c.concepts[index].mastery,
        independentEvidence:
          feedback.correct && q.kind !== 'guided' && !q.hintUsed,
        mode: q.mode,
        at: new Date().toISOString(),
      });
      c.logs.push(
        log('Observe', feedback.evidence, { conceptName: q.conceptName }),
      );
      c.logs.push(
        log(
          'Update',
          `${q.conceptName}: ${Math.round(c.concepts[index].mastery * 100)}% estimated mastery, ${c.concepts[index].streak}/3 independent correct; transfer ${c.concepts[index].transferPassed ? 'passed' : 'pending'}.${q.kind === 'guided' || q.hintUsed ? ' Assisted work does not advance independent mastery.' : ''}${feedback.misconception ? ' Evidence to revisit: ' + feedback.misconception : ''}`,
        ),
      );
      db.save(c);
      res.json({ feedback, course: publicCourse(c) });
    }),
  );
  app.use('/api', (_req, _res, next) =>
    next(fail(404, 'API route not found.')),
  );
  app.use((err, _req, res, _next) => {
    const status =
      err instanceof ZodError
        ? 400
        : err instanceof multer.MulterError
          ? 400
          : err.status || 500;
    const message =
      err instanceof ZodError
        ? 'Check the form fields. A required value is missing or too long.'
        : err instanceof multer.MulterError
          ? 'Upload one file, no larger than 10 MB.'
          : status === 500
            ? 'An unexpected server error occurred. Check the terminal and retry.'
            : err.message;
    if (status === 500) console.error(err);
    res.status(status).json({ error: message });
  });
  return app;
}
