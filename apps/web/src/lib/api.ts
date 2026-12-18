import { ApiError, type ApiErrorPayload } from "@/lib/errors";
import {
  clearAuthSessionBackup,
  loadAuthSessionBackup,
  saveAuthSessionBackup,
} from "@/lib/offline";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    ? "http://localhost:8000/api/v1"
    : "https://familiar-tdsr.onrender.com/api/v1");

const CAREGIVER_TOKEN_KEY = "familiar_caregiver_token";
const CAREGIVER_REFRESH_TOKEN_KEY = "familiar_caregiver_refresh_token";
const PATIENT_TOKEN_KEY = "familiar_patient_token";
const PAIRED_PATIENT_ID_KEY = "familiar_paired_patient_id";

const COOKIE_CAREGIVER_TOKEN = "mc_local_cg_tok";
const COOKIE_CAREGIVER_REFRESH = "mc_local_cg_ref";
const COOKIE_PATIENT_TOKEN = "mc_local_pt_tok";
const COOKIE_PAIRED_PATIENT_ID = "mc_local_pt_id";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

export type ApiErrorShape = ApiErrorPayload;
export { ApiError };

let refreshInFlight: Promise<string | null> | null = null;

function readFirstPartyCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const parts = document.cookie ? document.cookie.split("; ") : [];
  for (const part of parts) {
    if (part.startsWith(prefix)) {
      try {
        return decodeURIComponent(part.slice(prefix.length)) || null;
      } catch {
        return part.slice(prefix.length) || null;
      }
    }
  }
  return null;
}

function writeFirstPartyCookie(name: string, value: string): void {
  if (typeof document === "undefined") return;
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${ONE_YEAR_SECONDS}; Path=/; SameSite=Lax${secure}`;
}

function deleteFirstPartyCookie(name: string): void {
  if (typeof document === "undefined") return;
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax${secure}`;
}

function readPersistentItem(storageKey: string, cookieKey: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const val = localStorage.getItem(storageKey);
    if (val) return val;
  } catch {
    // ignore storage restriction
  }
  const fromCookie = readFirstPartyCookie(cookieKey);
  if (fromCookie) {
    try {
      localStorage.setItem(storageKey, fromCookie);
    } catch {
      // ignore storage restriction
    }
    return fromCookie;
  }
  return null;
}

export function getCaregiverToken(): string | null {
  return readPersistentItem(CAREGIVER_TOKEN_KEY, COOKIE_CAREGIVER_TOKEN);
}

export function getCaregiverRefreshToken(): string | null {
  return readPersistentItem(CAREGIVER_REFRESH_TOKEN_KEY, COOKIE_CAREGIVER_REFRESH);
}

export function setCaregiverSession(
  token: string,
  patientId?: string | null,
  refreshToken?: string | null
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CAREGIVER_TOKEN_KEY, token);
    if (refreshToken !== undefined) {
      if (refreshToken) {
        localStorage.setItem(CAREGIVER_REFRESH_TOKEN_KEY, refreshToken);
      } else {
        localStorage.removeItem(CAREGIVER_REFRESH_TOKEN_KEY);
      }
    }
    localStorage.removeItem(PATIENT_TOKEN_KEY);
    if (patientId) {
      localStorage.setItem(PAIRED_PATIENT_ID_KEY, patientId);
    }
  } catch {
    // ignore storage restriction
  }

  deleteFirstPartyCookie(COOKIE_PATIENT_TOKEN);
  writeFirstPartyCookie(COOKIE_CAREGIVER_TOKEN, token);
  if (refreshToken !== undefined) {
    if (refreshToken) {
      writeFirstPartyCookie(COOKIE_CAREGIVER_REFRESH, refreshToken);
    } else {
      deleteFirstPartyCookie(COOKIE_CAREGIVER_REFRESH);
    }
  }
  if (patientId) {
    writeFirstPartyCookie(COOKIE_PAIRED_PATIENT_ID, patientId);
  }

  void saveAuthSessionBackup({
    mode: "caregiver",
    caregiverToken: token,
    caregiverRefreshToken:
      refreshToken !== undefined ? refreshToken ?? null : getCaregiverRefreshToken(),
    patientToken: null,
    pairedPatientId: patientId || getPairedPatientId(),
  });
}

