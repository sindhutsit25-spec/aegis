import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { StateBanner } from '../components/UIStates';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const [step, setStep] = useState('request'); // request | reset
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [protoToken, setProtoToken] = useState('');

  const handleRequestToken = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim() }),
      });
      setSuccess(res.message);
      if (res.prototype_reset_token) {
        setProtoToken(res.prototype_reset_token);
        setToken(res.prototype_reset_token);
      }
      setStep('reset');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          token: token.trim(),
          new_password: newPassword,
          confirm_password: confirmPassword,
        }),
      });
      setSuccess(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="card auth-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <KeyRound size={22} color="var(--cyan-400)" />
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Forgot / Reset Password</h2>
        </div>

        <StateBanner type="error" message={error} />
        <StateBanner type="success" message={success} />

        {protoToken && (
          <StateBanner type="info">
            <strong>Prototype Reset Token:</strong> <code>{protoToken}</code>
          </StateBanner>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequestToken}>
            <div className="form-group">
              <label className="form-label" htmlFor="fp-email">Account Email</label>
              <input
                id="fp-email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
              {loading && <Loader2 size={16} className="spin" />}
              Generate Reset Token
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset}>
            <div className="form-group">
              <label className="form-label" htmlFor="fp-token">Reset Token</label>
              <input
                id="fp-token"
                className="input"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="Paste reset token"
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="fp-newpwd">New Password</label>
              <div className="password-wrap">
                <input
                  id="fp-newpwd"
                  type={showPwd ? 'text' : 'password'}
                  className="input"
                  style={{ paddingRight: 40 }}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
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
              <label className="form-label" htmlFor="fp-confirmpwd">Confirm New Password</label>
              <input
                id="fp-confirmpwd"
                type={showPwd ? 'text' : 'password'}
                className="input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
              {loading && <Loader2 size={16} className="spin" />}
              Reset Password
            </button>
          </form>
        )}

        <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
          <button
            type="button"
            onClick={() => setStep(step === 'request' ? 'reset' : 'request')}
            style={{ background: 'none', border: 'none', color: 'var(--cyan-400)', cursor: 'pointer', padding: 0 }}
          >
            {step === 'request' ? 'Already have a token?' : 'Request new token'}
          </button>
          <Link to="/login">Back to Sign In</Link>
        </div>
      </div>
    </div>
  );
}
