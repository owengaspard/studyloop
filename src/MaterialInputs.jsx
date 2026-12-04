import { useRef, useState } from 'react';
import { MAX_SOURCE_CHARACTERS } from '../shared/limits.js';
import { Upload, FileText, Video, LoaderCircle, Plus } from 'lucide-react';
const modes = [
  ['file', 'Upload files', Upload],
  ['text', 'Paste text', FileText],
  ['youtube', 'YouTube video', Video],
];
export default function MaterialInputs({
  busy,
  onUpload,
  onAdd,
  full,
  scopeLabel = 'course',
}) {
  const [mode, setMode] = useState('file'),
    [textTitle, setTextTitle] = useState(''),
    [text, setText] = useState(''),
    [videoUrl, setVideoUrl] = useState(''),
    [videoTitle, setVideoTitle] = useState('');
  const fileRef = useRef(null);
  async function saveText(e) {
    e.preventDefault();
    if (await onAdd('text', { title: textTitle, text })) {
      setTextTitle('');
      setText('');
    }
  }
  async function saveVideo(e) {
    e.preventDefault();
    if (await onAdd('youtube', { url: videoUrl, title: videoTitle })) {
      setVideoUrl('');
      setVideoTitle('');
    }
  }
  function choose(next) {
    setMode(next);
  }
  function keyboard(e, index) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? modes.length - 1
          : (index + (e.key === 'ArrowRight' ? 1 : modes.length - 1)) %
            modes.length;
    choose(modes[next][0]);
    document.getElementById(`source-tab-${modes[next][0]}`)?.focus();
  }
  return (
    <div className="source-inputs">
      <div
        className="source-tabs"
        role="tablist"
        aria-label={`Add ${scopeLabel} material`}
      >
        {modes.map(([id, label, Icon], i) => (
          <button
            key={id}
            id={`source-tab-${id}`}
            role="tab"
            aria-selected={mode === id}
            aria-controls="source-input-panel"
            tabIndex={mode === id ? 0 : -1}
            disabled={!!busy}
            onClick={() => choose(id)}
            onKeyDown={(e) => keyboard(e, i)}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}
      </div>
      <div
        className="source-panel"
        id="source-input-panel"
        role="tabpanel"
        aria-labelledby={`source-tab-${mode}`}
      >
        {full && (
          <p className="source-limit" role="status">
            This {scopeLabel} has reached its limit of 10 sources.
          </p>
        )}
        {mode === 'file' && (
          <>
            <button
              className="upload-zone"
              onClick={() => fileRef.current.click()}
              disabled={!!busy || full}
            >
              <Upload size={27} />
              <strong>
                {busy === 'Reading files'
                  ? 'Reading your files…'
                  : 'Choose files'}
              </strong>
              <span>
                TXT, Markdown, text-based PDF, or PowerPoint (.pptx) · Up to 10
                MB per file
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.md,.pdf,.pptx"
              multiple
              onChange={onUpload}
              hidden
            />
          </>
        )}
        {mode === 'text' && (
          <form onSubmit={saveText} className="source-form">
            <label htmlFor="notes-title">Notes title</label>
            <input
              id="notes-title"
              value={textTitle}
              onChange={(e) => setTextTitle(e.target.value)}
              placeholder="e.g. Chapter 3: cell division"
              maxLength={160}
              required
              disabled={!!busy}
            />
            <label htmlFor="notes-text">Paste your notes</label>
            <textarea
              id="notes-text"
              rows={7}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste lecture notes, a study guide, or a video transcript…"
              maxLength={MAX_SOURCE_CHARACTERS}
              minLength={20}
              required
              disabled={!!busy}
            />
            <div className="source-form-footer">
              <small>
                {text.length.toLocaleString()} /{' '}
                {MAX_SOURCE_CHARACTERS.toLocaleString()} characters · Minimum 20
              </small>
              <button
                className="primary"
                disabled={
                  !!busy || full || !textTitle.trim() || text.trim().length < 20
                }
              >
                {busy === 'Saving notes' ? (
                  <>
                    <LoaderCircle className="spin" size={16} />
                    Saving notes…
                  </>
                ) : (
                  <>
                    <Plus size={16} />
                    Save notes
                  </>
                )}
              </button>
            </div>
          </form>
        )}
        {mode === 'youtube' && (
          <form onSubmit={saveVideo} className="source-form">
            <p className="source-help">
              Import a video’s available captions as study material. This step
              does not use AI credits.
            </p>
            <label htmlFor="youtube-url">YouTube link</label>
            <input
              id="youtube-url"
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=…"
              maxLength={2048}
              required
              disabled={!!busy}
            />
            <label htmlFor="youtube-title">
              Video title <span className="optional-label">Optional</span>
            </label>
            <input
              id="youtube-title"
              value={videoTitle}
              onChange={(e) => setVideoTitle(e.target.value)}
              placeholder="e.g. Understanding linear equations"
              maxLength={160}
              disabled={!!busy}
            />
            <div className="source-form-footer">
              <small>Captions may be automatic and can contain errors.</small>
              <button
                className="primary"
                disabled={!!busy || full || !videoUrl.trim()}
              >
                {busy === 'Importing transcript' ? (
                  <>
                    <LoaderCircle className="spin" size={16} />
                    Importing…
                  </>
                ) : (
                  <>
                    <Video size={16} />
                    Import transcript
                  </>
                )}
              </button>
            </div>
            <div className="transcript-fallback">
              <span>
                If captions aren’t available or YouTube blocks access,
              </span>{' '}
              <button
                type="button"
                disabled={!!busy}
                onClick={() => {
                  if (!textTitle) setTextTitle(videoTitle);
                  choose('text');
                }}
              >
                paste the transcript instead.
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
