export type StoredMedia = {
  name: string;
  type: string;
  blob: Blob;
  durationSec: number;
  kind: "video" | "audio";
};

const MEDIA_DB = "captionstudios-media";
const MEDIA_STORE = "selection";
const MEDIA_KEY = "current";

function mediaKey(projectId?: string): string {
  return projectId ? `project:${projectId}` : MEDIA_KEY;
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser does not support local media storage."));
      return;
    }

    const req = indexedDB.open(MEDIA_DB, 1);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE)) {
        db.createObjectStore(MEDIA_STORE);
      }
    };

    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };

    req.onerror = () => reject(req.error ?? new Error("Could not open local media storage."));
    req.onblocked = () => reject(new Error("Local media storage is busy in another tab. Close other Caption Studios tabs and try again."));
  });
}

function transactionError(tx: IDBTransaction): Error {
  const err = tx.error;
  if (err && typeof err === "object" && "name" in err && (err as { name?: string }).name === "QuotaExceededError") {
    return new Error("Local media storage is full. Delete old projects or free browser storage, then try again.");
  }
  return err instanceof Error ? err : new Error("The local media storage transaction failed.");
}

/** Save media under its project-specific key and wait for IndexedDB to commit. */
export async function saveMediaSelection(data: StoredMedia, projectId?: string): Promise<void> {
  const db = await openMediaDb();

  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const tx = db.transaction(MEDIA_STORE, "readwrite");
      const store = tx.objectStore(MEDIA_STORE);

      const fail = (error: unknown) => {
        if (settled) return;
        settled = true;
        reject(error instanceof Error ? error : transactionError(tx));
      };

      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      tx.onerror = () => fail(transactionError(tx));
      tx.onabort = () => fail(transactionError(tx));

      try {
        store.put(data, mediaKey(projectId));
        // Keep the legacy key in sync for older projects that still read "current".
        if (projectId) store.put(data, MEDIA_KEY);
      } catch (error) {
        try { tx.abort(); } catch { /* transaction may already be inactive */ }
        fail(error);
      }
    });
  } finally {
    db.close();
  }
}

/** Return null only when no record exists. IndexedDB failures are thrown to the caller. */
export async function loadMediaSelection(projectId?: string): Promise<StoredMedia | null> {
  const db = await openMediaDb();

  try {
    return await new Promise<StoredMedia | null>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readonly");
      const store = tx.objectStore(MEDIA_STORE);
      let result: StoredMedia | null = null;
      let settled = false;

      const finishWithError = (error: unknown) => {
        if (settled) return;
        settled = true;
        reject(error instanceof Error ? error : transactionError(tx));
      };

      const primary = store.get(mediaKey(projectId));
      primary.onsuccess = () => {
        const value = (primary.result as StoredMedia | undefined) ?? null;
        if (value || !projectId) {
          result = value;
          return;
        }

        // Only the pre-project legacy session may use the old global key.
        if (projectId !== "legacy-local") {
          result = null;
          return;
        }

        const fallback = store.get(MEDIA_KEY);
        fallback.onsuccess = () => {
          result = (fallback.result as StoredMedia | undefined) ?? null;
        };
        fallback.onerror = () => finishWithError(fallback.error);
      };
      primary.onerror = () => finishWithError(primary.error);

      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      tx.onerror = () => finishWithError(transactionError(tx));
      tx.onabort = () => finishWithError(transactionError(tx));
    });
  } finally {
    db.close();
  }
}

export async function clearMediaSelection(projectId?: string): Promise<void> {
  const db = await openMediaDb();

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readwrite");
      const store = tx.objectStore(MEDIA_STORE);
      store.delete(mediaKey(projectId));
      // Only clear the legacy global key when explicitly clearing the legacy session.
      if (!projectId || projectId === "legacy-local") store.delete(MEDIA_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(transactionError(tx));
      tx.onabort = () => reject(transactionError(tx));
    });
  } finally {
    db.close();
  }
}

export async function deleteProjectMedia(projectId: string): Promise<void> {
  const db = await openMediaDb();

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readwrite");
      tx.objectStore(MEDIA_STORE).delete(mediaKey(projectId));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(transactionError(tx));
      tx.onabort = () => reject(transactionError(tx));
    });
  } finally {
    db.close();
  }
}
