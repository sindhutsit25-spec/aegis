import { useState } from 'react';
import {
  AlertTriangle,
  Compass,
  Info,
  Loader2,
  MapPin,
  Navigation,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import MapView from '../components/MapView';
import { EmptyState, LoadingSpinner, StateBanner, StatusBadge } from '../components/UIStates';
import { useGeolocation } from '../hooks/useGeolocation';

const DEMO_CORRIDOR_PRESETS = [
  {
    label: 'MG Road Metro -> Indiranagar 100ft Rd (Demo Coordinates)',
    start_label: 'MG Road Metro Station',
    start_lat: 12.9756,
    start_lng: 77.6066,
    end_label: 'Indiranagar 100ft Road',
    end_lat: 12.9784,
    end_lng: 77.6408,
  },
  {
    label: 'Majestic -> Malleswaram 8th Cross (Demo Coordinates)',
    start_label: 'Majestic Bus Terminus',
    start_lat: 12.9767,
    start_lng: 77.5713,
    end_label: 'Malleswaram 8th Cross',
    end_lat: 12.9985,
    end_lng: 77.571,
  },
];

async function geocodeAddress(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const resp = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!resp.ok) throw new Error('Geocoding service unavailable');
  const results = await resp.json();
  if (!results.length) throw new Error(`Location not found on OpenStreetMap: "${query}"`);
  return {
    lat: Number(parseFloat(results[0].lat).toFixed(6)),
    lng: Number(parseFloat(results[0].lon).toFixed(6)),
    display_name: results[0].display_name,
  };
}

