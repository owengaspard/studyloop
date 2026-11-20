import test from 'node:test';
import assert from 'node:assert/strict';
import { isMastered, taskPolicy, tutorCandidates } from '../shared/tutoring.js';
import { updateConcept } from '../server/learning.js';
const initial = {
  id: 'a',
  name: 'Balancing equations',
  mastery: 0,
  streak: 0,
  attempts: 0,
  misconceptions: [],
};
test('an error leads to guided repair and a successful repair leads to transfer', () => {
  let c = updateConcept(
    initial,
    { correct: false, misconception: 'Only changed one side' },
    { kind: 'independent' },
  );
  assert.equal(taskPolicy(c).kind, 'guided');
  assert.ok(taskPolicy(c).actions.includes('guided_step'));
  c = updateConcept(
    c,
    { correct: true, misconception: null },
    { kind: 'guided' },
  );
  assert.equal(c.streak, 0);
  assert.equal(taskPolicy(c).kind, 'transfer');
  assert.equal(isMastered(c), false);
});
test('mastery requires three independent correct answers including transfer', () => {
  let c = initial;
  for (let i = 0; i < 3; i++)
    c = updateConcept(c, { correct: true }, { kind: 'independent' });
  assert.equal(c.streak, 3);
  assert.equal(isMastered(c), false);
  assert.ok(c.mastery < 0.8);
  c = updateConcept(c, { correct: true }, { kind: 'transfer' });
  assert.equal(isMastered(c), true);
  c = updateConcept(
    c,
    { correct: false, misconception: 'Sign error' },
    { kind: 'transfer' },
  );
  assert.equal(isMastered(c), false);
  assert.equal(taskPolicy(c).kind, 'guided');
});
test('hints do not count as independent evidence and force a transfer check', () => {
  const c = updateConcept(
    { ...initial, streak: 2, mastery: 0.65 },
    { correct: true },
    { kind: 'independent', hintUsed: true },
  );
  assert.equal(c.streak, 2);
  assert.equal(c.transferPassed, false);
  assert.equal(isMastered(c), false);
  assert.equal(taskPolicy(c).kind, 'transfer');
});
test('legacy high scores need transfer evidence without losing history', () => {
  const c = { ...initial, attempts: 8, mastery: 0.85, streak: 3 };
  assert.equal(isMastered(c), false);
  assert.equal(taskPolicy(c).kind, 'transfer');
  const updated = updateConcept(c, { correct: true }, { kind: 'transfer' });
  assert.equal(updated.attempts, 9);
  assert.equal(isMastered(updated), true);
});
test('repair candidates take priority over unrelated unseen concepts', () => {
  const repair = { ...initial, attempts: 1, needsRepair: true };
  const unseen = { ...initial, id: 'b' };
  assert.deepEqual(
    tutorCandidates([unseen, repair]).map((c) => c.id),
    ['a'],
  );
});
