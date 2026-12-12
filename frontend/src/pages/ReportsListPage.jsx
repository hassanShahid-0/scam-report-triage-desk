import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { reportsApi, scamTypesApi } from '../api/endpoints';
import { MatchBadge, StatusBadge } from '../components/Badges';
import DataTable from '../components/DataTable';
import IndicatorTag from '../components/IndicatorTag';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import SearchFilterBar from '../components/SearchFilterBar';
import Spinner from '../components/Spinner';
import { EmptyState, ErrorState } from '../components/StateViews';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { usePagination } from '../hooks/usePagination';
import { REPORT_STATUS } from '../utils/constants';
import { formatDate, formatMoney } from '../utils/format';

const DEFAULTS = { limit: 10, sort: '-createdAt' };
const FILTER_KEYS = ['search', 'status', 'scamTypeId', 'from', 'to', 'flagged'];

export default function ReportsListPage() {
  const { isOfficer } = useAuth();
  const pager = usePagination(DEFAULTS);
  const [searchText, setSearchText] = useState(pager.search ?? '');
  const debouncedSearch = useDebounce(searchText, 400);

  // Push the debounced search term into the URL (and back to page 1).
  useEffect(() => {
    if ((pager.search ?? '') !== debouncedSearch) pager.update({ search: debouncedSearch });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const types = useApi(() => scamTypesApi.list(), []);
  const queryKey = JSON.stringify(pager.query);
  const { data, error, loading, refetch } = useApi(() => reportsApi.list(pager.query), [queryKey]);
  const hasFilters = FILTER_KEYS.some((k) => pager[k]);

  const columns = useMemo(
    () => [
      {
        key: 'referenceNo',
        header: 'Reference',
        sortKey: 'referenceNo',
        render: (r) => <Link to={`/reports/${r.id}`} className="ref-no">{r.referenceNo}</Link>,
        hideOnCard: true,
      },
      { key: 'title', header: 'Title', sortKey: 'title', render: (r) => <span className="d-inline-block text-truncate" style={{ maxWidth: '22rem' }}>{r.title}</span> },
      { key: 'scamType', header: 'Scam type', render: (r) => r.scamType?.name },
      {
        key: 'indicators',
        header: 'Scammer details',
        render: (r) =>
          r.indicators.length ? (
            <>
              {r.indicators.slice(0, 2).map((i) => <IndicatorTag key={i.id} indicator={i} />)}
              {r.indicators.length > 2 && <span className="small text-muted-strong">+{r.indicators.length - 2} more</span>}
            </>
          ) : (
            <span className="small text-muted-strong">None given</span>
          ),
      },
      { key: 'incidentDate', header: 'Happened', sortKey: 'incidentDate', render: (r) => formatDate(r.incidentDate) },
      { key: 'amountLost', header: 'Lost', sortKey: 'amountLost', className: 'text-end', render: (r) => <span className="amount">{formatMoney(r.amountLost)}</span> },
      ...(isOfficer ? [{ key: 'matchScore', header: 'Match', sortKey: 'matchScore', render: (r) => <MatchBadge score={r.matchScore} level={r.matchLevel} /> }] : []),
      { key: 'status', header: 'Status', sortKey: 'status', render: (r) => <StatusBadge status={r.status} /> },
    ],
    [isOfficer],
  );

  const reset = () => {
    setSearchText('');
    pager.reset();
  };

  return (
    <>
      <PageHeader
        title={isOfficer ? 'Reports' : 'My reports'}
        subtitle={isOfficer ? 'Every report from every reporter. Flagged rows share details with earlier reports.' : 'Reports you have filed and where each one stands.'}
      >
        {!isOfficer && (
          <Link to="/reports/new" className="btn btn-primary">
            <i className="bi bi-plus-lg me-1" aria-hidden="true" />
            Report a scam
          </Link>
        )}
      </PageHeader>

      <SearchFilterBar
        search={searchText}
        onSearch={setSearchText}
        label="Search"
        placeholder="Title, reference or phone/account/website"
        onReset={hasFilters ? reset : undefined}
      >
        <div className="col-6 col-md-4 col-lg-2">
          <label htmlFor="f-status" className="form-label small fw-semibold mb-1">Status</label>
          <select id="f-status" className="form-select" value={pager.status ?? ''} onChange={(e) => pager.update({ status: e.target.value })}>
            <option value="">Any status</option>
            {Object.entries(REPORT_STATUS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
          </select>
        </div>
        <div className="col-6 col-md-4 col-lg-2">
          <label htmlFor="f-type" className="form-label small fw-semibold mb-1">Scam type</label>
          <select id="f-type" className="form-select" value={pager.scamTypeId ?? ''} onChange={(e) => pager.update({ scamTypeId: e.target.value })}>
            <option value="">Any type</option>
            {types.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </div>
        <div className="col-6 col-md-4 col-lg-2">
          <label htmlFor="f-from" className="form-label small fw-semibold mb-1">Happened from</label>
          <input id="f-from" type="date" className="form-control" value={pager.from ?? ''} onChange={(e) => pager.update({ from: e.target.value })} />
        </div>
        <div className="col-6 col-md-4 col-lg-2">
          <label htmlFor="f-to" className="form-label small fw-semibold mb-1">Happened to</label>
          <input id="f-to" type="date" className="form-control" value={pager.to ?? ''} min={pager.from ?? undefined} onChange={(e) => pager.update({ to: e.target.value })} />
        </div>
        {isOfficer && (
          <div className="col-6 col-md-4 col-lg-auto">
            <span className="form-label small fw-semibold mb-1 d-block">Matching</span>
            <div className="form-check form-switch pt-2">
              <input className="form-check-input" type="checkbox" role="switch" id="f-flagged" checked={pager.flagged === 'true'} onChange={(e) => pager.update({ flagged: e.target.checked ? 'true' : '' })} />
              <label className="form-check-label" htmlFor="f-flagged">Flagged only</label>
            </div>
          </div>
        )}
      </SearchFilterBar>

      {loading && !data ? (
        <Spinner label="Loading reports…" />
      ) : error ? (
        <div className="panel"><ErrorState error={error} onRetry={refetch} /></div>
      ) : data.data.length === 0 ? (
        <div className="panel">
          {hasFilters ? (
            <EmptyState icon="search" title="No reports match these filters" action={<button type="button" className="btn btn-outline-primary btn-sm" onClick={reset}>Clear filters</button>} />
          ) : (
            <EmptyState
              icon="file-earmark-text"
              title={isOfficer ? 'No reports yet' : 'You have not filed a report yet'}
              action={!isOfficer && <Link to="/reports/new" className="btn btn-primary btn-sm">Report a scam</Link>}
            />
          )}
        </div>
      ) : (
        <div aria-busy={loading}>
          <DataTable
            caption="Reports"
            columns={columns}
            rows={data.data}
            sort={pager.sort}
            onSort={(sort) => pager.update({ sort })}
            rowClassName={(r) => (r.flagged && ['SUBMITTED', 'UNDER_REVIEW'].includes(r.status) ? 'row-flagged' : '')}
            cardTitle={(r) => <Link to={`/reports/${r.id}`} className="ref-no">{r.referenceNo}</Link>}
          />
          <Pagination meta={data.meta} onPageChange={pager.setPage} onLimitChange={(limit) => pager.update({ limit })} />
        </div>
      )}
    </>
  );
}
