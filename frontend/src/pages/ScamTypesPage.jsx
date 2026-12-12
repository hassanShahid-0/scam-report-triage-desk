import { useState } from 'react';
import { getFieldErrors } from '../api/client';
import { scamTypesApi } from '../api/endpoints';
import ConfirmModal from '../components/ConfirmModal';
import DataTable from '../components/DataTable';
import FormField from '../components/FormField';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { EmptyState, ErrorState } from '../components/StateViews';
import { useApi } from '../hooks/useApi';
import { useNotify } from '../hooks/useNotify';
import { RISK_LEVEL } from '../utils/constants';

const BLANK = { name: '', description: '', riskLevel: 'MEDIUM', isActive: true };

export default function ScamTypesPage() {
  const notify = useNotify();
  const { data, error, loading, refetch } = useApi(() => scamTypesApi.list({ includeInactive: true }), []);
  const [editing, setEditing] = useState(null); // null | 'new' | type
  const [form, setForm] = useState(BLANK);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [deleteError, setDeleteError] = useState(null);

  const openForm = (type) => {
    setEditing(type ?? 'new');
    setForm(type ? { name: type.name, description: type.description ?? '', riskLevel: type.riskLevel, isActive: type.isActive } : BLANK);
    setErrors({});
  };

  const save = async () => {
    const name = form.name.trim();
    if (name.length < 3 || name.length > 80) return setErrors({ name: 'Name must be 3 to 80 characters' });
    setBusy(true);
    try {
      const body = { ...form, name, description: form.description.trim() || undefined };
      if (editing === 'new') await scamTypesApi.create(body);
      else await scamTypesApi.update(editing.id, body);
      notify.success(editing === 'new' ? `"${name}" added.` : `"${name}" saved.`);
      setEditing(null);
      refetch();
    } catch (err) {
      const fields = getFieldErrors(err);
      if (err.response?.status === 409) fields.name = err.response.data.message;
      setErrors(fields);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setDeleteError(null);
    try {
      await scamTypesApi.remove(deleting.id);
      notify.success(`"${deleting.name}" deleted.`);
      setDeleting(null);
      refetch();
    } catch (err) {
      setDeleteError(err.response?.data?.message ?? 'The scam type could not be deleted.');
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    { key: 'name', header: 'Name', render: (t) => <span className="fw-semibold">{t.name}</span> },
    { key: 'description', header: 'Description', render: (t) => <span className="small">{t.description || '—'}</span> },
    { key: 'riskLevel', header: 'Risk', render: (t) => RISK_LEVEL[t.riskLevel] },
    { key: 'reportCount', header: 'Reports', className: 'text-end', render: (t) => t.reportCount },
    { key: 'isActive', header: 'Shown to reporters', render: (t) => (t.isActive ? <span className="badge bg-success">Active</span> : <span className="badge bg-secondary">Hidden</span>) },
    {
      key: 'actions',
      header: <span className="visually-hidden">Actions</span>,
      className: 'text-end text-nowrap',
      render: (t) => (
        <>
          <button type="button" className="btn btn-sm btn-outline-primary me-2" onClick={() => openForm(t)}>Edit<span className="visually-hidden"> {t.name}</span></button>
          <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => { setDeleteError(null); setDeleting(t); }}>Delete<span className="visually-hidden"> {t.name}</span></button>
        </>
      ),
    },
  ];

  return (
    <>
      <PageHeader title="Scam types" subtitle="The categories reporters choose from. Types used by reports cannot be deleted; hide them instead.">
        <button type="button" className="btn btn-primary" onClick={() => openForm(null)}>
          <i className="bi bi-plus-lg me-1" aria-hidden="true" />Add scam type
        </button>
      </PageHeader>

      {loading && !data ? (
        <Spinner />
      ) : error ? (
        <div className="panel"><ErrorState error={error} onRetry={refetch} /></div>
      ) : data.length === 0 ? (
        <div className="panel"><EmptyState icon="tags" title="No scam types yet" /></div>
      ) : (
        <DataTable caption="Scam types" columns={columns} rows={data} />
      )}

      <ConfirmModal show={!!editing} title={editing === 'new' ? 'Add a scam type' : `Edit "${editing?.name}"`} confirmLabel={editing === 'new' ? 'Add scam type' : 'Save changes'}
        confirmVariant="primary" busy={busy} onCancel={() => setEditing(null)} onConfirm={save}>
        <FormField name="name" label="Name" required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} />
        <FormField name="description" as="textarea" rows={2} label="Description" maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} error={errors.description} />
        <FormField name="riskLevel" as="select" label="Risk level" value={form.riskLevel} onChange={(e) => setForm({ ...form, riskLevel: e.target.value })}
          options={Object.entries(RISK_LEVEL).map(([value, label]) => ({ value, label }))} />
        <div className="form-check form-switch">
          <input className="form-check-input" type="checkbox" role="switch" id="type-active" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
          <label className="form-check-label" htmlFor="type-active">Show this type on the report form</label>
        </div>
      </ConfirmModal>

      <ConfirmModal show={!!deleting} title={`Delete "${deleting?.name}"?`} confirmLabel="Delete" busy={busy} onCancel={() => setDeleting(null)} onConfirm={remove} confirmDisabled={!!deleteError}>
        {deleteError ? <div className="alert alert-warning mb-0" role="alert">{deleteError}</div> : <p className="mb-0">This cannot be undone.</p>}
      </ConfirmModal>
    </>
  );
}
