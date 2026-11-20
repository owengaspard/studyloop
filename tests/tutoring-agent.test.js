import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgent } from '../server/agent.js';
import { updateConcept } from '../server/learning.js';
const concept = {
  id: 'c',
  name: 'Balancing equations',
  description: 'Preserve equality',
  mastery: 0.1,
  streak: 0,
  attempts: 1,
  misconceptions: ['Changed only one side'],
  needsRepair: true,
};
const course = {
  name: 'Algebra',
  concepts: [concept],
  materials: [],
  questions: [],
  attempts: [
    {
      id: 'error',
      conceptId: 'c',
      answer: '5',
      work: 'Changed only the left side',
      feedback: {
        correct: false,
        evidence: 'Changed one side',
        feedback: 'Keep both sides equal',
        solution: 'Apply the operation to both sides',
      },
    },
  ],
};
test('offline tutor demonstrates repair then a different transfer exercise', async () => {
  const agent = createAgent({ key: '', model: '' });
  try {
    const repair = await agent.next(course);
    assert.equal(repair.kind, 'guided');
    assert.ok(repair.teaching.explanation);
    assert.notEqual(repair.teaching.example, repair.solution);
    assert.equal(repair.triggerAttemptId, 'error');
    const result = await agent.evaluate(
      repair,
      repair.answer,
      'Used both sides',
    );
    const c = updateConcept(concept, result, { kind: repair.kind });
    const transfer = await agent.next({
      ...course,
      concepts: [c],
      questions: [repair],
    });
    assert.equal(transfer.kind, 'transfer');
    assert.equal(transfer.conceptId, 'c');
    assert.notEqual(transfer.prompt, repair.prompt);
  } finally {
    agent.close();
  }
});
test('live planner cannot skip required repair to claim transfer mastery', async () => {
  const agent = createAgent({
    key: 'test',
    model: 'test/model',
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  conceptId: 'c',
                  action: 'transfer',
                  summary: 'Skip the repair',
                }),
              },
            },
          ],
        }),
      ),
  });
  try {
    await assert.rejects(() => agent.next(course), /teaching action/i);
  } finally {
    agent.close();
  }
});
test('mastered topics can be explicitly reviewed with an independent transfer task', async () => {
  const agent = createAgent({ key: '', model: '' });
  try {
    const mastered = {
      ...concept,
      needsRepair: false,
      streak: 3,
      mastery: 0.85,
      transferPassed: true,
    };
    assert.equal(await agent.next({ ...course, concepts: [mastered] }), null);
    const q = await agent.next(
      { ...course, concepts: [mastered] },
      { review: true },
    );
    assert.equal(q.kind, 'transfer');
    assert.equal(q.review, true);
  } finally {
    agent.close();
  }
});
