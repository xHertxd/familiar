# FAMILIAR (Memocare) — System Architecture

**Status:** Pre-build Blueprint  
**Target Platform:** Responsive Web App (PWA — mobile & desktop browsers)  
**Source Spec:** `PRD.md` (v0.1)

---

## 1. Architectural Principles

1. **Single Authoritative Backend:** Next.js never connects directly to privileged DB tables or admin keys. Every read/write, RBAC check, face match, and audit log goes through FastAPI.
2. **Hard Mode Separation:** Switching to Patient Mode replaces the active caregiver JWT with a `patient`-scoped session token. Even direct API requests from browser DevTools cannot call `/caregiver/*` endpoints in Patient Mode.
3. **Never Guess Identity:** Face recognition returns strictly `MATCH`, `UNKNOWN`, `UNCERTAIN`, `NO_FACE`, or `POOR_QUALITY`. Only `MATCH` displays identity + caregiver-approved context.
4. **Offline Safe Degradation:** When offline, the PWA serves cached approved profiles, cached voice recordings, browser TTS, and an offline-queued reminder acknowledgement flow while cleanly disabling cloud-dependent actions (face scan, cloud STT, caregiver edits).
5. **Privacy by Default:** Raw camera recognition frames and voice command audio clips are processed in memory and discarded immediately—never saved to disk or logged.

---

## 2. System Component Diagram

```text
+-----------------------------------------------------------------------+
|                    Next.js Responsive Web App (PWA)                   |
|                                                                       |
|  [Patient Mode: /patient/*]           [Caregiver Portal: /caregiver/*]|
|   - Home (4 large action cards)        - One-time Sign-In + Setup     |
|   - Who is this? (1-frame capture)     - PIN / WebAuthn Quick Unlock  |
|   - Familiar Voices (audio player)     - People + Face Enrolment      |
|   - Reminders + "Got it" ack           - Recordings Upload / Record   |
|   - Voice Push-to-Talk + Tap fallback  - Reminders CRUD & History     |
|   - "I need help" (with confirm)       - Audit Log & Telemetry View   |
|                                                                       |
|  [Browser Offline Layer: Service Worker + IndexedDB Outbox]           |
+-------------------+---------------------------------+-----------------+
                    | Patient Session Token           | Caregiver JWT
                    v                                 v
+-----------------------------------------------------------------------+
|                        FastAPI Backend (Python)                       |
|                                                                       |
|  [Auth & RBAC Middleware]                                             |
|   - Verifies Caregiver JWT OR Patient Session Token                   |
|   - Enforces patient_id ownership & caregiver_memberships             |
|   - Rate-limits PIN unlock & recognition endpoints                    |
|                                                                       |
|  +-- Services ------------------------------------------------------+ |
|  | people_service      : CRUD profiles, exclude private_notes       | |
|  | face_service        : InsightFace (ONNX) quality + 3-state match | |
|  | recording_service   : Upload, signed URLs / auth stream          | |
|  | reminder_service    : Recurrence calc, due slots, idempotent ack | |
|  | voice_service       : Groq Whisper STT -> Grounded LLM + rule fallback | |
|  | audit_service       : Append-only audit_events + telemetry       | |
|  +------------------------------------------------------------------+ |
+-------------------+---------------------------------+-----------------+
                    |                                 |
                    v                                 v
+-----------------------------------+  +--------------------------------+
|     PostgreSQL (Supabase)         |  |   Private Object Storage       |
|  - 14 normalized tables           |  |  - Approved voice recordings   |
|  - float8[] embeddings (512-d)    |  |  - Optional profile avatars    |
|  - DB constraints & idempotency   |  |  (Private bucket, signed URLs) |
+-----------------------------------+  +--------------------------------+
```

---

## 3. Authentication & Caregiver Quick-Unlock Flow

### First-Time Setup (Per Device)
1. Caregiver registers/signs in with email + password (`POST /auth/caregiver/signup` or `/login`).
2. Caregiver creates or selects a `patient` profile.
3. Caregiver sets a **4–6 digit Caregiver PIN** (stored hashed with Argon2/bcrypt on `caregiver_memberships`) and optionally registers **Device Biometrics** via **WebAuthn** (Windows Hello / Touch ID / Face ID / Android fingerprint — public key stored in `webauthn_credentials`).

### Mode Switching During Use
- **Caregiver → Patient Mode (`POST /caregiver/patients/{id}/patient-session`):**
  - FastAPI creates a hashed session record in `patient_sessions` and returns a `patient`-role token (`role = "patient"`, `patient_id`).
  - Frontend **removes the caregiver JWT** from memory/storage and stores only the patient token.
