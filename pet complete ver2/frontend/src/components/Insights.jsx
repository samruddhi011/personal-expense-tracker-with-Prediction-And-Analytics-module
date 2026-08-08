import { useEffect, useMemo, useState } from 'react';
import { getInsights } from '../services/api.js';
import { Bar, Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Tooltip,
  Legend
} from 'chart.js';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend);

function formatCurrency(cents) {
  return `₹${((cents ?? 0) / 100).toFixed(2)}`;
}

export default function Insights({ refreshKey }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    getInsights()
      .then(setData)
      .catch((e) => setError(e?.response?.data?.error || e.message || 'Failed to load insights'))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  const prediction = data?.prediction;
  const regression = prediction?.regression;
  const currentMonth = prediction?.currentMonth;

  const charts = useMemo(() => {
    if (!data) return { overs: null, history: null };

    const oversLabels = (data.topOverspends || []).map((o) => o.category);
    const oversDelta = (data.topOverspends || []).map((o) => Math.max(0, o.deltaVsAvgCents || 0) / 100);
    const oversActual = (data.topOverspends || []).map((o) => (o.amountCents || 0) / 100);
    const oversAvgValues = (data.topOverspends || []).map((o) => (o.avgCents || 0) / 100);

    const historyLabels = (data.history || []).map((h) => h.ym);
    const historyValues = (data.history || []).map((h) => (h.totalCents || 0) / 100);
    const forecastLabel = 'Next (forecast)';
    const historyLine = {
      labels: prediction ? [...historyLabels, forecastLabel] : historyLabels,
      datasets: [
        {
          label: 'Monthly Total (₹)',
          data: prediction ? [...historyValues, (prediction.nextMonthTotalCents || 0) / 100] : historyValues,
          borderColor: '#22c55e',
          backgroundColor: 'rgba(34,197,94,0.15)',
          fill: true,
          tension: 0.25,
          segment: { borderDash: (ctx) => (ctx.p0DataIndex >= historyValues.length - 1 ? [6, 6] : undefined) },
          pointRadius: 4
        }
      ]
    };

    const oversBar = {
      labels: oversLabels,
      datasets: [
        {
          label: 'This month (₹)',
          data: oversActual,
          backgroundColor: '#f97316'
        },
        {
          label: 'Delta vs Avg (₹)',
          data: oversDelta,
          backgroundColor: '#f87171'
        },
        {
          label: 'Avg of prev 3 months (₹)',
          data: oversAvgValues,
          backgroundColor: '#93c5fd'
        }
      ]
    };

    return { overs: oversBar, history: historyLine, oversHasData: oversLabels.length > 0 };
  }, [data, prediction]);

  if (loading) return <div className="bg-white p-4 rounded border">Loading insights...</div>;
  if (error) return <div className="bg-white p-4 rounded border text-red-600">Error: {error}</div>;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <div className="bg-white p-4 rounded border">
        <h3 className="font-semibold mb-2">Top pressure categories</h3>
        {charts.oversHasData ? <Bar data={charts.overs} /> : <div className="text-sm text-gray-500">No overspends detected.</div>}
        <p className="text-sm text-gray-700 mt-3">{data.summaries?.overspends}</p>
      </div>

      <div className="bg-white p-4 rounded border space-y-3">
        <div>
          <h3 className="font-semibold mb-2">Spending trajectory</h3>
          <Line data={charts.history} />
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          <div className="bg-slate-50 border border-slate-200 rounded p-3">
            <div className="font-medium text-slate-700">Current month outlook</div>
            <div className="mt-2 space-y-1 text-slate-600">
              <div>Spent so far: {formatCurrency(currentMonth?.totalCentsSoFar)}</div>
              <div>Projected finish: {formatCurrency(currentMonth?.projectedTotalCents)}</div>
              {currentMonth?.daysObserved ? (
                <div>
                  Pace based on {currentMonth.daysObserved}/{currentMonth.daysInMonth} days.
                </div>
              ) : null}
            </div>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded p-3">
            <div className="font-medium text-slate-700">Next month forecast</div>
            <div className="mt-2 space-y-1 text-slate-600">
              <div>Predicted spend: {formatCurrency(prediction?.nextMonthTotalCents)}</div>
              {regression?.rSquared != null ? (
                <div>Fit (R²): {regression.rSquared.toFixed(2)}</div>
              ) : (
                <div>Fit (R²): not enough data</div>
              )}
              {regression?.standardErrorCents != null ? (
                <div>Std error: {formatCurrency(regression.standardErrorCents)}</div>
              ) : null}
            </div>
          </div>
        </div>
        <p className="text-sm text-gray-700">{data.summaries?.prediction}</p>
      </div>

      <div className="bg-white p-4 rounded border">
        <h3 className="font-semibold mb-2">AI-powered savings playbook</h3>
        {data.suggestions?.length ? (
          <ul className="space-y-3 text-sm">
            {data.suggestions.map((s, idx) => (
              <li key={idx} className="border border-slate-200 rounded p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800">{s.title}</span>
                  {s.priority ? (
                    <span className="text-xs uppercase tracking-wide text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                      {s.priority}
                    </span>
                  ) : null}
                </div>
                <p className="text-slate-600 mt-1">{s.detail}</p>
                {s.action ? <p className="text-slate-500 mt-1 italic">Try this: {s.action}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <div className="text-sm text-gray-500">No specific suggestions right now.</div>
        )}
        <p className="text-sm text-gray-700 mt-3">{data.summaries?.suggestions}</p>
      </div>

      <div className="bg-white p-4 rounded border">
        <h3 className="font-semibold mb-2">Unusual activity watch</h3>
        {data.anomalies?.length ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="pb-2 pr-4 font-medium">Date</th>
                  <th className="pb-2 pr-4 font-medium">Category</th>
                  <th className="pb-2 pr-4 font-medium">Description</th>
                  <th className="pb-2 pr-4 font-medium">Amount</th>
                  <th className="pb-2 pr-4 font-medium">Z-score</th>
                </tr>
              </thead>
              <tbody className="text-slate-700">
                {data.anomalies.map((a) => (
                  <tr key={a.id} className="border-t border-slate-100">
                    <td className="py-2 pr-4">{new Date(a.date).toLocaleDateString()}</td>
                    <td className="py-2 pr-4">{a.category}</td>
                    <td className="py-2 pr-4">{a.description}</td>
                    <td className="py-2 pr-4">{formatCurrency(a.amountCents)}</td>
                    <td className="py-2 pr-4">{a.zScore?.toFixed?.(2) ?? a.zScore}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-sm text-gray-500">No anomalies flagged in the last 90 days.</div>
        )}
        <p className="text-sm text-gray-700 mt-3">{data.summaries?.anomalies}</p>
      </div>
    </div>
  );
}
