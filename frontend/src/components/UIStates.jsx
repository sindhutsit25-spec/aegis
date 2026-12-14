import {
  AlertCircle,
  CheckCircle2,
  Inbox,
  Info,
  Loader2,
  Star,
  AlertTriangle,
} from 'lucide-react';

export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '20px 0', color: 'var(--text-secondary)' }}>
      <Loader2 size={20} className="spin" />
      <span>{label}</span>
    </div>
  );
}

export function StateBanner({ type = 'info', message, children }) {
  if (!message && !children) return null;
  const Icon =
    type === 'success'
      ? CheckCircle2
      : type === 'error'
      ? AlertCircle
      : type === 'warning'
      ? AlertTriangle
      : Info;

  return (
    <div className={`banner banner-${type}`} role={type === 'error' ? 'alert' : 'status'}>
      <Icon size={18} style={{ flexShrink: 0, marginTop: 1 }} />
      <div style={{ flex: 1 }}>{message || children}</div>
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="empty-state">
      <Icon size={36} style={{ color: 'var(--text-muted)', marginBottom: 10 }} />
      <h4 style={{ margin: '0 0 6px', color: 'var(--text-primary)' }}>{title}</h4>
      {description && <p style={{ margin: '0 0 14px', fontSize: '0.88rem' }}>{description}</p>}
      {action}
    </div>
  );
}

export function StatusBadge({ status }) {
  const s = (status || '').toLowerCase();
  let cls = 'badge-info';
  if (['sent', 'verified', 'connected', 'online', 'low'].includes(s)) cls = 'badge-success';
  else if (['pending', 'moderate', 'duplicate'].includes(s)) cls = 'badge-warning';
  else if (['failed', 'rejected', 'offline', 'disconnected', 'elevated', 'cancelled'].includes(s)) cls = 'badge-danger';
  return <span className={`badge ${cls}`}>{status}</span>;
}

export function StarRatingInput({ label, value, onChange }) {
  return (
    <div className="form-group">
      <span className="form-label">{label}</span>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            aria-label={`${label} ${star} stars`}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              padding: 4,
              color: star <= value ? '#fbbf24' : 'var(--text-muted)',
            }}
          >
            <Star size={22} fill={star <= value ? '#fbbf24' : 'none'} />
          </button>
        ))}
        <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginLeft: 6 }}>
          {value} / 5
        </span>
      </div>
    </div>
  );
}
