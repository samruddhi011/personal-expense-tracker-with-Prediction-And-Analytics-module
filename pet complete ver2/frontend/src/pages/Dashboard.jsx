import { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { getMe, getSummary, listExpenses, getNextMonthPrediction } from '../services/api.js';
import ExpenseList from '../components/ExpenseList.jsx';
import LimitSetter from '../components/LimitSetter.jsx';
import CategoryChart from '../components/CategoryChart.jsx';
import Insights from '../components/Insights.jsx';

export default function Dashboard({ onUserLoaded }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState({ monthTotalCents: 0, monthlyLimitCents: null, exceeded: false, categories: {} });
  const [prediction, setPrediction] = useState(null);
  const [predictionLoading, setPredictionLoading] = useState(true);

  async function refreshAll() {
    const [meRes, expRes, sumRes] = await Promise.all([getMe(), listExpenses(), getSummary()]);
    setUser(meRes.user);
    onUserLoaded?.(meRes.user);
    setExpenses(expRes.expenses);
    setSummary(sumRes);
  }

  async function fetchPrediction() {
    setPredictionLoading(true);
    try {
      const data = await getNextMonthPrediction();
      setPrediction(data);
    } catch (error) {
      console.error('Failed to fetch prediction:', error);
      setPrediction(null);
    } finally {
      setPredictionLoading(false);
    }
  }

  useEffect(() => {
    refreshAll();
    fetchPrediction();
  }, [location.pathname]);


  function handleDeleted(id, res) {
    setExpenses(prev => prev.filter(e => e.id !== id));
    setSummary(prev => ({ ...prev, monthTotalCents: res.monthTotalCents, exceeded: res.exceeded }));
  }

  function handleLimitUpdated(u) {
    setUser(u);
    refreshAll();
    fetchPrediction();
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded border">
          <div className="text-sm text-gray-500">This month total</div>
          <div className="text-2xl font-bold">₹{(summary.monthTotalCents / 100).toFixed(2)}</div>
        </div>
        <div className="bg-white p-4 rounded border">
          <div className="text-sm text-gray-500">Monthly limit</div>
          <div className={`text-2xl font-bold ${summary.exceeded ? 'text-red-600' : ''}`}>
            {summary.monthlyLimitCents == null ? '—' : `₹${(summary.monthlyLimitCents / 100).toFixed(2)}`}
          </div>
        </div>
        <div className="bg-white p-4 rounded border">
          <div className="text-sm text-gray-500">Status</div>
          <div className={`text-2xl font-bold ${summary.exceeded ? 'text-red-600' : 'text-green-600'}`}>
            {summary.exceeded ? 'Exceeded' : 'Within limit'}
          </div>
        </div>
      </div>

      {predictionLoading ? (
        <div className="bg-white p-4 rounded border">
          <div className="text-sm text-gray-500">Loading prediction...</div>
        </div>
      ) : prediction && prediction.hasEnoughData ? (
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-4 rounded border border-blue-200">
          <div className="flex items-center justify-between mb-2">
            <div className="text-sm font-medium text-blue-800">🔮 Next Month Prediction</div>
            <div className="text-xs uppercase tracking-wide text-blue-600 bg-blue-100 px-2 py-0.5 rounded">
              {prediction.confidence === 'high' ? 'High Confidence' : prediction.confidence === 'medium' ? 'Medium Confidence' : 'Low Confidence'}
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <div className="text-3xl font-bold text-blue-900">
              ₹{((prediction.prediction?.nextMonthTotalCents || 0) / 100).toFixed(2)}
            </div>
            <div className="text-sm text-blue-700">
              based on {prediction.dataPoints} months of data
            </div>
          </div>
          {prediction.prediction?.exceedsLimit && (
            <div className="mt-2 text-sm text-red-700 font-medium">
              ⚠️ Predicted to exceed limit by ₹{((prediction.prediction?.overByCents || 0) / 100).toFixed(2)}
            </div>
          )}
          {prediction.prediction?.regression?.rSquared != null && (
            <div className="mt-2 text-xs text-blue-600">
              Model fit (R²): {prediction.prediction.regression.rSquared.toFixed(2)} • 
              Trend: {prediction.prediction.regression.slope > 0 ? '↑ Increasing' : prediction.prediction.regression.slope < 0 ? '↓ Decreasing' : '→ Stable'}
            </div>
          )}
        </div>
      ) : prediction && !prediction.hasEnoughData ? (
        <div className="bg-gray-50 p-4 rounded border border-gray-200">
          <div className="text-sm text-gray-600">
            📊 Need at least {3 - prediction.dataPoints} more month{prediction.dataPoints < 2 ? 's' : ''} of data to generate predictions
          </div>
        </div>
      ) : null}

      <LimitSetter user={user} onUpdated={handleLimitUpdated} />

      <div className="bg-white p-4 rounded border flex flex-wrap gap-3">
        <button
          onClick={() => navigate('/add-expense')}
          className="bg-blue-600 text-white px-6 py-2 rounded hover:bg-blue-700 font-medium"
        >
          + Add Expense
        </button>
        <button
          onClick={() => navigate('/voice-expense')}
          className="bg-indigo-600 text-white px-6 py-2 rounded hover:bg-indigo-700 font-medium"
        >
          🎤 Voice Entry
        </button>
        <button
          onClick={() => navigate('/reports')}
          className="bg-emerald-600 text-white px-6 py-2 rounded hover:bg-emerald-700 font-medium"
        >
          📄 Reports
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ExpenseList expenses={expenses} onDeleted={handleDeleted} />
        <CategoryChart categories={summary.categories || {}} />
      </div>

      <Insights refreshKey={user?.monthlyLimit} />
    </div>
  );
}



