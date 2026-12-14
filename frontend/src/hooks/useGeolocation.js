import { useCallback, useState } from 'react';

export function useGeolocation() {
  const [coords, setCoords] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const requestLocation = useCallback(() => {
    return new Promise((resolve) => {
      if (!('geolocation' in navigator)) {
        const msg = 'Browser geolocation is not supported on this device.';
        setError(msg);
        resolve(null);
        return;
      }
      setLoading(true);
      setError('');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = {
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6)),
            accuracy: Math.round(pos.coords.accuracy || 0),
          };
          setCoords(next);
          setLoading(false);
          resolve(next);
        },
        (err) => {
          const msg =
            err.code === 1
              ? 'Location permission denied. You can still enter coordinates manually or trigger SOS without GPS.'
              : 'Unable to acquire live GPS signal right now.';
          setError(msg);
          setLoading(false);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 15000 }
      );
    });
  }, []);

  return { coords, loading, error, requestLocation, setCoords };
}
