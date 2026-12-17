import type { PatientPerson, PatientReminderOccurrence, RecordingItem, TrustedContact } from "./types";

const DB_NAME = "familiar_offline_v1";
const DB_VERSION = 1;
const CACHE_STORE = "patient_cache";
const OUTBOX_STORE = "reminder_outbox";

export type OfflinePatientSnapshot = {
  patientId: string;
  patientName: string;
  preferredLanguage: string;
  primaryContact: TrustedContact | null;
  people: PatientPerson[];
  recordings: RecordingItem[];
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
