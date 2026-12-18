import type {
  MemoryMoment,
  PatientPerson,
  PatientReminderOccurrence,
  RecordingItem,
  TrustedContact,
} from "./types";

const DB_NAME = "familiar_offline_v1";
const DB_VERSION = 3;
const CACHE_STORE = "patient_cache";
const OUTBOX_STORE = "reminder_outbox";
const AUDIO_STORE = "audio_blobs";
const AUTH_STORE = "auth_session";

export type OfflineAuthSessionBackup = {
  id: "active";
  mode: "caregiver" | "patient";
  caregiverToken: string | null;
  caregiverRefreshToken: string | null;
  patientToken: string | null;
  pairedPatientId: string | null;
  updatedAt: string;
};

export type OfflinePatientSnapshot = {
  patientId: string;
  patientName: string;
  preferredLanguage: string;
  primaryContact: TrustedContact | null;
  people: PatientPerson[];
  recordings: RecordingItem[];
  reassuranceRecording?: RecordingItem | null;
  moments?: MemoryMoment[];
  reminders: PatientReminderOccurrence[];
  nextDue: PatientReminderOccurrence | null;
  updatedAt: string;
};

export type QueuedReminderEvent = {
  clientEventId: string;
  reminderId: string;
  scheduledFor: string;
  eventType: "acknowledged" | "dismissed";
  queuedAt: string;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(CACHE_STORE)) {
        db.createObjectStore(CACHE_STORE, { keyPath: "patientId" });
      }
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        db.createObjectStore(OUTBOX_STORE, { keyPath: "clientEventId" });
      }
      if (!db.objectStoreNames.contains(AUDIO_STORE)) {
        db.createObjectStore(AUDIO_STORE, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(AUTH_STORE)) {
        db.createObjectStore(AUTH_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePatientSnapshot(snapshot: OfflinePatientSnapshot): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CACHE_STORE, "readwrite");
      tx.objectStore(CACHE_STORE).put(snapshot);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore storage quota or SSR issues silently
  }
}

export async function loadPatientSnapshot(
  patientId: string
): Promise<OfflinePatientSnapshot | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(CACHE_STORE, "readonly");
      const req = tx.objectStore(CACHE_STORE).get(patientId);
      req.onsuccess = () => resolve((req.result as OfflinePatientSnapshot) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function queueReminderOutbox(item: QueuedReminderEvent): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(OUTBOX_STORE, "readwrite");
    tx.objectStore(OUTBOX_STORE).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getReminderOutbox(): Promise<QueuedReminderEvent[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, "readonly");
      const req = tx.objectStore(OUTBOX_STORE).getAll();
      req.onsuccess = () => resolve((req.result as QueuedReminderEvent[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removeOutboxItem(clientEventId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(OUTBOX_STORE, "readwrite");
      tx.objectStore(OUTBOX_STORE).delete(clientEventId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function precacheRecordingAudio(recordings: RecordingItem[]): Promise<void> {
  if (typeof window === "undefined" || !navigator.onLine) return;
  try {
    const db = await openDb();
    for (const rec of recordings) {
      if (!rec.playback_url) continue;
      try {
        const exists = await new Promise<boolean>((resolve) => {
          const tx = db.transaction(AUDIO_STORE, "readonly");
          const req = tx.objectStore(AUDIO_STORE).getKey(rec.id);
          req.onsuccess = () => resolve(Boolean(req.result));
          req.onerror = () => resolve(false);
        });
        if (exists) continue;
        const resp = await fetch(rec.playback_url);
        if (!resp.ok) continue;
        const blob = await resp.blob();
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(AUDIO_STORE, "readwrite");
          tx.objectStore(AUDIO_STORE).put({ id: rec.id, blob });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        });
      } catch {
        // skip individual audio fetch failure
      }
    }
  } catch {
    // ignore
  }
}

export async function loadCachedAudioUrl(recordingId: string): Promise<string | null> {
  try {
    const db = await openDb();
    const record = await new Promise<{ id: string; blob: Blob } | undefined>((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readonly");
      const req = tx.objectStore(AUDIO_STORE).get(recordingId);
      req.onsuccess = () => resolve(req.result as { id: string; blob: Blob } | undefined);
      req.onerror = () => reject(req.error);
    });
    if (record?.blob) {
      return URL.createObjectURL(record.blob);
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveAuthSessionBackup(
  session: Omit<OfflineAuthSessionBackup, "id" | "updatedAt">
): Promise<void> {
  try {
    const db = await openDb();
    const record: OfflineAuthSessionBackup = {
      id: "active",
      ...session,
      updatedAt: new Date().toISOString(),
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUTH_STORE, "readwrite");
      tx.objectStore(AUTH_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage errors
  }
}

export async function loadAuthSessionBackup(): Promise<OfflineAuthSessionBackup | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(AUTH_STORE, "readonly");
      const req = tx.objectStore(AUTH_STORE).get("active");
      req.onsuccess = () => resolve((req.result as OfflineAuthSessionBackup) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearAuthSessionBackup(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(AUTH_STORE, "readwrite");
      tx.objectStore(AUTH_STORE).delete("active");
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore storage errors
  }
}
