import { useEffect, useMemo, useState } from 'react';
import { draftKey, pruneDrafts, readDraft, saveDraft } from './drafts.js';

// Access inside try/catch in the storage helpers, including restricted browsers.
const storage = {
  getItem: (key) => window.localStorage.getItem(key),
  setItem: (key, value) => window.localStorage.setItem(key, value),
  removeItem: (key) => window.localStorage.removeItem(key),
  get length() {
    return window.localStorage.length;
  },
  key: (index) => window.localStorage.key(index),
};

export default function useAnswerDraft(courseId, questionId) {
  const key = draftKey(courseId, questionId);
  const initial = useMemo(() => ({ key, ...readDraft(storage, key) }), [key]);
  const [edited, setEdited] = useState({});
  const draft = edited[key] || initial;
  useEffect(() => {
    pruneDrafts(storage, courseId, questionId);
    setEdited((old) =>
      Object.fromEntries(
        Object.entries(old).filter(
          ([savedKey, value]) =>
            value.courseId !== courseId || savedKey === key,
        ),
      ),
    );
  }, [courseId, questionId, key]);
  function update(field, value) {
    const next = { ...draft, courseId, [field]: value };
    next.status = saveDraft(storage, key, next);
    setEdited((old) => ({ ...old, [key]: next }));
  }
  return {
    answer: draft.answer,
    work: draft.work,
    draftStatus: draft.status,
    setAnswer: (value) => update('answer', value),
    setWork: (value) => update('work', value),
    clearCourseDrafts: (id) => {
      pruneDrafts(storage, id);
      setEdited((old) =>
        Object.fromEntries(
          Object.entries(old).filter(([, value]) => value.courseId !== id),
        ),
      );
    },
  };
}
