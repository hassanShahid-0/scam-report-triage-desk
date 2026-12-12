/** Empty state: tells the user what to do next. */
export function EmptyState({ icon = 'inbox', title, children, action }) {
  return (
    <div className="empty-state">
      <i className={`bi bi-${icon}`} aria-hidden="true" />
      <p className="fw-semibold text-dark mt-2 mb-1">{title}</p>
      {children && <p className="mb-3 small">{children}</p>}
      {action}
    </div>
  );
}

/** Error state with a retry button. */
export function ErrorState({ error, onRetry }) {
  return (
    <div className="empty-state" role="alert">
      <i className="bi bi-exclamation-triangle text-danger" aria-hidden="true" />
      <p className="fw-semibold text-dark mt-2 mb-1">This could not be loaded</p>
      <p className="mb-3 small">{error?.message ?? 'Something went wrong.'}</p>
      {onRetry && (
        <button type="button" className="btn btn-outline-primary btn-sm" onClick={onRetry}>
          <i className="bi bi-arrow-clockwise me-1" aria-hidden="true" />
          Try again
        </button>
      )}
    </div>
  );
}
