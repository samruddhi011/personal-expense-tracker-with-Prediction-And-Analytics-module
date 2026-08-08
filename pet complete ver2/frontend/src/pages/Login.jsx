import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { googleAuth, login } from '../services/api.js';
import { setToken } from '../services/auth.js';
import GoogleSignInButton from '../components/GoogleSignInButton.jsx';

export default function Login({ onAuth }) {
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

    if (!emailRegex.test(normalizedEmail)) {
      setError('Please enter a valid email address');
      return;
    }

    setLoading(true);
    try {
      const res = await login({ email: normalizedEmail, password });
      setToken(res.token);
      onAuth?.(res.token, res.user);
      navigate('/');
    } catch (err) {
      const backendError = err?.response?.data?.error || 'Login failed';
      setError(backendError);
      if (backendError.toLowerCase().includes('not verified')) {
        navigate(`/verify-email?email=${encodeURIComponent(normalizedEmail)}`);
      }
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
      setError(err?.response?.data?.error || 'Google login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto mt-10 bg-white p-6 rounded shadow">
      <h1 className="text-xl font-semibold mb-4">Login</h1>
      {error ? <div className="mb-3 text-red-600 text-sm">{error}</div> : null}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-sm mb-1">Email</label>
          <input className="w-full border rounded px-3 py-2" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
        </div>
        <div>
          <label className="block text-sm mb-1">Password</label>
          <input className="w-full border rounded px-3 py-2" type="password" value={password} onChange={e => setPassword(e.target.value)} required />
        </div>
        <button disabled={loading} className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-60">
          {loading ? 'Signing in...' : 'Login'}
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
        No account? <Link className="text-blue-600" to="/signup">Sign up</Link>
      </p>
      <p className="text-sm mt-1">
        <Link className="text-blue-600" to="/forgot-password">Forgot password?</Link>
      </p>
    </div>
  );
}



