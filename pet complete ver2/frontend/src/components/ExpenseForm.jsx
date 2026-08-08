import { useState } from 'react';
import { createExpense } from '../services/api.js';

const CATEGORIES = [
  'FOOD',
  'TRANSPORT',
  'RENT',
  'ENTERTAINMENT',
  'UTILITIES',
  'HEALTH',
  'SHOPPING',
  'OTHER'
];

export default function ExpenseForm({ onCreated, onExceeded }) {
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('FOOD');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]); // Default to today
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    const amountCents = Math.round(parseFloat(amount || '0') * 100);
    try {
      const res = await createExpense({ amountCents, description, category, date });
      onCreated?.(res.expense);
      if (res.exceeded) {
        onExceeded?.(res.monthTotalCents);
      }
      setAmount('');
      setDescription('');
      setCategory('FOOD');
      setDate(new Date().toISOString().split('T')[0]); // Reset to today
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 bg-white p-4 rounded border">
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        <div>
          <label className="block text-sm mb-1">Date</label>
          <input 
            required 
            value={date} 
            onChange={e => setDate(e.target.value)} 
            className="w-full border rounded px-3 py-2" 
            type="date" 
            max={new Date().toISOString().split('T')[0]} // Can't select future dates
          />
        </div>
        <div>
          <label className="block text-sm mb-1">Amount</label>
          <input required value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" className="w-full border rounded px-3 py-2" type="number" step="0.01" min="0" />
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm mb-1">Description</label>
          <input required value={description} onChange={e => setDescription(e.target.value)} className="w-full border rounded px-3 py-2" />
        </div>
        <div>
          <label className="block text-sm mb-1">Category</label>
          <select value={category} onChange={e => setCategory(e.target.value)} className="w-full border rounded px-3 py-2">
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>
      <button disabled={loading} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-60">
        {loading ? 'Adding...' : 'Add Expense'}
      </button>
    </form>
  );
}



