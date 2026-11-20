import test from 'node:test';
import assert from 'node:assert/strict';
import {
  selectConcept,
  updateConcept,
  demoQuestion,
  demoEvaluate,
} from '../server/learning.js';
const concept = {
  id: 'a',
  name: 'Balancing equations',
  mastery: 0,
  streak: 0,
  attempts: 0,
  misconceptions: [],
};
test('unseen concepts receive a diagnostic before repeats', () => {
  assert.equal(
    selectConcept([
      { ...concept, attempts: 2, mastery: 0.2 },
      { ...concept, id: 'b' },
    ]).id,
    'b',
  );
});
test('mastery requires three consecutive correct answers and drops on errors', () => {
  let c = concept;
  for (let i = 0; i < 2; i++)
    c = updateConcept(c, { correct: true, misconception: null });
  assert.ok(c.mastery < 0.8);
  c = updateConcept(
    c,
    { correct: true, misconception: null },
    { kind: 'transfer' },
  );
  assert.ok(c.mastery >= 0.8);
  c = updateConcept(c, {
    correct: false,
    misconception: 'Changed only one side',
  });
  assert.ok(c.mastery < 0.8);
  assert.equal(c.streak, 0);
  assert.ok(c.misconceptions.includes('Changed only one side'));
});
test('deterministic evaluator accepts x notation and fractions without accepting arbitrary text', () => {
  const q = { answer: '3', solution: 'Subtract 6, then divide by 2.' };
  assert.equal(demoEvaluate(q, 'x = 3', '').correct, true);
  assert.equal(demoEvaluate(q, '6/2', '').correct, true);
  assert.equal(demoEvaluate(q, 'maybe 3 or 4', '').correct, false);
});
test('demo generates varying, independently verifiable equations', () => {
  for (const name of [
    'Balancing equations',
    'Distributive property',
    'Negative signs',
  ]) {
    const a = demoQuestion({ ...concept, name }, 0),
      b = demoQuestion({ ...concept, name }, 1);
    assert.notEqual(a.prompt, b.prompt);
    assert.equal(demoEvaluate(a, a.answer, '').correct, true);
  }
});
test('misconception evidence is retained across correct responses', () => {
  const c = updateConcept(
    { ...concept, misconceptions: ['Sign error'] },
    { correct: true, misconception: null },
  );
  assert.deepEqual(c.misconceptions, ['Sign error']);
});
