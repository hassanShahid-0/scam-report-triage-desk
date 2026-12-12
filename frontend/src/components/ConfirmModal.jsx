import { useEffect, useRef } from 'react';

/** Accessible confirmation dialog (focus moves in, Escape cancels). */
export default function ConfirmModal({
  show,
  title,
  children,
  confirmLabel = 'Confirm',
  confirmVariant = 'danger',
  busy = false,
  onConfirm,
  onCancel,
  confirmDisabled = false,
}) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!show) return undefined;
    const previous = document.activeElement;
    cancelRef.current?.focus();
    const onKey = (e) => e.key === 'Escape' && !busy && onCancel();
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
      previous?.focus?.();
    };
  }, [show, busy, onCancel]);

  if (!show) return null;
  return (
    <div className="modal d-block" tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="confirm-title" onMouseDown={(e) => e.target === e.currentTarget && !busy && onCancel()}>
      <div className="modal-dialog modal-dialog-centered">
        <div className="modal-content">
          <div className="modal-header">
            <h2 className="modal-title h5" id="confirm-title">{title}</h2>
            <button type="button" className="btn-close" aria-label="Close" onClick={onCancel} disabled={busy} />
          </div>
          <div className="modal-body">{children}</div>
          <div className="modal-footer">
            <button type="button" ref={cancelRef} className="btn btn-outline-secondary" onClick={onCancel} disabled={busy}>
              Cancel
            </button>
            <button type="button" className={`btn btn-${confirmVariant}`} onClick={onConfirm} disabled={busy || confirmDisabled}>
              {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
