import { Link, useNavigate } from 'react-router-dom';
import ExpenseForm from '../components/ExpenseForm.jsx';

export default function AddExpense() {
  const navigate = useNavigate();

  function handleCreated() {
    // Navigate back to dashboard after successful creation
    navigate('/');
  }

  function handleExceeded(monthTotalCents) {
    alert(`Monthly limit exceeded! Current total: ₹${(monthTotalCents / 100).toFixed(2)}`);
    // Still navigate back after showing alert
    navigate('/');
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-4">
        <button
          onClick={() => navigate('/')}
          className="text-blue-600 hover:text-blue-800 mb-4"
        >
          ← Back to Dashboard
        </button>
      </div>
      <div className="bg-white p-6 rounded shadow">
        <h1 className="text-2xl font-semibold mb-2">Add New Expense</h1>
        <p className="text-sm text-gray-600 mb-6">
          Prefer speaking? <Link to="/voice-expense" className="text-indigo-600 hover:text-indigo-800">Use voice entry</Link>
        </p>
        <ExpenseForm onCreated={handleCreated} onExceeded={handleExceeded} />
      </div>
    </div>
  );
}



