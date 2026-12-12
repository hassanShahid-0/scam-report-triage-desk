import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getFieldErrors } from '../api/client';
import { reportsApi } from '../api/endpoints';
import ActionTimeline from '../components/ActionTimeline';
import { MatchBadge, StatusBadge } from '../components/Badges';
import ConfirmModal from '../components/ConfirmModal';
import FileDropzone from '../components/FileDropzone';
import FormField from '../components/FormField';
import IndicatorTag from '../components/IndicatorTag';
import MatchPanel from '../components/MatchPanel';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { ErrorState } from '../components/StateViews';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../hooks/useAuth';
import { useNotify } from '../hooks/useNotify';
import { CONTACT_METHODS, REPORT_STATUS } from '../utils/constants';
import { formatBytes, formatDate, formatDateTime, formatMoney } from '../utils/format';

const NEEDS_REASON = ['REJECTED', 'CLOSED'];

/** Officer triage: move the report along its lifecycle and keep internal notes. */
function TriagePanel({ report, onSaved }) {
  const notify = useNotify();
  const [form, setForm] = useState({ status: '', statusReason: '', officerNotes: report.officerNotes ?? '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => setForm({ status: '', statusReason: '', officerNotes: report.officerNotes ?? '' }), [report.status, report.officerNotes]);

  const options = report.allowedStatusTransitions ?? [];
  const notesChanged = (form.officerNotes ?? '') !== (report.officerNotes ?? '');

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (NEEDS_REASON.includes(form.status) && form.statusReason.trim().length < 3) {
      next.statusReason = 'Explain the decision to the reporter (at least 3 characters)';
    }
    if (!form.status && !notesChanged) next.status = 'Choose a new status or change the notes';
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const body = {};
      if (form.status) body.status = form.status;
      if (form.statusReason.trim()) body.statusReason = form.statusReason.trim();
      if (notesChanged) body.officerNotes = form.officerNotes;
      await reportsApi.updateStatus(report.id, body);
      notify.success(form.status ? `${report.referenceNo} moved to ${REPORT_STATUS[form.status].label.toLowerCase()}.` : 'Notes saved.');
      onSaved();
    } catch (err) {
      setErrors(getFieldErrors(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="panel mb-4" aria-labelledby="triage-title">
      <div className="panel-head"><h2 id="triage-title">Triage</h2></div>
      <form className="panel-body" onSubmit={submit} noValidate>
        {options.length > 0 ? (
          <FormField
            name="status"
            as="select"
            label="Move to"
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
            error={errors.status}
            options={[{ value: '', label: 'Keep current status' }, ...options.map((s) => ({ value: s, label: REPORT_STATUS[s].label }))]}
            hint={report.status === 'SUBMITTED' || report.status === 'UNDER_REVIEW' ? 'To link this report, use the related-reports panel or a case page.' : undefined}
          />
        ) : (
          <p className="small text-muted-strong">
            {report.status === 'LINKED' ? 'Linked reports follow their case. Unlink it from the case page to change its status.' : 'This status is final.'}
          </p>
        )}
        {NEEDS_REASON.includes(form.status) && (
          <FormField name="statusReason" as="textarea" rows={3} label="Reason (the reporter will see this)" required value={form.statusReason}
            onChange={(e) => setForm({ ...form, statusReason: e.target.value })} error={errors.statusReason} />
        )}
        <FormField name="officerNotes" as="textarea" rows={3} label="Internal notes" value={form.officerNotes}
          onChange={(e) => setForm({ ...form, officerNotes: e.target.value })} error={errors.officerNotes} hint="Only case officers can see these." />
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
          Save triage
        </button>
      </form>
    </section>
  );
}

function EvidencePanel({ report, canUpload, onUploaded }) {
  const notify = useNotify();
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  const open = async (e) => {
    try {
      const blob = await reportsApi.downloadEvidence(report.id, e.id);
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      /* toast from API layer */
    }
  };

  const upload = async () => {
    setBusy(true);
    let ok = 0;
    for (const f of files) {
      try {
        await reportsApi.uploadEvidence(report.id, f);
        ok += 1;
      } catch {
        /* message shown by API layer */
      }
    }
    setBusy(false);
    setFiles([]);
    if (ok) notify.success(`${ok} file${ok > 1 ? 's' : ''} attached.`);
    onUploaded();
  };

  return (
    <section className="panel mb-4" aria-labelledby="evidence-title">
      <div className="panel-head"><h2 id="evidence-title">Evidence</h2><span className="small text-muted-strong">{report.evidence.length} file{report.evidence.length === 1 ? '' : 's'}</span></div>
      <div className="panel-body">
        {report.evidence.length === 0 ? (
          <p className="small text-muted-strong">No files attached.</p>
        ) : (
          <ul className="list-group mb-3">
            {report.evidence.map((e) => (
              <li key={e.id} className="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2">
                <span className="min-w-0 text-truncate">
                  <i className={`bi ${e.mimeType === 'application/pdf' ? 'bi-file-earmark-pdf' : 'bi-file-earmark-image'} me-2`} aria-hidden="true" />
                  {e.originalName} <span className="small text-muted-strong">({formatBytes(e.sizeBytes)}, {formatDate(e.createdAt)}, {e.uploadedBy?.fullName ?? e.uploadedBy?.label})</span>
                </span>
                <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => open(e)}>
                  Open<span className="visually-hidden"> {e.originalName}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {canUpload && (
          <>
            <FileDropzone files={files} onChange={setFiles} disabled={busy} />
            {files.length > 0 && (
              <button type="button" className="btn btn-primary btn-sm" onClick={upload} disabled={busy}>
                {busy && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                Upload {files.length} file{files.length > 1 ? 's' : ''}
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export default function ReportDetailsPage() {
  const { id } = useParams();
  const { isOfficer } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const { data: report, error, loading, refetch } = useApi(() => reportsApi.get(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (loading && !report) return <Spinner label="Loading the report…" />;
  if (error) {
    return error.status === 403 || error.status === 404 ? (
      <div className="panel"><div className="panel-body text-center py-5">
        <h1 className="h4">{error.status === 403 ? 'You cannot open this report' : 'Report not found'}</h1>
        <p className="text-muted-strong">{error.message}</p>
        <Link to="/reports" className="btn btn-primary">Back to reports</Link>
      </div></div>
    ) : (
      <ErrorState error={error} onRetry={refetch} />
    );
  }

  const remove = async () => {
    setDeleting(true);
    try {
      await reportsApi.remove(report.id);
      notify.success(isOfficer ? `${report.referenceNo} deleted.` : `${report.referenceNo} withdrawn.`);
      navigate('/reports');
    } catch {
      setDeleting(false);
      setConfirm(false);
    }
  };

  const canUpload = !['REJECTED', 'CLOSED'].includes(report.status);

  return (
    <>
      <PageHeader title={report.referenceNo} subtitle={report.title} back={{ to: '/reports', label: isOfficer ? 'Reports' : 'My reports' }}>
        {report.canEdit && (
          <Link to={`/reports/${report.id}/edit`} className="btn btn-outline-primary">
            <i className="bi bi-pencil me-1" aria-hidden="true" />Edit
          </Link>
        )}
        {(report.canWithdraw || (isOfficer && report.canDelete)) && (
          <button type="button" className="btn btn-outline-danger" onClick={() => setConfirm(true)}>
            <i className="bi bi-trash me-1" aria-hidden="true" />
            {isOfficer ? 'Delete' : 'Withdraw'}
          </button>
        )}
      </PageHeader>

      <div className="row g-4">
        <div className={isOfficer ? 'col-12 col-xl-7' : 'col-12 col-lg-8'}>
          {report.statusReason && ['REJECTED', 'CLOSED'].includes(report.status) && (
            <div className={`alert ${report.status === 'REJECTED' ? 'alert-danger' : 'alert-success'} mb-4`} role="status">
              <strong>{report.status === 'REJECTED' ? 'Why this report was rejected' : 'Why this report was closed'}</strong>
              <p className="mb-0">{report.statusReason}</p>
            </div>
          )}
          <section className="panel mb-4" aria-labelledby="details-title">
            <div className="panel-head">
              <h2 id="details-title">Report details</h2>
              <div className="d-flex gap-2 align-items-center">
                {isOfficer && <MatchBadge score={report.matchScore} level={report.matchLevel} />}
                <StatusBadge status={report.status} />
              </div>
            </div>
            <div className="panel-body">
              <dl className="facts mb-3">
                <dt>Scam type</dt><dd>{report.scamType?.name}</dd>
                <dt>Contacted by</dt><dd>{CONTACT_METHODS[report.contactMethod]}</dd>
                <dt>Happened on</dt><dd>{formatDate(report.incidentDate)}</dd>
                <dt>Money lost</dt><dd className="amount">{formatMoney(report.amountLost)}</dd>
                <dt>Submitted</dt><dd>{formatDateTime(report.createdAt)}</dd>
                {isOfficer && report.reporter && (<><dt>Reporter</dt><dd>{report.reporter.fullName} <span className="text-muted-strong small">({report.reporter.email})</span></dd></>)}
                {report.case && (
                  <>
                    <dt>Case</dt>
                    <dd>
                      {isOfficer ? <Link to={`/cases/${report.caseId}`}>{report.case.caseNumber}</Link> : report.case.caseNumber}{' '}
                      <StatusBadge kind="case" status={report.case.status} />
                    </dd>
                  </>
                )}
              </dl>
              <h3 className="h6">What happened</h3>
              <p style={{ whiteSpace: 'pre-line', maxWidth: '75ch' }}>{report.description}</p>
              <h3 className="h6">Scammer details</h3>
              {report.indicators.length ? (
                <div>{report.indicators.map((i) => <IndicatorTag key={i.id} indicator={i} showFull={isOfficer} />)}</div>
              ) : (
                <p className="small text-muted-strong mb-0">None given.</p>
              )}
              {!isOfficer && report.indicators.length > 0 && <p className="footnote mt-1 mb-0">Numbers are partly hidden here for privacy.{report.canEdit ? ' Open Edit to see them in full.' : ''}</p>}
            </div>
          </section>

          <EvidencePanel report={report} canUpload={canUpload} onUploaded={refetch} />

          <section className="panel" aria-labelledby="timeline-title">
            <div className="panel-head"><h2 id="timeline-title">Progress</h2></div>
            <div className="panel-body"><ActionTimeline events={report.timeline} /></div>
          </section>
        </div>

        <div className={isOfficer ? 'col-12 col-xl-5' : 'col-12 col-lg-4'}>
          {isOfficer ? (
            <>
              <TriagePanel report={report} onSaved={refetch} />
              <MatchPanel report={report} onChanged={refetch} />
            </>
          ) : (
            <section className="panel" aria-labelledby="next-title">
              <div className="panel-head"><h2 id="next-title">What happens next</h2></div>
              <div className="panel-body small">
                <ol className="ps-3 mb-3">
                  <li className="mb-2">A case officer reviews your report and compares it with earlier reports.</li>
                  <li className="mb-2">If other people reported the same scammer, the reports are grouped into a case.</li>
                  <li>Steps such as freeze requests appear in the progress list as they happen.</li>
                </ol>
                <p className="mb-0">Keep your reference number <strong>{report.referenceNo}</strong> for any follow-up with your bank.</p>
              </div>
            </section>
          )}
        </div>
      </div>

      <ConfirmModal
        show={confirm}
        title={isOfficer ? `Delete ${report.referenceNo}?` : `Withdraw ${report.referenceNo}?`}
        confirmLabel={isOfficer ? 'Delete report' : 'Withdraw report'}
        busy={deleting}
        onCancel={() => setConfirm(false)}
        onConfirm={remove}
      >
        <p className="mb-0">
          {isOfficer
            ? 'The report will be removed from lists, dashboards and matching. This is recorded in the activity log.'
            : 'The report will be removed and officers will no longer see it. You can file a new report at any time.'}
        </p>
      </ConfirmModal>
    </>
  );
}
