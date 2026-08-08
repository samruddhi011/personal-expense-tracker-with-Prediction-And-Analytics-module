import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { googleAuth, signup } from '../services/api.js';
import { setToken } from '../services/auth.js';
import GoogleSignInButton from '../components/GoogleSignInButton.jsx';

export default function Signup({ onAuth }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const normalizedEmail = email.trim().toLowerCase();
    const trimmedName = name.trim();

    if (!emailRegex.test(normalizedEmail)) {
      setError('Please enter a valid email address');
      return;
    }

    setLoading(true);
    try {
      await signup({ name: trimmedName, email: normalizedEmail, password });
      navigate(`/verify-email?email=${encodeURIComponent(normalizedEmail)}`);
    } catch (err) {
      const errorMsg = err?.response?.data?.error || err?.message || 'Signup failed';
      console.error('Signup error:', err);
      setError(errorMsg);
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn(credential) {
    setError('');
    setLoading(true);
    try {
      const res = await googleAuth({ credential });
      setToken(res.token);
      onAuth?.(res.token, res.user);
      navigate('/');
    } catch (err) {
      setError(err?.response?.data?.error || 'Google signup failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto mt-10 bg-white p-6 rounded shadow">
      <h1 className="text-xl font-semibold mb-4">Sign up</h1>
      {error ? <div className="mb-3 text-red-600 text-sm">{error}</div> : null}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-sm mb-1">Name</label>
          <input className="w-full border rounded px-3 py-2" value={name} onChange={e => setName(e.target.value)} required />
        </div>
        <div>
          <label className="block text-sm mb-1">Email</label>
          <input className="w-full border rounded px-3 py-2" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
        </div>
        <div>
          <label className="block text-sm mb-1">Password</label>
          <input className="w-full border rounded px-3 py-2" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
        </div>
        <button disabled={loading} className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-60">
          {loading ? 'Creating...' : 'Create account'}
        </button>
      </form>
      <div className="my-4 flex items-center">
        <div className="h-px bg-gray-200 flex-1" />
        <span className="px-2 text-xs text-gray-500">OR</span>
        <div className="h-px bg-gray-200 flex-1" />
      </div>
      <GoogleSignInButton
        onCredential={handleGoogleSignIn}
        onError={(msg) => setError(msg)}
      />
      <p className="text-sm mt-3">
        Have an account? <Link className="text-blue-600" to="/login">Login</Link>
      </p>
    </div>
  );
}



