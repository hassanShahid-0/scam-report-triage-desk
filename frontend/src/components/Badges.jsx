import { ACTION_STATUS, CASE_STATUS, REPORT_STATUS, SEVERITY } from '../utils/constants';

function Badge({ meta, fallback }) {
  const m = meta ?? { label: fallback, variant: 'secondary' };
  const text = m.variant === 'warning' ? 'text-dark' : '';
  return (
    <span className={`badge bg-${m.variant} ${text} d-inline-flex align-items-center gap-1`}>
      {m.icon && <i className={`bi bi-${m.icon}`} aria-hidden="true" />}
      {m.label}
    </span>
  );
}

/** Status badges always include text, so colour is never the only signal. */
export function StatusBadge({ status, kind = 'report' }) {
  const map = kind === 'case' ? CASE_STATUS : kind === 'action' ? ACTION_STATUS : REPORT_STATUS;
  return <Badge meta={map[status]} fallback={status} />;
}

export function SeverityBadge({ severity }) {
  return <Badge meta={SEVERITY[severity] && { ...SEVERITY[severity], label: `${SEVERITY[severity].label} severity` }} fallback={severity} />;
}

export function MatchBadge({ score, level }) {
  if (!score) return <span className="text-muted-strong small">No match</span>;
  const variant = level === 'HIGH' || score >= 50 ? 'danger' : level === 'MEDIUM' || score >= 20 ? 'warning' : 'secondary';
  return (
    <span className={`badge bg-${variant} ${variant === 'warning' ? 'text-dark' : ''}`}>
      <i className="bi bi-flag-fill me-1" aria-hidden="true" />
      Match {score}
    </span>
  );
}
