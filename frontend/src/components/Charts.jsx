import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from 'chart.js';
import { useState } from 'react';
import { Bar } from 'react-chartjs-2';
import { formatMoney } from '../utils/format';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

// Categorical slots validated for colour-vision deficiency (adjacent pairs); "Other" is a neutral.
const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600'];
const OTHER = '#8a96a3';
const TEXT = '#33465f';
const GRID = '#e6eaef';

const baseOptions = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 300 },
  plugins: {
    legend: { position: 'bottom', labels: { color: TEXT, boxWidth: 12, boxHeight: 12, usePointStyle: false } },
    tooltip: { backgroundColor: '#1b2a41', titleColor: '#fff', bodyColor: '#e6edf5', padding: 10 },
  },
};

function TableToggle({ shown, onToggle, label }) {
  return (
    <button type="button" className="btn btn-link btn-sm p-0" onClick={onToggle} aria-expanded={shown}>
      {shown ? 'Hide table' : 'Show as table'}
      <span className="visually-hidden"> for {label}</span>
    </button>
  );
}

const weekLabel = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Reports per week, stacked by scam type: the top 4 types keep their own colour, the rest fold into "Other". */
export function WeeklyTrendChart({ trend }) {
  const [table, setTable] = useState(false);
  const ranked = [...trend.series].sort((a, b) => b.counts.reduce((x, y) => x + y, 0) - a.counts.reduce((x, y) => x + y, 0));
  const top = ranked.slice(0, 4).sort((a, b) => a.scamType.localeCompare(b.scamType));
  const rest = ranked.slice(4);
  const series = [...top.map((s, i) => ({ ...s, color: SERIES[i] }))];
  if (rest.length) {
    series.push({
      scamType: `Other (${rest.length} types)`,
      color: OTHER,
      counts: trend.weeks.map((_, w) => rest.reduce((sum, s) => sum + s.counts[w], 0)),
    });
  }
  const labels = trend.weeks.map((w) => `w/c ${weekLabel(w)}`);
  const data = {
    labels,
    datasets: series.map((s) => ({
      label: s.scamType,
      data: s.counts,
      backgroundColor: s.color,
      borderColor: '#ffffff',
      borderWidth: { top: 2, left: 0, right: 0, bottom: 0 },
      borderRadius: 3,
      maxBarThickness: 34,
    })),
  };
  const options = {
    ...baseOptions,
    scales: {
      x: { stacked: true, grid: { display: false }, ticks: { color: TEXT } },
      y: { stacked: true, beginAtZero: true, ticks: { precision: 0, color: TEXT }, grid: { color: GRID }, border: { display: false } },
    },
  };
  return (
    <>
      <div className="chart-box" role="img" aria-label="Stacked bar chart of reports submitted per week by scam type">
        <Bar data={data} options={options} />
      </div>
      <div className="mt-2"><TableToggle shown={table} onToggle={() => setTable(!table)} label="weekly reports" /></div>
      {table && (
        <div className="table-responsive mt-2">
          <table className="table table-sm small">
            <caption className="visually-hidden">Reports per week by scam type</caption>
            <thead><tr><th scope="col">Scam type</th>{labels.map((l) => <th scope="col" key={l} className="text-end">{l}</th>)}</tr></thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.scamType}><th scope="row" className="fw-normal"><span className="legend-swatch" style={{ background: s.color }} />{s.scamType}</th>{s.counts.map((c, i) => <td key={i} className="text-end">{c}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** Total reported loss per scam type: one series, so one hue and no legend. */
export function LossByTypeChart({ rows }) {
  const [table, setTable] = useState(false);
  const withLoss = rows.filter((r) => r.reportCount > 0);
  const data = {
    labels: withLoss.map((r) => r.scamType),
    datasets: [{ label: 'Reported loss', data: withLoss.map((r) => r.totalLoss), backgroundColor: '#24446b', borderRadius: 3, maxBarThickness: 22 }],
  };
  const options = {
    ...baseOptions,
    indexAxis: 'y',
    plugins: {
      ...baseOptions.plugins,
      legend: { display: false },
      tooltip: { ...baseOptions.plugins.tooltip, callbacks: { label: (ctx) => ` ${formatMoney(ctx.parsed.x)}` } },
    },
    scales: {
      x: { beginAtZero: true, grid: { color: GRID }, border: { display: false }, ticks: { color: TEXT, callback: (v) => (v >= 1000 ? `${v / 1000}k` : v) } },
      y: { grid: { display: false }, ticks: { color: TEXT } },
    },
  };
  return (
    <>
      <div className="chart-box" role="img" aria-label="Bar chart of total reported loss by scam type">
        <Bar data={data} options={options} />
      </div>
      <div className="mt-2"><TableToggle shown={table} onToggle={() => setTable(!table)} label="loss by scam type" /></div>
      {table && (
        <table className="table table-sm small mt-2">
          <caption className="visually-hidden">Reported loss by scam type</caption>
          <thead><tr><th scope="col">Scam type</th><th scope="col" className="text-end">Reports</th><th scope="col" className="text-end">Reported loss</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.scamType}><td>{r.scamType}</td><td className="text-end">{r.reportCount}</td><td className="text-end amount">{formatMoney(r.totalLoss)}</td></tr>)}</tbody>
        </table>
      )}
    </>
  );
}
