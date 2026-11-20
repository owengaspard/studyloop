/** Mastery is a transparent demonstration heuristic, not a calibrated probability. */
export function selectConcept(concepts) {
  return [...concepts].sort(
    (a, b) =>
      (a.attempts === 0 ? 0 : 1) - (b.attempts === 0 ? 0 : 1) ||
      a.mastery - b.mastery ||
      a.attempts - b.attempts,
  )[0];
}
export function updateConcept(
  concept,
  evaluation,
  { kind = 'independent', hintUsed = false } = {},
) {
  const assisted = kind === 'guided' || hintUsed;
  const qualified = evaluation.correct && !assisted;
  const streak = !evaluation.correct
    ? 0
    : qualified
      ? concept.streak + 1
      : concept.streak;
  const transferPassed =
    !evaluation.correct || assisted
      ? false
      : kind === 'transfer'
        ? true
        : Boolean(concept.transferPassed);
  const mastery = !evaluation.correct
    ? Math.max(0.1, concept.mastery - 0.3)
    : assisted
      ? Math.min(0.75, concept.mastery)
      : transferPassed && streak >= 3
        ? Math.min(0.95, 0.85 + (streak - 3) * 0.02)
        : Math.min(0.75, 0.25 + streak * 0.2);
  return {
    ...concept,
    streak,
    mastery,
    transferPassed,
    attempts: concept.attempts + 1,
    independentCorrect: (concept.independentCorrect || 0) + (qualified ? 1 : 0),
    interventions: (concept.interventions || 0) + (kind === 'guided' ? 1 : 0),
    needsRepair: !evaluation.correct,
    pendingTransfer:
      evaluation.correct && assisted
        ? true
        : qualified && kind === 'transfer'
          ? false
          : Boolean(concept.pendingTransfer),
    lastTaskKind: kind,
    lastAssisted: assisted,
    misconceptions: [
      ...new Set([
        ...concept.misconceptions,
        ...(!evaluation.correct && evaluation.misconception
          ? [evaluation.misconception]
          : []),
      ]),
    ].slice(-8),
  };
}
export const algebraConcepts = [
  'Balancing equations',
  'Distributive property',
  'Negative signs',
];
export function demoQuestion(concept, index = 0) {
  const x = 3 + (index % 9),
    a = 2 + (index % 4),
    b = 4 + (index % 5);
  if (concept.name === 'Distributive property')
    return {
      prompt: `Solve for x: ${a}(x + ${b}) = ${a * (x + b)}`,
      answer: String(x),
      hint: 'Distribute the multiplier to every term inside the parentheses, or divide both sides first.',
      solution: `Divide both sides by ${a} to get x + ${b} = ${x + b}. Subtract ${b} from both sides: x = ${x}.`,
    };
  if (concept.name === 'Negative signs')
    return {
      prompt: `Solve for x: −${a}x + ${b} = ${-a * x + b}`,
      answer: String(x),
      hint: 'Undo addition first. When you divide by a negative number, track the sign on both sides.',
      solution: `Subtract ${b} from both sides: −${a}x = ${-a * x}. Divide both sides by −${a}: x = ${x}.`,
    };
  return {
    prompt: `Solve for x: ${a}x + ${b} = ${a * x + b}`,
    answer: String(x),
    hint: 'Use the same inverse operation on both sides. Undo addition before multiplication.',
    solution: `Subtract ${b} from both sides: ${a}x = ${a * x}. Divide both sides by ${a}: x = ${x}.`,
  };
}
function numericAnswer(value) {
  const clean = String(value)
    .trim()
    .replace(/^x\s*=\s*/i, '')
    .replace(/−/g, '-');
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(clean)) return Number(clean);
  const fraction = clean.match(/^([+-]?\d+)\s*\/\s*([+-]?\d+)$/);
  return fraction && Number(fraction[2]) !== 0
    ? Number(fraction[1]) / Number(fraction[2])
    : NaN;
}
export function demoEvaluate(question, answer, work) {
  const correct =
    Math.abs(numericAnswer(answer) - numericAnswer(question.answer)) < 1e-8;
  return {
    correct,
    errorType: correct ? 'none' : 'uncertain',
    confidence: correct ? 'supported' : 'tentative',
    feedback: correct
      ? 'Your final answer is correct. Try another variation to check that the method transfers.'
      : 'The final answer does not satisfy this equation. Compare your steps with the worked solution, then try a related problem.',
    misconception: correct
      ? null
      : /−/.test(question.prompt)
        ? 'Possible sign-handling error; confirm with another question.'
        : question.prompt?.includes('(')
          ? 'Possible distribution or inverse-operation error; confirm with another question.'
          : 'Possible inverse-operation error; confirm with another question.',
    evidence: correct
      ? `Submitted ${answer}; matches the independently computed answer.`
      : `Submitted ${answer}; expected ${question.answer}. ${work ? 'Working was saved, but the offline evaluator does not interpret it.' : 'No working supplied.'}`,
    solution: question.solution,
  };
}
