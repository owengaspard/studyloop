const prefix = 'studyloop:draft:v1:';
export const draftKey = (courseId, questionId) =>
  courseId && questionId
    ? `${prefix}${encodeURIComponent(courseId)}:${encodeURIComponent(questionId)}`
    : null;

export function readDraft(storage, key) {
  if (!key) return { answer: '', work: '', status: '' };
  try {
    const raw = storage.getItem(key);
    if (!raw) return { answer: '', work: '', status: '' };
    const data = JSON.parse(raw);
    if (
      typeof data.answer !== 'string' ||
      typeof data.work !== 'string' ||
      data.answer.length > 4000 ||
      data.work.length > 8000
    ) {
      storage.removeItem(key);
      return { answer: '', work: '', status: '' };
    }
    return { answer: data.answer, work: data.work, status: 'restored' };
  } catch {
    return { answer: '', work: '', status: 'unavailable' };
  }
}
export function saveDraft(storage, key, value) {
  if (!key) return '';
  try {
    if (!value.answer && !value.work) storage.removeItem(key);
    else
      storage.setItem(
        key,
        JSON.stringify({ answer: value.answer, work: value.work }),
      );
    return value.answer || value.work ? 'saved' : '';
  } catch {
    return 'unavailable';
  }
}
export function pruneDrafts(storage, courseId, questionId = null) {
  if (!courseId) return;
  try {
    const coursePrefix = `${prefix}${encodeURIComponent(courseId)}:`;
    const keep = draftKey(courseId, questionId);
    const keys = Array.from({ length: storage.length }, (_, i) =>
      storage.key(i),
    );
    for (const key of keys)
      if (key?.startsWith(coursePrefix) && key !== keep)
        storage.removeItem(key);
  } catch {
    /* Draft failure must never prevent studying or submitting. */
  }
}
