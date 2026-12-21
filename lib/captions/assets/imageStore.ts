export type StoredImageRecord = {
  id: string;
  name: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
  createdAt: string;
  favorite?: boolean;
  data: ArrayBuffer;
};

const DB_NAME = "captions-studio-assets";
const DB_VERSION = 2;
const STORE_IMAGES = "images";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("fonts")) db.createObjectStore("fonts", { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORE_IMAGES)) db.createObjectStore(STORE_IMAGES, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open asset DB"));
  });
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("IndexedDB request failed"));
  });
}

async function withStore<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => Promise<T> | T): Promise<T> {
  const db = await openDb();
  try {
    const tx = db.transaction(store, mode);
    const out = await fn(tx.objectStore(store));
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error ?? new Error("DB tx failed")); tx.onabort = () => reject(tx.error ?? new Error("DB tx aborted")); });
    return out;
  } finally { db.close(); }
}

export async function saveImageRecord(record: StoredImageRecord): Promise<void> { await withStore(STORE_IMAGES, "readwrite", (s) => { s.put(record); }); }
export async function listImageRecords(): Promise<StoredImageRecord[]> { return withStore(STORE_IMAGES, "readonly", async (s) => ((await reqToPromise(s.getAll() as IDBRequest<StoredImageRecord[]>)) ?? []).sort((a,b)=>(b.createdAt||"").localeCompare(a.createdAt||""))); }
export async function deleteImageRecord(id: string): Promise<void> { await withStore(STORE_IMAGES, "readwrite", (s) => { s.delete(id); }); }
export async function getImageRecord(id: string): Promise<StoredImageRecord | null> { return withStore(STORE_IMAGES, "readonly", async (s) => (await reqToPromise(s.get(id) as IDBRequest<StoredImageRecord | undefined>)) ?? null); }
