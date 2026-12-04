import { useEffect, useId, useRef, useState } from 'react';
import './course-manager.css';

export default function CourseManager({
  course,
  busy,
  onAction,
  mode = 'settings',
}) {
  const [name, setName] = useState(course.name);
  const [confirmation, setConfirmation] = useState('');
  const [prompt, setPrompt] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef(null);
  const id = useId();
  const disabled = Boolean(busy || pending);

  useEffect(() => {
    setName(course.name);
  }, [course.id, course.name]);
  useEffect(() => {
    setPrompt(null);
    setConfirmation('');
    setError('');
    dialog.current?.close();
  }, [course.id]);
  useEffect(() => {
    if (prompt && !dialog.current?.open) dialog.current?.showModal();
  }, [prompt]);

  function close() {
    dialog.current?.close();
    setPrompt(null);
    setConfirmation('');
    setError('');
  }
  function ask(action, material) {
    setError('');
    setConfirmation('');
    setPrompt({ action, material });
  }
  async function act(action, body) {
    if (disabled) return;
    setPending(true);
    setError('');
    try {
      const ok = await onAction(action, body);
      if (ok) {
        if (prompt) close();
      } else {
        setError(
          'This change could not be saved. Your entries are still here; please try again.',
        );
      }
    } catch (err) {
      setError(
        err.message || 'This change could not be saved. Please try again.',
      );
    } finally {
      setPending(false);
    }
  }
  const removing = prompt?.action === 'remove-source';
  const deleting = prompt?.action === 'delete';
  const dialogTitle = removing
    ? 'Remove source?'
    : deleting
      ? 'Delete course?'
      : 'Reset practice?';

  return (
    <section
      className="course-manager"
      aria-label={mode === 'sources' ? 'Saved materials' : 'Course settings'}
      aria-busy={disabled}
    >
      {error && !prompt && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {mode === 'settings' && (
        <>
          <div className="cm-card">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                act('rename', { name: name.trim() });
              }}
            >
              <label htmlFor={`${id}-name`}>Course name</label>
              <div className="cm-rename">
                <input
                  id={`${id}-name`}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={100}
                  disabled={disabled}
                />
                <button
                  className="primary"
                  disabled={
                    disabled || !name.trim() || name.trim() === course.name
                  }
                >
                  Rename course
                </button>
              </div>
            </form>
          </div>
        </>
      )}
      {mode === 'sources' && (
        <div className="cm-card">
          <h3>Saved materials</h3>
          {course.materials?.length ? (
            <ul className="cm-sources">
              {course.materials.map((material) => (
                <li key={material.id}>
                  <div>
                    <strong>{material.name}</strong>
                    <small>
                      {material.kind === 'youtube'
                        ? 'YouTube transcript'
                        : material.kind === 'text'
                          ? 'Pasted notes'
                          : 'Document'}{' '}
                      · {material.characters.toLocaleString()} characters
                    </small>
                    {material.sourceUrl && (
                      <a
                        className="material-source-link"
                        href={material.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Watch video
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    className="cm-secondary"
                    disabled={disabled}
                    onClick={() => ask('remove-source', material)}
                    aria-label={`Remove ${material.name}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="cm-description">No sources added yet.</p>
          )}
          {course.sourcesChanged && !course.scope && (
            <div className="cm-stale" role="status">
              <strong>Update topics from your materials</strong>
              <p>
                Include new topics and archive removed ones. Existing progress
                is kept for matching topics; a fresh independent check is
                required.
              </p>
              <button
                type="button"
                className="primary"
                disabled={disabled || !course.materials.length}
                onClick={() => act('rebuild', {})}
              >
                Update topics
              </button>
            </div>
          )}
        </div>
      )}
      {mode === 'settings' && (
        <>
          <div className="cm-card cm-row">
            <div>
              <h3>Export learning record</h3>
              <p className="cm-description">
                Download your topics, answers, and tutor decisions as a JSON
                file.
              </p>
            </div>
            <a
              className="cm-secondary"
              href={`/api/courses/${encodeURIComponent(course.id)}/export`}
              download
            >
              Export record
            </a>
          </div>
          <div className="cm-card">
            <div className="cm-row">
              <div>
                <h3>Reset practice</h3>
                <p className="cm-description">
                  Clear practice history and progress while keeping your course
                  materials. This does not reset your API spending budget.
                </p>
              </div>
              <button
                type="button"
                className="cm-secondary"
                disabled={disabled}
                onClick={() => ask('reset')}
              >
                Reset practice
              </button>
            </div>
            <div className="cm-row cm-delete-row">
              <div>
                <h3>Delete course</h3>
                <p className="cm-description">
                  Permanently delete this course, its sources and learning
                  history.
                </p>
              </div>
              <button
                type="button"
                className="cm-danger"
                disabled={disabled}
                onClick={() => ask('delete')}
              >
                Delete course
              </button>
            </div>
          </div>
        </>
      )}
      <dialog
        ref={dialog}
        className="cm-dialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        onCancel={(event) => {
          if (disabled) event.preventDefault();
          else close();
        }}
      >
        {prompt && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!removing && confirmation !== course.name) return;
              act(
                prompt.action,
                removing
                  ? { materialId: prompt.material.id }
                  : { confirmation },
              );
            }}
          >
            <h2 id={`${id}-title`}>{dialogTitle}</h2>
            <p id={`${id}-description`}>
              {removing ? (
                <>
                  Remove <strong>{prompt.material.name}</strong> from future
                  retrieval? Saved excerpts in past answer evidence will be
                  retained. Rebuild the topic map afterward to reflect the
                  remaining sources.
                </>
              ) : deleting ? (
                <>
                  This permanently deletes <strong>{course.name}</strong>, its
                  sources and learning history. This cannot be undone.
                </>
              ) : (
                <>
                  This clears practice history and progress for{' '}
                  <strong>{course.name}</strong>. Your materials stay available,
                  and the API spending budget is not reset.
                </>
              )}
            </p>
            {!removing && (
              <>
                <label htmlFor={`${id}-confirmation`}>
                  Type the course name “{course.name}” to confirm
                </label>
                <input
                  id={`${id}-confirmation`}
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  autoComplete="off"
                  disabled={disabled}
                  required
                />
              </>
            )}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <div className="cm-dialog-actions">
              <button
                type="button"
                className="cm-secondary"
                autoFocus
                disabled={disabled}
                onClick={close}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="cm-danger"
                disabled={
                  disabled || (!removing && confirmation !== course.name)
                }
              >
                {pending
                  ? 'Saving…'
                  : removing
                    ? 'Remove source'
                    : deleting
                      ? 'Delete course'
                      : 'Reset practice'}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  );
}
