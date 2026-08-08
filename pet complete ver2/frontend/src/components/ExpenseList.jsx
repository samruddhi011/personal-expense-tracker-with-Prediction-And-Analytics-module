import { deleteExpense } from '../services/api.js';

export default function ExpenseList({ expenses, onDeleted }) {
  async function handleDelete(id) {
    const res = await deleteExpense(id);
    onDeleted?.(id, res);
  }
  return (
    <div className="bg-white border rounded">
      <div className="px-4 py-2 border-b font-semibold">Recent Expenses</div>
      <ul>
        {expenses.length === 0 ? (
          <li className="px-4 py-3 text-sm text-gray-500">No expenses yet.</li>
        ) : expenses.map(e => (
          <li key={e.id} className="px-4 py-3 border-t flex items-center justify-between">
            <div>
              <div className="font-medium">{e.description}</div>
              <div className="text-xs text-gray-500">{e.category} • {new Date(e.date).toLocaleDateString()}</div>
            </div>
            <div className="flex items-center gap-3">
              <div className="font-semibold">₹{(e.amountCents / 100).toFixed(2)}</div>
              <button onClick={() => handleDelete(e.id)} className="text-red-600 text-sm">Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}



