/** A request can fail after the server commits. Reconcile before asking for a retry. */
export async function submitWithRecovery(request, courseId, submission) {
  try {
    return await request(`/courses/${courseId}/answer`, submission);
  } catch (originalError) {
    try {
      const course = await request(`/courses/${courseId}`);
      const saved = course.attempts.find(
        (a) => a.questionId === submission.questionId,
      );
      if (saved) return { course, feedback: saved.feedback };
    } catch {
      /* Preserve the original actionable error if recovery also fails. */
    }
    throw originalError;
  }
}
