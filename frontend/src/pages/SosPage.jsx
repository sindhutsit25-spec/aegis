import { useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  Clock,
  Cpu,
  MapPin,
  Mic,
  MicOff,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { EmptyState, LoadingSpinner, StateBanner, StatusBadge } from '../components/UIStates';
import { useNetwork } from '../context/NetworkContext';
import { useGeolocation } from '../hooks/useGeolocation';
import { enqueueOfflineSOS } from '../offline/sosQueue';

const EMERGENCY_TYPES = [
  'SOS Distress',
  'Suspicious Following',
  'Medical Emergency',
  'Unsafe Transit / Stranded',
];

export default function SosPage() {
  const { isOnline, reloadQueue } = useNetwork();
  const { coords, loading: gpsLoading, error: gpsError, requestLocation } = useGeolocation();

  const [emergencyType, setEmergencyType] = useState(EMERGENCY_TYPES[0]);
  const [notes, setNotes] = useState('');
  const [countdown, setCountdown] = useState(null); // null | number
  const [triggerSource, setTriggerSource] = useState('web_button');
  const [submitting, setSubmitting] = useState(false);

  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [statusBanner, setStatusBanner] = useState(null);
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceNote, setVoiceNote] = useState('');

  const recognitionRef = useRef(null);

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const items = await apiRequest('/sos/history');
      setHistory(items);
    } catch {
      // Offline or unauthenticated fallback handled by banner
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    requestLocation();
    if (isOnline) loadHistory();
    else setLoadingHistory(false);
  }, [isOnline]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      executeSosDispatch(triggerSource);
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const startCountdown = (source = 'web_button') => {
    setStatusBanner(null);
    setTriggerSource(source);
    setCountdown(5);
  };

  const cancelCountdown = () => {
    setCountdown(null);
    setStatusBanner({ type: 'info', message: 'SOS countdown cancelled before alert dispatch.' });
  };

  const executeSosDispatch = async (source) => {
    setSubmitting(true);
    const liveCoords = coords || (await requestLocation());
    const clientEventId = `sos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (!navigator.onLine) {
      await enqueueOfflineSOS({
        client_event_id: clientEventId,
        latitude: liveCoords?.latitude ?? null,
        longitude: liveCoords?.longitude ?? null,
        location_accuracy_m: liveCoords?.accuracy ?? null,
        emergency_type: emergencyType,
        notes,
      });
      await reloadQueue();
      setStatusBanner({
        type: 'warning',
        message:
          'You are offline. Emergency record saved locally in IndexedDB with status Pending. It will sync automatically when connectivity returns (remote delivery is not guaranteed without network/cellular service).',
      });
      setSubmitting(false);
      return;
    }

    try {
      const created = await apiRequest('/sos/trigger', {
        method: 'POST',
        body: JSON.stringify({
          client_event_id: clientEventId,
          latitude: liveCoords?.latitude ?? null,
          longitude: liveCoords?.longitude ?? null,
          location_accuracy_m: liveCoords?.accuracy ?? null,
          emergency_type: emergencyType,
          trigger_source: source,
          notes: notes.trim() || null,
        }),
      });
      setStatusBanner({
        type: created.status === 'Sent' ? 'success' : 'warning',
        message:
          created.status === 'Sent'
            ? `SOS Alert #${created.id} recorded and dispatched to trusted contacts.`
            : `SOS Alert #${created.id} recorded in database with status "${created.status}". Check per-contact dispatch details below (no alert is marked Sent without a connected delivery provider).`,
      });
      await loadHistory();
    } catch (err) {
      // Fallback to IndexedDB if request failed due to sudden network drop
      await enqueueOfflineSOS({
        client_event_id: clientEventId,
        latitude: liveCoords?.latitude ?? null,
        longitude: liveCoords?.longitude ?? null,
        location_accuracy_m: liveCoords?.accuracy ?? null,
        emergency_type: emergencyType,
        notes,
      });
      await reloadQueue();
      setStatusBanner({
        type: 'error',
        message: `Live submission failed (${err.message}). Emergency record queued in IndexedDB for retry.`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleVoiceSOS = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNote('Browser SpeechRecognition API is not supported in this browser.');
      return;
    }
    if (voiceActive && recognitionRef.current) {
      recognitionRef.current.stop();
      setVoiceActive(false);
      setVoiceNote('Voice SOS listener stopped.');
      return;
    }

    const rec = new SpeechRec();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0].transcript)
        .join(' ')
        .toLowerCase();
      setVoiceNote(`Heard: "${transcript}"`);
      if (transcript.includes('help') || transcript.includes('sos') || transcript.includes('emergency')) {
        rec.stop();
        setVoiceActive(false);
        startCountdown('voice');
      }
    };
    rec.onerror = () => {
      setVoiceActive(false);
      setVoiceNote('Voice listener stopped or microphone permission denied.');
    };
    rec.start();
    recognitionRef.current = rec;
    setVoiceActive(true);
    setVoiceNote('Listening for "help", "SOS", or "emergency"...');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {statusBanner && <StateBanner type={statusBanner.type} message={statusBanner.message} />}
      {gpsError && <StateBanner type="warning" message={gpsError} />}

      <div className="grid-2">
        <div className="card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: 28 }}>
          <h2 className="card-title" style={{ marginBottom: 8 }}>
            <AlertOctagon size={22} color="var(--sos-red-bright)" />
            Emergency SOS Trigger
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: 0, maxWidth: 420 }}>
            Pressing SOS starts a 5-second confirmation countdown so you can cancel accidental taps.
          </p>

          {countdown !== null ? (
            <div style={{ padding: 20, borderRadius: 16, border: '2px solid var(--sos-red-bright)', background: 'rgba(220,38,38,0.14)', width: '100%', maxWidth: 340 }}>
              <div style={{ fontSize: '2.5rem', fontWeight: 800, color: '#fca5a5' }}>{countdown}s</div>
              <p style={{ margin: '6px 0 16px', fontSize: '0.9rem' }}>
                Confirming {emergencyType}...
              </p>
              <button type="button" className="btn btn-secondary" onClick={cancelCountdown} style={{ width: '100%' }}>
                <XCircle size={18} /> Cancel SOS
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="sos-hero-btn"
              onClick={() => startCountdown('web_button')}
              disabled={submitting}
            >
              <AlertOctagon size={44} />
              <span>SOS</span>
              <span style={{ fontSize: '0.72rem', fontWeight: 500, opacity: 0.9 }}>TAP FOR 5s COUNTDOWN</span>
            </button>
          )}

          <div style={{ marginTop: 18, display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button type="button" className="btn btn-secondary" onClick={requestLocation} disabled={gpsLoading}>
              <MapPin size={16} />
              {coords ? `GPS: ${coords.latitude}, ${coords.longitude}` : gpsLoading ? 'Locating...' : 'Refresh GPS'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={toggleVoiceSOS}>
              {voiceActive ? <MicOff size={16} color="#f87171" /> : <Mic size={16} color="var(--cyan-400)" />}
              {voiceActive ? 'Stop Voice SOS' : 'Voice SOS (Optional)'}
            </button>
          </div>
          {voiceNote && (
            <p style={{ marginTop: 10, marginBottom: 0, fontSize: '0.82rem', color: 'var(--cyan-400)' }}>{voiceNote}</p>
          )}
        </div>

        <div className="card">
          <h3 className="card-title" style={{ marginBottom: 14 }}>Emergency Details &amp; Hardware Readiness</h3>
          <div className="form-group">
            <label className="form-label" htmlFor="sos-type">Emergency Type</label>
            <select
              id="sos-type"
              className="select"
              value={emergencyType}
              onChange={(e) => setEmergencyType(e.target.value)}
            >
              {EMERGENCY_TYPES.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="sos-notes">Optional Context Note</label>
            <textarea
              id="sos-notes"
              rows={3}
              className="textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Landmark, vehicle number, or brief situation note..."
            />
          </div>

          <div className="banner banner-info" style={{ marginBottom: 10 }}>
            <Cpu size={18} style={{ flexShrink: 0 }} />
            <div style={{ fontSize: '0.82rem' }}>
              <strong>PHPMailer SOS Email Bridge:</strong> Sends full SOS details &amp; current GPS map links from{' '}
              <code>anish20061010@gmail.com</code> to Safe Circle contact emails and <code>anishsofficial10@gmail.com</code>{' '}
              when PHP + PHPMailer + <code>SMTP_APP_PASSWORD</code> are configured in <code>backend/.env</code>.
            </div>
          </div>

          <div className="banner banner-info" style={{ marginBottom: 0 }}>
            <Cpu size={18} style={{ flexShrink: 0 }} />
            <div style={{ fontSize: '0.82rem' }}>
              <strong>ESP32 Wearable API Ready:</strong> Physical wearable SOS buttons authenticate via{' '}
              <code>POST /api/v1/sos/esp32-trigger</code> with <code>X-Device-Key</code>.
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Clock size={18} color="var(--cyan-400)" />
            Emergency SOS History
          </h3>
        </div>

        {loadingHistory ? (
          <LoadingSpinner label="Loading emergency records..." />
        ) : history.length === 0 ? (
          <EmptyState
            icon={AlertOctagon}
            title="No SOS records"
            description="Triggered emergency events and their trusted-contact delivery statuses appear here."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Type</th>
                  <th>Source</th>
                  <th>Location</th>
                  <th>Status</th>
                  <th>Contact Dispatches</th>
                </tr>
              </thead>
              <tbody>
                {history.map((a) => (
                  <tr key={a.id}>
                    <td>{new Date(a.triggered_at).toLocaleString()}</td>
                    <td>{a.emergency_type}</td>
                    <td>{a.trigger_source}</td>
                    <td>
                      {a.latitude != null ? `${a.latitude.toFixed(5)}, ${a.longitude.toFixed(5)}` : 'GPS unavailable'}
                    </td>
                    <td><StatusBadge status={a.status} /></td>
                    <td>
                      {a.dispatches.length === 0 ? (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>No trusted contacts configured</span>
                      ) : (
                        a.dispatches.map((d) => (
                          <div key={d.id} style={{ fontSize: '0.8rem', marginBottom: 4 }}>
                            <strong>{d.contact_name}</strong>: <StatusBadge status={d.status} />{' '}
                            {d.error_reason && <span style={{ color: 'var(--text-secondary)' }}>&mdash; {d.error_reason}</span>}
                          </div>
                        ))
                      )}
                    </td>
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
