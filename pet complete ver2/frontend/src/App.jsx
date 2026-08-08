import { useEffect, useState } from 'react';
import { Routes, Route, Navigate, Link, useNavigate } from 'react-router-dom';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import VerifyEmail from './pages/VerifyEmail.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import Dashboard from './pages/Dashboard.jsx';
import AddExpense from './pages/AddExpense.jsx';
import VoiceExpense from './pages/VoiceExpense.jsx';
import Reports from './pages/Reports.jsx';
import { getMe } from './services/api.js';
import { getToken, setToken, clearToken } from './services/auth.js';

function ProtectedRoute({ children }) {
  const token = getToken();
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  const [user, setUser] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const token = getToken();
    if (!token) return;
    getMe().then((res) => setUser(res.user)).catch(() => clearToken());
  }, []);

  function handleLogout() {
    clearToken();
    setUser(null);
    navigate('/login');
  }

  return (
    <div className="min-h-screen">
      <nav className="bg-white border-b">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/" className="font-semibold text-lg">Expense Tracker</Link>
          <div className="flex items-center gap-4">
            {user ? <span className="text-sm">Hi, {user.name}</span> : null}
            {user ? (
              <button onClick={handleLogout} className="px-3 py-1 rounded bg-gray-100 hover:bg-gray-200">Logout</button>
            ) : (
              <>
                <Link to="/login" className="px-3 py-1 rounded bg-gray-100 hover:bg-gray-200">Login</Link>
                <Link to="/signup" className="px-3 py-1 rounded bg-blue-600 text-white hover:bg-blue-700">Sign up</Link>
              </>
            )}
          </div>
        </div>
      </nav>
      <main className="max-w-5xl mx-auto p-4">
        <Routes>
          <Route path="/" element={<ProtectedRoute><Dashboard onUserLoaded={setUser} /></ProtectedRoute>} />
          <Route path="/add-expense" element={<ProtectedRoute><AddExpense /></ProtectedRoute>} />
          <Route path="/voice-expense" element={<ProtectedRoute><VoiceExpense /></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
          <Route path="/login" element={<Login onAuth={(t, u) => { setToken(t); setUser(u); }} />} />
          <Route path="/signup" element={<Signup onAuth={(t, u) => { setToken(t); setUser(u); }} />} />
          <Route path="/verify-email" element={<VerifyEmail onAuth={(t, u) => { setToken(t); setUser(u); }} />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}



