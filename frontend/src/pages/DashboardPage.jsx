import { Link } from 'react-router-dom';
import { dashboardApi } from '../api/endpoints';
import { MatchBadge, SeverityBadge } from '../components/Badges';
import { LossByTypeChart, WeeklyTrendChart } from '../components/Charts';
import IndicatorTag from '../components/IndicatorTag';
import PageHeader from '../components/PageHeader';
import Spinner from '../components/Spinner';
import { EmptyState, ErrorState } from '../components/StateViews';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../hooks/useAuth';
import { REPORT_STATUS, SEVERITY } from '../utils/constants';
import { formatDateTime, formatMoney, timeAgo } from '../utils/format';

const PIPELINE = ['SUBMITTED', 'UNDER_REVIEW', 'LINKED', 'CLOSED', 'REJECTED'];
const STAGE_COLOR = { SUBMITTED: '#8a96a3', UNDER_REVIEW: '#2f6e9e', LINKED: '#24446b', CLOSED: '#2e7d6b', REJECTED: '#b8432f' };

/** Report counts along the triage pipeline; each stage links to the filtered list. */
function Pipeline({ counts }) {
  return (
    <nav className="pipeline mb-4" aria-label="Reports by status">
      {PIPELINE.map((s) => (
        <Link key={s} to={`/reports?status=${s}`} className="stage">
          <div className="stage-count">{counts[s] ?? 0}</div>
          <div className="stage-name">{REPORT_STATUS[s].label}</div>
          <span className="stage-bar" style={{ background: STAGE_COLOR[s] }} aria-hidden="true" />
        </Link>
      ))}
    </nav>
  );
}

