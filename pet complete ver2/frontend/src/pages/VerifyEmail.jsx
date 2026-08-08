import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { resendVerification, verifyEmail } from '../services/api.js';
import { setToken } from '../services/auth.js';

export default function VerifyEmail({ onAuth }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  async function handleVerify(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    const normalizedEmail = email.trim().toLowerCase();
    const otp = code.trim();

    if (!emailRegex.test(normalizedEmail)) {
      setError('Please enter a valid email address');
      return;
    }
    if (!/^\d{6}$/.test(otp)) {
      setError('Enter a valid 6-digit OTP');
      return;
    }

    setLoading(true);
    try {
      const res = await verifyEmail({ email: normalizedEmail, code: otp });
      setToken(res.token);
      onAuth?.(res.token, res.user);
      navigate('/');
    } catch (err) {
      setError(err?.response?.data?.error || 'Verification failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setError('');
    setMessage('');
    const normalizedEmail = email.trim().toLowerCase();

    if (!emailRegex.test(normalizedEmail)) {
      setError('Please enter a valid email address');
      return;
    }

    setResending(true);
    try {
      const res = await resendVerification({ email: normalizedEmail });
      setMessage(res?.message || 'OTP sent');
    } catch (err) {
      setError(err?.response?.data?.error || 'Failed to resend OTP');
    } finally {
      setResending(false);
    }
  }

  return (
    <div className="max-w-md mx-auto mt-10 bg-white p-6 rounded shadow">
      <h1 className="text-xl font-semibold mb-4">Verify your email</h1>
      {error ? <div className="mb-3 text-red-600 text-sm">{error}</div> : null}
      {message ? <div className="mb-3 text-green-600 text-sm">{message}</div> : null}
      <form onSubmit={handleVerify} className="space-y-3">
        <div>
          <label className="block text-sm mb-1">Email</label>
          <input className="w-full border rounded px-3 py-2" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
        </div>
        <div>
          <label className="block text-sm mb-1">OTP</label>
          <input className="w-full border rounded px-3 py-2" value={code} onChange={e => setCode(e.target.value)} required />
        </div>
        <button disabled={loading} className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:opacity-60">
          {loading ? 'Verifying...' : 'Verify and continue'}
        </button>
      </form>
      <button onClick={handleResend} disabled={resending} className="w-full mt-3 bg-gray-100 py-2 rounded hover:bg-gray-200 disabled:opacity-60">
        {resending ? 'Sending...' : 'Resend OTP'}
      </button>
      <p className="text-sm mt-3">
        Back to <Link className="text-blue-600" to="/login">Login</Link>
      </p>
    </div>
  );
}
