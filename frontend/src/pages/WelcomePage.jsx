import { Link } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  Compass,
  MapPin,
  Shield,
  Users,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function WelcomePage() {
  const { isAuthenticated } = useAuth();

  const features = [
    {
      icon: Compass,
      title: 'AI Safe Route Prediction',
      desc: 'Scikit-learn Random Forest route comparison using OpenStreetMap, lighting, time-of-day, and civic reports.',
    },
    {
      icon: AlertOctagon,
      title: 'Emergency SOS & Offline Sync',
      desc: 'Countdown-protected SOS with voice trigger, IndexedDB offline queuing, and honest delivery tracking.',
    },
    {
      icon: Users,
      title: 'Safe Circle',
      desc: 'Verified trusted contacts, granular location-sharing privacy controls, and dispatch logs.',
    },
    {
      icon: Activity,
      title: 'IoT Wearable Ready',
      desc: 'ESP32, MPU6050 motion, LDR street-light, GPS, and physical SOS button API integration.',
    },
    {
      icon: MapPin,
      title: 'Civic Safety Dashboard',
      desc: 'Report hazards anonymously with optional photo evidence, interactive markers, and heat hotspots.',
    },
    {
      icon: WifiOff,
      title: 'Offline Emergency Mode',
      desc: 'Queues SOS records locally in IndexedDB when offline and deduplicates on automatic reconnect sync.',
    },
  ];

  return (
    <div style={{ minHeight: '100vh', padding: '32px 20px' }}>
      <div style={{ maxWidth: 1120, margin: '0 auto' }}>
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 42, flexWrap: 'wrap', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="brand-icon">
              <Shield size={22} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.2rem' }}>AEGIS AI</div>
              <div style={{ color: 'var(--cyan-400)', fontSize: '0.8rem' }}>Predict. Protect. Improve.</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            {isAuthenticated ? (
              <Link to="/routes" className="btn btn-primary">
                Open Dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-secondary">
                  Sign In
                </Link>
                <Link to="/register" className="btn btn-primary">
                  Create Account
                </Link>
              </>
            )}
          </div>
        </header>

        <section className="card" style={{ padding: '36px 28px', marginBottom: 28, borderColor: 'var(--border-accent)' }}>
          <span className="badge badge-info" style={{ marginBottom: 14 }}>
            Final-Year Engineering Prototype
          </span>
          <h1 style={{ margin: '0 0 12px', fontSize: 'clamp(1.8rem, 3.2vw, 2.7rem)', lineHeight: 1.15 }}>
            Predictive Women&apos;s Safety &amp; Smart Emergency Response
          </h1>
          <p style={{ color: 'var(--text-secondary)', maxWidth: 740, lineHeight: 1.6, margin: '0 0 22px' }}>
            AEGIS AI combines OpenStreetMap routing, explainable Random Forest risk analysis, Safe Circle contact verification,
            offline IndexedDB SOS queuing, and ESP32 wearable telemetry APIs in one unified platform.
          </p>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <Link to={isAuthenticated ? '/routes' : '/register'} className="btn btn-primary">
              Get Started
            </Link>
            <Link to="/login" className="btn btn-secondary">
              Sign In (User / Admin)
            </Link>
          </div>
          <p style={{ marginTop: 18, marginBottom: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Safety Notice: AEGIS AI is a decision-support and emergency logging prototype. It cannot guarantee personal safety or
            remote alert delivery without active network, cellular, or satellite connectivity.
          </p>
        </section>

        <section className="grid-3">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <Icon size={20} color="var(--teal-500)" />
                  <h3 style={{ margin: 0, fontSize: '1rem' }}>{f.title}</h3>
                </div>
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {f.desc}
                </p>
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}
