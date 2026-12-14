import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

export default function MapView({
  center = [12.9716, 77.5946],
  zoom = 13,
  markers = [],
  polylines = [],
  heatmapPoints = [],
  onMapClick = null,
  height = 410,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!onMapClick) return;
    const handler = (e) => onMapClick(e.latlng.lat, e.latlng.lng);
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [onMapClick]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints = [];

    for (const line of polylines) {
      if (!line.coordinates?.length) continue;
      const poly = L.polyline(line.coordinates, {
        color: line.color || '#14b8a6',
        weight: line.weight || (line.highlighted ? 6 : 4),
        opacity: line.opacity ?? (line.highlighted ? 0.95 : 0.65),
        dashArray: line.dashArray || null,
      }).addTo(group);
      if (line.popup) poly.bindPopup(line.popup);
      line.coordinates.forEach((pt) => boundsPoints.push(pt));
    }

    for (const h of heatmapPoints) {
      const color = h.intensity >= 0.8 ? '#ef4444' : h.intensity >= 0.6 ? '#f59e0b' : '#22d3ee';
      L.circle([h.latitude, h.longitude], {
        radius: 260,
        color: color,
        weight: 1,
        fillColor: color,
        fillOpacity: Math.min(0.45, 0.18 + h.intensity * 0.25),
      })
        .bindPopup(`Heat Hotspot (${h.category})`)
        .addTo(group);
      boundsPoints.push([h.latitude, h.longitude]);
    }

    for (const m of markers) {
      const circle = L.circleMarker([m.lat, m.lng], {
        radius: m.radius || 8,
        color: m.color || '#22d3ee',
        weight: 2,
        fillColor: m.fillColor || m.color || '#14b8a6',
        fillOpacity: 0.9,
      }).addTo(group);
      if (m.popup) circle.bindPopup(m.popup);
      boundsPoints.push([m.lat, m.lng]);
    }

    if (boundsPoints.length >= 2) {
      map.fitBounds(boundsPoints, { padding: [32, 32], maxZoom: 15 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14);
    } else {
      map.setView(center, zoom);
    }
  }, [markers, polylines, heatmapPoints, center, zoom]);

  return (
    <div
      ref={containerRef}
      className="map-container"
      style={{ height }}
      aria-label="OpenStreetMap interactive view"
    />
  );
}
