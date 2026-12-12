import { useRef, useState } from 'react';
import { MAX_UPLOAD_MB } from '../utils/constants';
import { formatBytes } from '../utils/format';
import { validateFile } from '../utils/validation';

/** Drag-and-drop or click-to-browse file picker with type and size checks before upload. */
export default function FileDropzone({ files, onChange, max = 5, disabled = false, label = 'Attach files' }) {
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState([]);

  const accept = (list) => {
    const next = [...files];
    const problems = [];
    for (const file of Array.from(list)) {
      const problem = validateFile(file);
      if (problem) problems.push(problem);
      else if (next.length >= max) problems.push(`${file.name}: you can attach up to ${max} files at a time`);
      else next.push(file);
    }
    setErrors(problems);
    onChange(next);
  };

  return (
    <div className="mb-3">
      <span className="form-label fw-semibold d-block" id="evidence-label">{label}</span>
      <div
        className={`dropzone ${dragging ? 'is-dragging' : ''}`}
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-labelledby="evidence-label"
        aria-describedby="evidence-hint"
        onClick={() => !disabled && input.current?.click()}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), input.current?.click())}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) accept(e.dataTransfer.files);
        }}
      >
        <i className="bi bi-cloud-arrow-up fs-3 text-muted-strong" aria-hidden="true" />
        <p className="mb-0 fw-semibold">Drop screenshots or receipts here, or click to choose</p>
        <p className="small text-muted-strong mb-0" id="evidence-hint">PNG, JPG or PDF, up to {MAX_UPLOAD_MB} MB each</p>
        <input ref={input} type="file" className="d-none" multiple accept=".png,.jpg,.jpeg,.pdf,image/png,image/jpeg,application/pdf" onChange={(e) => { accept(e.target.files); e.target.value = ''; }} />
      </div>
      {errors.length > 0 && (
        <ul className="text-danger small mt-2 mb-0" role="alert">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}
      {files.length > 0 && (
        <ul className="list-group mt-2">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="list-group-item d-flex justify-content-between align-items-center">
              <span className="text-truncate"><i className="bi bi-paperclip me-2" aria-hidden="true" />{f.name} <span className="text-muted-strong small">({formatBytes(f.size)})</span></span>
              <button type="button" className="btn btn-sm btn-link text-danger" onClick={() => onChange(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.name}`}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
