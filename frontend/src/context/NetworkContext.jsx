import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiRequest, getStoredToken } from '../api/client';
import { listOfflineSOS, updateOfflineSOSStatus } from '../offline/sosQueue';

const NetworkContext = createContext(null);

export function NetworkProvider({ children }) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineQueue, setOfflineQueue] = useState([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncMessage, setLastSyncMessage] = useState('');
  const syncingRef = useRef(false);

  const reloadQueue = useCallback(async () => {
    const items = await listOfflineSOS();
    setOfflineQueue(items);
    return items;
  }, []);

  const syncPendingSOS = useCallback(async () => {
    if (syncingRef.current || !navigator.onLine || !getStoredToken()) {
      return;
    }
    syncingRef.current = true;
    setSyncing(true);
    try {
      const items = await listOfflineSOS();
      const targets = items.filter((item) => item.sync_status === 'Pending' || item.sync_status === 'Failed');
      let syncedCount = 0;

      for (const item of targets) {
        try {
          const resp = await apiRequest('/sos/trigger', {
            method: 'POST',
            body: JSON.stringify({
              client_event_id: item.client_event_id,
              latitude: item.latitude,
              longitude: item.longitude,
              location_accuracy_m: item.location_accuracy_m,
              emergency_type: item.emergency_type,
              trigger_source: 'offline_sync',
              notes: item.notes,
              triggered_at: item.triggered_at,
            }),
          });
          // Reflect server dispatch truthfulness: alert is recorded on server,
          // while remote contact notification status comes directly from server response.
          await updateOfflineSOSStatus(item.client_event_id, {
            sync_status: resp.status === 'Sent' ? 'Sent' : 'Failed',
            server_alert_id: resp.id,
            synced_to_server: true,
            error_reason:
              resp.status === 'Sent'
                ? null
                : 'Synced to server database, but remote contact notification gateway reported: ' + resp.status,
          });
          syncedCount += 1;
        } catch (err) {
          await updateOfflineSOSStatus(item.client_event_id, {
            sync_status: 'Failed',
            error_reason: err.message || 'Network sync error',
          });
        }
      }
      if (syncedCount > 0) {
        setLastSyncMessage(`Synchronized ${syncedCount} offline SOS record(s) with server.`);
      }
      await reloadQueue();
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [reloadQueue]);

  useEffect(() => {
    reloadQueue();
    const handleOnline = () => {
      setIsOnline(true);
      syncPendingSOS();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [reloadQueue, syncPendingSOS]);

  const pendingCount = offlineQueue.filter((q) => q.sync_status === 'Pending').length;

  return (
    <NetworkContext.Provider
      value={{
        isOnline,
        offlineQueue,
        pendingCount,
        syncing,
        lastSyncMessage,
        reloadQueue,
        syncPendingSOS,
      }}
    >
      {children}
    </NetworkContext.Provider>
  );
}

export function useNetwork() {
  const ctx = useContext(NetworkContext);
  if (!ctx) throw new Error('useNetwork must be used inside NetworkProvider');
  return ctx;
}