export default function SafeRoutePage() {
  const { requestLocation, loading: gpsLoading } = useGeolocation();

  const [startLabel, setStartLabel] = useState('MG Road Metro Station');
  const [startLat, setStartLat] = useState('12.9756');
  const [startLng, setStartLng] = useState('77.6066');

  const [endLabel, setEndLabel] = useState('Indiranagar 100ft Road');
  const [endLat, setEndLat] = useState('12.9784');
  const [endLng, setEndLng] = useState('77.6408');

  const [travelHour, setTravelHour] = useState(21);
  const [clickTarget, setClickTarget] = useState('end');

  const [prediction, setPrediction] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState('');
  const [navigatingRoute, setNavigatingRoute] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleUseMyGPS = async () => {
    const pos = await requestLocation();
    if (pos) {
      setStartLabel('My Current GPS Location');
      setStartLat(String(pos.latitude));
      setStartLng(String(pos.longitude));
    }
  };

  const handleGeocode = async (which) => {
    setError('');
    try {
      const q = which === 'start' ? startLabel : endLabel;
      const geo = await geocodeAddress(q);
      if (which === 'start') {
        setStartLat(String(geo.lat));
        setStartLng(String(geo.lng));
      } else {
        setEndLat(String(geo.lat));
        setEndLng(String(geo.lng));
      }
    } catch (err) {
      setError(`${err.message}. You can click the map or enter coordinates directly.`);
    }
  };

  const applyPreset = (preset) => {
    setStartLabel(preset.start_label);
    setStartLat(String(preset.start_lat));
    setStartLng(String(preset.start_lng));
    setEndLabel(preset.end_label);
    setEndLat(String(preset.end_lat));
    setEndLng(String(preset.end_lng));
  };

  const handlePredict = async (e) => {
    e.preventDefault();
    setError('');
    const sLat = parseFloat(startLat);
    const sLng = parseFloat(startLng);
    const eLat = parseFloat(endLat);
    const eLng = parseFloat(endLng);

    if ([sLat, sLng, eLat, eLng].some(Number.isNaN)) {
      setError('Please provide valid numeric coordinates or search OpenStreetMap first.');
      return;
    }

    setLoading(true);
    setNavigatingRoute(null);
    try {
      const data = await apiRequest('/routes/predict', {
        method: 'POST',
        body: JSON.stringify({
          start_label: startLabel.trim() || 'Start',
          end_label: endLabel.trim() || 'Destination',
          start_lat: sLat,
          start_lng: sLng,
          end_lat: eLat,
          end_lng: eLng,
          travel_hour: Number(travelHour),
        }),
      });
      setPrediction(data);
      const recommended = data.routes.find((r) => r.is_recommended_safer) || data.routes[0];
      setSelectedRouteId(recommended?.route_id || '');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const selectedRoute =
    prediction?.routes?.find((r) => r.route_id === selectedRouteId) || prediction?.routes?.[0] || null;

  const mapPolylines = (prediction?.routes || []).map((r) => {
    const isSel = r.route_id === selectedRoute?.route_id;
    const color = r.is_recommended_safer
      ? '#14b8a6'
      : r.risk_score >= 65
      ? '#ef4444'
      : '#f59e0b';
    return {
      coordinates: r.coordinates,
      color,
      highlighted: isSel,
      dashArray: isSel ? null : '6, 6',
      popup: `${r.name} — Risk Score: ${r.risk_score}/100 (${r.risk_level})`,
    };
  });

  const markers = [];
  if (!Number.isNaN(parseFloat(startLat)) && !Number.isNaN(parseFloat(startLng))) {
    markers.push({
      lat: parseFloat(startLat),
      lng: parseFloat(startLng),
      color: '#22d3ee',
      popup: `Start: ${startLabel}`,
    });
  }
  if (!Number.isNaN(parseFloat(endLat)) && !Number.isNaN(parseFloat(endLng))) {
    markers.push({
      lat: parseFloat(endLat),
      lng: parseFloat(endLng),
      color: '#10b981',
      popup: `Destination: ${endLabel}`,
    });
  }
  (selectedRoute?.hazard_warnings || []).forEach((h) => {
    markers.push({
      lat: h.latitude,
      lng: h.longitude,
      color: '#ef4444',
      radius: 9,
      popup: `Hazard (${h.category}): ${h.description} [${h.verification_status}]`,
    });
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Compass size={20} color="var(--cyan-400)" />
            AI Safe Route Prediction (Scikit-learn Random Forest)
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {DEMO_CORRIDOR_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: '0.78rem', padding: '6px 10px' }}
                onClick={() => applyPreset(p)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <StateBanner type="info">
          Prototype Transparency: Risk scores (0–100) are predicted by a Python Scikit-learn Random Forest model trained on
          <strong> synthetic baseline data</strong> combined with <strong>verified/reported civic safety reports</strong> from the database.
          This tool supports route comparison and does not guarantee personal safety.
        </StateBanner>

        <StateBanner type="error" message={error} />

        <form onSubmit={handlePredict}>
          <div className="grid-3" style={{ gap: 12 }}>
            <div className="card" style={{ padding: 14, background: 'var(--bg-navy)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="form-label">Starting Location</span>
                <button
                  type="button"
                  onClick={handleUseMyGPS}
                  className="btn btn-secondary"
                  style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                  disabled={gpsLoading}
                >
                  <MapPin size={12} /> Use GPS
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <input
                  className="input"
                  value={startLabel}
                  onChange={(e) => setStartLabel(e.target.value)}
                  placeholder="Start place name"
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '8px 10px' }}
                  onClick={() => handleGeocode('start')}
                >
                  Find
                </button>
              </div>
              <div className="grid-2" style={{ gap: 6 }}>
                <input className="input" value={startLat} onChange={(e) => setStartLat(e.target.value)} placeholder="Lat" />
                <input className="input" value={startLng} onChange={(e) => setStartLng(e.target.value)} placeholder="Lng" />
              </div>
            </div>

            <div className="card" style={{ padding: 14, background: 'var(--bg-navy)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                <span className="form-label">Destination Location</span>
                <button
                  type="button"
                  onClick={() => setClickTarget(clickTarget === 'end' ? 'start' : 'end')}
                  className="btn btn-secondary"
                  style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                >
                  Map Click Sets: {clickTarget === 'end' ? 'Destination' : 'Start'}
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <input
                  className="input"
                  value={endLabel}
                  onChange={(e) => setEndLabel(e.target.value)}
                  placeholder="Destination place name"
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '8px 10px' }}
                  onClick={() => handleGeocode('end')}
                >
                  Find
                </button>
              </div>
              <div className="grid-2" style={{ gap: 6 }}>
                <input className="input" value={endLat} onChange={(e) => setEndLat(e.target.value)} placeholder="Lat" />
                <input className="input" value={endLng} onChange={(e) => setEndLng(e.target.value)} placeholder="Lng" />
              </div>
            </div>

            <div className="card" style={{ padding: 14, background: 'var(--bg-navy)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="travel-hour">Travel Hour (0–23)</label>
                <input
                  id="travel-hour"
                  type="number"
                  min={0}
                  max={23}
                  className="input"
                  value={travelHour}
                  onChange={(e) => setTravelHour(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading && <Loader2 size={16} className="spin" />}
                Predict Safe Routes
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Interactive OpenStreetMap</h3>
            {prediction?.routing_source && (
              <span className="badge badge-info">Source: {prediction.routing_source}</span>
            )}
          </div>
          <MapView
            markers={markers}
            polylines={mapPolylines}
            onMapClick={(lat, lng) => {
              if (clickTarget === 'start') {
                setStartLat(lat.toFixed(6));
                setStartLng(lng.toFixed(6));
                setStartLabel('Map Pin (Start)');
              } else {
                setEndLat(lat.toFixed(6));
                setEndLng(lng.toFixed(6));
                setEndLabel('Map Pin (Destination)');
              }
            }}
          />
          <p style={{ margin: '10px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Tip: Click anywhere on the map to update the active pin ({clickTarget === 'end' ? 'Destination' : 'Start'}).
          </p>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Route Comparison &amp; Risk Breakdown</h3>
          </div>

          {loading ? (
            <LoadingSpinner label="Running Scikit-learn Random Forest route analysis..." />
          ) : !prediction ? (
            <EmptyState
              icon={Compass}
              title="No route analysis yet"
              description="Enter start and destination locations above and click Predict Safe Routes."
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {prediction.routes.map((r) => {
                const isSelected = r.route_id === selectedRoute?.route_id;
                return (
                  <div
                    key={r.route_id}
                    onClick={() => setSelectedRouteId(r.route_id)}
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      cursor: 'pointer',
                      background: isSelected ? 'rgba(20, 184, 166, 0.12)' : 'var(--bg-navy)',
                      border: `1px solid ${isSelected ? 'var(--teal-500)' : 'var(--border-subtle)'}`,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <div>
                        <strong>{r.name}</strong>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                          {r.distance_km} km &bull; ~{r.estimated_duration_min} min &bull; {r.hazard_warnings.length} nearby report(s)
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {r.is_recommended_safer && (
                          <span className="badge badge-success">
                            <ShieldCheck size={13} /> Comparatively Safer
                          </span>
                        )}
                        <StatusBadge status={`${r.risk_score}/100 (${r.risk_level})`} />
                      </div>
                    </div>

                    <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setSelectedRouteId(r.route_id);
                          setNavigatingRoute(r);
                        }}
                      >
                        <Navigation size={14} /> Start Navigation
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {navigatingRoute && (
        <StateBanner type="success">
          <strong>Navigation Active:</strong> Following <em>{navigatingRoute.name}</em> ({navigatingRoute.distance_km} km,
          ~{navigatingRoute.estimated_duration_min} min). Prototype Risk Score: {navigatingRoute.risk_score}/100. Stay alert
          and use Quick SOS in the top bar if you feel unsafe.
        </StateBanner>
      )}

      {selectedRoute && (
        <div className="grid-2">
          <div className="card">
            <h3 className="card-title" style={{ marginBottom: 12 }}>
              <Info size={18} color="var(--cyan-400)" />
              Why Risk Score is {selectedRoute.risk_score}/100
            </h3>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Factor</th>
                    <th>Value</th>
                    <th>Direction</th>
                    <th>Source</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedRoute.explanations.map((ex) => (
                    <tr key={ex.feature}>
                      <td>{ex.label}</td>
                      <td>{ex.value}</td>
                      <td>
                        <StatusBadge
                          status={
                            ex.impact_direction === 'increases_risk'
                              ? `+${ex.estimated_points} risk`
                              : ex.impact_direction === 'reduces_risk'
                              ? `${ex.estimated_points} safer`
                              : 'Neutral'
                          }
                        />
                      </td>
                      <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{ex.data_source}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h3 className="card-title" style={{ marginBottom: 12 }}>
              <AlertTriangle size={18} color="var(--warning)" />
              Reported Hazards, Limitations &amp; Missing Data
            </h3>

            {selectedRoute.hazard_warnings.length === 0 ? (
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                No civic hazard reports recorded within 450 m of this route corridor.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                {selectedRoute.hazard_warnings.map((h) => (
                  <div key={h.report_id} className="banner banner-warning" style={{ marginBottom: 0 }}>
                    <div>
                      <strong>{h.category}</strong> ({h.distance_m} m away) &mdash; {h.description}{' '}
                      <StatusBadge status={h.verification_status} />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              <strong>Model &amp; Data Limitations:</strong>
              <ul style={{ paddingLeft: 18, margin: '6px 0' }}>
                {selectedRoute.limitations.map((lim) => (
                  <li key={lim}>{lim}</li>
                ))}
                {selectedRoute.missing_data.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
