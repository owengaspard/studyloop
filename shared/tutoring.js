// Shared by server policy and UI. This is an evidence rule, not a learning probability.
export function isMastered(concept) {
  return concept.mastery >= 0.8 && concept.transferPassed === true;
}
export function taskPolicy(concept) {
  const legacyRepair =
    concept.attempts > 0 &&
    concept.streak === 0 &&
    concept.misconceptions?.length > 0;
  if (concept.needsRepair ?? legacyRepair)
    return {
      kind: 'guided',
      actions: ['worked_example', 'guided_step', 'error_analysis'],
    };
  if (
    concept.pendingTransfer ||
    (!concept.transferPassed && (concept.streak >= 2 || concept.mastery >= 0.8))
  )
    return { kind: 'transfer', actions: ['transfer'] };
  return {
    kind: 'independent',
    actions: [concept.attempts === 0 ? 'diagnose' : 'verify'],
  };
}
export function tutorCandidates(concepts) {
  const eligible = concepts.filter((c) => !isMastered(c));
  const repairs = eligible.filter((c) => taskPolicy(c).kind === 'guided');
  if (repairs.length) return repairs;
  const checks = eligible.filter((c) => taskPolicy(c).kind === 'transfer');
  return checks.length ? checks : eligible;
}
export function taskLabel(task) {
  const action = task?.plan?.action || task?.action;
  return (
    {
      diagnose: 'Check understanding',
      verify: 'Independent practice',
      transfer: 'New application',
      worked_example: 'Guided example',
      guided_step: 'Guided correction',
      error_analysis: 'Find and fix a mistake',
      remediate: 'Guided correction',
    }[action] || 'Independent practice'
  );
}
