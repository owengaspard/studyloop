import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { createDb } from '../server/db.js';
import { createAgent } from '../server/agent.js';
async function setup(t, agent = createAgent({ key: '', model: '' })) {
  const db = createDb(':memory:');
  const app = createApp({ db, agent });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  t.after(() => {
    server.close();
    db.close();
    agent.close?.();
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
  const id = (await request('/courses')).data.courses[0].id;
  return { db, request, id };
}
test('rename persists in list and deleting requires exact course-name confirmation', async (t) => {
  const { request, id, db } = await setup(t);
  assert.equal(
    (await request(`/courses/${id}/rename`, { name: ' ' })).status,
    400,
  );
  assert.equal(
    (await request(`/courses/${id}/rename`, { name: 'Final demo' })).data.name,
    'Final demo',
  );
  assert.equal(db.list()[0].name, 'Final demo');
  assert.equal(
    (await request(`/courses/${id}/delete`, { confirmation: 'Wrong' })).status,
    400,
  );
  assert.ok(db.get(id));
  assert.equal(
    (await request(`/courses/${id}/delete`, { confirmation: 'Final demo' }))
      .status,
    200,
  );
  assert.equal((await request('/courses')).data.courses.length, 0);
  assert.equal(db.initialized(), true);
});
test('source removal cancels unanswered tasks and marks concept map stale without erasing history', async (t) => {
  const { request, id, db } = await setup(t);
  const q = (await request(`/courses/${id}/next`, {})).data.question;
  const source = db.get(id).materials[0].id;
  const result = await request(`/courses/${id}/materials/${source}/remove`, {});
  assert.equal(result.status, 200);
  assert.equal(result.data.materials.length, 0);
  assert.equal(result.data.question, null);
  assert.equal(result.data.sourcesChanged, true);
  assert.equal(result.data.concepts.length, 3);
  assert.equal(
    (await request(`/courses/${id}/answer`, { questionId: q.id, answer: '3' }))
      .status,
    404,
  );
});
test('confirmed reset clears study evidence but retains materials and concept IDs', async (t) => {
  const { request, id } = await setup(t);
  const q = (await request(`/courses/${id}/next`, {})).data.question;
  await request(`/courses/${id}/answer`, { questionId: q.id, answer: 'wrong' });
  assert.equal(
    (await request(`/courses/${id}/reset`, { confirmation: 'wrong' })).status,
    400,
  );
  const result = await request(`/courses/${id}/reset`, {
    confirmation: 'Introductory algebra',
  });
  assert.equal(result.status, 200);
  assert.equal(result.data.attempts.length, 0);
  assert.equal(result.data.materials.length, 1);
  assert.equal(result.data.concepts[0].attempts, 0);
  assert.equal(result.data.concepts[0].transferPassed, false);
});
test('source rebuild preserves matched concept evidence and old map on provider failure', async (t) => {
  const agent = createAgent({ key: '', model: '' });
  let fail = true;
  agent.concepts = async () => {
    if (fail) throw new Error('Provider busy');
    return [
      {
        id: 'fresh',
        name: 'Balancing equations',
        description: 'Updated',
        mastery: 0,
        streak: 0,
        attempts: 0,
        misconceptions: [],
      },
      {
        id: 'new',
        name: 'New topic',
        description: 'New',
        mastery: 0,
        streak: 0,
        attempts: 0,
        misconceptions: [],
      },
    ];
  };
  const { request, id, db } = await setup(t, agent);
  const c = db.get(id);
  c.concepts[0].streak = 2;
  c.concepts[0].mastery = 0.65;
  c.concepts[0].attempts = 2;
  const oldId = c.concepts[0].id;
  db.save(c);
  await request(`/courses/${id}/materials/text`, {
    title: 'More notes',
    text: 'New topic material adds an extra topic for this course.',
  });
  assert.equal((await request(`/courses/${id}/rebuild`, {})).status, 502);
  assert.equal(db.get(id).concepts.length, 3);
  fail = false;
  const result = await request(`/courses/${id}/rebuild`, {});
  assert.equal(result.status, 200);
  assert.equal(result.data.sourcesChanged, false);
  assert.equal(result.data.concepts[0].id, oldId);
  assert.equal(result.data.concepts[0].streak, 2);
  assert.equal(result.data.concepts[0].pendingTransfer, true);
  assert.equal(result.data.concepts[1].attempts, 0);
  assert.ok(db.get(id).archivedConcepts.length >= 2);
});
test('hints are recorded on the server and assisted correct answers cannot advance mastery', async (t) => {
  const { request, id, db } = await setup(t);
  const q = (await request(`/courses/${id}/next`, {})).data.question;
  assert.equal(q.hint, undefined);
  const hint = await request(`/courses/${id}/hint`, { questionId: q.id });
  assert.equal(hint.status, 200);
  assert.ok(hint.data.hint);
  assert.equal(hint.data.course.question.hintUsed, true);
  const answer = db.get(id).questions.find((x) => x.id === q.id).answer;
  const graded = await request(`/courses/${id}/answer`, {
    questionId: q.id,
    answer,
    hintUsed: false,
  });
  assert.equal(graded.status, 200);
  assert.equal(graded.data.course.concepts[0].streak, 0);
  assert.equal(graded.data.course.attempts[0].hintUsed, true);
  const next = (await request(`/courses/${id}/next`, {})).data.question;
  assert.equal(next.kind, 'transfer');
  assert.equal(next.conceptId, q.conceptId);
});
test('export excludes source bodies and unanswered reference solutions', async (t) => {
  const { request, id, db } = await setup(t);
  const q = (await request(`/courses/${id}/next`, {})).data.question;
  const c = db.get(id);
  c.questions.find((x) => x.id === q.id).answer = 'PENDING_REFERENCE_SECRET';
  db.save(c);
  const exported = await request(`/courses/${id}/export`);
  assert.equal(exported.status, 200);
  assert.equal(exported.data.version, 1);
  assert.equal(exported.data.sources[0].text, undefined);
  assert.equal(exported.data.questions, undefined);
  assert.equal(
    JSON.stringify(exported.data).includes('PENDING_REFERENCE_SECRET'),
    false,
  );
});
