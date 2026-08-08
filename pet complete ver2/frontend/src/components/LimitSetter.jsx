import { useState } from 'react';
import { setMonthlyLimit } from '../services/api.js';

export default function LimitSetter({ user, onUpdated }) {
  const [limit, setLimit] = useState(user?.monthlyLimit != null ? (user.monthlyLimit / 100).toFixed(2) : '');
  const [loading, setLoading] = useState(false);

  async function handleSave(e) {
    e.preventDefault();
    setLoading(true);
    const cents = limit === '' ? null : Math.round(parseFloat(limit || '0') * 100);
    const res = await setMonthlyLimit(cents);
    onUpdated?.(res.user);
    setLoading(false);
  }

  return (
    <form onSubmit={handleSave} className="bg-white p-4 rounded border space-y-3">
      <div className="flex items-end gap-3">
        <div>
          <label className="block text-sm mb-1">Monthly Limit</label>
          <input value={limit} onChange={e => setLimit(e.target.value)} className="border rounded px-3 py-2" type="number" step="0.01" min="0" placeholder="0.00" />
        </div>
        <button disabled={loading} className="h-10 px-3 rounded bg-gray-900 text-white">{loading ? 'Saving...' : 'Save'}</button>
      </div>
      <p className="text-xs text-gray-500">Leave empty to remove limit.</p>
    </form>
  );
}



