import { openDB } from 'idb';

const DB_NAME = 'aegis_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'sos_queue';

async function getDb() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'client_event_id' });
        store.createIndex('sync_status', 'sync_status', { unique: false });
        store.createIndex('triggered_at', 'triggered_at', { unique: false });
      }
    },
  });
}

export async function enqueueOfflineSOS(record) {
  const db = await getDb();
  const item = {
    client_event_id: record.client_event_id || `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    latitude: record.latitude ?? null,
    longitude: record.longitude ?? null,
    location_accuracy_m: record.location_accuracy_m ?? null,
    emergency_type: record.emergency_type || 'Offline Emergency SOS',
    notes: record.notes || '',
    triggered_at: record.triggered_at || new Date().toISOString(),
    sync_status: 'Pending',
    error_reason: null,
    server_alert_id: null,
  };
  await db.put(STORE_NAME, item);
  return item;
}

export async function listOfflineSOS() {
  const db = await getDb();
  const items = await db.getAll(STORE_NAME);
  return items.sort((a, b) => new Date(b.triggered_at) - new Date(a.triggered_at));
}

export async function updateOfflineSOSStatus(clientEventId, patch) {
  const db = await getDb();
  const existing = await db.get(STORE_NAME, clientEventId);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  await db.put(STORE_NAME, updated);
  return updated;
}

export async function clearSyncedOfflineSOS() {
  const db = await getDb();
  const items = await db.getAll(STORE_NAME);
  for (const item of items) {
    if (item.sync_status === 'Sent') {
      await db.delete(STORE_NAME, item.client_event_id);
    }
  }
}
