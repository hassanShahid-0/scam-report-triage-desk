import { useEffect, useState } from 'react';
import { auditApi } from '../api/endpoints';
import DataTable from '../components/DataTable';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import SearchFilterBar from '../components/SearchFilterBar';
import Spinner from '../components/Spinner';
import { EmptyState, ErrorState } from '../components/StateViews';
import { useApi } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { usePagination } from '../hooks/usePagination';
import { AUDIT_ENTITY_TYPES } from '../utils/constants';
import { formatDateTime } from '../utils/format';

const DEFAULTS = { limit: 20 };
const ACTION_VARIANT = { CREATE: 'success', UPDATE: 'info', DELETE: 'danger' };

/** Officer-only, read-only view of the server-side activity log. */
export default function AuditLogPage() {
  const pager = usePagination(DEFAULTS);
  const [searchText, setSearchText] = useState(pager.search ?? '');
  const debounced = useDebounce(searchText);
  useEffect(() => {
    if ((pager.search ?? '') !== debounced) pager.update({ search: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const queryKey = JSON.stringify(pager.query);
  const { data, error, loading, refetch } = useApi(() => auditApi.list(pager.query), [queryKey]);
  const hasFilters = ['search', 'entityType', 'action', 'from', 'to', 'actorId', 'entityId'].some((k) => pager[k]);

  const columns = [
    { key: 'createdAt', header: 'When', render: (a) => <time dateTime={a.createdAt} className="small text-nowrap">{formatDateTime(a.createdAt)}</time> },
    {
      key: 'actor',
      header: 'Who',
      render: (a) =>
        a.actor ? (
          <button type="button" className="btn btn-link btn-sm p-0 text-start" onClick={() => pager.update({ actorId: a.actor.id })} title="Show only this person's activity">
            {a.actor.fullName}
          </button>
        ) : (
          <span className="text-muted-strong">System</span>
        ),
    },
    { key: 'actorRole', header: 'Role', render: (a) => <span className="small">{a.actorRole === 'OFFICER' ? 'Officer' : a.actorRole === 'REPORTER' ? 'Reporter' : 'System'}</span> },
    { key: 'action', header: 'Action', render: (a) => <span className={`badge bg-${ACTION_VARIANT[a.action]}`}>{a.action}</span> },
    { key: 'entityType', header: 'Record', render: (a) => AUDIT_ENTITY_TYPES[a.entityType] ?? a.entityType },
    {
      key: 'summary',
      header: 'What changed',
      render: (a) => (
        <div style={{ maxWidth: '40rem' }}>
          <div>{a.summary}</div>
          {a.changes && (
            <details className="small">
              <summary className="text-muted-strong">Changed fields ({Object.keys(a.changes).length})</summary>
              <pre className="changes-json">{JSON.stringify(a.changes, null, 2)}</pre>
            </details>
          )}
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Activity log" subtitle="Every create, update and delete in the triage workflow: who did it, to which record, and when. Entries cannot be edited or deleted." />
      <SearchFilterBar search={searchText} onSearch={setSearchText} placeholder="Search summaries, e.g. SRD-2026 or CASE-2026" onReset={hasFilters ? () => { setSearchText(''); pager.reset(); } : undefined}>
        <div className="col-6 col-md-3 col-lg-2">
          <label htmlFor="a-entity" className="form-label small fw-semibold mb-1">Record type</label>
          <select id="a-entity" className="form-select" value={pager.entityType ?? ''} onChange={(e) => pager.update({ entityType: e.target.value })}>
            <option value="">Any record</option>
            {Object.entries(AUDIT_ENTITY_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </div>
        <div className="col-6 col-md-3 col-lg-2">
          <label htmlFor="a-action" className="form-label small fw-semibold mb-1">Action</label>
          <select id="a-action" className="form-select" value={pager.action ?? ''} onChange={(e) => pager.update({ action: e.target.value })}>
            <option value="">Any action</option>
            <option value="CREATE">Create</option>
            <option value="UPDATE">Update</option>
            <option value="DELETE">Delete</option>
          </select>
        </div>
        <div className="col-6 col-md-3 col-lg-2">
          <label htmlFor="a-from" className="form-label small fw-semibold mb-1">From</label>
          <input id="a-from" type="date" className="form-control" value={pager.from ?? ''} onChange={(e) => pager.update({ from: e.target.value })} />
        </div>
        <div className="col-6 col-md-3 col-lg-2">
          <label htmlFor="a-to" className="form-label small fw-semibold mb-1">To</label>
          <input id="a-to" type="date" className="form-control" value={pager.to ?? ''} onChange={(e) => pager.update({ to: e.target.value })} />
        </div>
      </SearchFilterBar>
      {pager.actorId && (
        <p className="small">
          Showing one person&apos;s activity.{' '}
          <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => pager.update({ actorId: '' })}>Show everyone</button>
        </p>
      )}

      {loading && !data ? (
        <Spinner label="Loading the activity log…" />
      ) : error ? (
        <div className="panel"><ErrorState error={error} onRetry={refetch} /></div>
      ) : data.data.length === 0 ? (
        <div className="panel"><EmptyState icon="journal" title="No activity matches these filters" /></div>
      ) : (
        <div aria-busy={loading}>
          <DataTable caption="Activity log" columns={columns} rows={data.data} />
          <Pagination meta={data.meta} onPageChange={pager.setPage} onLimitChange={(limit) => pager.update({ limit })} />
        </div>
      )}
    </>
  );
}
