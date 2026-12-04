import {
  MAX_SOURCE_CHARACTERS,
  MAX_COURSE_CHARACTERS,
} from '../shared/limits.js';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { createDb } from '../server/db.js';
import { createAgent } from '../server/agent.js';
async function fixture(
  t,
  agent = createAgent({ key: '', model: '' }),
  options = {},
) {
  const db = createDb(':memory:');
  const app = createApp({ db, agent, ...options });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => {
    server.close();
    db.close();
  });
  const request = async (path, body) => {
    const r = await fetch(
      `http://127.0.0.1:${server.address().port}/api${path}`,
      body === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          },
    );
    return { status: r.status, data: await r.json() };
  };
  return { request, db, base: `http://127.0.0.1:${server.address().port}/api` };
}
test('creates courses and rejects blank names', async (t) => {
  const { request } = await fixture(t);
  assert.equal((await request('/courses', { name: ' ' })).status, 400);
  const r = await request('/courses', { name: 'Physics' });
  assert.equal(r.status, 201);
  assert.equal(r.data.name, 'Physics');
  assert.ok(
    (await request('/courses')).data.courses.some((c) => c.id === r.data.id),
  );
});
test('demo study loop keeps answers private, saves evidence, rejects duplicate and foreign submissions', async (t) => {
  const { request } = await fixture(t);
  const list = (await request('/courses')).data;
  const id = list.courses[0].id;
  const q = (await request(`/courses/${id}/next`, {})).data.question;
  assert.ok(q.prompt);
  assert.equal(q.answer, undefined);
  assert.equal(q.solution, undefined);
  const other = (await request('/courses', { name: 'Other' })).data.id;
  assert.equal(
    (
      await request(`/courses/${other}/answer`, {
        questionId: q.id,
        answer: '3',
        work: 'Subtract then divide',
      })
    ).status,
    404,
  );
  const result = await request(`/courses/${id}/answer`, {
    questionId: q.id,
    answer: 'wrong',
    work: 'Added both sides',
  });
  assert.equal(result.status, 200);
  assert.equal(result.data.feedback.correct, false);
  assert.equal(
    (
      await request(`/courses/${id}/answer`, {
        questionId: q.id,
        answer: 'wrong',
        work: '',
      })
    ).status,
    409,
  );
  const state = (await request(`/courses/${id}`)).data;
  assert.equal(state.attempts.length, 1);
  assert.ok(state.logs.length > 1);
  assert.equal(state.concepts[0].attempts, 1);
});
test('upload validates file content and new courses require sources in live mode', async (t) => {
  const { request, base } = await fixture(t);
  const id = (await request('/courses', { name: 'Notes' })).data.id;
  const empty = new FormData();
  empty.append('file', new Blob([''], { type: 'text/plain' }), 'empty.txt');
  assert.equal(
    (
      await fetch(`${base}/courses/${id}/materials`, {
        method: 'POST',
        body: empty,
      })
    ).status,
    400,
  );
  const form = new FormData();
  form.append(
    'file',
    new Blob([
      'Linear equations preserve equality. Subtract the same amount from both sides.',
    ]),
    'notes.txt',
  );
  assert.equal(
    (
      await fetch(`${base}/courses/${id}/materials`, {
        method: 'POST',
        body: form,
      })
    ).status,
    201,
  );
  const state = (await request(`/courses/${id}`)).data;
  assert.equal(state.materials.length, 1);
});
test('provider failure does not create an attempt or lose the pending question', async (t) => {
  const agent = createAgent({ key: '', model: '' });
  agent.evaluate = async () => {
    throw new Error('Provider unavailable; retry.');
  };
  const { request } = await fixture(t, agent);
  const id = (await request('/courses')).data.courses[0].id;
  const q = (await request(`/courses/${id}/next`, {})).data.question;
  assert.equal(
    (
      await request(`/courses/${id}/answer`, {
        questionId: q.id,
        answer: '3',
        work: '',
      })
    ).status,
    502,
  );
  const state = (await request(`/courses/${id}`)).data;
  assert.equal(state.attempts.length, 0);
  assert.equal(state.question.id, q.id);
});
test('state survives reopening a SQLite file', async (t) => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dir = mkdtempSync(join(tmpdir(), 'studyloop-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let db = createDb(join(dir, 'test.sqlite'));
  const c = db.create('Persistent');
  db.close();
  db = createDb(join(dir, 'test.sqlite'));
  assert.equal(db.get(c.id).name, 'Persistent');
  db.close();
});
test('live courses cannot start without sources', async (t) => {
  const { request } = await fixture(
    t,
    createAgent({ key: 'test', model: 'test/model' }),
  );
  const id = (await request('/courses', { name: 'Biology' })).data.id;
  assert.equal((await request(`/courses/${id}/next`, {})).status, 400);
});
test('simultaneous duplicate answer submissions produce only one attempt', async (t) => {
  const agent = createAgent({ key: '', model: '' });
  const evaluate = agent.evaluate;
  let release;
  const wait = new Promise((r) => {
    release = r;
  });
  agent.evaluate = async (...args) => {
    await wait;
    return evaluate(...args);
  };
  const { request } = await fixture(t, agent);
  const id = (await request('/courses')).data.courses[0].id;
  const q = (await request(`/courses/${id}/next`, {})).data.question;
  const first = request(`/courses/${id}/answer`, {
    questionId: q.id,
    answer: '3',
  });
  await new Promise((r) => setTimeout(r, 20));
  const second = await request(`/courses/${id}/answer`, {
    questionId: q.id,
    answer: '3',
  });
  release();
  assert.equal(second.status, 409);
  assert.equal((await first).status, 200);
  assert.equal((await request(`/courses/${id}`)).data.attempts.length, 1);
});
test('live source-to-feedback loop persists qualitative misconception evidence', async (t) => {
  const responses = [
    {
      concepts: [
        { name: 'Mitosis', description: 'Preserving chromosome number' },
      ],
    },
    {
      conceptId: 'replace',
      action: 'diagnose',
      summary: 'Assess the distinction between cell division types.',
    },
    {
      prompt: 'Does mitosis halve chromosome number?',
      context: 'A parent cell divides by mitosis.',
      answer: 'No',
      hint: 'Think about identical daughter cells.',
      solution: 'Mitosis preserves chromosome number.',
    },
    {
      correct: false,
      feedback: 'You described meiosis rather than mitosis.',
      misconception: 'Confuses mitosis with meiosis',
      evidence: 'The student wrote that mitosis halves chromosomes.',
      solution: 'Mitosis preserves chromosome number; meiosis halves it.',
    },
  ];
  const agent = createAgent({
    key: 'test',
    model: 'test/model',
    fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body);
      const next = responses.shift();
      if (next.correct === false)
        assert.equal(
          JSON.parse(body.messages[1].content).questionContext,
          'A parent cell divides by mitosis.',
        );
      if (next.conceptId === 'replace')
        next.conceptId = JSON.parse(body.messages[1].content).eligible[0].id;
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(next) } }],
        }),
        { status: 200 },
      );
    },
  });
  const { request, base } = await fixture(t, agent);
  const id = (await request('/courses', { name: 'Biology' })).data.id;
  const form = new FormData();
  form.append(
    'file',
    new Blob([
      'Mitosis preserves chromosome number. Meiosis halves chromosome number.',
    ]),
    'cells.txt',
  );
  assert.equal(
    (
      await fetch(`${base}/courses/${id}/materials`, {
        method: 'POST',
        body: form,
      })
    ).status,
    201,
  );
  const next = await request(`/courses/${id}/next`, {});
  assert.equal(next.status, 200);
  assert.equal(next.data.question.answer, undefined);
  assert.equal(next.data.question.context, 'A parent cell divides by mitosis.');
  const result = await request(`/courses/${id}/answer`, {
    questionId: next.data.question.id,
    answer: 'Yes',
    work: 'Mitosis halves chromosomes.',
  });
  assert.equal(result.status, 200);
  assert.equal(
    result.data.course.concepts[0].misconceptions[0],
    'Confuses mitosis with meiosis',
  );
  assert.equal(
    result.data.course.attempts[0].context,
    'A parent cell divides by mitosis.',
  );
  assert.equal(responses.length, 0);
});
function smallPdf(text) {
  const stream = `BT /F1 12 Tf 50 750 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`;
  });
  const start = Buffer.byteLength(pdf);
  pdf +=
    'xref\n0 6\n0000000000 65535 f \n' +
    offsets
      .slice(1)
      .map((n) => String(n).padStart(10, '0') + ' 00000 n \n')
      .join('');
  pdf += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(pdf);
}
test('extracts text from PDF and rejects malformed PDFs and unsupported files', async (t) => {
  const { request, base } = await fixture(t);
  const id = (await request('/courses', { name: 'PDF sources' })).data.id;
  const send = async (name, bytes) => {
    const form = new FormData();
    form.append('file', new Blob([bytes]), name);
    return fetch(`${base}/courses/${id}/materials`, {
      method: 'POST',
      body: form,
    });
  };
  const valid = await send(
    'notes.pdf',
    smallPdf('Linear equations preserve equality on both sides.'),
  );
  assert.equal(valid.status, 201);
  const c = await valid.json();
  assert.ok(c.materials[0].characters > 20);
  assert.equal((await send('bad.pdf', Buffer.from('not a pdf'))).status, 400);
  assert.equal(
    (await send('bad.exe', Buffer.from('some unsupported content'))).status,
    400,
  );
});
test('pasted notes become retrievable sources with title, validation, and course isolation', async (t) => {
  const { request, db } = await fixture(t);
  const id = (await request('/courses', { name: 'Text materials' })).data.id;
  assert.equal(
    (
      await request(`/courses/${id}/materials/text`, {
        title: ' ',
        text: 'A long enough passage about linear equations.',
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request(`/courses/${id}/materials/text`, {
        title: 'Notes',
        text: 'tiny',
      })
    ).status,
    400,
  );
  const added = await request(`/courses/${id}/materials/text`, {
    title: ' Equation notes ',
    text: ' Apply the same operation on both sides to preserve equality. ',
  });
  assert.equal(added.status, 201);
  assert.equal(added.data.materials[0].name, 'Equation notes');
  assert.equal(added.data.materials[0].kind, 'text');
  assert.equal(
    db.get(id).materials[0].text,
    'Apply the same operation on both sides to preserve equality.',
  );
  assert.equal(added.data.materials[0].text, undefined);
  assert.equal(
    (
      await request('/courses/missing/materials/text', {
        title: 'Title',
        text: 'A sufficiently long set of notes.',
      })
    ).status,
    404,
  );
});
test('YouTube import saves transcript metadata and prevents duplicate downloads', async (t) => {
  let calls = 0;
  const { createYoutubeImporter } = await import('../server/youtube.js');
  const importYoutube = createYoutubeImporter({
    fetchTranscriptImpl: async () => {
      calls++;
      return [
        {
          text: 'Mitosis preserves chromosome number in the daughter cells.',
          lang: 'en',
        },
      ];
    },
  });
  const { request, db } = await fixture(t, undefined, { importYoutube });
  const id = (await request('/courses', { name: 'Video sources' })).data.id;
  const response = await request(`/courses/${id}/materials/youtube`, {
    url: 'https://youtu.be/aircAruvnKk',
    title: 'Cell lesson',
  });
  assert.equal(response.status, 201);
  assert.equal(
    response.data.materials[0].sourceUrl,
    'https://www.youtube.com/watch?v=aircAruvnKk',
  );
  assert.ok(db.get(id).materials[0].text.includes('Mitosis'));
  assert.equal(
    (
      await request(`/courses/${id}/materials/youtube`, {
        url: 'https://youtube.com/watch?v=aircAruvnKk',
      })
    ).status,
    409,
  );
  assert.equal(calls, 1);
});
test('failed YouTube imports and full courses do not save a link-only source', async (t) => {
  let calls = 0;
  const { request, db } = await fixture(t, undefined, {
    importYoutube: async () => {
      calls++;
      throw Object.assign(
        new Error('Captions unavailable. Paste the transcript instead.'),
        { status: 422 },
      );
    },
  });
  const id = (await request('/courses', { name: 'Unavailable captions' })).data
    .id;
  assert.equal(
    (
      await request(`/courses/${id}/materials/youtube`, {
        url: 'https://youtu.be/aircAruvnKk',
      })
    ).status,
    422,
  );
  assert.equal(db.get(id).materials.length, 0);
  for (let i = 0; i < 10; i++)
    assert.equal(
      (
        await request(`/courses/${id}/materials/text`, {
          title: `Notes ${i}`,
          text: 'Enough readable content to serve as course notes.',
        })
      ).status,
      201,
    );
  assert.equal(
    (
      await request(`/courses/${id}/materials/youtube`, {
        url: 'https://youtu.be/aircAruvnKk',
      })
    ).status,
    400,
  );
  assert.equal(calls, 1);
});
test('text sources obey per-source and course-wide character limits', async (t) => {
  const { request } = await fixture(t);
  const id = (await request('/courses', { name: 'Source limits' })).data.id;
  assert.equal(
    (
      await request(`/courses/${id}/materials/text`, {
        title: 'Too long',
        text: 'a'.repeat(MAX_SOURCE_CHARACTERS + 1),
      })
    ).status,
    400,
  );
  for (let i = 0; i < MAX_COURSE_CHARACTERS / MAX_SOURCE_CHARACTERS; i++)
    assert.equal(
      (
        await request(`/courses/${id}/materials/text`, {
          title: 'Long notes',
          text: 'a'.repeat(MAX_SOURCE_CHARACTERS),
        })
      ).status,
      201,
    );
  assert.equal(
    (
      await request(`/courses/${id}/materials/text`, {
        title: 'Extra',
        text: 'Additional notes exceed the total course character allowance.',
      })
    ).status,
    400,
  );
});
test('lecture-length video imports in full, maps late topics, and resumes saved sections after failure', async (t) => {
  const transcript = (
    'Introduction to arithmetic and numerical quantities. '.repeat(4000) +
    '\nPhotosynthesis uses chlorophyll to capture sunlight. '.repeat(30)
  ).trim();
  let mapCalls = 0,
    failOnce = true;
  const offsets = [];
  const agent = createAgent({
    key: 'test',
    model: 'test/model',
    fetchImpl: async (_url, options) => {
      const body = JSON.parse(options.body),
        payload = JSON.parse(body.messages[1].content);
      assert.ok(Buffer.byteLength(JSON.stringify(body.messages)) < 64000);
      let data;
      if (payload.sources && !payload.plan) {
        mapCalls++;
        offsets.push(payload.sources[0].offset);
        if (failOnce && mapCalls === 3) {
          failOnce = false;
          return new Response('{}', { status: 503 });
        }
        data = {
          concepts: [
            {
              name: JSON.stringify(payload).includes('chlorophyll')
                ? 'Photosynthesis'
                : 'Arithmetic',
              description: JSON.stringify(payload).includes('chlorophyll')
                ? 'Chlorophyll captures sunlight'
                : 'Numerical quantities',
            },
          ],
        };
      } else if (payload.eligible) {
        const c = payload.eligible.find((c) => c.name === 'Photosynthesis');
        assert.ok(c);
        data = {
          conceptId: c.id,
          action: 'diagnose',
          summary: 'Assess the final lecture topic, photosynthesis.',
        };
      } else {
        assert.ok(
          payload.sources.some((s) => s.excerpt.includes('chlorophyll')),
        );
        data = {
          prompt: 'What does chlorophyll capture?',
          answer: 'Sunlight',
          hint: 'Think about light energy.',
          solution: 'Chlorophyll captures sunlight.',
        };
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(data) } }],
        }),
        { status: 200 },
      );
    },
  });
  const { request, db } = await fixture(t, agent, {
    importYoutube: async () => ({
      name: 'Four-hour lecture',
      kind: 'youtube',
      videoId: 'aircAruvnKk',
      sourceUrl: 'https://www.youtube.com/watch?v=aircAruvnKk',
      text: transcript,
      language: 'en',
    }),
  });
  const id = (await request('/courses', { name: 'Long lectures' })).data.id;
  const imported = await request(`/courses/${id}/materials/youtube`, {
    url: 'https://youtu.be/aircAruvnKk',
  });
  assert.equal(imported.status, 201);
  assert.equal(db.get(id).materials[0].text, transcript);
  assert.equal((await request(`/courses/${id}/next`, {})).status, 502);
  const paused = (await request(`/courses/${id}`)).data;
  assert.equal(paused.indexing.status, 'paused');
  assert.equal(paused.indexing.completed, 2);
  assert.equal(Object.keys(db.get(id).materialIndex.entries).length, 2);
  const resumed = await request(`/courses/${id}/next`, {});
  assert.equal(resumed.status, 200);
  assert.equal(resumed.data.question.conceptName, 'Photosynthesis');
  assert.equal(resumed.data.course.indexing.status, 'ready');
  assert.equal(offsets.filter((o) => o === 0).length, 1);
});

