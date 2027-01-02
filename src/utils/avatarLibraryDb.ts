// Zero-dependency IndexedDB storage for imported .fbx / .glb / .gltf / .vrm 3D avatars.
// Allows user-imported and auto-animated characters to persist across page reloads
// without hitting localStorage's ~5 MB limit.

const DB_NAME = 'zedcom_avatar_library_v1';
const DB_VERSION = 1;
const STORE_NAME = 'avatars';

export interface StoredAvatarRecord {
  fileName: string;
  mimeType: string;
  lastModified: number;
  bytes: ArrayBuffer;
  savedAt: string;
}

function openAvatarDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'fileName' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveAvatarFileToDb(file: File): Promise<boolean> {
  const db = await openAvatarDb();
  if (!db) return false;
  try {
    const bytes = await file.arrayBuffer();
    const record: StoredAvatarRecord = {
      fileName: file.name,
      mimeType: file.type || 'model/gltf-binary',
      lastModified: file.lastModified || Date.now(),
      bytes,
      savedAt: new Date().toISOString(),
    };
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    });
  } catch {
    db.close();
    return false;
  }
}

export async function loadAllAvatarFilesFromDb(): Promise<File[]> {
  const db = await openAvatarDb();
  if (!db) return [];
  try {
    return await new Promise<File[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        db.close();
        const rows = Array.isArray(req.result) ? (req.result as StoredAvatarRecord[]) : [];
        const files = rows
          .filter((r) => r && r.fileName && r.bytes)
          .sort((a, b) => (a.savedAt < b.savedAt ? 1 : -1))
          .map(
            (r) =>
              new File([r.bytes], r.fileName, {
                type: r.mimeType || 'model/gltf-binary',
                lastModified: r.lastModified || Date.now(),
              })
          );
        resolve(files);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    });
  } catch {
    db.close();
    return [];
  }
}

export async function deleteAvatarFileFromDb(fileName: string): Promise<boolean> {
  const db = await openAvatarDb();
  if (!db) return false;
  try {
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(fileName);
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    });
  } catch {
    db.close();
    return false;
  }
}
