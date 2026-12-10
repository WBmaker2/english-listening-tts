const DB_NAME = 'elt.audio-cache.v1';
const STORE_NAME = 'audio';
const DB_VERSION = 1;

type CachedAudio = {
  key: string;
  blob: Blob;
  createdAt: number;
};

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

export async function getCachedAudio(key: string): Promise<Blob | null> {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).get(key);
      request.onsuccess = () => {
        const value = request.result as CachedAudio | undefined;
        resolve(value?.blob ?? null);
      };
      request.onerror = () => resolve(null);
      tx.oncomplete = () => db.close();
    } catch {
      resolve(null);
    }
  });
}

export async function putCachedAudio(key: string, blob: Blob): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put({
        key,
        blob,
        createdAt: Date.now(),
      } satisfies CachedAudio);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      resolve();
    }
  });
  await pruneAudioCache();
}

async function pruneAudioCache(maxBytes = 50 * 1024 * 1024): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const request = store.getAll();
      request.onsuccess = () => {
        const values = request.result as CachedAudio[];
        const total = values.reduce(
          (sum, item) => sum + (item.blob?.size ?? 0),
          0,
        );
        if (total <= maxBytes) return;
        let remaining = total;
        const oldest = [...values].sort((a, b) => a.createdAt - b.createdAt);
        for (const item of oldest) {
          if (remaining <= maxBytes) break;
          store.delete(item.key);
          remaining -= item.blob?.size ?? 0;
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      resolve();
    }
  });
}

export async function clearAudioCache(): Promise<void> {
  const db = await openDatabase();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      resolve();
    }
  });
}

export async function getAudioCacheSize(): Promise<number> {
  const db = await openDatabase();
  if (!db) return 0;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const request = tx.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => {
        const values = request.result as CachedAudio[];
        resolve(values.reduce((total, item) => total + (item.blob?.size ?? 0), 0));
      };
      request.onerror = () => resolve(0);
      tx.oncomplete = () => db.close();
    } catch {
      resolve(0);
    }
  });
}
