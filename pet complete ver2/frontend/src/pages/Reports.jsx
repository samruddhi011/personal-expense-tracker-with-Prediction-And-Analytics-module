import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { downloadReport, generateReport, listReports } from '../services/api.js';

function getDefaultMonthYear() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function formatInr(cents) {
  if (cents == null) return '—';
  return `₹${(cents / 100).toFixed(2)}`;
}

function triggerBlobDownload(blob, fileName) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

function fileNameFromDisposition(header, fallback) {
  if (!header) return fallback;
  const match = header.match(/filename="?([^"]+)"?/i);
  return match?.[1] || fallback;
}

export default function Reports() {
  const navigate = useNavigate();
  const defaults = getDefaultMonthYear();
  const [type, setType] = useState('MONTHLY');
  const [format, setFormat] = useState('PDF');
  const [year, setYear] = useState(defaults.year);
  const [month, setMonth] = useState(defaults.month);
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function refreshHistory() {
    try {
      const res = await listReports();
      setReports(res.reports || []);
    } catch {
      setReports([]);
    }
  }

  useEffect(() => {
    refreshHistory();
  }, []);

  async function handleGenerate(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const payload = { type, format };
      if (type === 'MONTHLY') {
        payload.year = Number(year);
        payload.month = Number(month);
      } else {
        if (!periodStart || !periodEnd) {
          setError('Select both start and end dates');
          setLoading(false);
          return;
        }
        payload.periodStart = new Date(periodStart).toISOString();
        payload.periodEnd = new Date(periodEnd).toISOString();
      }

      const response = await generateReport(payload);
      const ext = format === 'PDF' ? 'pdf' : 'csv';
      const fallback = `expense-report.${ext}`;
      const fileName = fileNameFromDisposition(
        response.headers['content-disposition'],
        fallback
      );
      triggerBlobDownload(response.data, fileName);
      await refreshHistory();
    } catch (err) {
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          setError(json.error || 'Failed to generate report');
        } catch {
          setError('Failed to generate report');
        }
      } else {
        setError(err.response?.data?.error || 'Failed to generate report');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleRedownload(id, reportFormat) {
    setLoading(true);
    setError('');
    try {
      const response = await downloadReport(id);
      const ext = reportFormat === 'PDF' ? 'pdf' : 'csv';
      const fileName = fileNameFromDisposition(
        response.headers['content-disposition'],
        `expense-report.${ext}`
      );
      triggerBlobDownload(response.data, fileName);
    } catch (err) {
      if (err.response?.data instanceof Blob) {
        try {
          const text = await err.response.data.text();
          const json = JSON.parse(text);
          setError(json.error || 'Failed to download report');
        } catch {
          setError('Failed to download report');
        }
      } else {
        setError(err.response?.data?.error || 'Failed to download report');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="text-blue-600 hover:text-blue-800 mb-4"
        >
          ← Back to Dashboard
        </button>
        <h1 className="text-2xl font-semibold">Reports</h1>
        <p className="text-sm text-gray-600 mt-1">
          Generate monthly or custom-range expense reports as PDF or CSV.
        </p>
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      <form onSubmit={handleGenerate} className="bg-white p-6 rounded shadow space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm mb-1">Report type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full border rounded px-3 py-2"
            >
              <option value="MONTHLY">Monthly</option>
              <option value="CUSTOM_RANGE">Custom date range</option>
            </select>
          </div>
          <div>
            <label className="block text-sm mb-1">Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              className="w-full border rounded px-3 py-2"
            >
              <option value="PDF">PDF</option>
              <option value="CSV">CSV</option>
            </select>
          </div>
        </div>

        {type === 'MONTHLY' ? (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm mb-1">Year</label>
              <input
                type="number"
                min="2000"
                max="2100"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full border rounded px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="block text-sm mb-1">Month</label>
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full border rounded px-3 py-2"
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {new Date(2000, m - 1, 1).toLocaleString('default', { month: 'long' })}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm mb-1">Start date</label>
              <input
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="w-full border rounded px-3 py-2"
                required
              />
            </div>
            <div>
              <label className="block text-sm mb-1">End date</label>
              <input
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="w-full border rounded px-3 py-2"
                required
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 disabled:opacity-60"
        >
          {loading ? 'Generating...' : `Generate ${format}`}
        </button>
      </form>

      <div className="bg-white rounded shadow border">
        <div className="px-4 py-3 border-b font-semibold">Recent reports</div>
        {reports.length === 0 ? (
          <p className="px-4 py-3 text-sm text-gray-500">No reports generated yet.</p>
        ) : (
          <ul>
            {reports.map((r) => (
              <li key={r.id} className="px-4 py-3 border-t flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium">{r.title || 'Expense report'}</div>
                  <div className="text-xs text-gray-500">
                    {r.format} · {r.status} · {new Date(r.createdAt).toLocaleString()}
                  </div>
                  {r.metadata?.totalCents != null ? (
                    <div className="text-xs text-gray-600 mt-1">
                      {r.metadata.expenseCount} expenses · {formatInr(r.metadata.totalCents)}
                    </div>
                  ) : null}
                </div>
                {r.status === 'READY' ? (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleRedownload(r.id, r.format)}
                    className="text-blue-600 text-sm hover:text-blue-800 disabled:opacity-60"
                  >
                    Download again
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
