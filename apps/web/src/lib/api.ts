import { ApiError, type ApiErrorPayload } from "@/lib/errors";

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

export type ApiErrorShape = ApiErrorPayload;
export { ApiError };

let refreshInFlight: Promise<string | null> | null = null;

export function getCaregiverToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(CAREGIVER_TOKEN_KEY);
}

export function getCaregiverRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(CAREGIVER_REFRESH_TOKEN_KEY);
}

export function setCaregiverSession(
  token: string,
  patientId?: string | null,
  refreshToken?: string | null
): void {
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
}

export function getPatientToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(PATIENT_TOKEN_KEY);
}

export function getPairedPatientId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(PAIRED_PATIENT_ID_KEY);
}

export function setPairedPatientId(patientId: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(PAIRED_PATIENT_ID_KEY, patientId);
}

export function enterPatientSession(patientToken: string, patientId: string): void {
  // Security boundary: remove caregiver JWT and refresh token before entering Patient Mode
  localStorage.removeItem(CAREGIVER_TOKEN_KEY);
  localStorage.removeItem(CAREGIVER_REFRESH_TOKEN_KEY);
  localStorage.setItem(PATIENT_TOKEN_KEY, patientToken);
  localStorage.setItem(PAIRED_PATIENT_ID_KEY, patientId);
}

export function clearAllSessions(): void {
  localStorage.removeItem(CAREGIVER_TOKEN_KEY);
  localStorage.removeItem(CAREGIVER_REFRESH_TOKEN_KEY);
  localStorage.removeItem(PATIENT_TOKEN_KEY);
  localStorage.removeItem(PAIRED_PATIENT_ID_KEY);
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
    headers: buildHeaders(),
  });

  if (res.status === 401 && (authMode === "caregiver" || usingCaregiverForPatient)) {
    const refreshed = await tryRefreshCaregiverToken();
    if (refreshed) {
      res = await fetch(`${API_BASE_URL}${effectivePath}`, {
        ...rest,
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
