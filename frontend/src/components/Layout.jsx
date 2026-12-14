import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  Compass,
  LogOut,
  MapPin,
  Menu,
  MessageSquareHeart,
  Shield,
  ShieldAlert,
  UserCheck,
  UserCircle,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNetwork } from '../context/NetworkContext';

export default function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const { isOnline, pendingCount } = useNetwork();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { to: '/routes', label: 'AI Safe Routes', icon: Compass },
    { to: '/sos', label: 'Emergency SOS', icon: AlertOctagon, isSos: true },
    { to: '/safe-circle', label: 'Safe Circle', icon: Users },
    { to: '/iot', label: 'IoT Monitoring', icon: Activity },
    { to: '/civic', label: 'Civic Safety Map', icon: MapPin },
    { to: '/offline', label: 'Offline Emergency', icon: WifiOff, badge: pendingCount > 0 ? pendingCount : null },
    { to: '/feedback', label: 'Feedback & Rating', icon: MessageSquareHeart },
    { to: '/profile', label: 'Profile & Contacts', icon: UserCircle },
  ];

  if (isAdmin) {
    navItems.push({ to: '/admin', label: 'Admin Dashboard', icon: ShieldAlert });
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="brand-box">
          <div className="brand-icon">
            <Shield size={22} />
          </div>
          <div style={{ flex: 1 }}>
            <div className="brand-title">AEGIS AI</div>
            <div className="brand-tagline">Predict. Protect. Improve.</div>
          </div>
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `nav-link ${isActive ? 'active' : ''} ${item.isSos ? 'sos-nav' : ''}`
                }
              >
                <Icon size={18} />
                <span style={{ flex: 1 }}>{item.label}</span>
                {item.badge && (
                  <span className="badge badge-warning">{item.badge}</span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 14, marginTop: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, padding: '0 6px' }}>
            <UserCheck size={18} color="var(--cyan-400)" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.86rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user?.full_name}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Role: {user?.role}
              </div>
            </div>
          </div>
          <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={handleLogout}>
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              Predictive Safety Prototype — Decision Support Only
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className={`badge ${isOnline ? 'badge-success' : 'badge-danger'}`}>
              {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
              {isOnline ? 'Online' : 'Offline Mode'}
            </span>
            <NavLink to="/sos" className="btn btn-sos" style={{ padding: '7px 14px', fontSize: '0.82rem' }}>
              <AlertOctagon size={15} />
              Quick SOS
            </NavLink>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
