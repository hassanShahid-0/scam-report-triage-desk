import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getFieldErrors } from '../api/client';
import { casesApi, usersApi } from '../api/endpoints';
import { SeverityBadge, StatusBadge } from '../components/Badges';
import ConfirmModal from '../components/ConfirmModal';
import DataTable from '../components/DataTable';
import FormField from '../components/FormField';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import SearchFilterBar from '../components/SearchFilterBar';
import Spinner from '../components/Spinner';
import { EmptyState, ErrorState } from '../components/StateViews';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../hooks/useAuth';
import { useDebounce } from '../hooks/useDebounce';
import { useNotify } from '../hooks/useNotify';
import { usePagination } from '../hooks/usePagination';
import { CASE_STATUS, SEVERITY } from '../utils/constants';
import { formatMoney, timeAgo } from '../utils/format';

const DEFAULTS = { limit: 10, sort: '-createdAt' };

export function CaseFormModal({ show, onClose, onSaved, initial, title, confirmLabel }) {
  const { user } = useAuth();
  const officers = useApi(() => (show ? usersApi.officers() : Promise.resolve([])), [show]);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (show) {
      setForm({ title: '', summary: '', severity: 'MEDIUM', assignedOfficerId: user.id, ...initial });
      setErrors({});
    }
  }, [show, initial, user.id]);

  const submit = async () => {
    const next = {};
    if ((form.title ?? '').trim().length < 5) next.title = 'Title must be 5 to 150 characters';
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await onSaved({ ...form, title: form.title.trim(), summary: form.summary?.trim() || undefined });
    } catch (err) {
      setErrors(getFieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ConfirmModal show={show} title={title} confirmLabel={confirmLabel} confirmVariant="primary" busy={busy} onCancel={onClose} onConfirm={submit}>
      <FormField name="title" label="Title" required maxLength={150} value={form.title ?? ''} onChange={(e) => setForm({ ...form, title: e.target.value })} error={errors.title} />
      <div className="row">
        <div className="col-sm-6">
          <FormField name="severity" as="select" label="Severity" value={form.severity ?? 'MEDIUM'} onChange={(e) => setForm({ ...form, severity: e.target.value })}
            options={Object.entries(SEVERITY).map(([value, m]) => ({ value, label: m.label }))} error={errors.severity} />
        </div>
        <div className="col-sm-6">
          <FormField name="assignedOfficerId" as="select" label="Assigned officer" value={form.assignedOfficerId ?? ''} onChange={(e) => setForm({ ...form, assignedOfficerId: e.target.value })}
            options={(officers.data ?? []).map((o) => ({ value: o.id, label: o.fullName }))} error={errors.assignedOfficerId} />
        </div>
      </div>
      <FormField name="summary" as="textarea" rows={3} label="Summary" value={form.summary ?? ''} onChange={(e) => setForm({ ...form, summary: e.target.value })} error={errors.summary}
        hint="What links these reports and what the plan is." />
    </ConfirmModal>
  );
}

export default function CasesListPage() {
  const pager = usePagination(DEFAULTS);
  const notify = useNotify();
  const navigate = useNavigate();
  const [searchText, setSearchText] = useState(pager.search ?? '');
  const debounced = useDebounce(searchText);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if ((pager.search ?? '') !== debounced) pager.update({ search: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const queryKey = JSON.stringify(pager.query);
  const { data, error, loading, refetch } = useApi(() => casesApi.list(pager.query), [queryKey]);
  const hasFilters = ['search', 'status', 'severity'].some((k) => pager[k]);

  const columns = useMemo(
    () => [
      { key: 'caseNumber', header: 'Case', sortKey: 'caseNumber', hideOnCard: true, render: (c) => <Link to={`/cases/${c.id}`} className="ref-no">{c.caseNumber}</Link> },
      { key: 'title', header: 'Title', sortKey: 'title', render: (c) => c.title },
      { key: 'severity', header: 'Severity', sortKey: 'severity', render: (c) => <SeverityBadge severity={c.severity} /> },
      { key: 'status', header: 'Status', sortKey: 'status', render: (c) => <StatusBadge kind="case" status={c.status} /> },
      { key: 'reportCount', header: 'Reports', className: 'text-end', render: (c) => c.reportCount },
      { key: 'totalLoss', header: 'Reported loss', className: 'text-end', render: (c) => <span className="amount">{formatMoney(c.totalLoss)}</span> },
      { key: 'assignedOfficer', header: 'Officer', render: (c) => c.assignedOfficer?.fullName },
      { key: 'updatedAt', header: 'Updated', sortKey: 'updatedAt', render: (c) => <span className="small">{timeAgo(c.updatedAt)}</span> },
    ],
    [],
  );

  const create = async (form) => {
    const created = await casesApi.create(form);
    notify.success(`${created.caseNumber} opened.`);
    setCreating(false);
    navigate(`/cases/${created.id}`);
  };

  return (
    <>
      <PageHeader title="Cases" subtitle="Groups of reports about the same scammer, with the follow-up actions taken.">
        <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
          <i className="bi bi-folder-plus me-1" aria-hidden="true" />
          New case
        </button>
      </PageHeader>

      <SearchFilterBar search={searchText} onSearch={setSearchText} placeholder="Case number or title" onReset={hasFilters ? () => { setSearchText(''); pager.reset(); } : undefined}>
        <div className="col-6 col-md-3 col-lg-2">
          <label htmlFor="c-status" className="form-label small fw-semibold mb-1">Status</label>
          <select id="c-status" className="form-select" value={pager.status ?? ''} onChange={(e) => pager.update({ status: e.target.value })}>
            <option value="">Any status</option>
            {Object.entries(CASE_STATUS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
          </select>
        </div>
        <div className="col-6 col-md-3 col-lg-2">
          <label htmlFor="c-sev" className="form-label small fw-semibold mb-1">Severity</label>
          <select id="c-sev" className="form-select" value={pager.severity ?? ''} onChange={(e) => pager.update({ severity: e.target.value })}>
            <option value="">Any severity</option>
            {Object.entries(SEVERITY).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
          </select>
        </div>
      </SearchFilterBar>

      {loading && !data ? (
        <Spinner label="Loading cases…" />
      ) : error ? (
        <div className="panel"><ErrorState error={error} onRetry={refetch} /></div>
      ) : data.data.length === 0 ? (
        <div className="panel">
          <EmptyState icon="folder2" title={hasFilters ? 'No cases match these filters' : 'No cases yet'}>
            {!hasFilters && 'Open a flagged report and use "Create a case from these" to start one.'}
          </EmptyState>
        </div>
      ) : (
        <div aria-busy={loading}>
          <DataTable caption="Cases" columns={columns} rows={data.data} sort={pager.sort} onSort={(sort) => pager.update({ sort })}
            cardTitle={(c) => <Link to={`/cases/${c.id}`} className="ref-no">{c.caseNumber}</Link>} />
          <Pagination meta={data.meta} onPageChange={pager.setPage} onLimitChange={(limit) => pager.update({ limit })} />
        </div>
      )}

      <CaseFormModal show={creating} title="Open a new case" confirmLabel="Open case" onClose={() => setCreating(false)} onSaved={create} />
    </>
  );
}
