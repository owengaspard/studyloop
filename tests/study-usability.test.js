import test from 'node:test';
import assert from 'node:assert/strict';
import { draftKey, readDraft, saveDraft, pruneDrafts } from '../src/drafts.js';
import {
  learningMilestone,
  nextLearningStep,
  topicEvidence,
} from '../src/learning-status.js';
const memory = () => {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i],
  };
};
test('drafts survive course changes and are scoped to the pending question', () => {
  const storage = memory(),
    keyA = draftKey('a', 'q1'),
    keyB = draftKey('b', 'q1');
  saveDraft(storage, keyA, { answer: 'My answer', work: 'Reasoning 😃' });
  saveDraft(storage, keyB, { answer: 'Another course', work: '' });
  pruneDrafts(storage, 'b', 'q1');
  assert.equal(readDraft(storage, keyA).work, 'Reasoning 😃');
  assert.equal(readDraft(storage, keyB).answer, 'Another course');
  pruneDrafts(storage, 'a', 'q2');
  assert.equal(readDraft(storage, keyA).answer, '');
  assert.equal(readDraft(storage, keyB).answer, 'Another course');
  pruneDrafts(storage, 'b');
  assert.equal(storage.length, 0);
});
test('draft failures are nonfatal and empty or malformed drafts cannot restore stale text', () => {
  const storage = memory(),
    key = draftKey('a', 'q');
  storage.setItem(key, JSON.stringify({ answer: 12, work: '' }));
  assert.equal(readDraft(storage, key).answer, '');
  saveDraft(storage, key, { answer: '', work: '' });
  assert.equal(storage.getItem(key), null);
  const blocked = {
    getItem() {
      throw Error('blocked');
    },
    setItem() {
      throw Error('full');
    },
  };
  assert.equal(readDraft(blocked, key).status, 'unavailable');
  assert.equal(
    saveDraft(blocked, key, { answer: 'Saved in memory', work: '' }),
    'unavailable',
  );
});
test('milestones acknowledge assistance and transfer without awarding mastery', () => {
  const topic = {
    id: 't',
    attempts: 2,
    streak: 0,
    mastery: 0.1,
    transferPassed: false,
  };
  const guided = {
    conceptId: 't',
    kind: 'guided',
    feedback: { correct: true },
  };
  const course = { concepts: [topic], attempts: [guided] };
  assert.equal(learningMilestone(course), 'Correction completed');
  assert.match(nextLearningStep(guided, topic), /independently/);
  assert.match(topicEvidence(topic), /0\/3.*pending/);
  course.attempts = [{ ...guided, hintUsed: true, kind: 'transfer' }];
  assert.equal(learningMilestone(course), 'Assisted practice completed');
  course.attempts = [{ ...guided, kind: 'transfer' }];
  assert.equal(learningMilestone(course), 'New application passed');
  topic.mastery = 0.85;
  topic.transferPassed = true;
  assert.equal(learningMilestone(course), 'Topic mastered');
});
test('new-topic milestones do not borrow achievements from the previous topic', () => {
  const course = {
    concepts: [{ id: 'b' }],
    question: { conceptId: 'b', kind: 'independent' },
    attempts: [{ conceptId: 'a', kind: 'guided', feedback: { correct: true } }],
  };
  assert.equal(learningMilestone(course), 'Start with a diagnostic');
  assert.match(
    nextLearningStep({ feedback: { correct: false } }),
    /guided correction/,
  );
});

test('question copy removes only redundant task prefixes', async () => {
  const { questionText } = await import('../shared/question-copy.js');
  assert.equal(
    questionText('Guided repair (short answer): Explain encapsulation.'),
    'Explain encapsulation.',
  );
  assert.equal(
    questionText('Transfer check: What is the total?'),
    'What is the total?',
  );
  assert.equal(
    questionText('A student says "Guided repair: subtract 4." Is it valid?'),
    'A student says "Guided repair: subtract 4." Is it valid?',
  );
  assert.equal(questionText('Find x: x + 4 = 7'), 'Find x: x + 4 = 7');
});
