import { useEffect, useState } from 'react';
import { Flame, Loader2, MapPin, Shield, Upload } from 'lucide-react';
import { apiRequest } from '../api/client';
import MapView from '../components/MapView';
import { EmptyState, LoadingSpinner, StateBanner, StatusBadge } from '../components/UIStates';
import { useGeolocation } from '../hooks/useGeolocation';

const CATEGORIES = [
  'Poor street lighting',
  'Unsafe road',
  'Isolated location',
  'Harassment report',
  'Other safety concern',
];

export default function CivicSafetyPage() {
  const { requestLocation, loading: gpsLoading } = useGeolocation();

  const [category, setCategory] = useState(CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [latitude, setLatitude] = useState('12.9742');
  const [longitude, setLongitude] = useState('77.6124');
  const [imageFile, setImageFile] = useState(null);

  const [reports, setReports] = useState([]);
  const [heatmap, setHeatmap] = useState([]);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [filterCat, setFilterCat] = useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadReports = async (cat = filterCat) => {
    setLoading(true);
    try {
      const q = cat ? `?category=${encodeURIComponent(cat)}` : '';
      const [reps, heat] = await Promise.all([
        apiRequest(`/civic/reports${q}`),
        apiRequest('/civic/heatmap'),
      ]);
      setReports(reps);
      setHeatmap(heat);
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
  }, []);

  const handleUseGPS = async () => {
    const pos = await requestLocation();
    if (pos) {
      setLatitude(String(pos.latitude));
      setLongitude(String(pos.longitude));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBanner(null);
    if (description.trim().length < 8) {
      setBanner({ type: 'error', message: 'Please provide at least 8 characters describing the concern.' });
      return;
    }
    const lat = parseFloat(latitude);
    const lng = parseFloat(longitude);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      setBanner({ type: 'error', message: 'Valid latitude and longitude are required.' });
      return;
    }

    const formData = new FormData();
    formData.append('category', category);
    formData.append('description', description.trim());
    formData.append('latitude', String(lat));
    formData.append('longitude', String(lng));
    if (imageFile) {
      formData.append('image', imageFile);
    }

    setSubmitting(true);
    try {
      await apiRequest('/civic/reports', { method: 'POST', body: formData });
      setDescription('');
      setImageFile(null);
      setBanner({ type: 'success', message: 'Safety report submitted securely. Reporter identity is kept private.' });
      await loadReports();
    } catch (err) {
      setBanner({ type: 'error', message: err.message });
    } finally {
      setSubmitting(false);
    }
  };

  const markers = reports.map((r) => ({
    lat: r.latitude,
    lng: r.longitude,
    color: r.verification_status === 'verified' ? '#ef4444' : '#f59e0b',
    popup: `<strong>${r.category}</strong> (${r.verification_status})<br/>${r.description}`,
  }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <StateBanner type="info">
        <Shield size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
        Privacy Protection: Public safety reports never expose your name, email, or phone number.
      </StateBanner>

      {banner && <StateBanner type={banner.type} message={banner.message} />}

      <div className="grid-2">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 14 }}>
            <MapPin size={20} color="var(--cyan-400)" />
            Report an Unsafe Location
          </h2>
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label">Category</label>
              <select className="select" value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="form-label">Location Coordinates (or click the map)</span>
                <button type="button" className="btn btn-secondary" style={{ padding: '4px 10px', fontSize: '0.78rem' }} onClick={handleUseGPS} disabled={gpsLoading}>
                  <MapPin size={13} /> Use My GPS
                </button>
              </div>
              <div className="grid-2" style={{ gap: 8, marginTop: 6 }}>
                <input className="input" value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="Latitude" />
                <input className="input" value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="Longitude" />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Description</label>
              <textarea
                className="textarea"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe street lighting, road hazard, or safety concern..."
              />
            </div>

            <div className="form-group">
              <label className="form-label">Optional Evidence Image (.jpg, .png, .webp &le; 5MB)</label>
              <label className="btn btn-secondary" style={{ width: 'fit-content', cursor: 'pointer' }}>
                <Upload size={16} />
                {imageFile ? imageFile.name : 'Choose Image'}
                <input
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp"
                  style={{ display: 'none' }}
                  onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting && <Loader2 size={16} className="spin" />}
              Submit Report
            </button>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Safety Map &amp; Heatmap</h3>
            <button
              type="button"
              className={`btn ${showHeatmap ? 'btn-primary' : 'btn-secondary'}`}
              style={{ padding: '6px 12px', fontSize: '0.8rem' }}
              onClick={() => setShowHeatmap((v) => !v)}
            >
              <Flame size={15} />
              {showHeatmap ? 'Heatmap: On' : 'Heatmap: Off'}
            </button>
          </div>
          <MapView
            markers={markers}
            heatmapPoints={showHeatmap ? heatmap : []}
            onMapClick={(lat, lng) => {
              setLatitude(lat.toFixed(6));
              setLongitude(lng.toFixed(6));
            }}
          />
          <p style={{ margin: '8px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Click anywhere on the map to set report coordinates.
          </p>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Community Safety Reports ({reports.length})</h3>
          <select
            className="select"
            style={{ width: 'auto' }}
            value={filterCat}
            onChange={(e) => {
              setFilterCat(e.target.value);
              loadReports(e.target.value);
            }}
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading civic reports..." />
        ) : reports.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="No community reports match this filter"
            description="Submit a safety observation above to help inform route risk predictions."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Coordinates</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td>{new Date(r.created_at).toLocaleDateString()}</td>
                    <td>{r.category}</td>
                    <td>
                      {r.description}
                      {r.image_url && (
                        <div style={{ marginTop: 4 }}>
                          <a href={r.image_url} target="_blank" rel="noreferrer">View uploaded photo</a>
                        </div>
                      )}
                    </td>
                    <td>{r.latitude.toFixed(4)}, {r.longitude.toFixed(4)}</td>
                    <td><StatusBadge status={r.verification_status} /></td>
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
