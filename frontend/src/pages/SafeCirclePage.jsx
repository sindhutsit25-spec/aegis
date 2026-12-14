import { useEffect, useState } from 'react';
import { Check, Edit3, Lock, MapPin, Plus, Trash2, Users } from 'lucide-react';
import { apiRequest } from '../api/client';
import MapView from '../components/MapView';
import { EmptyState, LoadingSpinner, StateBanner, StatusBadge } from '../components/UIStates';
import { useGeolocation } from '../hooks/useGeolocation';

export default function SafeCirclePage() {
  const { requestLocation } = useGeolocation();

  const [contacts, setContacts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [sharing, setSharing] = useState({
    location_sharing_enabled: false,
    location_precision: 'exact',
    latitude: null,
    longitude: null,
  });

  const [form, setForm] = useState({ name: '', phone: '', email: '', relationship_label: '' });
  const [editingId, setEditingId] = useState(null);
  const [verifyCodes, setVerifyCodes] = useState({});

  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [c, s, n] = await Promise.all([
        apiRequest('/safe-circle/contacts'),
        apiRequest('/safe-circle/location-sharing'),
        apiRequest('/safe-circle/notifications'),
      ]);
      setContacts(c);
      setSharing(s);
      setNotifications(n);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveContact = async (e) => {
    e.preventDefault();
    setBanner(null);
    if (form.name.trim().length < 2 || form.phone.trim().length < 7 || form.relationship_label.trim().length < 2) {
      setBanner({ type: 'error', message: 'Enter valid name, phone number, and relationship.' });
      return;
    }

    try {
      if (editingId) {
        await apiRequest(`/safe-circle/contacts/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify({ ...form, email: form.email.trim() || null }),
        });
        setBanner({ type: 'success', message: 'Trusted contact updated.' });
      } else {
        await apiRequest('/safe-circle/contacts', {
          method: 'POST',
          body: JSON.stringify({ ...form, email: form.email.trim() || null }),
        });
        setBanner({ type: 'success', message: 'Trusted contact added. Enter the verification code to confirm.' });
      }
      setForm({ name: '', phone: '', email: '', relationship_label: '' });
      setEditingId(null);
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const handleVerify = async (contactId) => {
    const code = (verifyCodes[contactId] || '').trim();
    if (!code) {
      setBanner({ type: 'error', message: 'Enter verification code first.' });
      return;
    }
    try {
      await apiRequest(`/safe-circle/contacts/${contactId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ verification_code: code }),
      });
      setBanner({ type: 'success', message: 'Trusted contact verified!' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const handleDelete = async (contactId) => {
    try {
      await apiRequest(`/safe-circle/contacts/${contactId}`, { method: 'DELETE' });
      setBanner({ type: 'info', message: 'Contact removed from Safe Circle.' });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const handleLocationSharingChange = async (enabled, precision = sharing.location_precision) => {
    setBanner(null);
    let coords = null;
    if (enabled) {
      coords = await requestLocation();
    }
    try {
      const updated = await apiRequest('/safe-circle/location-sharing', {
        method: 'PUT',
        body: JSON.stringify({
          location_sharing_enabled: enabled,
          location_precision: precision,
          latitude: coords?.latitude ?? null,
          longitude: coords?.longitude ?? null,
        }),
      });
      setSharing(updated);
      setBanner({
        type: 'success',
        message: enabled
          ? `Location sharing enabled (${precision} mode).`
          : 'Location sharing disabled and cleared.',
      });
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {banner && <StateBanner type={banner.type} message={banner.message} />}

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Users size={20} color="var(--teal-500)" />
              {editingId ? 'Edit Trusted Contact' : 'Add Trusted Contact'}
            </h2>
          </div>

          <form onSubmit={handleSaveContact}>
            <div className="form-group">
              <label className="form-label">Contact Name</label>
              <input
                className="input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g., Priya Nair"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone Number</label>
              <input
                className="input"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98765 43210"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Contact Email (for PHPMailer SOS Alerts)</label>
              <input
                type="email"
                className="input"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="anishsofficial10@gmail.com"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Relationship</label>
              <input
                className="input"
                value={form.relationship_label}
                onChange={(e) => setForm({ ...form, relationship_label: e.target.value })}
                placeholder="Mother, Sister, Roommate..."
              />
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button type="submit" className="btn btn-primary">
                <Plus size={16} />
                {editingId ? 'Save Changes' : 'Add to Safe Circle'}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setEditingId(null);
                    setForm({ name: '', phone: '', email: '', relationship_label: '' });
                  }}
                >
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Lock size={20} color="var(--cyan-400)" />
              Location Sharing &amp; Privacy Controls
            </h2>
            <StatusBadge status={sharing.location_sharing_enabled ? 'Online' : 'Offline'} />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
            <button
              type="button"
              className={`btn ${sharing.location_sharing_enabled ? 'btn-danger' : 'btn-primary'}`}
              onClick={() => handleLocationSharingChange(!sharing.location_sharing_enabled)}
            >
              <MapPin size={16} />
              {sharing.location_sharing_enabled ? 'Disable Location Sharing' : 'Enable Location Sharing'}
            </button>

            <select
              className="select"
              style={{ width: 'auto' }}
              value={sharing.location_precision}
              onChange={(e) => handleLocationSharingChange(sharing.location_sharing_enabled, e.target.value)}
            >
              <option value="exact">Exact GPS Precision</option>
              <option value="approximate">Approximate (~500m Privacy Rounding)</option>
            </select>
          </div>

          {sharing.location_sharing_enabled && sharing.latitude != null ? (
            <MapView
              height={230}
              center={[sharing.latitude, sharing.longitude]}
              markers={[
                {
                  lat: sharing.latitude,
                  lng: sharing.longitude,
                  color: '#22d3ee',
                  popup: `Shared Location (${sharing.location_precision})`,
                },
              ]}
            />
          ) : (
            <EmptyState
              icon={Lock}
              title="Location sharing is off or GPS unavailable"
              description="Enable sharing with browser GPS permission to display your current shared coordinates."
            />
          )}
        </div>
      </div>

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 12 }}>Trusted Contacts ({contacts.length})</h3>
        {loading ? (
          <LoadingSpinner label="Loading Safe Circle..." />
        ) : contacts.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Your Safe Circle is empty"
            description="Add trusted contacts above so SOS alerts know whom to notify."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {contacts.map((c) => (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--bg-navy)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {c.name}{' '}
                    <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>({c.relationship_label})</span>
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                    {c.phone}{c.email ? ` • ${c.email}` : ''}
                  </div>
                  {!c.is_verified && c.verification_code_hint && (
                    <div style={{ fontSize: '0.78rem', color: 'var(--cyan-400)', marginTop: 4 }}>
                      Prototype Verification Code (no SMS gateway attached): <code>{c.verification_code_hint}</code>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <StatusBadge status={c.is_verified ? 'Verified' : 'Pending'} />
                  {!c.is_verified && (
                    <>
                      <input
                        className="input"
                        style={{ width: 120, padding: '6px 8px' }}
                        placeholder="6-digit code"
                        value={verifyCodes[c.id] || ''}
                        onChange={(e) => setVerifyCodes({ ...verifyCodes, [c.id]: e.target.value })}
                      />
                      <button type="button" className="btn btn-primary" style={{ padding: '6px 10px' }} onClick={() => handleVerify(c.id)}>
                        <Check size={15} /> Verify
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '6px 10px' }}
                    onClick={() => {
                      setEditingId(c.id);
                      setForm({
                        name: c.name,
                        phone: c.phone,
                        email: c.email || '',
                        relationship_label: c.relationship_label,
                      });
                    }}
                  >
                    <Edit3 size={15} />
                  </button>
                  <button type="button" className="btn btn-secondary" style={{ padding: '6px 10px' }} onClick={() => handleDelete(c.id)}>
                    <Trash2 size={15} color="#f87171" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 12 }}>Emergency Notification History</h3>
        {notifications.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No notifications dispatched yet"
            description="When an SOS event runs, per-contact notification statuses appear here."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Updated</th>
                  <th>Contact</th>
                  <th>Phone</th>
                  <th>Channel</th>
                  <th>Status</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {notifications.map((n) => (
                  <tr key={n.id}>
                    <td>{new Date(n.updated_at).toLocaleString()}</td>
                    <td>{n.contact_name}</td>
                    <td>{n.contact_phone}</td>
                    <td>{n.channel}</td>
                    <td><StatusBadge status={n.status} /></td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{n.error_reason || 'Delivered'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
