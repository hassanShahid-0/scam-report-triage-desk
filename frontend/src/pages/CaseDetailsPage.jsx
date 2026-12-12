import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getFieldErrors } from '../api/client';
import { casesApi, reportsApi } from '../api/endpoints';
import { MatchBadge, SeverityBadge, StatusBadge } from '../components/Badges';
import ConfirmModal from '../components/ConfirmModal';
import FormField from '../components/FormField';
import IndicatorTag from '../components/IndicatorTag';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { EmptyState, ErrorState } from '../components/StateViews';
import { useApi } from '../hooks/useApi';
import { useDebounce } from '../hooks/useDebounce';
import { useNotify } from '../hooks/useNotify';
import { ACTION_TYPES, CASE_STATUS } from '../utils/constants';
import { formatDate, formatDateTime, formatMoney } from '../utils/format';
import { CaseFormModal } from './CasesListPage';

const MOVE_LABEL = {
  INVESTIGATING: 'Start investigating',
  ESCALATED: 'Escalate',
  RESOLVED: 'Mark resolved',
  CLOSED: 'Close case',
};

function LinkReportPicker({ caseData, onLinked }) {
  const notify = useNotify();
  const [term, setTerm] = useState('');
  const search = useDebounce(term, 350);
  const [busyId, setBusyId] = useState(null);
  const results = useApi(
    () => reportsApi.list({ unlinked: true, search: search || undefined, limit: 6, sort: '-matchScore' }),
    [search, caseData.reports.length],
  );
  const candidates = (results.data?.data ?? []).filter((r) => ['SUBMITTED', 'UNDER_REVIEW'].includes(r.status));

  const link = async (report) => {
    setBusyId(report.id);
    try {
      await casesApi.linkReport(caseData.id, report.id);
      notify.success(`${report.referenceNo} linked to ${caseData.caseNumber}.`);
      onLinked();
    } catch {
      /* 409 toast from the API layer (e.g. another officer linked it first) */
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="border-top pt-3 mt-3">
      <label htmlFor="link-search" className="form-label fw-semibold">Link another report</label>
      <input id="link-search" type="search" className="form-control mb-2" placeholder="Search by reference, title, phone or account" value={term} onChange={(e) => setTerm(e.target.value)} />
      {results.loading && !results.data ? (
        <Spinner small label="Searching…" />
      ) : candidates.length === 0 ? (
        <p className="small text-muted-strong mb-0">No unlinked reports waiting for triage match this search.</p>
      ) : (
        <ul className="list-group">
          {candidates.map((r) => (
            <li key={r.id} className="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2">
              <span className="min-w-0">
                <Link to={`/reports/${r.id}`} className="ref-no me-2">{r.referenceNo}</Link>
                <span className="small">{r.title}</span>
                <span className="ms-2"><MatchBadge score={r.matchScore} level={r.matchLevel} /></span>
              </span>
              <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => link(r)} disabled={busyId === r.id}>
                Link<span className="visually-hidden"> {r.referenceNo}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ActionsPanel({ caseData, onChanged }) {
  const notify = useNotify();
  const closed = caseData.status === 'CLOSED';
  const blank = { type: 'ACCOUNT_FREEZE_REQUESTED', note: '', status: 'PENDING', visibleToReporter: true };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const add = async (e) => {
    e.preventDefault();
    if (form.note.trim().length < 3) {
      setErrors({ note: 'Describe what was done (at least 3 characters)' });
      return;
    }
    setBusy(true);
    try {
      await casesApi.addAction(caseData.id, { ...form, note: form.note.trim() });
      notify.success(`${ACTION_TYPES[form.type]} recorded.`);
      setForm(blank);
      setErrors({});
      onChanged();
    } catch (err) {
      setErrors(getFieldErrors(err));
    } finally {
      setBusy(false);
    }
  };

  const patch = async (action, body, message) => {
    try {
      await casesApi.updateAction(action.id, body);
      notify.success(message);
      onChanged();
    } catch {
      /* toast from API layer */
    }
  };

  return (
    <section className="panel" aria-labelledby="actions-title">
      <div className="panel-head"><h2 id="actions-title">Actions</h2><span className="small text-muted-strong">Simulation: nothing is sent to real institutions</span></div>
      <div className="panel-body">
        {caseData.actions.length === 0 ? (
          <p className="small text-muted-strong">No actions recorded yet.</p>
        ) : (
          <ol className="timeline mb-4" aria-label="Actions on this case">
            {caseData.actions.map((a) => (
              <li key={a.id} className="kind-ACTION">
                <span className="dot"><i className="bi bi-lightning-charge" aria-hidden="true" /></span>
                <div className="d-flex flex-wrap gap-2 align-items-center">
                  <span className="t-title">{ACTION_TYPES[a.type]}</span>
                  <StatusBadge kind="action" status={a.status} />
                  <span className={`badge ${a.visibleToReporter ? 'bg-light text-dark border' : 'bg-secondary'}`}>
                    <i className={`bi ${a.visibleToReporter ? 'bi-eye' : 'bi-eye-slash'} me-1`} aria-hidden="true" />
                    {a.visibleToReporter ? 'Visible to reporters' : 'Internal'}
                  </span>
                </div>
                <div className="t-meta">{formatDateTime(a.createdAt)} by {a.performedBy?.fullName}{a.completedAt && <>, done {formatDateTime(a.completedAt)}</>}</div>
                <p className="t-detail">{a.note}</p>
                {!closed && (
                  <div className="d-flex flex-wrap gap-2 mt-1">
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => patch(a, { status: a.status === 'DONE' ? 'PENDING' : 'DONE' }, a.status === 'DONE' ? 'Action reopened.' : 'Action marked done.')}>
                      {a.status === 'DONE' ? 'Reopen' : 'Mark done'}
                    </button>
                    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => patch(a, { visibleToReporter: !a.visibleToReporter }, a.visibleToReporter ? 'Hidden from reporters.' : 'Now visible to reporters.')}>
                      {a.visibleToReporter ? 'Hide from reporters' : 'Show to reporters'}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}

        {closed ? (
          <p className="small text-muted-strong mb-0">The case is closed, so no further actions can be added.</p>
        ) : (
          <form onSubmit={add} noValidate className="border-top pt-3">
            <h3 className="h6">Record an action</h3>
            <div className="row">
              <div className="col-md-7">
                <FormField name="actionType" as="select" label="Action" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}
                  options={Object.entries(ACTION_TYPES).map(([value, label]) => ({ value, label }))} />
              </div>
              <div className="col-md-5">
                <FormField name="actionStatus" as="select" label="Status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}
                  options={[{ value: 'PENDING', label: 'Pending' }, { value: 'DONE', label: 'Done' }]} />
              </div>
            </div>
            <FormField name="note" as="textarea" rows={2} label="Note" required value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} error={errors.note} />
            <div className="form-check mb-3">
              <input className="form-check-input" type="checkbox" id="action-visible" checked={form.visibleToReporter} onChange={(e) => setForm({ ...form, visibleToReporter: e.target.checked })} />
              <label className="form-check-label" htmlFor="action-visible">Show this action on the reporters&apos; timelines</label>
            </div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
              Record action
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

export default function CaseDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const notify = useNotify();
  const { data: c, error, loading, refetch } = useApi(() => casesApi.get(id), [id]);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(null); // { kind: 'delete' | 'close' | 'unlink', report? }
  const [busy, setBusy] = useState(false);
  const editInitial = useMemo(
    () => (c ? { title: c.title, summary: c.summary ?? '', severity: c.severity, assignedOfficerId: c.assignedOfficer?.id } : undefined),
    [c],
  );

  if (loading && !c) return <Spinner label="Loading the case…" />;
  if (error) {
    return error.status === 404 ? (
      <div className="panel"><EmptyState icon="folder-x" title="Case not found" action={<Link to="/cases" className="btn btn-primary btn-sm">Back to cases</Link>} /></div>
    ) : (
      <ErrorState error={error} onRetry={refetch} />
    );
  }

  const closed = c.status === 'CLOSED';

  const move = async (status) => {
    setBusy(true);
    try {
      await casesApi.update(c.id, { status });
      notify.success(`${c.caseNumber} is now ${CASE_STATUS[status].label.toLowerCase()}.`);
      setConfirm(null);
      refetch();
    } catch {
      /* 409 toast */
    } finally {
      setBusy(false);
    }
  };

  const save = async (form) => {
    await casesApi.update(c.id, form);
    notify.success('Case details saved.');
    setEditing(false);
    refetch();
  };

  const runConfirm = async () => {
    setBusy(true);
    try {
      if (confirm.kind === 'delete') {
        await casesApi.remove(c.id);
        notify.success(`${c.caseNumber} deleted. Its reports are back under review.`);
        navigate('/cases');
        return;
      }
      if (confirm.kind === 'unlink') {
        await casesApi.unlinkReport(c.id, confirm.report.id);
        notify.success(`${confirm.report.referenceNo} unlinked and back under review.`);
      }
      if (confirm.kind === 'close') {
        await casesApi.update(c.id, { status: 'CLOSED' });
        notify.success(`${c.caseNumber} closed.`);
      }
      setConfirm(null);
      refetch();
    } catch {
      setConfirm(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title={c.caseNumber} subtitle={c.title} back={{ to: '/cases', label: 'Cases' }}>
        {!closed && (
          <button type="button" className="btn btn-outline-primary" onClick={() => setEditing(true)}>
            <i className="bi bi-pencil me-1" aria-hidden="true" />Edit details
          </button>
        )}
        {c.canDelete && (
          <button type="button" className="btn btn-outline-danger" onClick={() => setConfirm({ kind: 'delete' })}>
            <i className="bi bi-trash me-1" aria-hidden="true" />Delete
          </button>
        )}
      </PageHeader>

      <div className="row g-4">
        <div className="col-12 col-xl-7">
          <section className="panel mb-4" aria-labelledby="status-title">
            <div className="panel-head">
              <h2 id="status-title">Status</h2>
              <div className="d-flex gap-2"><SeverityBadge severity={c.severity} /><StatusBadge kind="case" status={c.status} /></div>
            </div>
            <div className="panel-body">
              {c.allowedTransitions.length > 0 ? (
                <div className="d-flex flex-wrap gap-2 mb-3">
                  {c.allowedTransitions.map((s) => (
                    <button key={s} type="button" className={`btn btn-sm ${s === 'CLOSED' ? 'btn-outline-dark' : 'btn-outline-primary'}`} disabled={busy}
                      onClick={() => (s === 'CLOSED' ? setConfirm({ kind: 'close' }) : move(s))}>
                      {s === 'INVESTIGATING' && c.status === 'RESOLVED' ? 'Reopen investigation' : s === 'INVESTIGATING' && c.status === 'ESCALATED' ? 'Return to investigating' : MOVE_LABEL[s]}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="small text-muted-strong">This case is closed. Its record is kept for reference.</p>
              )}
              <dl className="facts">
                <dt>Assigned officer</dt><dd>{c.assignedOfficer?.fullName}</dd>
                <dt>Opened</dt><dd>{formatDate(c.createdAt)} by {c.createdBy?.fullName}</dd>
                <dt>Linked reports</dt><dd>{c.stats.reportCount}</dd>
                <dt>Reported loss</dt><dd className="amount">{formatMoney(c.stats.totalLoss)}</dd>
                <dt>Actions</dt><dd>{c.stats.actionCount} ({c.stats.pendingActions} pending)</dd>
              </dl>
              {c.summary && <p className="mt-3 mb-0" style={{ maxWidth: '75ch' }}>{c.summary}</p>}
            </div>
          </section>

          <section className="panel mb-4" aria-labelledby="reports-title">
            <div className="panel-head"><h2 id="reports-title">Linked reports</h2></div>
            <div className="panel-body">
              {c.sharedIndicators.length > 0 && (
                <div className="mb-3">
                  <div className="small fw-semibold mb-1">Details shared by two or more of these reports</div>
                  {c.sharedIndicators.map((i) => <IndicatorTag key={i.id} indicator={i} showFull shared />)}
                </div>
              )}
              {c.reports.length === 0 ? (
                <p className="small text-muted-strong">No reports linked yet.</p>
              ) : (
                <ul className="list-unstyled mb-0">
                  {c.reports.map((r) => (
                    <li key={r.id} className="border-top py-2">
                      <div className="d-flex flex-wrap justify-content-between gap-2">
                        <span className="min-w-0">
                          <Link to={`/reports/${r.id}`} className="ref-no me-2">{r.referenceNo}</Link>{r.title}
                        </span>
                        {!closed && (
                          <button type="button" className="btn btn-sm btn-link text-danger p-0" onClick={() => setConfirm({ kind: 'unlink', report: r })}>
                            Unlink<span className="visually-hidden"> {r.referenceNo}</span>
                          </button>
                        )}
                      </div>
                      <div className="small text-muted-strong d-flex flex-wrap gap-3">
                        <span>{r.reporter?.fullName}</span>
                        <span>{r.scamType?.name}</span>
                        <span>{formatDate(r.incidentDate)}</span>
                        <span className="amount">{formatMoney(r.amountLost)}</span>
                        <StatusBadge status={r.status} />
                      </div>
                      <div className="mt-1">{r.indicators.map((i) => <IndicatorTag key={i.id} indicator={i} showFull shared={c.sharedIndicators.some((s) => s.id === i.id)} />)}</div>
                    </li>
                  ))}
                </ul>
              )}
              {!closed && <LinkReportPicker caseData={c} onLinked={refetch} />}
            </div>
          </section>
        </div>

        <div className="col-12 col-xl-5">
          <ActionsPanel caseData={c} onChanged={refetch} />
        </div>
      </div>

      <CaseFormModal show={editing} title={`Edit ${c.caseNumber}`} confirmLabel="Save changes" initial={editInitial} onClose={() => setEditing(false)} onSaved={save} />

      <ConfirmModal
        show={!!confirm}
        title={confirm?.kind === 'delete' ? `Delete ${c.caseNumber}?` : confirm?.kind === 'close' ? `Close ${c.caseNumber}?` : `Unlink ${confirm?.report?.referenceNo}?`}
        confirmLabel={confirm?.kind === 'delete' ? 'Delete case' : confirm?.kind === 'close' ? 'Close case' : 'Unlink report'}
        confirmVariant={confirm?.kind === 'close' ? 'dark' : 'danger'}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={runConfirm}
      >
        {confirm?.kind === 'delete' && <p className="mb-0">The case has no actions, so it can be deleted. Its {c.stats.reportCount} linked report(s) go back to &quot;Under review&quot;.</p>}
        {confirm?.kind === 'close' && <p className="mb-0">Closing is final. All {c.stats.reportCount} linked reports will be closed too, and reporters will see that their report is closed.</p>}
        {confirm?.kind === 'unlink' && <p className="mb-0">The report goes back to &quot;Under review&quot; and can be linked to another case.</p>}
      </ConfirmModal>
    </>
  );
}
