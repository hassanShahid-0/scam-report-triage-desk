import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getErrorMessage, getFieldErrors } from '../api/client';
import { reportsApi, scamTypesApi } from '../api/endpoints';
import AlertMessage from '../components/AlertMessage';
import FileDropzone from '../components/FileDropzone';
import FormField from '../components/FormField';
import IndicatorInput from '../components/IndicatorInput';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { ErrorState } from '../components/StateViews';
import { useApi } from '../hooks/useApi';
import { useNotify } from '../hooks/useNotify';
import { CONTACT_METHODS } from '../utils/constants';
import { todayIso } from '../utils/format';
import { focusFirstError, validateReport } from '../utils/validation';

const EMPTY = {
  title: '',
  scamTypeId: '',
  description: '',
  incidentDate: '',
  contactMethod: '',
  amountLost: '',
  indicators: [{ type: 'PHONE', value: '' }],
};

/** Add (/reports/new) and edit (/reports/:id/edit) share one controlled form. */
export default function ReportFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const notify = useNotify();
  const types = useApi(() => scamTypesApi.list(), []);
  const existing = useApi(() => (editing ? reportsApi.get(id) : Promise.resolve(null)), [id]);

  const [form, setForm] = useState(EMPTY);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    const r = existing.data;
    if (!r) return;
    setForm({
      title: r.title,
      scamTypeId: r.scamType?.id ?? '',
      description: r.description,
      incidentDate: r.incidentDate,
      contactMethod: r.contactMethod,
      amountLost: r.amountLost ? String(r.amountLost) : '',
      indicators: r.indicators.map((i) => ({ type: i.type, value: i.value ?? '' })),
    });
  }, [existing.data]);

  if ((editing && existing.loading) || types.loading) return <Spinner label="Loading the form…" />;
  if (existing.error) return <ErrorState error={existing.error} onRetry={existing.refetch} />;
  if (types.error) return <ErrorState error={types.error} onRetry={types.refetch} />;
  if (editing && existing.data && !existing.data.canEdit) {
    return (
      <div className="panel"><div className="panel-body">
        <h1 className="h4">This report can no longer be edited</h1>
        <p>Reports can only be changed while they are waiting for review. An officer has already started working on it.</p>
        <Link to={`/reports/${id}`} className="btn btn-primary">Back to the report</Link>
      </div></div>
    );
  }

  const set = (name, value) => {
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((e) => ({ ...e, [name]: undefined }));
  };
  const onChange = (e) => set(e.target.name, e.target.value);

  const onSubmit = async (e) => {
    e.preventDefault();
    const next = validateReport(form);
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) {
      setFormError('Check the highlighted fields and try again.');
      return focusFirstError(next);
    }

    const payload = {
      title: form.title.trim(),
      scamTypeId: form.scamTypeId,
      description: form.description.trim(),
      incidentDate: form.incidentDate,
      contactMethod: form.contactMethod,
      amountLost: form.amountLost === '' ? 0 : Number(form.amountLost),
      indicators: form.indicators.filter((i) => i.value.trim()).map((i) => ({ type: i.type, value: i.value.trim() })),
    };

    setSaving(true);
    try {
      const saved = editing ? await reportsApi.update(id, payload) : await reportsApi.create(payload);
      let failed = 0;
      for (const [index, file] of files.entries()) {
        setProgress({ index: index + 1, total: files.length, percent: 0 });
        try {
          await reportsApi.uploadEvidence(saved.id, file, (percent) => setProgress({ index: index + 1, total: files.length, percent }));
        } catch {
          failed += 1;
        }
      }
      setProgress(null);
      notify.success(editing ? `${saved.referenceNo} updated.` : `Report ${saved.referenceNo} submitted. Keep this reference number.`);
      if (failed) notify.warning(`${failed} file${failed > 1 ? 's' : ''} could not be uploaded. You can add evidence again from the report page.`);
      navigate(`/reports/${saved.id}`);
    } catch (err) {
      const fields = getFieldErrors(err);
      setErrors(fields);
      setFormError(Object.keys(fields).length ? 'Check the highlighted fields and try again.' : getErrorMessage(err));
      focusFirstError(fields);
    } finally {
      setSaving(false);
      setProgress(null);
    }
  };

  const typeOptions = [{ value: '', label: 'Choose a scam type', disabled: true }, ...(types.data ?? []).map((t) => ({ value: t.id, label: t.name }))];
  const contactOptions = [{ value: '', label: 'Choose one', disabled: true }, ...Object.entries(CONTACT_METHODS).map(([value, label]) => ({ value, label }))];
  const noIndicators = form.indicators.filter((i) => i.value.trim()).length === 0;

  return (
    <>
      <PageHeader
        title={editing ? `Edit ${existing.data?.referenceNo}` : 'Report a scam'}
        subtitle={editing ? 'You can change your report until an officer starts reviewing it.' : 'Tell us what happened. Fields marked * are required.'}
        back={editing ? { to: `/reports/${id}`, label: 'Back to report' } : { to: '/reports', label: 'My reports' }}
      />
      <form onSubmit={onSubmit} noValidate className="row g-4">
        <div className="col-12 col-lg-8">
          {formError && <AlertMessage>{formError}{errors._form && <div className="small">{errors._form}</div>}</AlertMessage>}
          <section className="panel mb-4" aria-labelledby="what-title">
            <div className="panel-head"><h2 id="what-title">What happened</h2></div>
            <div className="panel-body">
              <FormField name="title" label="Short title" required maxLength={120} value={form.title} onChange={onChange} error={errors.title}
                hint={`A one-line summary, e.g. "Caller asked for a prize fee". ${form.title.trim().length}/120`} />
              <div className="row">
                <div className="col-md-6">
                  <FormField name="scamTypeId" as="select" label="Type of scam" required value={form.scamTypeId} onChange={onChange} error={errors.scamTypeId} options={typeOptions} />
                </div>
                <div className="col-md-6">
                  <FormField name="contactMethod" as="select" label="How were you contacted?" required value={form.contactMethod} onChange={onChange} error={errors.contactMethod} options={contactOptions} />
                </div>
              </div>
              <FormField name="description" as="textarea" rows={6} label="Describe what happened" required maxLength={2000} value={form.description} onChange={onChange} error={errors.description}
                hint={`Include what they said, what they asked for and what you did. ${form.description.trim().length}/2000 (at least 20)`} />
              <div className="row">
                <div className="col-md-6">
                  <FormField name="incidentDate" type="date" label="When did it happen?" required max={todayIso()} value={form.incidentDate} onChange={onChange} error={errors.incidentDate} />
                </div>
                <div className="col-md-6">
                  <FormField name="amountLost" type="number" inputMode="decimal" min="0" step="0.01" label="Money lost (Rs)" value={form.amountLost} onChange={onChange} error={errors.amountLost} hint="Leave empty if you did not lose money." />
                </div>
              </div>
            </div>
          </section>

          <section className="panel mb-4" aria-labelledby="who-title">
            <div className="panel-head"><h2 id="who-title">Who contacted you</h2></div>
            <div className="panel-body">
              <IndicatorInput value={form.indicators} onChange={(v) => { set('indicators', v); setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith('indicators')))); }} errors={errors} />
              {noIndicators && (
                <p className="alert alert-warning py-2 small mb-0" role="status">
                  <i className="bi bi-exclamation-triangle me-1" aria-hidden="true" />
                  You can submit without these, but reports with a phone number, account or website are much easier to connect with others.
                </p>
              )}
            </div>
          </section>

          <section className="panel" aria-labelledby="evidence-title">
            <div className="panel-head"><h2 id="evidence-title">Evidence</h2></div>
            <div className="panel-body">
              <FileDropzone files={files} onChange={setFiles} disabled={saving} label="Attach screenshots or receipts (optional)" />
              {progress && (
                <div className="mt-2" aria-live="polite">
                  <div className="small mb-1">Uploading file {progress.index} of {progress.total}…</div>
                  <div className="progress" role="progressbar" aria-valuenow={progress.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Upload progress">
                    <div className="progress-bar" style={{ width: `${progress.percent}%` }} />
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        <div className="col-12 col-lg-4">
          <div className="panel position-sticky" style={{ top: '5rem' }}>
            <div className="panel-body">
              <h2 className="h6">Before you submit</h2>
              <ul className="small ps-3">
                <li>Do not include your own passwords, PINs or full card numbers.</li>
                <li>Screenshots of messages and payment receipts help officers act faster.</li>
                <li>You can edit or withdraw the report until an officer starts reviewing it.</li>
              </ul>
              <button type="submit" className="btn btn-primary w-100" disabled={saving}>
                {saving && <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />}
                {editing ? 'Save changes' : 'Submit report'}
              </button>
              <Link to={editing ? `/reports/${id}` : '/reports'} className="btn btn-link w-100 mt-1">Cancel</Link>
            </div>
          </div>
        </div>
      </form>
    </>
  );
}