function OfficerDashboard() {
  const summary = useApi(() => dashboardApi.summary(), []);
  const hotspots = useApi(() => dashboardApi.hotspots({ minReports: 3, weeks: 8 }), []);

  if (summary.loading && !summary.data) return <Spinner label="Loading the triage overview…" />;
  if (summary.error) return <ErrorState error={summary.error} onRetry={summary.refetch} />;
  const s = summary.data;

  return (
    <>
      <PageHeader
        title="Triage overview"
        subtitle={`${s.reports.newlyFlagged} flagged report${s.reports.newlyFlagged === 1 ? '' : 's'} waiting for a decision, ${s.cases.open} open case${s.cases.open === 1 ? '' : 's'}, ${formatMoney(s.reports.totalLoss)} reported lost in total.`}
      >
        <Link to="/reports?flagged=true" className="btn btn-warning">
          <i className="bi bi-flag me-1" aria-hidden="true" />
          Review flagged reports
        </Link>
      </PageHeader>

      <Pipeline counts={s.reports.byStatus} />

      <div className="row g-4">
        <div className="col-12 col-xl-7">
          <section className="panel h-100" aria-labelledby="flagged-title">
            <div className="panel-head">
              <h2 id="flagged-title">Flagged and awaiting triage</h2>
              <Link to="/reports?flagged=true&sort=-matchScore" className="small">See all</Link>
            </div>
            {s.newlyFlaggedReports.length === 0 ? (
              <EmptyState icon="check2-circle" title="Nothing flagged right now">New reports that match earlier ones will appear here.</EmptyState>
            ) : (
              <ul className="list-group list-group-flush">
                {s.newlyFlaggedReports.map((r) => (
                  <li key={r.id} className="list-group-item px-3 py-2">
                    <div className="d-flex justify-content-between gap-2 flex-wrap">
                      <Link to={`/reports/${r.id}`} className="ref-no">{r.referenceNo}</Link>
                      <MatchBadge score={r.matchScore} />
                    </div>
                    <div className="text-truncate">{r.title}</div>
                    <div className="small text-muted-strong">
                      {r.scamType}, {formatMoney(r.amountLost)} lost, submitted {timeAgo(r.createdAt)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
        <div className="col-12 col-xl-5">
          <section className="panel h-100" aria-labelledby="cases-title">
            <div className="panel-head">
              <h2 id="cases-title">Open cases by severity</h2>
              <Link to="/cases" className="small">All cases</Link>
            </div>
            <div className="panel-body">
              <ul className="list-unstyled mb-0">
                {Object.keys(SEVERITY).reverse().map((sev) => (
                  <li key={sev} className="d-flex justify-content-between align-items-center py-2 border-bottom">
                    <Link to={`/cases?severity=${sev}`} className="text-decoration-none"><SeverityBadge severity={sev} /></Link>
                    <span className="fw-bold fs-5">{s.cases.openBySeverity[sev]}</span>
                  </li>
                ))}
              </ul>
              <dl className="facts mt-3">
                <dt>Flagged reports</dt><dd>{s.reports.flagged}</dd>
                <dt>All reports</dt><dd>{s.reports.total}</dd>
                <dt>Cases escalated</dt><dd>{s.cases.byStatus.ESCALATED}</dd>
              </dl>
            </div>
          </section>
        </div>

        <div className="col-12">
          <section className="panel" aria-labelledby="repeat-title">
            <div className="panel-head">
              <h2 id="repeat-title">Repeated scammer details</h2>
              <span className="small text-muted-strong">Seen in 3 or more reports</span>
            </div>
            {hotspots.loading && !hotspots.data ? (
              <Spinner />
            ) : hotspots.error ? (
              <ErrorState error={hotspots.error} onRetry={hotspots.refetch} />
            ) : hotspots.data.repeatedIndicators.length === 0 ? (
              <EmptyState icon="diagram-3" title="No repeated details yet" />
            ) : (
              <div className="table-responsive">
                <table className="table align-middle mb-0">
                  <caption className="visually-hidden">Indicators that appear in three or more reports</caption>
                  <thead><tr><th scope="col">Detail</th><th scope="col" className="text-end">Reports</th><th scope="col" className="text-end">Victims</th><th scope="col" className="text-end">Reported loss</th><th scope="col">Last seen</th><th scope="col"><span className="visually-hidden">Actions</span></th></tr></thead>
                  <tbody>
                    {hotspots.data.repeatedIndicators.map((i) => (
                      <tr key={i.id}>
                        <td><IndicatorTag indicator={i} showFull /></td>
                        <td className="text-end fw-bold">{i.reportCount}</td>
                        <td className="text-end">{i.reporterCount}</td>
                        <td className="text-end amount">{formatMoney(i.totalLoss)}</td>
                        <td className="small">{timeAgo(i.lastSeen)}</td>
                        <td className="text-end"><Link to={`/reports?search=${encodeURIComponent(i.value)}`} className="small">View reports</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="col-12 col-lg-7">
          <section className="panel h-100" aria-labelledby="trend-title">
            <div className="panel-head"><h2 id="trend-title">Reports per week, by scam type</h2><span className="small text-muted-strong">Last 8 weeks</span></div>
            <div className="panel-body">{hotspots.data ? <WeeklyTrendChart trend={hotspots.data.weeklyTrend} /> : <Spinner />}</div>
          </section>
        </div>
        <div className="col-12 col-lg-5">
          <section className="panel h-100" aria-labelledby="loss-title">
            <div className="panel-head"><h2 id="loss-title">Reported loss by scam type</h2></div>
            <div className="panel-body">{hotspots.data ? <LossByTypeChart rows={hotspots.data.lossByScamType} /> : <Spinner />}</div>
          </section>
        </div>

        <div className="col-12">
          <section className="panel" aria-labelledby="activity-title">
            <div className="panel-head"><h2 id="activity-title">Latest activity</h2><Link to="/audit-log" className="small">Full activity log</Link></div>
            <ul className="list-group list-group-flush">
              {s.recentActivity.map((a) => (
                <li key={a.id} className="list-group-item d-flex flex-wrap justify-content-between gap-2">
                  <span>{a.summary}</span>
                  <time className="small text-muted-strong" dateTime={a.createdAt}>{formatDateTime(a.createdAt)}</time>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}

function ReporterDashboard() {
  const { user } = useAuth();
  const { data, error, loading, refetch } = useApi(() => dashboardApi.summary(), []);
  if (loading && !data) return <Spinner label="Loading your reports…" />;
  if (error) return <ErrorState error={error} onRetry={refetch} />;

  return (
    <>
      <PageHeader
        title={`Hello, ${user.fullName.split(' ')[0]}`}
        subtitle={data.reports.total ? `You have filed ${data.reports.total} report${data.reports.total === 1 ? '' : 's'}. Here is what has changed recently.` : 'You have not filed a report yet.'}
      >
        <Link to="/reports/new" className="btn btn-primary">
          <i className="bi bi-plus-lg me-1" aria-hidden="true" />
          Report a scam
        </Link>
      </PageHeader>

      {data.reports.total === 0 ? (
        <div className="panel">
          <EmptyState
            icon="shield-exclamation"
            title="Were you targeted by a scam?"
            action={<Link to="/reports/new" className="btn btn-primary">Report a scam</Link>}
          >
            Reporting takes about five minutes. Have the scammer&apos;s phone number, account number or website ready if you can.
          </EmptyState>
        </div>
      ) : (
        <>
          <Pipeline counts={data.reports.byStatus} />
          <div className="row g-4">
            <div className="col-12 col-lg-8">
              <section className="panel" aria-labelledby="updates-title">
                <div className="panel-head"><h2 id="updates-title">Latest updates on your reports</h2><Link to="/reports" className="small">All my reports</Link></div>
                {data.latestUpdates.length === 0 ? (
                  <EmptyState title="No updates yet" />
                ) : (
                  <ul className="list-group list-group-flush">
                    {data.latestUpdates.map((u, i) => (
                      <li key={i} className="list-group-item">
                        <div className="d-flex flex-wrap justify-content-between gap-2">
                          <span className="fw-semibold">{u.text}</span>
                          <time className="small text-muted-strong" dateTime={u.at}>{formatDateTime(u.at)}</time>
                        </div>
                        <Link to={`/reports/${u.reportId}`} className="small">{u.referenceNo}</Link>
                        <span className="small text-muted-strong"> — {u.title}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
            <div className="col-12 col-lg-4">
              <section className="panel" aria-labelledby="mine-title">
                <div className="panel-head"><h2 id="mine-title">Your totals</h2></div>
                <div className="panel-body">
                  <dl className="facts">
                    <dt>Reports filed</dt><dd>{data.reports.total}</dd>
                    <dt>Being handled</dt><dd>{data.reports.byStatus.UNDER_REVIEW + data.reports.byStatus.LINKED}</dd>
                    <dt>Money reported lost</dt><dd className="amount">{formatMoney(data.reports.totalLoss)}</dd>
                  </dl>
                  <p className="footnote mt-3 mb-0">
                    If money left your account in the last 24 hours, also call your bank&apos;s helpline straight away and ask them to block the transfer.
                  </p>
                </div>
              </section>
            </div>
          </div>
        </>
      )}
    </>
  );
}

export default function DashboardPage() {
  const { isOfficer } = useAuth();
  return isOfficer ? <OfficerDashboard /> : <ReporterDashboard />;
}
