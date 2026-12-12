import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { casesApi, reportsApi } from '../api/endpoints';
import { useApi } from '../hooks/useApi';
import { useNotify } from '../hooks/useNotify';
import { SEVERITY } from '../utils/constants';
import { formatMoney } from '../utils/format';
import { MatchBadge, StatusBadge } from './Badges';
import ConfirmModal from './ConfirmModal';
import FormField from './FormField';
import IndicatorTag from './IndicatorTag';
import Spinner from './Spinner';
import { ErrorState } from './StateViews';

const LINKABLE = ['SUBMITTED', 'UNDER_REVIEW'];

function ScoreMeter({ score }) {
  const segments = 10;
  const lit = Math.round((score / 100) * segments);
  const tone = score >= 50 ? 'on-high' : score >= 20 ? 'on-medium' : 'on-low';
  return (
    <div className="score-meter" role="img" aria-label={`Match score ${score} out of 100`}>
      {Array.from({ length: segments }, (_, i) => (
        <span key={i} className={`seg ${i < lit ? tone : ''}`} />
      ))}
    </div>
  );
}

/**
 * Officer-only panel: reports that share indicators with this one, the live
 * score, and one-click "link to suggested case" / "create a case from these".
 */
export default function MatchPanel({ report, onChanged }) {
  const notify = useNotify();
  const navigate = useNavigate();
  const { data, error, loading, refetch } = useApi(() => reportsApi.matches(report.id), [report.id, report.status, report.caseId]);
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ title: '', severity: 'HIGH' });
  const [formError, setFormError] = useState(null);

  const reportLinkable = !report.caseId && LINKABLE.includes(report.status);
  const sharedIds = useMemo(() => new Set(data?.matches.flatMap((m) => m.sharedIndicators.map((s) => s.id)) ?? []), [data]);

  if (loading && !data) return <Spinner label="Checking for related reports…" />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return null;

  const level = data.liveScore >= 50 ? 'High' : data.liveScore >= 20 ? 'Medium' : 'No';
  const linkableMatches = data.matches.filter((m) => !m.report.case && LINKABLE.includes(m.report.status));

  const linkToSuggested = async () => {
    setBusy(true);
    try {
      await casesApi.linkReport(data.suggestedCase.id, report.id);
      notify.success(`${report.referenceNo} linked to ${data.suggestedCase.caseNumber}.`);
      onChanged?.();
    } catch {
      /* toast shown by the API layer */
    } finally {
      setBusy(false);
    }
  };

  const openCreate = () => {
    const first = data.matches[0]?.sharedIndicators[0];
    setForm({
      title: first ? `Reports sharing ${first.maskedValue}` : `Cluster around ${report.referenceNo}`,
      severity: data.liveScore >= 50 ? 'HIGH' : 'MEDIUM',
    });
    setSelected(linkableMatches.map((m) => m.report.id));
    setFormError(null);
    setModal(true);
  };

  const createCase = async () => {
    if (form.title.trim().length < 5) {
      setFormError('Give the case a title of at least 5 characters');
      return;
    }
    setBusy(true);
    try {
      const created = await casesApi.create({ title: form.title.trim(), severity: form.severity, fromReportId: report.id });
      let linked = 1;
      for (const id of selected) {
        try {
          await casesApi.linkReport(created.id, id);
          linked += 1;
        } catch {
          /* already linked by someone else: skip, toast already shown */
        }
      }
      notify.success(`${created.caseNumber} opened with ${linked} linked report${linked === 1 ? '' : 's'}.`);
      setModal(false);
      navigate(`/cases/${created.id}`);
    } catch (err) {
      setFormError(err.response?.data?.message?.toString() ?? 'The case could not be created');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel" aria-labelledby="match-title">
      <div className="panel-head">
        <h2 id="match-title">Related reports</h2>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={refetch} disabled={loading}>
          <i className="bi bi-arrow-clockwise me-1" aria-hidden="true" />
          Recheck
        </button>
      </div>
      <div className="panel-body">
        <div className="d-flex align-items-end gap-3 mb-2">
          <span className="score-figure">{data.liveScore}</span>
          <div className="flex-grow-1 pb-1">
            <div className="small fw-semibold mb-1">{level} match{data.liveScore ? '' : 'es found'}</div>
            <ScoreMeter score={data.liveScore} />
          </div>
        </div>
        <p className="footnote mb-3">
          Score from shared details (phone/account +50, website +40, email +30, handle +20) plus same scam type (+10), dates within 14 days (+5)
          {data.trigramEnabled ? ' and similar wording (+10)' : ''}. Scores are advice — you decide what to link.
          {data.snapshotScore !== data.liveScore && <> Score at submission: {data.snapshotScore}.</>}
        </p>

        {report.case && (
          <p className="alert alert-info py-2 small mb-3">
            Already in <Link to={`/cases/${report.caseId}`}>{report.case.caseNumber}</Link>.
          </p>
        )}

        {reportLinkable && (data.suggestedCase || data.matches.length > 0) && (
          <div className="d-flex flex-wrap gap-2 mb-3">
            {data.suggestedCase && data.suggestedCase.status !== 'CLOSED' && (
              <button type="button" className="btn btn-primary btn-sm" onClick={linkToSuggested} disabled={busy}>
                <i className="bi bi-link-45deg me-1" aria-hidden="true" />
                Link to {data.suggestedCase.caseNumber}
              </button>
            )}
            {data.matches.length > 0 && (
              <button type="button" className="btn btn-outline-primary btn-sm" onClick={openCreate} disabled={busy}>
                <i className="bi bi-folder-plus me-1" aria-hidden="true" />
                Create a case from these
              </button>
            )}
          </div>
        )}
        {data.suggestedCase && reportLinkable && (
          <p className="small mb-3">
            Suggested case: <Link to={`/cases/${data.suggestedCase.id}`}>{data.suggestedCase.caseNumber}</Link> — {data.suggestedCase.title}
          </p>
        )}

        {data.matches.length === 0 ? (
          <p className="text-muted-strong small mb-0">No other report shares a phone number, account, website, email or handle with this one.</p>
        ) : (
          <ul className="list-unstyled mb-0">
            {data.matches.map((m) => (
              <li key={m.report.id} className="border-top pt-3 mt-3">
                <div className="d-flex flex-wrap justify-content-between gap-2">
                  <div className="min-w-0">
                    <Link to={`/reports/${m.report.id}`} className="ref-no">{m.report.referenceNo}</Link>
                    <span className="ms-2">{m.report.title}</span>
                  </div>
                  <MatchBadge score={m.score} level={m.level} />
                </div>
                <div className="d-flex flex-wrap gap-2 align-items-center small my-2">
                  <StatusBadge status={m.report.status} />
                  {m.report.case && <Link to={`/cases/${m.report.case.id}`}>{m.report.case.caseNumber}</Link>}
                  <span className="text-muted-strong">{m.report.scamType?.name}</span>
                  <span className="amount text-muted-strong">{formatMoney(m.report.amountLost)}</span>
                </div>
                <div>
                  {m.sharedIndicators.map((s) => (
                    <IndicatorTag key={s.id} indicator={s} showFull shared />
                  ))}
                </div>
                <p className="footnote mb-0">{m.reasons.join(', ')}</p>
              </li>
            ))}
          </ul>
        )}

        {data.indicators.length > 0 && (
          <div className="mt-3 pt-3 border-top">
            <div className="small fw-semibold mb-1">This report&apos;s details</div>
            {data.indicators.map((i) => (
              <IndicatorTag key={i.id} indicator={i} showFull shared={sharedIds.has(i.id)} />
            ))}
          </div>
        )}
      </div>

      <ConfirmModal
        show={modal}
        title="Create a case from related reports"
        confirmLabel="Create case"
        confirmVariant="primary"
        busy={busy}
        onCancel={() => setModal(false)}
        onConfirm={createCase}
      >
        {formError && <div className="alert alert-danger py-2 small" role="alert">{formError}</div>}
        <FormField name="caseTitle" label="Case title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <FormField
          name="caseSeverity"
          label="Severity"
          as="select"
          value={form.severity}
          onChange={(e) => setForm({ ...form, severity: e.target.value })}
          options={Object.entries(SEVERITY).map(([value, m]) => ({ value, label: m.label }))}
        />
        <fieldset>
          <legend className="form-label fw-semibold fs-6">Reports to link</legend>
          <div className="form-check">
            <input className="form-check-input" type="checkbox" id="link-self" checked disabled />
            <label className="form-check-label" htmlFor="link-self">{report.referenceNo} (this report)</label>
          </div>
          {linkableMatches.map((m) => (
            <div className="form-check" key={m.report.id}>
              <input
                className="form-check-input"
                type="checkbox"
                id={`link-${m.report.id}`}
                checked={selected.includes(m.report.id)}
                onChange={(e) => setSelected((s) => (e.target.checked ? [...s, m.report.id] : s.filter((x) => x !== m.report.id)))}
              />
              <label className="form-check-label" htmlFor={`link-${m.report.id}`}>
                {m.report.referenceNo} — score {m.score}
              </label>
            </div>
          ))}
          {linkableMatches.length < data.matches.length && (
            <p className="footnote mt-2 mb-0">Reports already in a case, rejected or closed cannot be added here.</p>
          )}
        </fieldset>
      </ConfirmModal>
    </section>
  );
}
