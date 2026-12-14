import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2, Plus, Trash2, UserCircle, Users } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { EmptyState, LoadingSpinner, StateBanner, StatusBadge } from '../components/UIStates';

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [contacts, setContacts] = useState([]);
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [newContact, setNewContact] = useState({ name: '', phone: '', email: '', relationship_label: 'Parent' });
  const [contactMsg, setContactMsg] = useState('');
  const [contactErr, setContactErr] = useState('');

  const loadContacts = async () => {
    setLoadingContacts(true);
    try {
      const list = await apiRequest('/safe-circle/contacts');
      setContacts(list);
    } catch (err) {
      setContactErr(err.message);
    } finally {
      setLoadingContacts(false);
    }
  };

  useEffect(() => {
    setFullName(user?.full_name || '');
    setPhone(user?.phone || '');
    loadContacts();
  }, [user]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    if (fullName.trim().length < 2) {
      setProfileErr('Name must be at least 2 characters.');
      return;
    }
    setSavingProfile(true);
    try {
      await apiRequest('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ full_name: fullName.trim(), phone: phone.trim() }),
      });
      await refreshProfile();
      setProfileMsg('Profile updated.');
    } catch (err) {
      setProfileErr(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddEmergencyContact = async (e) => {
    e.preventDefault();
    setContactMsg('');
    setContactErr('');
    if (newContact.name.trim().length < 2 || newContact.phone.trim().length < 7) {
      setContactErr('Please enter valid contact name and phone number.');
      return;
    }
    try {
      await apiRequest('/safe-circle/contacts', {
        method: 'POST',
        body: JSON.stringify({ ...newContact, email: newContact.email.trim() || null }),
      });
      setNewContact({ name: '', phone: '', email: '', relationship_label: 'Parent' });
      setContactMsg('Emergency contact added.');
      await loadContacts();
    } catch (err) {
      setContactErr(err.message);
    }
  };

  const handleDeleteContact = async (id) => {
    try {
      await apiRequest(`/safe-circle/contacts/${id}`, { method: 'DELETE' });
      await loadContacts();
    } catch (err) {
      setContactErr(err.message);
    }
  };

  return (
    <div className="grid-2">
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <UserCircle size={20} color="var(--cyan-400)" />
            User Profile
          </h2>
          <StatusBadge status={user?.role} />
        </div>

        <StateBanner type="success" message={profileMsg} />
        <StateBanner type="error" message={profileErr} />

        <form onSubmit={handleSaveProfile}>
          <div className="form-group">
            <label className="form-label">Email (Account Identifier)</label>
            <input className="input" value={user?.email || ''} disabled />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="prof-name">Full Name</label>
            <input
              id="prof-name"
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="prof-phone">Phone Number</label>
            <input
              id="prof-phone"
              className="input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={savingProfile}>
            {savingProfile && <Loader2 size={16} className="spin" />}
            Save Profile
          </button>
        </form>
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Users size={20} color="var(--teal-500)" />
            Emergency Contact Details
          </h2>
          <Link to="/safe-circle" style={{ fontSize: '0.84rem' }}>
            Full Safe Circle &rarr;
          </Link>
        </div>

        <StateBanner type="success" message={contactMsg} />
        <StateBanner type="error" message={contactErr} />

        <form onSubmit={handleAddEmergencyContact} style={{ marginBottom: 16 }}>
          <div className="grid-2" style={{ gap: 10 }}>
            <input
              className="input"
              placeholder="Contact Name"
              value={newContact.name}
              onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
            />
            <input
              className="input"
              placeholder="Phone Number"
              value={newContact.phone}
              onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
            />
          </div>
          <div className="grid-2" style={{ gap: 10, marginTop: 10 }}>
            <input
              type="email"
              className="input"
              placeholder="Email (e.g., anishsofficial10@gmail.com)"
              value={newContact.email}
              onChange={(e) => setNewContact({ ...newContact, email: e.target.value })}
            />
            <input
              className="input"
              placeholder="Relationship (e.g., Sister, Friend)"
              value={newContact.relationship_label}
              onChange={(e) => setNewContact({ ...newContact, relationship_label: e.target.value })}
            />
          </div>
          <div style={{ marginTop: 10 }}>
            <button type="submit" className="btn btn-primary" style={{ whiteSpace: 'nowrap' }}>
              <Plus size={16} />
              Add Contact
            </button>
          </div>
        </form>

        {loadingContacts ? (
          <LoadingSpinner label="Loading emergency contacts..." />
        ) : contacts.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No emergency contacts yet"
            description="Add at least one trusted contact to receive SOS notifications."
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {contacts.map((c) => (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--bg-navy)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                    {c.name} <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>({c.relationship_label})</span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    {c.phone}{c.email ? ` • ${c.email}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <StatusBadge status={c.is_verified ? 'Verified' : 'Pending'} />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '6px 8px' }}
                    onClick={() => handleDeleteContact(c.id)}
                    aria-label={`Delete ${c.name}`}
                  >
                    <Trash2 size={15} color="#f87171" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
