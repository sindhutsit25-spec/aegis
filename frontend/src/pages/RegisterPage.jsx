import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { StateBanner } from '../components/UIStates';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    confirm_password: '',
  });
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const update = (key, val) => setForm((prev) => ({ ...prev, [key]: val }));

  const validate = () => {
    if (form.full_name.trim().length < 2) return 'Full name must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Enter a valid email address.';
    if (form.phone.replace(/\D/g, '').length < 7) return 'Enter a valid phone number (at least 7 digits).';
    if (form.password.length < 8) return 'Password must be at least 8 characters long.';
    if (form.password !== form.confirm_password) return 'Passwords do not match.';
    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validationErr = validate();
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await register({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        password: form.password,
        confirm_password: form.confirm_password,
      });
      navigate('/routes');
    } catch (err) {
      setError(err.message || 'Registration failed.');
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
            <h2 style={{ margin: 0, fontSize: '1.25rem' }}>Create AEGIS AI Account</h2>
            <div style={{ fontSize: '0.8rem', color: 'var(--cyan-400)' }}>Secure user onboarding</div>
          </div>
        </div>

        <StateBanner type="error" message={error} />

        <form onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="reg-name">Full Name</label>
            <input
              id="reg-name"
              className="input"
              value={form.full_name}
              onChange={(e) => update('full_name', e.target.value)}
              placeholder="e.g., Ananya Sharma"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              type="email"
              className="input"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              placeholder="ananya@example.com"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="reg-phone">Phone Number</label>
            <input
              id="reg-phone"
              type="tel"
              className="input"
              value={form.phone}
              onChange={(e) => update('phone', e.target.value)}
              placeholder="+91 98765 43210"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="reg-password">Password (min 8 chars)</label>
            <div className="password-wrap">
              <input
                id="reg-password"
                type={showPwd ? 'text' : 'password'}
                className="input"
                style={{ paddingRight: 40 }}
                value={form.password}
                onChange={(e) => update('password', e.target.value)}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPwd((v) => !v)}
                aria-label="Toggle password visibility"
              >
                {showPwd ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="reg-confirm">Confirm Password</label>
            <div className="password-wrap">
              <input
                id="reg-confirm"
                type={showConfirmPwd ? 'text' : 'password'}
                className="input"
                style={{ paddingRight: 40 }}
                value={form.confirm_password}
                onChange={(e) => update('confirm_password', e.target.value)}
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowConfirmPwd((v) => !v)}
                aria-label="Toggle confirm password visibility"
              >
                {showConfirmPwd ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting && <Loader2 size={16} className="spin" />}
            {submitting ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <p style={{ marginTop: 16, marginBottom: 0, fontSize: '0.86rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
