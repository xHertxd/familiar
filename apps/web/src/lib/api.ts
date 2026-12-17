export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
    ? "http://localhost:8000/api/v1"
    : "https://familiar-tdsr.onrender.com/api/v1");

const CAREGIVER_TOKEN_KEY = "familiar_caregiver_token";
const PATIENT_TOKEN_KEY = "familiar_patient_token";
const PAIRED_PATIENT_ID_KEY = "familiar_paired_patient_id";

export type ApiErrorShape = {
  error?: { code?: string; message?: string };
  detail?: string;
};

export function getCaregiverToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(CAREGIVER_TOKEN_KEY);
}

export function setCaregiverSession(token: string, patientId?: string | null): void {
  localStorage.setItem(CAREGIVER_TOKEN_KEY, token);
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

export function enterPatientSession(patientToken: string, patientId: string): void {
  // Security boundary: remove caregiver JWT before entering Patient Mode
  localStorage.removeItem(CAREGIVER_TOKEN_KEY);
  localStorage.setItem(PATIENT_TOKEN_KEY, patientToken);
  localStorage.setItem(PAIRED_PATIENT_ID_KEY, patientId);
}

export function clearAllSessions(): void {
  localStorage.removeItem(CAREGIVER_TOKEN_KEY);
  localStorage.removeItem(PATIENT_TOKEN_KEY);
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { authMode?: "caregiver" | "patient" | "none" } = {}
): Promise<T> {
  const { authMode = "none", headers, ...rest } = options;
  const mergedHeaders = new Headers(headers);

  if (!mergedHeaders.has("Content-Type") && !(rest.body instanceof FormData)) {
    mergedHeaders.set("Content-Type", "application/json");
  }

  if (authMode === "caregiver") {
    const token = getCaregiverToken();
    if (token) mergedHeaders.set("Authorization", `Bearer ${token}`);
  } else if (authMode === "patient") {
    const token = getPatientToken() || getCaregiverToken();
    if (token) mergedHeaders.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: mergedHeaders,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = (await res.json()) as ApiErrorShape;
      message = errBody.error?.message || errBody.detail || message;
    } catch {
      // ignore non-JSON body
    }
    throw new Error(message);
  }

  return (await res.json()) as T;
}
