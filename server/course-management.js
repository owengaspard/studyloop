export function discardPending(course) {
  const answered = new Set(course.attempts.map((a) => a.questionId));
  course.questions = course.questions.filter((q) => answered.has(q.id));
}
export function markSourcesChanged(course) {
  course.materialRevision = (course.materialRevision || 0) + 1;
  discardPending(course);
}
export function reconcileConcepts(course, fresh) {
  const previous = [...course.concepts, ...(course.archivedConcepts || [])];
  const byName = new Map(
    previous
      .filter((c) => !c.examObjective)
      .map((c) => [c.name.trim().toLowerCase(), c]),
  );
  const examConcepts = course.concepts.filter((c) => c.examObjective);
  course.concepts = fresh.map((c) => {
    const old = byName.get(c.name.trim().toLowerCase());
    return old
      ? {
          ...c,
          ...old,
          name: c.name,
          description: c.description,
          transferPassed: false,
          pendingTransfer: true,
        }
      : c;
  });
  course.concepts.push(
    ...examConcepts.filter((c) => !course.concepts.some((k) => k.id === c.id)),
  );
  const active = new Set(course.concepts.map((c) => c.id));
  course.archivedConcepts = previous.filter(
    (c, i, all) =>
      !active.has(c.id) && all.findIndex((other) => other.id === c.id) === i,
  );
  discardPending(course);
}
export function resetStudy(course) {
  course.concepts = course.concepts.map((c) => ({
    ...c,
    mastery: 0,
    streak: 0,
    attempts: 0,
    misconceptions: [],
    transferPassed: false,
    pendingTransfer: false,
    needsRepair: false,
    independentCorrect: 0,
    interventions: 0,
  }));
  course.attempts = [];
  course.questions = [];
  course.archivedConcepts = [];
}
export function learningRecord(course) {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    course: { id: course.id, name: course.name, createdAt: course.createdAt },
    masteryRule:
      'Three consecutive independent correct answers including a transfer check; guided and hinted answers do not count. Prototype estimate, not validated mastery.',
    sources: course.materials.map(({ text, ...source }) => ({
      ...source,
      characters: text.length,
    })),
    exam: course.exam || null,
    concepts: course.concepts,
    archivedConcepts: course.archivedConcepts || [],
    attempts: course.attempts,
    decisions: course.logs,
  };
}