export function getPatientToken(): string | null {
  return readPersistentItem(PATIENT_TOKEN_KEY, COOKIE_PATIENT_TOKEN);
}

export function getPairedPatientId(): string | null {
  return readPersistentItem(PAIRED_PATIENT_ID_KEY, COOKIE_PAIRED_PATIENT_ID);
}

export function setPairedPatientId(patientId: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PAIRED_PATIENT_ID_KEY, patientId);
  } catch {
    // ignore
  }
  writeFirstPartyCookie(COOKIE_PAIRED_PATIENT_ID, patientId);
}

export function enterPatientSession(patientToken: string, patientId: string): void {
  if (typeof window === "undefined") return;
  // Security boundary: remove caregiver JWT and refresh token before entering Patient Mode
  try {
    localStorage.removeItem(CAREGIVER_TOKEN_KEY);
    localStorage.removeItem(CAREGIVER_REFRESH_TOKEN_KEY);
    localStorage.setItem(PATIENT_TOKEN_KEY, patientToken);
    localStorage.setItem(PAIRED_PATIENT_ID_KEY, patientId);
  } catch {
    // ignore
  }

  deleteFirstPartyCookie(COOKIE_CAREGIVER_TOKEN);
  deleteFirstPartyCookie(COOKIE_CAREGIVER_REFRESH);
  writeFirstPartyCookie(COOKIE_PATIENT_TOKEN, patientToken);
  writeFirstPartyCookie(COOKIE_PAIRED_PATIENT_ID, patientId);

  void saveAuthSessionBackup({
    mode: "patient",
    caregiverToken: null,
    caregiverRefreshToken: null,
    patientToken,
    pairedPatientId: patientId,
  });
}

export function clearAllSessions(): void {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(CAREGIVER_TOKEN_KEY);
      localStorage.removeItem(CAREGIVER_REFRESH_TOKEN_KEY);
      localStorage.removeItem(PATIENT_TOKEN_KEY);
      localStorage.removeItem(PAIRED_PATIENT_ID_KEY);
    } catch {
      // ignore
    }
    deleteFirstPartyCookie(COOKIE_CAREGIVER_TOKEN);
    deleteFirstPartyCookie(COOKIE_CAREGIVER_REFRESH);
    deleteFirstPartyCookie(COOKIE_PATIENT_TOKEN);
    deleteFirstPartyCookie(COOKIE_PAIRED_PATIENT_ID);
    void clearAuthSessionBackup();
    void fetch(`${API_BASE_URL}/auth/session/logout`, {
      method: "POST",
      credentials: "include",
    }).catch(() => undefined);
  }
}

function getJwtExpiryEpochSeconds(token: string): number | null {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof payload.exp === "number" && Number.isFinite(payload.exp) ? payload.exp : null;
  } catch {
    return null;
  }
}

async function tryRefreshCaregiverToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  const refreshToken = getCaregiverRefreshToken();
  if (!refreshToken) return null;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/caregiver/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!res.ok) {
        // Keep stored credentials until the user explicitly signs out
        return null;
      }
      const data = (await res.json()) as { access_token?: string; refresh_token?: string };
      if (!data.access_token) return null;
      setCaregiverSession(data.access_token, undefined, data.refresh_token ?? refreshToken);
      return data.access_token;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export async function ensureFreshCaregiverToken(): Promise<string | null> {
  const token = getCaregiverToken();
  if (!token) return null;
  const exp = getJwtExpiryEpochSeconds(token);
  if (exp !== null && Date.now() / 1000 >= exp - 120 && getCaregiverRefreshToken()) {
    const refreshed = await tryRefreshCaregiverToken();
    if (refreshed) return refreshed;
  }
  return token;
}

