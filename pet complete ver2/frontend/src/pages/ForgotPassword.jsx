import { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgotPassword } from '../services/api.js';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const data = await forgotPassword({ email: email.trim().toLowerCase() });
      setMessage(data?.message || 'If this email exists, a reset link has been sent.');
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to request password reset');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto mt-10 bg-white p-6 rounded shadow">
      <h1 className="text-xl font-semibold mb-4">Forgot Password</h1>
      {message ? <div className="mb-3 text-green-700 text-sm">{message}</div> : null}
      {error ? <div className="mb-3 text-red-600 text-sm">{error}</div> : null}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-sm mb-1">Email</label>
          <input
            className="w-full border rounded px-3 py-2"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <button disabled={loading} className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-60">
          {loading ? 'Sending...' : 'Send Reset Link'}
        </button>
      </form>
      <p className="text-sm mt-3">
        Back to <Link className="text-blue-600" to="/login">Login</Link>
      </p>
    </div>
  );
}

