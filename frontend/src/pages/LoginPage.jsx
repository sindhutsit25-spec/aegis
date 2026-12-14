import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { StateBanner } from '../components/UIStates';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await login(email.trim(), password);
      navigate(user.role === 'admin' ? '/admin' : '/routes');
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="card auth-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <div className="brand-icon">
            <Shield size={22} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Sign in to AEGIS AI</h2>
            <div style={{ fontSize: '0.8rem', color: 'var(--cyan-400)' }}>Predict. Protect. Improve.</div>
          </div>
        </div>

        <StateBanner type="error" message={error} />

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">Email Address</label>
            <input
              id="login-email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-password">Password</label>
            <div className="password-wrap">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="input"
                style={{ paddingRight: 40 }}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete="current-password"
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, fontSize: '0.85rem' }}>
            <Link to="/forgot-password">Forgot password?</Link>
            <Link to="/">Back to Welcome</Link>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting && <Loader2 size={16} className="spin" />}
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <p style={{ marginTop: 18, marginBottom: 6, fontSize: '0.86rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
          New to AEGIS AI? <Link to="/register">Create an account</Link>
        </p>
        <div style={{ marginTop: 12, padding: 10, borderRadius: 8, background: 'var(--bg-navy)', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          Demo Admin Seed (for local evaluation): <code>admin@aegis-ai.org</code> / <code>Admin@Aegis123</code>
        </div>
      </div>
    </div>
  );
}
