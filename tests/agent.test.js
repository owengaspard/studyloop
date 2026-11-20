import test from 'node:test';
import assert from 'node:assert/strict';
import { createAgent, retrieve } from '../server/agent.js';
const course = {
  name: 'Biology',
  materials: [
    {
      id: 'source',
      name: 'Cells.md',
      text: 'Mitosis creates genetically identical daughter cells. Meiosis produces gametes with half the chromosome number.',
    },
  ],
  concepts: [
    {
      id: 'mitosis',
      name: 'Mitosis',
      mastery: 0.1,
      streak: 0,
      attempts: 1,
      misconceptions: ['Confuses mitosis with meiosis'],
    },
  ],
  questions: [],
  attempts: [
    { work: 'Mitosis halves chromosome number', feedback: { correct: false } },
  ],
};
function transport(responses, requests = []) {
  return async (url, options) => {
    requests.push({
      url,
      body: JSON.parse(options.body),
      headers: options.headers,
    });
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: JSON.stringify(responses.shift()) } }],
      }),
      { status: 200 },
    );
  };
}
test('live planner consumes qualitative evidence and retrieves sources before generating a question', async () => {
  const requests = [];
  const agent = createAgent({
    key: 'test-only',
    model: 'test/model',
    fetchImpl: transport(
      [
        {
          conceptId: 'mitosis',
          action: 'remediate',
          summary:
            'The working confuses chromosome counts. Compare the two processes.',
        },
        {
          prompt: 'How does mitosis affect chromosome number?',
          answer: 'It preserves it.',
          hint: 'Think about daughter cells.',
          solution:
            'Daughter cells have the same chromosome number as the parent cell.',
        },
      ],
      requests,
    ),
  });
  const q = await agent.next(course);
  assert.equal(q.plan.action, 'worked_example');
  assert.equal(q.sources[0].materialId, 'source');
  assert.equal(q.mode, 'live');
  assert.ok(
    requests[0].body.messages[1].content.includes(
      'Mitosis halves chromosome number',
    ),
  );
  assert.ok(
    requests[1].body.messages[1].content.includes(
      'Mitosis creates genetically identical',
    ),
  );
  assert.equal(requests[0].headers.Authorization, 'Bearer test-only');
});
test('rejects unknown planner choices and malformed evaluation output', async () => {
  const badPlan = createAgent({
    key: 'test',
    model: 'test/model',
    fetchImpl: transport([
      { conceptId: 'invented', action: 'diagnose', summary: 'Invalid choice' },
    ]),
  });
  await assert.rejects(() => badPlan.next(course), /unknown or mastered/);
  const badEval = createAgent({
    key: 'test',
    model: 'test/model',
    fetchImpl: transport([{ correct: 'yes', feedback: 'fine' }]),
  });
  await assert.rejects(
    () => badEval.evaluate({ mode: 'live' }, 'answer', 'working'),
    /invalid structured/,
  );
});
test('provider rate limiting returns actionable feedback without leaking its response body', async () => {
  const agent = createAgent({
    key: 'test',
    model: 'test/model',
    fetchImpl: async () =>
      new Response('secret upstream details', { status: 429 }),
  });
  await assert.rejects(
    () => agent.concepts(course),
    (e) => /rate limit/.test(e.message) && !e.message.includes('secret'),
  );
});
test('retrieval prioritizes relevant source passages and bounds context', () => {
  const sources = retrieve(
    [
      { id: 'a', name: 'A', text: 'A note about history.' },
      { id: 'b', name: 'B', text: 'Mitosis preserves chromosome number.' },
    ],
    'mitosis chromosome',
  );
  assert.equal(sources[0].materialId, 'b');
  assert.ok(sources.every((s) => s.excerpt.length <= 1800));
});
test('unavailable model errors explain how to recover without suggesting paid fallback', async () => {
  const agent = createAgent({
    key: 'test',
    model: 'retired/model:free',
    fetchImpl: async () => new Response('{}', { status: 404 }),
  });
  await assert.rejects(
    () => agent.concepts(course),
    /model is unavailable.*OPENROUTER_MODEL/i,
  );
});
test('sends token and provider-price limits and settles reported cost', async () => {
  const requests = [];
  const agent = createAgent({
    key: 'test',
    model: 'test/model',
    fetchImpl: async (url, options) => {
      requests.push(JSON.parse(options.body));
      return new Response(
        JSON.stringify({
          usage: { cost: 0.0002 },
          choices: [
            {
              message: {
                content: JSON.stringify({
                  concepts: [{ name: 'Cells', description: 'Cell division' }],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      );
    },
  });
  try {
    await agent.concepts(course);
    assert.equal(requests[0].max_tokens, 2400);
    assert.equal(
      requests[0].temperature,
      undefined,
      'Do not send unsupported sampling options to reasoning models',
    );
    assert.deepEqual(requests[0].provider.max_price, {
      prompt: 0.2,
      completion: 1.25,
      request: 0,
    });
    assert.equal(agent.budgetStatus().reportedUsd, 0.0002);
  } finally {
    agent.close();
  }
});
test('exhausted budget prevents network calls and oversized individual requests fail before charging', async () => {
  const { createBudget } = await import('../server/budget.js');
  let calls = 0;
  const budget = createBudget({ limitUsd: 0 });
  const agent = createAgent({
    key: 'test',
    model: 'test/model',
    budget,
    fetchImpl: async () => {
      calls++;
      throw new Error('should not call');
    },
  });
  try {
    await assert.rejects(() => agent.concepts(course), /budget reached/i);
    assert.equal(calls, 0);
    assert.equal(budget.status().requests, 0);
  } finally {
    agent.close();
  }
  const second = createAgent({
    key: 'test',
    model: 'test/model',
    fetchImpl: async () => {
      calls++;
      throw new Error('should not call');
    },
  });
  try {
    await assert.rejects(
      () =>
        second.evaluate(
          {
            mode: 'live',
            prompt: 'Solve an equation',
            answer: '3',
            solution: 'Use inverse operations.',
            sources: [],
          },
          '3',
          'a'.repeat(65000),
        ),
      /too large/,
    );
    assert.equal(calls, 0);
    assert.equal(second.budgetStatus().requests, 0);
  } finally {
    second.close();
  }
});

test('concise prompts preserve separate scenarios and permit new applications with different givens', async (t) => {
  const agent = createAgent({
    key: 'test',
    model: 'test/model',
    fetchImpl: transport([
      {
        conceptId: 'mitosis',
        action: 'diagnose',
        summary: 'Check the number of daughter cells.',
      },
      {
        context: 'Two parent cells each divide once.',
        prompt: 'Short answer: How many daughter cells result?',
        answer: 'Four',
        hint: 'Each parent produces two.',
        solution: 'Two times two is four.',
      },
    ]),
  });
  t.after(() => agent.close());
  const q = await agent.next({
    ...course,
    concepts: [{ ...course.concepts[0], attempts: 0, misconceptions: [] }],
    attempts: [],
    questions: [
      {
        conceptId: 'mitosis',
        context: 'One parent cell divides once.',
        prompt: 'How many daughter cells result?',
      },
    ],
  });
  assert.equal(q.prompt, 'How many daughter cells result?');
  assert.equal(q.context, 'Two parent cells each divide once.');
});
