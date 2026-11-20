import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createBudget } from '../server/budget.js';
import { createOpenRouterCaller, providerError } from '../server/openrouter.js';
const schema = z.object({ correct: z.boolean() });
const response = (content, cost = 0.0001, extra = {}) =>
  new Response(
    JSON.stringify({
      usage: { cost },
      choices: [{ message: { content: JSON.stringify(content) }, ...extra }],
    }),
  );
function fixture(t, fetchImpl, env = {}) {
  const budget = createBudget();
  t.after(() => budget.close());
  return {
    budget,
    call: createOpenRouterCaller({
      key: 'mock-only',
      model: 'test/model',
      fetchImpl,
      budget,
      env,
    }),
  };
}
test('rate limits are actionable, honor retry delay, and are not automatically retried', async (t) => {
  let requests = 0;
  const { call, budget } = fixture(t, async () => {
    requests++;
    return new Response('private provider details', {
      status: 429,
      headers: { 'retry-after': '45' },
    });
  });
  await assert.rejects(
    () => call('Assess', {}, schema),
    (e) =>
      /rate limit.*45 seconds/.test(e.message) &&
      !e.message.includes('private'),
  );
  assert.equal(requests, 1);
  assert.equal(budget.status().accountedUsd, 0);
});
test('network and timeout failures keep uncertain usage reserved, without retries', async (t) => {
  for (const failure of [
    new Error('secret transport info'),
    new DOMException('timed out', 'TimeoutError'),
  ]) {
    let requests = 0;
    const { call, budget } = fixture(t, async () => {
      requests++;
      throw failure;
    });
    await assert.rejects(
      () => call('Assess', {}, schema),
      /draft is still here/,
    );
    assert.equal(requests, 1);
    assert.ok(budget.status().accountedUsd > 0);
    assert.equal(budget.status().reportedUsd, 0);
  }
});
test('a paid malformed response can repair once; both calls are accounted and price capped', async (t) => {
  const sent = [];
  const { call, budget } = fixture(
    t,
    async (_url, options) => {
      sent.push(JSON.parse(options.body));
      return response(
        sent.length === 1 ? { correct: 'invalid' } : { correct: true },
      );
    },
    {
      OPENROUTER_MAX_TOKENS: '900',
      OPENROUTER_INPUT_PRICE: '0.1',
      OPENROUTER_OUTPUT_PRICE: '0.4',
    },
  );
  assert.deepEqual(await call('Assess', {}, schema), { correct: true });
  assert.equal(sent.length, 2);
  assert.equal(budget.status().reportedUsd, 0.0002);
  assert.ok(sent[1].messages.length > sent[0].messages.length);
  assert.ok(
    sent.every(
      (body) =>
        body.max_tokens === 900 &&
        body.provider.require_parameters &&
        body.provider.max_price.request === 0,
    ),
  );
});
test('an error inside HTTP 200 is not mistaken for a valid generated answer or retried', async (t) => {
  let requests = 0;
  const { call, budget } = fixture(t, async () => {
    requests++;
    return new Response(
      JSON.stringify({
        error: { code: 429, message: 'private backend failure' },
      }),
    );
  });
  await assert.rejects(
    () => call('Assess', {}, schema),
    (e) => /rate limit/.test(e.message) && !e.message.includes('private'),
  );
  assert.equal(requests, 1);
  assert.ok(budget.status().accountedUsd > 0);
});
test('price/request limits and invalid configuration fail before network or reservation', async (t) => {
  for (const env of [
    { OPENROUTER_REQUEST_LIMIT: '0.000000001' },
    { OPENROUTER_MAX_TOKENS: '2.5' },
    { OPENROUTER_INPUT_PRICE: '-1' },
    { OPENROUTER_OUTPUT_PRICE: 'NaN' },
  ]) {
    const { call, budget } = fixture(
      t,
      async () => {
        throw Error('must not send');
      },
      env,
    );
    await assert.rejects(
      () => call('Assess', {}, schema),
      /limits|REQUEST_LIMIT/,
    );
    assert.equal(budget.status().requests, 0);
  }
});
test('explicit free-only price ceilings are accepted', async (t) => {
  let sent;
  const { call, budget } = fixture(
    t,
    async (_url, options) => {
      sent = JSON.parse(options.body);
      return response({ correct: true }, 0);
    },
    {
      OPENROUTER_INPUT_PRICE: '0',
      OPENROUTER_OUTPUT_PRICE: '0',
      OPENROUTER_REQUEST_LIMIT: '0',
    },
  );
  await call('Assess', {}, schema);
  assert.deepEqual(sent.provider.max_price, {
    prompt: 0,
    completion: 0,
    request: 0,
  });
  assert.equal(budget.status().accountedUsd, 0);
});
test('repeated invalid output is bounded and does not leak response text', async (t) => {
  let requests = 0;
  const { call } = fixture(t, async () => {
    requests++;
    return response({ correct: 'secret content' });
  });
  await assert.rejects(
    () => call('Assess', {}, schema),
    (e) =>
      /invalid structured response/.test(e.message) &&
      !e.message.includes('secret'),
  );
  assert.equal(requests, 2);
});

test('a generation error finish reason is not automatically retried', async (t) => {
  let requests = 0;
  const { call, budget } = fixture(t, async () => {
    requests++;
    return response({ correct: true }, 0.0001, { finish_reason: 'error' });
  });
  await assert.rejects(
    () => call('Assess', {}, schema),
    /temporarily unavailable/,
  );
  assert.equal(requests, 1);
  assert.equal(budget.status().reportedUsd, 0.0001);
});

test('provider errors describe recovery for authorization, credit, availability and HTTP-date waits', () => {
  assert.match(providerError(401).message, /API key.*OPENROUTER_API_KEY/);
  assert.match(providerError(402).message, /insufficient credit/);
  assert.match(providerError(403).message, /cannot access this model/);
  assert.match(providerError(404).message, /OPENROUTER_MODEL/);
  assert.match(providerError(503).message, /temporarily unavailable/);
  assert.match(
    providerError(429, new Date(Date.now() + 90000).toUTCString()).message,
    /Wait \d+ seconds/,
  );
});
