import test from 'node:test';
import assert from 'node:assert/strict';
import { submitWithRecovery } from '../src/study-api.js';
test('recovers feedback if the saved-answer response was lost', async () => {
  const feedback = { correct: true, feedback: 'Correct' };
  const course = { attempts: [{ questionId: 'q', feedback }] };
  const request = async (path, body) => {
    if (body) throw new Error('Network response lost');
    return course;
  };
  const result = await submitWithRecovery(request, 'c', {
    questionId: 'q',
    answer: '3',
  });
  assert.equal(result.feedback, feedback);
  assert.equal(result.course, course);
});
test('preserves the original error when no answer was committed', async () => {
  const request = async (path, body) => {
    if (body) throw new Error('Provider unavailable');
    return { attempts: [] };
  };
  await assert.rejects(
    () => submitWithRecovery(request, 'c', { questionId: 'q' }),
    /Provider unavailable/,
  );
});