test('saved combined topics resolve current sources and keep scoped practice isolated', async (t) => {
  const { request } = await fixture(t);
  const legacy = (await request('/courses')).data.courses[0];
  const path = `/courses/${legacy.id}`;
  const createTopic = async (name, topicIds) => {
    const response = await request(`${path}/topics`, { name, topicIds });
    assert.equal(response.status, 201);
    return response.data.topic.id;
  };
  const uploadNotes = (id, title) =>
    request(`${path}/study/${id}/materials/text`, {
      title,
      text: 'An equation stays balanced when the same operation is applied to both sides.',
    });
  const alpha = await createTopic('Linear equations');
  const beta = await createTopic('Factoring');
  const other = await createTopic('Unselected topic');
  assert.equal((await uploadNotes(alpha, 'Equations notes')).status, 201);
  assert.equal((await uploadNotes(beta, 'Factoring notes')).status, 201);
  assert.equal((await uploadNotes(other, 'Other notes')).status, 201);
  const combined = await createTopic('Midterm review', [alpha, beta]);
  assert.deepEqual(
    (await request(`${path}/study/${combined}`)).data.materials.map(
      (m) => m.name,
    ),
    ['Equations notes', 'Factoring notes'],
  );
  const practice = await request(`${path}/study/${combined}/next`, {});
  assert.equal(practice.status, 200);
  const questionId = practice.data.question.id;
  assert.equal((await request(`${path}/study/${alpha}`)).data.question, null);
  assert.equal(
    (
      await request(`${path}/study/${alpha}/answer`, {
        questionId,
        answer: '3',
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request(`${path}/study/${combined}/answer`, {
        questionId,
        answer: '3',
      })
    ).status,
    200,
  );
  assert.equal(
    (await request(`${path}/study/${combined}/next`, {})).status,
    200,
  );
  await uploadNotes(beta, 'More factoring notes');
  const refreshed = (await request(`${path}/study/${combined}`)).data;
  assert.deepEqual(
    refreshed.materials.map((m) => m.name),
    ['Equations notes', 'Factoring notes', 'More factoring notes'],
  );
  assert.equal(refreshed.question, null);
  assert.equal(refreshed.attempts.length, 1);
  assert.deepEqual(
    (await request(`${path}/study/review`)).data.materials.map((m) => m.name),
    [
      'Algebra field notes.md',
      'Equations notes',
      'Factoring notes',
      'More factoring notes',
      'Other notes',
    ],
  );
  assert.deepEqual(
    (await request(path)).data.materials.map((m) => m.name),
    ['Algebra field notes.md'],
  );
  assert.equal((await uploadNotes(combined, 'Duplicate copy')).status, 400);
  assert.equal(
    (
      await request(`${path}/topics`, {
        name: 'Invalid',
        topicIds: [alpha, alpha],
      })
    ).status,
    400,
  );
});

test('uploads several documents in one request and rejects invalid batches without saving them', async (t) => {
  const { request, base } = await fixture(t);
  const created = await request('/courses', { name: 'Batch uploads' });
  const path = `/courses/${created.data.id}`;
  const upload = (files) => {
    const form = new FormData();
    for (const name of files)
      form.append(
        'file',
        new Blob(['A readable set of study notes for the topic.']),
        name,
      );
    return fetch(`${base}${path}/materials`, { method: 'POST', body: form });
  };

  const accepted = await upload(['lecture.txt', 'summary.md']);
  assert.equal(accepted.status, 201);
  assert.deepEqual(
    (await accepted.json()).materials.map((material) => material.name),
    ['lecture.txt', 'summary.md'],
  );

  const rejected = await upload(['draft.txt', 'cover.png']);
  assert.equal(rejected.status, 400);
  assert.match((await rejected.json()).error, /cover\.png/);
  assert.deepEqual(
    (await request(path)).data.materials.map((material) => material.name),
    ['lecture.txt', 'summary.md'],
  );

  const overLimit = await upload(
    Array.from({ length: 9 }, (_, index) => `notes-${index}.txt`),
  );
  assert.equal(overLimit.status, 400);
  assert.equal((await request(path)).data.materials.length, 2);
});

test('imports PowerPoint slide text in presentation order and rejects damaged decks', async (t) => {
  const { request, db, base } = await fixture(t);
  const { data: course } = await request('/courses', {
    name: 'Slide materials',
  });
  const path = `/courses/${course.id}/materials`;
  const slides = await readFile(
    new URL('./fixtures/reordered-lecture.pptx', import.meta.url),
  );
  const form = new FormData();
  form.append('file', new Blob([slides]), 'lecture.pptx');
  form.append(
    'file',
    new Blob(['Readable notes to go with the presentation.']),
    'notes.txt',
  );
  const response = await fetch(`${base}${path}`, {
    method: 'POST',
    body: form,
  });
  assert.equal(response.status, 201);
  assert.deepEqual(
    (await response.json()).materials.map((item) => item.name),
    ['lecture.pptx', 'notes.txt'],
  );
  assert.equal(
    db.get(course.id).materials[0].text,
    'Slide 1\nStart here\nKeep both sides equal.\nAdd 3 & subtract 2.\n\nSlide 2\nFollow-up\nThese slides describe solving a linear equation.',
  );
  const broken = new FormData();
  broken.append('file', new Blob([slides.subarray(0, 500)]), 'damaged.pptx');
  const rejected = await fetch(`${base}${path}`, {
    method: 'POST',
    body: broken,
  });
  assert.equal(rejected.status, 400);
  assert.match((await rejected.json()).error, /PowerPoint/);
  assert.equal(db.get(course.id).materials.length, 2);
});