- **Patient → Caregiver Unlock (`POST /auth/caregiver/unlock` or WebAuthn verify):**
  - Tapping "Caregiver" opens a modal offering **Biometric Unlock** (1 tap via `navigator.credentials.get`) or **PIN / Password**.
  - FastAPI verifies the WebAuthn signature or PIN hash (enforcing lockout after 5 failed attempts) and issues a fresh short-lived **Caregiver JWT** (e.g., 30 min expiry).

---

## 4. Hybrid Online / Offline Matrix (PWA)

| Feature | Online | Offline (No Internet) |
|---|---|---|
| View approved people & context | Live API + syncs to IndexedDB | Served from IndexedDB cache |
| Play Familiar Voices | Private signed URL + pre-cached | Played from Service Worker / Cache API |
| View today's reminders | Live API + syncs schedule | Computed locally from cached rules |
| Acknowledge / dismiss reminder | `POST /patient/reminders/{id}/events` | Saved in IndexedDB outbox → auto-synced on reconnect |
| Text-to-Speech (Read aloud) | Browser `window.speechSynthesis` | Browser `window.speechSynthesis` |
| **"Who is this?" (Face Scan)** | FastAPI InsightFace match | Disabled with calm message + link to saved people |
| **Voice Assistant (Hindi/Eng)** | Groq Whisper STT + intent router | Disabled; large tap buttons & quick chips stay active |
| **Caregiver Edits / Uploads** | Live API + Audit Log | Disabled with "Reconnect to save changes" notice |

---

## 5. Face Recognition Pipeline (`face_service`)

- **Model:** `insightface` (`buffalo_sc` or `buffalo_l` via `onnxruntime`, CPU-friendly).
- **Storage format:** `float8[]` normalized 512-d vectors in Postgres (`face_enrolments`). Computing cosine similarity in NumPy across 5–50 enrolled faces per patient takes `< 1 ms` and avoids requiring `pgvector` extensions.

### Enrolment Quality Gate
- Must detect **exactly 1 face**.
- Face bounding box must meet minimum size (`>= 80x80 px` or `>= 12%` of frame width) and detector confidence (`>= 0.65`).
- Check frame brightness & Laplacian blur variance; reject unusable images with clear actionable errors.

### 3-State Matching Logic
Given active embeddings for `patient_id` matching current `model_version`:
1. Take the **maximum cosine similarity per `person_profile_id`**.
2. Sort candidates descending: `top1`, `top2`.
3. Decision tree:
   - `0` faces detected → `NO_FACE`
   - `> 1` faces detected → `UNCERTAIN` (*"Please point the camera at one person at a time."*)
   - Low brightness / severe blur / tiny face → `POOR_QUALITY`
   - `top1.score < T_MATCH` (initial `0.45`, tuned via eval set) → `UNKNOWN`
   - `(top1.score - top2.score) < T_MARGIN` (initial `0.08`) → `UNCERTAIN`
   - Otherwise → `MATCH` (return verified `person_profile` fields + linked recordings; **never** `private_notes`).
4. Log metadata (scores, quality metrics, latency, state — **zero images**) to `recognition_attempts`.

---

## 6. Speech & Language AI Pipeline (`voice_service`)

- **Speech AI (STT):** Push-to-talk audio clip (max 10s WebM/WAV) → Groq `whisper-large-v3-turbo` (supports English, Hindi, and Hinglish), with typed/tap fallback.
- **Language AI (Grounded LLM + Rule Fallback):**
  - A fast constrained LLM (Groq `llama-3.1-8b-instant` / `llama-3.3-70b-versatile`) performs two strictly bounded tasks:
    1. **Intent & entity extraction** into the 6 PRD intents (`IDENTIFY_PERSON`, `PLAY_RECORDING`, `GET_NEXT_REMINDER`, `GET_TODAY_ROUTINE`, `REQUEST_HELP`, `UNKNOWN_INTENT`).
    2. **Fact-grounded response phrasing** using *only* records returned by FastAPI (never inventing memories, relationships, or medical instructions).
  - **Deterministic fallback:** If offline, unconfigured, or LLM fails, FastAPI falls back automatically to keyword/fuzzy matching (`phonetic_aliases`) and plain safe templates.
- **Voice Output (TTS):** Browser native `window.speechSynthesis` with an always-visible **Stop Speaking** button.
- **Safety & Telemetry:** `REQUEST_HELP` always requires explicit confirmation (`requires_confirmation: true`). Transcript + mapped intent are logged to `voice_interactions` (**no raw audio**).
