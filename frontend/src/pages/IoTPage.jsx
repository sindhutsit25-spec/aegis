import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Battery,
  Cpu,
  Plus,
  Radio,
  Sun,
  WifiOff,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { EmptyState, LoadingSpinner, StateBanner, StatusBadge } from '../components/UIStates';

export default function IoTPage() {
  const [devices, setDevices] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [createdKey, setCreatedKey] = useState('');

  const [deviceUid, setDeviceUid] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const prevConnectedRef = useRef({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [devs, hist] = await Promise.all([
        apiRequest('/iot/devices'),
        apiRequest('/iot/telemetry/history'),
      ]);
      // Notify on connection state transitions
      devs.forEach((d) => {
        const prev = prevConnectedRef.current[d.id];
        if (prev !== undefined && prev !== d.is_connected) {
          setBanner({
            type: d.is_connected ? 'success' : 'warning',
            message: `Device "${d.device_name}" (${d.device_uid}) ${d.is_connected ? 'connected' : 'disconnected'}.`,
          });
        }
        prevConnectedRef.current[d.id] = d.is_connected;
      });
      setDevices(devs);
      setHistory(hist);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRegister = async (e) => {
    e.preventDefault();
    setBanner(null);
    setCreatedKey('');
    if (deviceUid.trim().length < 3 || deviceName.trim().length < 2) {
      setBanner({ type: 'error', message: 'Enter valid Device UID and Device Name.' });
      return;
    }
    try {
      const created = await apiRequest('/iot/devices', {
        method: 'POST',
        body: JSON.stringify({ device_uid: deviceUid.trim(), device_name: deviceName.trim() }),
      });
      setCreatedKey(created.device_api_key);
      setDeviceUid('');
      setDeviceName('');
      setBanner({ type: 'success', message: `ESP32 device "${created.device_name}" registered.` });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const handleDisconnect = async (deviceId) => {
    try {
      await apiRequest(`/iot/devices/${deviceId}/disconnect`, { method: 'POST' });
      setBanner({ type: 'warning', message: 'Device marked disconnected.' });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const sendDemoSample = async (device, abnormalSample = false) => {
    setBanner(null);
    try {
      await apiRequest('/iot/telemetry', {
        method: 'POST',
        body: JSON.stringify({
          device_uid: device.device_uid,
          accel_x: abnormalSample ? 18.4 : 0.4,
          accel_y: abnormalSample ? 16.2 : 0.2,
          accel_z: abnormalSample ? 9.1 : 9.81,
          ldr_lux: abnormalSample ? 14.0 : 320.0,
          battery_percent: 82,
          sos_button_pressed: false,
          is_demo_sample: true,
        }),
      });
      setBanner({
        type: 'info',
        message: abnormalSample
          ? 'Demonstration sample sent with high acceleration spike (clearly labeled Demo Sample).'
          : 'Demonstration sample sent with normal baseline readings (clearly labeled Demo Sample).',
      });
      await loadData();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    }
  };

  const latest = history[0] || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <StateBanner type="info">
        Hardware Integrity Notice: This dashboard never generates fake live sensor data. Live readings appear only when an
        ESP32 sends telemetry to <code>POST /api/v1/iot/telemetry</code>. You may optionally trigger a clearly labeled
        <strong> Demonstration Mode Sample</strong> below for testing.
      </StateBanner>

      {banner && <StateBanner type={banner.type} message={banner.message} />}

      {createdKey && (
        <StateBanner type="success">
          <strong>Save Your ESP32 Device API Key (shown once):</strong> <code>{createdKey}</code>
        </StateBanner>
      )}

      <div className="grid-4">
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
            <Radio size={16} color="var(--cyan-400)" /> Connection
          </div>
          <div style={{ marginTop: 10 }}>
            <StatusBadge status={devices.some((d) => d.is_connected) ? 'Connected' : 'Disconnected'} />
          </div>
        </div>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
            <Battery size={16} color="var(--teal-500)" /> Battery
          </div>
          <div style={{ marginTop: 8, fontSize: '1.3rem', fontWeight: 700 }}>
            {devices[0]?.battery_percent != null ? `${devices[0].battery_percent}%` : 'Unavailable'}
          </div>
        </div>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
            <Activity size={16} color="var(--cyan-400)" /> MPU6050 Motion
          </div>
          <div style={{ marginTop: 8, fontSize: '1.15rem', fontWeight: 700 }}>
            {latest?.accel_magnitude != null ? `${latest.accel_magnitude} m/s²` : 'No reading'}
          </div>
          {latest?.abnormal_movement_warning && (
            <div style={{ marginTop: 4, fontSize: '0.76rem', color: 'var(--warning)' }}>
              <AlertTriangle size={12} /> Possible abnormal movement (not confirmed accident)
            </div>
          )}
        </div>
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
            <Sun size={16} color="#fbbf24" /> LDR Light Level
          </div>
          <div style={{ marginTop: 8, fontSize: '1.15rem', fontWeight: 700 }}>
            {latest?.ldr_lux != null ? `${latest.ldr_lux} lux` : 'No reading'}
          </div>
          <div style={{ marginTop: 4, fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            SOS Button: {latest ? (latest.sos_button_pressed ? 'PRESSED' : 'Idle') : 'Unknown'}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 className="card-title" style={{ marginBottom: 12 }}>
            <Cpu size={18} color="var(--cyan-400)" />
            Register ESP32 Wearable
          </h3>
          <form onSubmit={handleRegister}>
            <div className="form-group">
              <label className="form-label">Device UID</label>
              <input
                className="input"
                value={deviceUid}
                onChange={(e) => setDeviceUid(e.target.value)}
                placeholder="e.g., ESP32-AEGIS-001"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Wearable Name</label>
              <input
                className="input"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="e.g., Wristband Prototype v1"
              />
            </div>
            <button type="submit" className="btn btn-primary">
              <Plus size={16} /> Register Device
            </button>
          </form>
        </div>

        <div className="card">
          <h3 className="card-title" style={{ marginBottom: 12 }}>Registered Devices</h3>
          {loading ? (
            <LoadingSpinner label="Loading IoT devices..." />
          ) : devices.length === 0 ? (
            <EmptyState
              icon={Cpu}
              title="No ESP32 devices registered"
              description="Register your wearable UID to generate an API key for ESP32 sensor integration."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {devices.map((d) => (
                <div
                  key={d.id}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: 'var(--bg-navy)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div>
                      <strong>{d.device_name}</strong>{' '}
                      <span style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>({d.device_uid})</span>
                    </div>
                    <StatusBadge status={d.is_connected ? 'Connected' : 'Disconnected'} />
                  </div>
                  <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-secondary" style={{ fontSize: '0.78rem', padding: '6px 10px' }} onClick={() => sendDemoSample(d, false)}>
                      Demo Sample (Normal)
                    </button>
                    <button type="button" className="btn btn-secondary" style={{ fontSize: '0.78rem', padding: '6px 10px' }} onClick={() => sendDemoSample(d, true)}>
                      Demo Sample (Abnormal Motion)
                    </button>
                    {d.is_connected && (
                      <button type="button" className="btn btn-danger" style={{ fontSize: '0.78rem', padding: '6px 10px' }} onClick={() => handleDisconnect(d.id)}>
                        <WifiOff size={14} /> Disconnect
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card">
        <h3 className="card-title" style={{ marginBottom: 12 }}>Device Telemetry History</h3>
        {history.length === 0 ? (
          <EmptyState
            icon={Activity}
            title="No telemetry recorded yet"
            description="Connect an ESP32 wearable or send a clearly labeled Demonstration Sample above."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Recorded</th>
                  <th>Data Tag</th>
                  <th>MPU6050 |a|</th>
                  <th>LDR (lux)</th>
                  <th>SOS Btn</th>
                  <th>Movement Warning</th>
                </tr>
              </thead>
              <tbody>
                {history.map((row) => (
                  <tr key={row.id}>
                    <td>{new Date(row.recorded_at).toLocaleString()}</td>
                    <td>
                      <StatusBadge status={row.is_demo_sample ? 'Demo Sample' : 'Hardware'} />
                    </td>
                    <td>{row.accel_magnitude != null ? `${row.accel_magnitude} m/s²` : 'N/A'}</td>
                    <td>{row.ldr_lux != null ? `${row.ldr_lux} lux` : 'N/A'}</td>
                    <td>{row.sos_button_pressed ? 'PRESSED' : 'Idle'}</td>
                    <td>
                      {row.abnormal_movement_warning ? (
                        <span style={{ color: 'var(--warning)', fontWeight: 600 }}>
                          Possible abnormal movement (not confirmed accident)
                        </span>
                      ) : (
                        'Normal'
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
