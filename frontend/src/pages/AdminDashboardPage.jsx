import { useEffect, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  Filter,
  MapPin,
  MessageSquareHeart,
  Plus,
  ShieldAlert,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import MapView from '../components/MapView';
import { EmptyState, LoadingSpinner, StateBanner, StatusBadge } from '../components/UIStates';
import { useAuth } from '../context/AuthContext';

const CATEGORIES = [
  'Poor street lighting',
  'Unsafe road',
  'Isolated location',
  'Harassment report',
  'Other safety concern',
];

export default function AdminDashboardPage() {
  const { user: currentUser } = useAuth();
  const [overview, setOverview] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [reports, setReports] = useState([]);
  const [emergencies, setEmergencies] = useState([]);
  const [devices, setDevices] = useState([]);
  const [feedbackList, setFeedbackList] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  const [tab, setTab] = useState('users');
  const [userForm, setUserForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    role: 'user',
  });
  const [editingUserId, setEditingUserId] = useState(null);
  const [showUserPwd, setShowUserPwd] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [filters, setFilters] = useState({
    category: '',
    verification_status: '',
    date_from: '',
    date_to: '',
    q_text: '',
  });
  const [duplicateInputs, setDuplicateInputs] = useState({});

  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const loadAll = async (activeFilters = filters) => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (activeFilters.category) params.set('category', activeFilters.category);
      if (activeFilters.verification_status) params.set('verification_status', activeFilters.verification_status);
      if (activeFilters.date_from) params.set('date_from', activeFilters.date_from);
      if (activeFilters.date_to) params.set('date_to', activeFilters.date_to);
      if (activeFilters.q_text) params.set('q_text', activeFilters.q_text);
      const qStr = params.toString() ? `?${params.toString()}` : '';

      const emergParams = new URLSearchParams();
      if (activeFilters.date_from) emergParams.set('date_from', activeFilters.date_from);
      if (activeFilters.date_to) emergParams.set('date_to', activeFilters.date_to);
      const eqStr = emergParams.toString() ? `?${emergParams.toString()}` : '';

      const userParams = new URLSearchParams();
      if (activeFilters.q_text) userParams.set('q_text', activeFilters.q_text);
      const uqStr = userParams.toString() ? `?${userParams.toString()}` : '';

      const [ov, usrs, reps, ems, devs, fbs, logs] = await Promise.all([
        apiRequest('/admin/overview'),
        apiRequest(`/admin/users${uqStr}`),
        apiRequest(`/admin/reports${qStr}`),
        apiRequest(`/admin/emergencies${eqStr}`),
        apiRequest('/admin/iot-devices'),
        apiRequest('/admin/feedback'),
        apiRequest('/admin/audit-logs'),
      ]);
      setOverview(ov);
      setUsersList(usrs);
      setReports(reps);
      setEmergencies(ems);
      setDevices(devs);
      setFeedbackList(fbs);
      setAuditLogs(logs);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleReview = async (reportId, statusVal, isHidden = false, duplicateOfId = null) => {
    setBanner(null);
    try {
      await apiRequest(`/admin/reports/${reportId}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          verification_status: statusVal,
          duplicate_of_id: duplicateOfId ? Number(duplicateOfId) : null,
          is_hidden: isHidden,
          reason: `Admin action: ${statusVal}`,
        }),
      });
      setBanner({ type: 'success', message: `Report #${reportId} updated (${statusVal}${isHidden ? ', hidden' : ''}) and audit logged.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const resetUserForm = () => {
    setEditingUserId(null);
    setUserForm({ full_name: '', email: '', phone: '', password: '', role: 'user' });
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    setBanner(null);
    if (userForm.full_name.trim().length < 2 || userForm.phone.trim().length < 7) {
      setBanner({ type: 'error', message: 'Enter valid full name and phone number.' });
      return;
    }
    if (!editingUserId && (!userForm.email.includes('@') || userForm.password.length < 8)) {
      setBanner({ type: 'error', message: 'New users require a valid email and password (min 8 chars).' });
      return;
    }
    if (editingUserId && userForm.password && userForm.password.length < 8) {
      setBanner({ type: 'error', message: 'Replacement password must be at least 8 characters.' });
      return;
    }

    setSavingUser(true);
    try {
      if (editingUserId) {
        const body = {
          full_name: userForm.full_name.trim(),
          phone: userForm.phone.trim(),
          role: userForm.role,
        };
        if (userForm.password) body.password = userForm.password;
        await apiRequest(`/admin/users/${editingUserId}`, {
          method: 'PATCH',
          body: JSON.stringify(body),
        });
        setBanner({ type: 'success', message: `User #${editingUserId} updated and audit logged.` });
      } else {
        await apiRequest('/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            full_name: userForm.full_name.trim(),
            email: userForm.email.trim(),
            phone: userForm.phone.trim(),
            password: userForm.password,
            role: userForm.role,
          }),
        });
        setBanner({ type: 'success', message: `User "${userForm.full_name.trim()}" created and audit logged.` });
      }
      resetUserForm();
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setSavingUser(false);
    }
  };

  const handleDeleteUser = async (u) => {
    if (!window.confirm(`Delete registered user ${u.full_name} (${u.email})? This removes their account and records.`)) {
      return;
    }
    setBanner(null);
    try {
      await apiRequest(`/admin/users/${u.id}`, { method: 'DELETE' });
      if (editingUserId === u.id) resetUserForm();
      setBanner({ type: 'info', message: `User ${u.email} deleted and audit logged.` });
      await loadAll();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const kpis = overview?.kpis || {};
  const maxCatCount = Math.max(1, ...(overview?.reports_by_category || []).map((c) => c.count));

  const mapMarkers = reports.map((r) => ({
    lat: r.latitude,
    lng: r.longitude,
    color: r.verification_status === 'verified' ? '#10b981' : r.verification_status === 'rejected' ? '#64748b' : '#f59e0b',
    popup: `Report #${r.id}: ${r.category} [${r.verification_status}]<br/>${r.description}`,
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <ShieldAlert size={22} color="var(--cyan-400)" />
            AEGIS AI Admin Command Dashboard
          </h2>
          <span className="badge badge-info">Admin RBAC Protected</span>
        </div>

        {banner && <StateBanner type={banner.type} message={banner.message} />}

        <div className="grid-4">
          <div className="card" style={{ background: 'var(--bg-navy)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
              <Users size={15} color="var(--cyan-400)" /> Registered Users
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 700, marginTop: 6 }}>{kpis.total_users ?? 0}</div>
          </div>
          <div className="card" style={{ background: 'var(--bg-navy)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
              <AlertOctagon size={15} color="var(--sos-red-bright)" /> Emergency Alerts
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 700, marginTop: 6 }}>{kpis.total_emergencies ?? 0}</div>
          </div>
          <div className="card" style={{ background: 'var(--bg-navy)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
              <MapPin size={15} color="var(--warning)" /> Safety Reports
            </div>
            <div style={{ fontSize: '1.6rem', fontWeight: 700, marginTop: 6 }}>
              {kpis.total_reports ?? 0}{' '}
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 400 }}>
                ({kpis.pending_reports ?? 0} pending)
              </span>
            </div>
          </div>
          <div className="card" style={{ background: 'var(--bg-navy)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
              <Activity size={15} color="var(--teal-500)" /> IoT &amp; Feedback
            </div>
            <div style={{ fontSize: '1.15rem', fontWeight: 700, marginTop: 6 }}>
              {kpis.connected_iot_devices ?? 0}/{kpis.total_iot_devices ?? 0} IoT &bull;{' '}
              {kpis.average_overall_rating != null ? `${kpis.average_overall_rating}/5 ★` : 'No ratings'}
            </div>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 className="card-title" style={{ marginBottom: 14 }}>
            <BarChart3 size={18} color="var(--cyan-400)" />
            Reports by Category &amp; Alert Breakdown
          </h3>
          {(overview?.reports_by_category || []).length === 0 ? (
            <EmptyState icon={BarChart3} title="No chart data yet" description="Safety report statistics will appear here." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(overview?.reports_by_category || []).map((row) => (
                <div key={row.category}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', marginBottom: 4 }}>
                    <span>{row.category}</span>
                    <strong>{row.count}</strong>
                  </div>
                  <div style={{ height: 8, borderRadius: 999, background: 'var(--bg-navy)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${(row.count / maxCatCount) * 100}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, var(--teal-500), var(--cyan-400))',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={{ marginTop: 18, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(overview?.emergencies_by_status || []).map((st) => (
              <span key={st.status} className="badge badge-info">
                SOS {st.status}: {st.count}
              </span>
            ))}
          </div>
        </div>

        <div className="card">
          <h3 className="card-title" style={{ marginBottom: 12 }}>Safety Reports Map</h3>
          <MapView height={260} markers={mapMarkers} />
        </div>
      </div>

      <div className="card">
        <div className="card-header" style={{ flexWrap: 'wrap' }}>
          <h3 className="card-title">
            <Filter size={18} color="var(--cyan-400)" />
            Filters &amp; Administration Views
          </h3>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {[
              { id: 'users', label: `Users (${usersList.length})` },
              { id: 'reports', label: `Reports (${reports.length})` },
              { id: 'emergencies', label: `Emergencies (${emergencies.length})` },
              { id: 'iot', label: `IoT Devices (${devices.length})` },
              { id: 'feedback', label: `Feedback (${feedbackList.length})` },
              { id: 'audit', label: `Audit Logs (${auditLogs.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className={`btn ${tab === t.id ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid-4" style={{ marginBottom: 16 }}>
          <select
            className="select"
            value={filters.category}
            onChange={(e) => setFilters({ ...filters, category: e.target.value })}
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            className="select"
            value={filters.verification_status}
            onChange={(e) => setFilters({ ...filters, verification_status: e.target.value })}
          >
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="verified">Verified</option>
            <option value="duplicate">Duplicate</option>
            <option value="rejected">Rejected</option>
          </select>
          <input
            type="date"
            className="input"
            value={filters.date_from}
            onChange={(e) => setFilters({ ...filters, date_from: e.target.value })}
            aria-label="Filter from date"
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              placeholder="Search description..."
              value={filters.q_text}
              onChange={(e) => setFilters({ ...filters, q_text: e.target.value })}
            />
            <button type="button" className="btn btn-primary" onClick={() => loadAll(filters)}>
              Apply
            </button>
          </div>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading administration data..." />
        ) : tab === 'users' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <form
              onSubmit={handleSaveUser}
              className="card"
              style={{ background: 'var(--bg-navy)', padding: 16 }}
            >
              <div className="card-header" style={{ marginBottom: 10 }}>
                <h4 className="card-title">
                  <Users size={16} color="var(--cyan-400)" />
                  {editingUserId ? `Edit Registered User #${editingUserId}` : 'Create Registered User'}
                </h4>
                {editingUserId && (
                  <button type="button" className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '0.78rem' }} onClick={resetUserForm}>
                    Cancel Edit
                  </button>
                )}
              </div>
              <div className="grid-3" style={{ gap: 10 }}>
                <input
                  className="input"
                  placeholder="Full Name"
                  value={userForm.full_name}
                  onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                />
                <input
                  type="email"
                  className="input"
                  placeholder="Email Address"
                  value={userForm.email}
                  disabled={Boolean(editingUserId)}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                />
                <input
                  className="input"
                  placeholder="Phone Number"
                  value={userForm.phone}
                  onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                />
              </div>
              <div className="grid-3" style={{ gap: 10, marginTop: 10 }}>
                <select
                  className="select"
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                >
                  <option value="user">Role: user</option>
                  <option value="admin">Role: admin</option>
                </select>
                <div className="password-wrap">
                  <input
                    type={showUserPwd ? 'text' : 'password'}
                    className="input"
                    style={{ paddingRight: 38 }}
                    placeholder={editingUserId ? 'New Password (optional)' : 'Password (min 8 chars)'}
                    value={userForm.password}
                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowUserPwd((v) => !v)}
                    aria-label="Toggle user password visibility"
                  >
                    {showUserPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <button type="submit" className="btn btn-primary" disabled={savingUser}>
                  <Plus size={16} />
                  {savingUser ? 'Saving...' : editingUserId ? 'Update User' : 'Create User'}
                </button>
              </div>
            </form>

            {usersList.length === 0 ? (
              <EmptyState icon={Users} title="No registered users found" />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Full Name</th>
                      <th>Email</th>
                      <th>Phone</th>
                      <th>Role</th>
                      <th>Registered</th>
                      <th>CRUD Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersList.map((u) => (
                      <tr key={u.id}>
                        <td>#{u.id}</td>
                        <td>{u.full_name}</td>
                        <td>{u.email}</td>
                        <td>{u.phone}</td>
                        <td><StatusBadge status={u.role} /></td>
                        <td>{new Date(u.created_at).toLocaleDateString()}</td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '4px 8px', fontSize: '0.76rem' }}
                              onClick={() => {
                                setEditingUserId(u.id);
                                setUserForm({
                                  full_name: u.full_name,
                                  email: u.email,
                                  phone: u.phone,
                                  password: '',
                                  role: u.role,
                                });
                              }}
                            >
                              <Edit3 size={13} /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger"
                              style={{ padding: '4px 8px', fontSize: '0.76rem' }}
                              disabled={currentUser?.id === u.id}
                              title={currentUser?.id === u.id ? 'Cannot delete active admin' : 'Delete user'}
                              onClick={() => handleDeleteUser(u)}
                            >
                              <Trash2 size={13} /> Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : tab === 'reports' ? (
          reports.length === 0 ? (
            <EmptyState icon={MapPin} title="No reports match filters" />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Category</th>
                    <th>Description &amp; Coordinates</th>
                    <th>Status</th>
                    <th>Moderation Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => (
                    <tr key={r.id}>
                      <td>#{r.id}</td>
                      <td>{r.category}</td>
                      <td>
                        <div>{r.description}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          {r.latitude.toFixed(4)}, {r.longitude.toFixed(4)} {r.is_hidden && '(HIDDEN)'}
                          {r.duplicate_of_id && ` (Duplicate of #${r.duplicate_of_id})`}
                        </div>
                      </td>
                      <td><StatusBadge status={r.verification_status} /></td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <button type="button" className="btn btn-primary" style={{ padding: '4px 8px', fontSize: '0.76rem' }} onClick={() => handleReview(r.id, 'verified', false)}>
                            <CheckCircle2 size={13} /> Verify
                          </button>
                          <button type="button" className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '0.76rem' }} onClick={() => handleReview(r.id, 'rejected', true)}>
                            <EyeOff size={13} /> Hide/Reject
                          </button>
                          <input
                            className="input"
                            style={{ width: 82, padding: '4px 6px', fontSize: '0.76rem' }}
                            placeholder="Orig ID"
                            value={duplicateInputs[r.id] || ''}
                            onChange={(e) => setDuplicateInputs({ ...duplicateInputs, [r.id]: e.target.value })}
                          />
                          <button type="button" className="btn btn-secondary" style={{ padding: '4px 8px', fontSize: '0.76rem' }} onClick={() => handleReview(r.id, 'duplicate', false, duplicateInputs[r.id])}>
                            <Copy size={13} /> Duplicate
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'emergencies' ? (
          emergencies.length === 0 ? (
            <EmptyState icon={AlertOctagon} title="No emergency alerts recorded" />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>User</th>
                    <th>Type &amp; Source</th>
                    <th>Location</th>
                    <th>Status</th>
                    <th>Time</th>
                  </tr>
                </thead>
                <tbody>
                  {emergencies.map((em) => (
                    <tr key={em.id}>
                      <td>#{em.id}</td>
                      <td>{em.user_name} ({em.user_email})</td>
                      <td>{em.emergency_type} ({em.trigger_source})</td>
                      <td>{em.latitude != null ? `${em.latitude.toFixed(4)}, ${em.longitude.toFixed(4)}` : 'N/A'}</td>
                      <td><StatusBadge status={em.status} /></td>
                      <td>{new Date(em.triggered_at).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'iot' ? (
          devices.length === 0 ? (
            <EmptyState icon={Activity} title="No IoT devices registered" />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>UID</th>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Battery</th>
                    <th>Last Seen</th>
                  </tr>
                </thead>
                <tbody>
                  {devices.map((d) => (
                    <tr key={d.id}>
                      <td><code>{d.device_uid}</code></td>
                      <td>{d.device_name}</td>
                      <td><StatusBadge status={d.is_connected ? 'Connected' : 'Disconnected'} /></td>
                      <td>{d.battery_percent != null ? `${d.battery_percent}%` : 'Unavailable'}</td>
                      <td>{d.last_seen_at ? new Date(d.last_seen_at).toLocaleString() : 'Never'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : tab === 'feedback' ? (
          feedbackList.length === 0 ? (
            <EmptyState icon={MessageSquareHeart} title="No feedback submitted" />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>User ID</th>
                    <th>Overall</th>
                    <th>Routes</th>
                    <th>SOS</th>
                    <th>Wearable</th>
                    <th>Suggestions</th>
                  </tr>
                </thead>
                <tbody>
                  {feedbackList.map((f) => (
                    <tr key={f.id}>
                      <td>#{f.user_id}</td>
                      <td>{f.overall_rating}/5</td>
                      <td>{f.route_rating}/5</td>
                      <td>{f.sos_rating}/5</td>
                      <td>{f.wearable_rating}/5</td>
                      <td>{f.suggestions || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : auditLogs.length === 0 ? (
          <EmptyState icon={ClipboardList} title="No admin audit logs yet" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Admin ID</th>
                  <th>Action</th>
                  <th>Target</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.created_at).toLocaleString()}</td>
                    <td>#{log.admin_user_id}</td>
                    <td><code>{log.action}</code></td>
                    <td>{log.target_type} #{log.target_id}</td>
                    <td>{log.details}</td>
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
