import { isMastered } from '../shared/tutoring.js';

export function learningMilestone(course) {
  const topicId =
    course.question?.conceptId || course.attempts.at(-1)?.conceptId;
  const topic = course.concepts.find((c) => c.id === topicId);
  const latest = course.attempts.filter((a) => a.conceptId === topicId).at(-1);
  if (topic && isMastered(topic)) return 'Topic mastered';
  if (latest?.feedback.correct) {
    if (latest.hintUsed) return 'Assisted practice completed';
    if (latest.kind === 'guided') return 'Correction completed';
    if (latest.kind === 'transfer') return 'New application passed';
    return 'Independent answer correct';
  }
  if (course.question?.kind === 'guided') return 'Building understanding';
  if (course.question?.kind === 'transfer') return 'Trying a new application';
  return latest ? 'Finding what to practice' : 'Start with a diagnostic';
}

export function nextLearningStep(attempt, topic) {
  if (!attempt?.feedback.correct)
    return 'Next for this topic: work through a guided correction.';
  if (attempt.kind === 'guided' || attempt.hintUsed)
    return 'Next for this topic: try a new problem independently.';
  if (topic && isMastered(topic))
    return 'Initial mastery reached. Review later to check retention.';
  return 'Next: continue independent practice to build consistent understanding.';
}

export function topicEvidence(topic) {
  if (!topic.attempts) return 'Not assessed yet';
  return `${topic.streak || 0}/3 independent correct in a row · new application ${topic.transferPassed ? 'passed' : 'pending'}`;
}
