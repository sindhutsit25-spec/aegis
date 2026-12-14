import { useState } from 'react';
import { AlertTriangle, Cpu, RefreshCw, Trash2, Wifi, WifiOff } from 'lucide-react';
import { EmptyState, StateBanner, StatusBadge } from '../components/UIStates';
import { useNetwork } from '../context/NetworkContext';
import { useGeolocation } from '../hooks/useGeolocation';
import { clearSyncedOfflineSOS, enqueueOfflineSOS } from '../offline/sosQueue';

export default function OfflineModePage() {
  const { isOnline, offlineQueue, syncing, lastSyncMessage, reloadQueue, syncPendingSOS } = useNetwork();
  const { coords, requestLocation } = useGeolocation();
  const [emergencyType, setEmergencyType] = useState('Offline SOS Distress');
  const [notes, setNotes] = useState('');
  const [msg, setMsg] = useState('');

  const handleQueueOfflineSOS = async (e) => {
    e.preventDefault();
    setMsg('');
    const loc = coords || (await requestLocation());
    const item = await enqueueOfflineSOS({
      latitude: loc?.latitude ?? null,
      longitude: loc?.longitude ?? null,
      location_accuracy_m: loc?.accuracy ?? null,
      emergency_type: emergencyType,
      notes: notes.trim(),
    });
    setNotes('');
    await reloadQueue();
    setMsg(`Stored offline SOS record (${item.client_event_id}) in IndexedDB with status Pending.`);
  };

  const handleClearSent = async () => {
    await clearSyncedOfflineSOS();
    await reloadQueue();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            {isOnline ? <Wifi size={20} color="var(--success)" /> : <WifiOff size={20} color="var(--sos-red-bright)" />}
            Offline Emergency Mode (IndexedDB Queue)
          </h2>
          <StatusBadge status={isOnline ? 'Online' : 'Offline'} />
        </div>

        <StateBanner type="warning">
          <strong>Important Connectivity Limitations:</strong>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            <li>GPS can work without mobile internet if the device has satellite signal visibility.</li>
            <li>GSM/SMS hardware backup still requires cellular network tower coverage.</li>
            <li>If there is neither cellular nor satellite communication, remote alert delivery cannot be guaranteed.</li>
            <li>Queued alerts remain <strong>Pending</strong> until synchronized and are never marked <strong>Sent</strong> without provider confirmation.</li>
          </ul>
        </StateBanner>

        {lastSyncMessage && <StateBanner type="success" message={lastSyncMessage} />}
        {msg && <StateBanner type="info" message={msg} />}

        <div className="grid-2">
          <form onSubmit={handleQueueOfflineSOS} className="card" style={{ background: 'var(--bg-navy)' }}>
            <h3 className="card-title" style={{ marginBottom: 12 }}>Queue Offline Emergency Record</h3>
            <div className="form-group">
              <label className="form-label">Emergency Type</label>
              <select className="select" value={emergencyType} onChange={(e) => setEmergencyType(e.target.value)}>
                <option value="Offline SOS Distress">Offline SOS Distress</option>
                <option value="No-Signal Route Hazard">No-Signal Route Hazard</option>
                <option value="GSM Fallback Emergency">GSM Fallback Emergency</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Notes</label>
              <input
                className="input"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional situation note..."
              />
            </div>
            <button type="submit" className="btn btn-danger">
              <AlertTriangle size={16} /> Store in IndexedDB Queue
            </button>
          </form>

          <div className="card" style={{ background: 'var(--bg-navy)' }}>
            <h3 className="card-title" style={{ marginBottom: 10 }}>
              <Cpu size={18} color="var(--cyan-400)" />
              Synchronisation &amp; GSM/SMS Hardware Backup
            </h3>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Each queued record uses a unique <code>client_event_id</code> idempotency key so automatic synchronisation
              never creates duplicate emergency alerts on the server. When paired with an ESP32 + SIM800L/GSM module,
              <code>NOTIFICATION_PROVIDER=gsm_queue</code> prepares SMS fallback payloads.
            </p>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={syncPendingSOS}
                disabled={!isOnline || syncing}
              >
                <RefreshCw size={16} className={syncing ? 'spin' : ''} />
                {syncing ? 'Synchronising...' : 'Sync Pending Now'}
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleClearSent}>
                <Trash2 size={16} /> Clear Sent Items
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 12 }}>
          IndexedDB Queued Emergency Records ({offlineQueue.length})
        </h3>
        {offlineQueue.length === 0 ? (
          <EmptyState
            icon={WifiOff}
            title="No offline SOS records in IndexedDB"
            description="Records triggered while offline or queued manually above appear here until synchronized."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Event ID</th>
                  <th>Incident Time</th>
                  <th>Type</th>
                  <th>Coordinates</th>
                  <th>Status</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {offlineQueue.map((item) => (
                  <tr key={item.client_event_id}>
                    <td><code>{item.client_event_id}</code></td>
                    <td>{new Date(item.triggered_at).toLocaleString()}</td>
                    <td>{item.emergency_type}</td>
                    <td>
                      {item.latitude != null
                        ? `${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}`
                        : 'GPS unavailable'}
                    </td>
                    <td><StatusBadge status={item.sync_status} /></td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                      {item.error_reason || (item.server_alert_id ? `Server Alert #${item.server_alert_id}` : 'Queued locally')}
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
