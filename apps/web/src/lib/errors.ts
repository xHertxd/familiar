export type ApiErrorPayload = {
  error?: {
    code?: string;
    status?: number;
    message?: string;
    path?: string;
    request_id?: string;
    timestamp?: string;
    details?: unknown;
  };
  detail?: string;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId?: string;
  readonly path?: string;
  readonly timestamp?: string;
  readonly details?: unknown;

  constructor(opts: {
    message: string;
    status?: number;
    code?: string;
    requestId?: string;
    path?: string;
    timestamp?: string;
    details?: unknown;
  }) {
    super(opts.message);
    this.name = "ApiError";
    this.status = opts.status ?? 500;
    this.code = opts.code ?? `ERR_HTTP_${this.status}`;
    this.requestId = opts.requestId;
    this.path = opts.path;
    this.timestamp = opts.timestamp;
    this.details = opts.details;
  }
}

export type ErrorMetadata = {
  title: string;
  patientMessage: string;
  caregiverHint: string;
};

export const ERROR_CATALOG: Record<string, ErrorMetadata> = {
  ERR_ROUTE_NOT_FOUND_404: {
    title: "Looks like you wandered off the path",
    patientMessage: "This page isn't here, but your home screen is just one gentle tap away.",
    caregiverHint: "Verify the route URL or return to Patient Sanctuary / Caregiver Portal.",
  },
  ERR_NOT_FOUND_404: {
    title: "We couldn't find that item",
    patientMessage: "That card or record is no longer saved here.",
    caregiverHint: "The requested patient, person, or media item may have been deleted.",
  },
  ERR_AUTH_401: {
    title: "Please sign in again",
    patientMessage: "Let's ask your caregiver to reconnect this device.",
    caregiverHint: "Session token is missing or expired. Re-authenticate via /login.",
  },
  ERR_INVALID_CREDENTIALS_401: {
    title: "Those details didn't match",
    patientMessage: "Please double-check and try once more.",
    caregiverHint: "Email, password, or Caregiver PIN did not pass verification.",
  },
  ERR_PIN_LOCKED_423: {
    title: "Caregiver lock is resting briefly",
    patientMessage: "Too many PIN tries. Everything stays safe while we pause for a moment.",
    caregiverHint: "PIN unlock is temporarily locked after repeated failures. Wait or use Passkey.",
  },
  ERR_FORBIDDEN_403: {
    title: "This area is for caregivers",
    patientMessage: "You are safely in Patient Mode. Tap Home to return to your daily cards.",
    caregiverHint: "Caregiver role or ownership permission is required for this resource.",
  },
  ERR_PATIENT_MODE_403: {
    title: "Patient Mode protection is active",
    patientMessage: "Caregiver settings are locked so nothing gets changed by accident.",
    caregiverHint: "Unlock Caregiver Mode with PIN or Passkey before calling caregiver endpoints.",
  },
  ERR_VALIDATION_422: {
    title: "Some information needs a quick look",
    patientMessage: "Something typed wasn't quite right. Let's check it together.",
    caregiverHint: "Check required form fields, coordinates, or file formats.",
  },
  ERR_BIOMETRIC_QUALITY_422: {
    title: "Let's try a clearer photo",
    patientMessage: "Move into brighter light and look gently toward the camera.",
    caregiverHint: "Face image was blurry, too dark, or had multiple/no detectable faces.",
  },
  ERR_RATE_LIMITED_429: {
    title: "Taking a calm breather",
    patientMessage: "Too many quick taps at once — let's wait a few seconds and try again.",
    caregiverHint: "API rate limiter triggered; retry after a short pause.",
  },
  ERR_STORAGE_503: {
    title: "Photo and voice vault is momentarily busy",
    patientMessage: "Your memories are safe; we'll reconnect in just a moment.",
    caregiverHint: "Check Supabase Storage / local storage configuration and connectivity.",
  },
  ERR_AI_SERVICE_503: {
    title: "Voice & memory helper is warming up",
    patientMessage: "Please wait a moment and try speaking or scanning again.",
    caregiverHint: "Check Groq API key / InsightFace runtime status on the FastAPI backend.",
  },
  ERR_DATABASE_503: {
    title: "Reconnecting to your care notebook",
    patientMessage: "Saved cards are still available offline while we reconnect.",
    caregiverHint: "Verify PostgreSQL connection pool and DATABASE_URL on the API service.",
  },
  ERR_OFFLINE_000: {
    title: "You're currently offline",
    patientMessage: "No internet right now — your saved home cards and contacts still work.",
    caregiverHint: "Network connection unavailable or API server unreachable.",
  },
  ERR_INTERNAL_500: {
    title: "Something unexpected slipped",
    patientMessage: "Don't worry — nothing is lost. Let's take you safely back home.",
    caregiverHint: "Unhandled server/client exception. Quote the Reference ID in server logs.",
  },
};

export type FormattedError = {
  status: number;
  code: string;
  title: string;
  message: string;
  patientMessage: string;
  caregiverHint: string;
  requestId?: string;
  path?: string;
  details?: unknown;
};

export function formatFriendlyError(
  err: unknown,
  fallbackCode: string = "ERR_INTERNAL_500"
): FormattedError {
  if (err instanceof ApiError) {
    const meta =
      ERROR_CATALOG[err.code] ??
      ERROR_CATALOG[`ERR_HTTP_${err.status}`] ??
      ERROR_CATALOG[fallbackCode] ??
      ERROR_CATALOG.ERR_INTERNAL_500;
    return {
      status: err.status,
      code: err.code,
      title: meta.title,
      message: err.message,
      patientMessage: meta.patientMessage,
      caregiverHint: meta.caregiverHint,
      requestId: err.requestId,
      path: err.path,
      details: err.details,
    };
  }

  const digest =
    typeof err === "object" && err !== null && "digest" in err
      ? String((err as { digest?: unknown }).digest ?? "")
      : undefined;

  const rawMessage =
    err instanceof Error
      ? err.message
      : typeof err === "string"
      ? err
      : "An unexpected error occurred.";

  const isOffline =
    typeof navigator !== "undefined" && !navigator.onLine
      ? true
      : /failed to fetch|networkerror|load failed/i.test(rawMessage);

  const resolvedCode = isOffline ? "ERR_OFFLINE_000" : fallbackCode;
  const meta = ERROR_CATALOG[resolvedCode] ?? ERROR_CATALOG.ERR_INTERNAL_500;

  return {
    status: isOffline ? 0 : fallbackCode === "ERR_ROUTE_NOT_FOUND_404" ? 404 : 500,
    code: resolvedCode,
    title: meta.title,
    message: rawMessage,
    patientMessage: meta.patientMessage,
    caregiverHint: meta.caregiverHint,
    requestId: digest || undefined,
  };
}
