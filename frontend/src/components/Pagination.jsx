import { PAGE_SIZES } from '../utils/constants';

/** Numbered pagination with page-size selector. */
export default function Pagination({ meta, onPageChange, onLimitChange }) {
  if (!meta || meta.total === 0) return null;
  const { page, totalPages, total, limit } = meta;
  const from = (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);
  const pages = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, start + 4);
  for (let p = Math.max(1, end - 4); p <= end; p++) pages.push(p);

  return (
    <div className="d-flex flex-wrap gap-3 align-items-center justify-content-between mt-3">
      <p className="small text-muted-strong mb-0" aria-live="polite">
        Showing {from}–{to} of {total}
      </p>
      <div className="d-flex gap-3 align-items-center">
        {onLimitChange && (
          <label className="d-flex align-items-center gap-2 small mb-0">
            Per page
            <select className="form-select form-select-sm w-auto" value={limit} onChange={(e) => onLimitChange(Number(e.target.value))}>
              {PAGE_SIZES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        <nav aria-label="Pagination">
          <ul className="pagination pagination-sm mb-0">
            <li className={`page-item ${page <= 1 ? 'disabled' : ''}`}>
              <button type="button" className="page-link" onClick={() => onPageChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
                <i className="bi bi-chevron-left" aria-hidden="true" />
              </button>
            </li>
            {pages.map((p) => (
              <li key={p} className={`page-item ${p === page ? 'active' : ''}`}>
                <button type="button" className="page-link" onClick={() => onPageChange(p)} aria-current={p === page ? 'page' : undefined}>
                  {p}
                </button>
              </li>
            ))}
            <li className={`page-item ${page >= totalPages ? 'disabled' : ''}`}>
              <button type="button" className="page-link" onClick={() => onPageChange(page + 1)} disabled={page >= totalPages} aria-label="Next page">
                <i className="bi bi-chevron-right" aria-hidden="true" />
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}
