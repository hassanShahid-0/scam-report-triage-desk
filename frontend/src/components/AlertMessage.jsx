const ICON = { danger: 'exclamation-octagon', warning: 'exclamation-triangle', success: 'check-circle', info: 'info-circle' };

/** Inline alert; errors are announced immediately (role="alert"). */
export default function AlertMessage({ variant = 'danger', title, children, onClose, className = '' }) {
  if (!children && !title) return null;
  return (
    <div className={`alert alert-${variant} d-flex gap-2 align-items-start ${className}`} role={variant === 'danger' ? 'alert' : 'status'}>
      <i className={`bi bi-${ICON[variant] ?? 'info-circle'} mt-1`} aria-hidden="true" />
      <div className="flex-grow-1">
        {title && <strong className="d-block">{title}</strong>}
        {children}
      </div>
      {onClose && <button type="button" className="btn-close" aria-label="Dismiss" onClick={onClose} />}
    </div>
  );
}