type RestoreSessionResponse = {
  authenticated: boolean;
  mode?: "patient" | "caregiver";
  patient_token?: string;
  access_token?: string;
  refresh_token?: string | null;
  patient_id?: string | null;
};

let crossDomainInFlight: Promise<boolean> | null = null;
let cookieSyncedThisLoad = false;

function applyRestoredSession(data: RestoreSessionResponse): boolean {
  if (!data.authenticated) return false;
  if (data.mode === "patient" && data.patient_token && data.patient_id) {
    enterPatientSession(data.patient_token, data.patient_id);
    window.dispatchEvent(new Event("memocare:session-restored"));
    return true;
  }
  if (data.mode === "caregiver" && data.access_token) {
    setCaregiverSession(data.access_token, data.patient_id, data.refresh_token);
    window.dispatchEvent(new Event("memocare:session-restored"));
    return true;
  }
  return false;
}

export async function syncLocalSessionToBackend(): Promise<void> {
  if (typeof window === "undefined" || cookieSyncedThisLoad) return;
  const patientTok = getPatientToken();
  const caregiverTok = !patientTok ? await ensureFreshCaregiverToken() : null;
  const activeTok = patientTok || caregiverTok;
  if (!activeTok) return;

  cookieSyncedThisLoad = true;
  try {
    const syncRes = await fetch(`${API_BASE_URL}/auth/session/sync`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${activeTok}`,
      },
      body: JSON.stringify({
        refresh_token: !patientTok ? getCaregiverRefreshToken() : null,
        patient_id: getPairedPatientId(),
      }),
    });
    if (syncRes.ok) {
      const data = (await syncRes.json()) as {
        synced?: boolean;
        mode?: string;
        access_token?: string | null;
      };
      if (data.mode === "caregiver" && data.access_token && !getPatientToken()) {
        setCaregiverSession(data.access_token, undefined, getCaregiverRefreshToken());
      }
    }
  } catch {
    cookieSyncedThisLoad = false;
  }
}

export async function ensureCrossDomainSession(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (crossDomainInFlight) return crossDomainInFlight;

  crossDomainInFlight = (async () => {
    try {
      const url = new URL(window.location.href);
      const handoff = url.searchParams.get("handoff");
      if (handoff) {
        url.searchParams.delete("handoff");
        window.history.replaceState({}, "", url.pathname + url.search + url.hash);
        const claimRes = await fetch(`${API_BASE_URL}/auth/session/claim`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token: handoff }),
        });
        if (claimRes.ok) {
          const data = (await claimRes.json()) as RestoreSessionResponse;
          if (applyRestoredSession(data)) return true;
        }
      }

      if (getPatientToken() || getCaregiverToken()) {
        void syncLocalSessionToBackend();
        return true;
      }

      // Restore from durable IndexedDB backup before calling network (works offline & across PWA restarts)
      const backup = await loadAuthSessionBackup();
      if (backup) {
        if (backup.mode === "patient" && backup.patientToken && backup.pairedPatientId) {
          enterPatientSession(backup.patientToken, backup.pairedPatientId);
          window.dispatchEvent(new Event("memocare:session-restored"));
          void syncLocalSessionToBackend();
          return true;
        }
        if (backup.mode === "caregiver" && backup.caregiverToken) {
          setCaregiverSession(
            backup.caregiverToken,
            backup.pairedPatientId,
            backup.caregiverRefreshToken
          );
          window.dispatchEvent(new Event("memocare:session-restored"));
          void syncLocalSessionToBackend();
          return true;
        }
      }

      const restoreRes = await fetch(`${API_BASE_URL}/auth/session/restore`, {
        method: "GET",
        credentials: "include",
      });
      if (!restoreRes.ok) return false;
      const data = (await restoreRes.json()) as RestoreSessionResponse;
      return applyRestoredSession(data);
    } catch {
      return Boolean(getPatientToken() || getCaregiverToken());
    } finally {
      crossDomainInFlight = null;
    }
  })();

  return crossDomainInFlight;
}

export async function createDomainHandoffUrl(targetOrigin: string): Promise<string> {
  const cleanOrigin = targetOrigin.trim().replace(/\/+$/, "");
  const patientTok = getPatientToken();
  const caregiverTok = getCaregiverToken();
  const activeTok = patientTok || caregiverTok;
  if (!activeTok) {
    throw new Error("No active session to transfer.");
  }

  const res = await fetch(`${API_BASE_URL}/auth/session/handoff`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${activeTok}`,
    },
    body: JSON.stringify({
      refresh_token: !patientTok ? getCaregiverRefreshToken() : null,
      patient_id: getPairedPatientId(),
    }),
  });
  if (!res.ok) {
    throw new Error("Could not generate cross-domain session link.");
  }
  const data = (await res.json()) as { handoff_token: string };
  return `${cleanOrigin}/?handoff=${encodeURIComponent(data.handoff_token)}`;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { authMode?: "caregiver" | "patient" | "none" } = {}
): Promise<T> {
  const { authMode = "none", headers, ...rest } = options;

  let effectivePath = path;
  const usingCaregiverForPatient =
    authMode === "patient" && !getPatientToken() && Boolean(getCaregiverToken());

  if (usingCaregiverForPatient) {
    const pairedId = getPairedPatientId();
    if (pairedId && !/[?&]patient_id=/.test(effectivePath)) {
      effectivePath += `${effectivePath.includes("?") ? "&" : "?"}patient_id=${encodeURIComponent(pairedId)}`;
    }
  }

  if (authMode === "caregiver" || usingCaregiverForPatient) {
    await ensureFreshCaregiverToken();
  }

  const buildHeaders = (overrideToken?: string) => {
    const mergedHeaders = new Headers(headers);
    if (!mergedHeaders.has("Content-Type") && !(rest.body instanceof FormData)) {
      mergedHeaders.set("Content-Type", "application/json");
    }
    if (overrideToken) {
      mergedHeaders.set("Authorization", `Bearer ${overrideToken}`);
    } else if (authMode === "caregiver") {
      const token = getCaregiverToken();
      if (token) mergedHeaders.set("Authorization", `Bearer ${token}`);
    } else if (authMode === "patient") {
      const token = getPatientToken() || getCaregiverToken();
      if (token) mergedHeaders.set("Authorization", `Bearer ${token}`);
    }
    return mergedHeaders;
  };

  let res = await fetch(`${API_BASE_URL}${effectivePath}`, {
    ...rest,
    credentials: "include",
    headers: buildHeaders(),
  });

  if (res.status === 401 && (authMode === "caregiver" || usingCaregiverForPatient)) {
    const refreshed = await tryRefreshCaregiverToken();
    if (refreshed) {
      res = await fetch(`${API_BASE_URL}${effectivePath}`, {
        ...rest,
        credentials: "include",
        headers: buildHeaders(refreshed),
      });
    }
  }

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    let code = `ERR_HTTP_${res.status}`;
    let requestId = res.headers.get("X-Request-ID") || undefined;
    let respPath: string | undefined = effectivePath;
    let timestamp: string | undefined;
    let details: unknown;

    try {
      const errBody = (await res.json()) as ApiErrorShape;
      message = errBody.error?.message || errBody.detail || message;
      code = errBody.error?.code || code;
      requestId = errBody.error?.request_id || requestId;
      respPath = errBody.error?.path || respPath;
      timestamp = errBody.error?.timestamp;
      details = errBody.error?.details;
    } catch {
      // ignore non-JSON body
    }
    throw new ApiError({
      message,
      status: res.status,
      code,
      requestId,
      path: respPath,
      timestamp,
      details,
    });
  }

  return (await res.json()) as T;
}
