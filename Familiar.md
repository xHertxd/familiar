# FAMILIAR (Memocare) — Project Overview & Built Features

## Project Description
**FAMILIAR (Memocare)** is a voice-first, responsive web application built to help people living with **Alzheimer's disease** recognize trusted people, hear familiar family voice messages, and follow gentle daily routine reminders—while keeping caregivers in full control.

FAMILIAR is **not** a medical diagnostic tool, does **not** claim to restore memory, does **not** verify whether medication was actually swallowed, and is **not** an emergency 911/112 replacement.

---

## Account & Device Access Model
- **Caregiver Accounts (Sign In & Create Account):** Caregivers register or sign in with their own email and password at `/login` (`Caregiver` tab), manage one or more patient profiles inside `/caregiver`, and configure trusted people, face photos, voice recordings, reminders, trusted contacts, and a 4–6 digit Quick-Unlock PIN per patient.
- **Patient Device Login (Login Only — No Patient Sign-Up):** Patient accounts are never self-created. On the patient's device, the caregiver opens `/login` → **Patient Device** tab, signs in with caregiver credentials, and selects the patient profile for that device. The frontend immediately erases the caregiver JWT from browser storage and activates a restricted `patient` session token (`pat_...`) for `/patient`.
- **In-App Guide:** A dedicated **How to Use** guide is built into `/how-to-use` (linked from Home, Login, Caregiver Portal, and Patient Mode).

---

## What Is Built

### 1. Backend API (`apps/api` — FastAPI + Python + Supabase Postgres & Storage)
- **Authentication & Hard Mode Isolation (`app/routers/auth.py`, `app/security.py`):**
  - `POST /api/v1/auth/caregiver/signup` & `POST /api/v1/auth/caregiver/login` via Supabase Auth.
  - `POST /api/v1/auth/caregiver/pin` & `POST /api/v1/auth/caregiver/unlock` using Argon2id PIN hashing with 5-attempt lockout and short-lived Caregiver Unlock JWT.
  - `POST /api/v1/caregiver/patients/{patient_id}/patient-session` & `DELETE /api/v1/caregiver/patient-sessions/{session_id}` for scoped opaque `pat_...` patient tokens.
  - `require_caregiver` guard returns `403 Forbidden` to patient tokens on all `/caregiver/*` endpoints.
- **Caregiver Core CRUD (`app/routers/caregiver.py`, `app/audit.py`):**
  - **Multi-Patient Management:** `GET /caregiver/patients`, `POST /caregiver/patients`, `PATCH /caregiver/patients/{patient_id}`.
  - **Trusted People (`person_profiles`):** `GET`, `POST`, `PATCH`, `DELETE` (soft-deactivate + revoke active face enrolments), supporting `introduction`, `conversation_prompt`, `phonetic_aliases` (Hindi/English), and caregiver-only `private_notes`.
  - **Face Enrolment (`face_enrolments`):** `POST /caregiver/people/{person_id}/enrolment` (1–3 photos, quality gate, normalized 512-d InsightFace embedding extraction, optional avatar crop, raw photos discarded) and `DELETE /caregiver/enrolments/{enrolment_id}`.
  - **Familiar Voices (`recordings`):** `GET`, `POST` (multipart upload up to 15 MB to private Supabase Storage `familiar-media` + short-lived signed playback URLs), and `DELETE`.
  - **Reminders (`reminders`):** `GET`, `POST`, `PATCH`, `DELETE` (archive) supporting `once`, `daily`, `weekdays`, `weekends`, and `weekly` (`days_of_week`) schedules + recent `reminder_events`.
  - **Trusted Contacts (`trusted_contacts`):** `GET`, `POST`, `PATCH` with primary contact selection.
  - **Audit & Telemetry:** Automatic `audit_events` logging on every caregiver mutation (`GET /caregiver/patients/{id}/audit`) and recognition stats (`GET /caregiver/patients/{id}/telemetry/recognition`).
- **3-State Face Recognition Pipeline (`app/services/face.py`, `POST /api/v1/patient/recognition`):**
  - InsightFace (`buffalo_sc` via ONNX Runtime) + OpenCV quality checks (face count, bounding box size, detector score, brightness, blur).
  - Strict 3+2 return states: `MATCH`, `UNKNOWN`, `UNCERTAIN` (narrow margin or multiple faces), `NO_FACE`, `POOR_QUALITY`.
  - Never guesses identity, discards raw camera frames immediately after inference, and logs metadata only to `recognition_attempts`.
- **Patient Mode Endpoints (`app/routers/patient.py`, `app/services/reminders.py`, `app/services/voice.py`):**
  - `GET /api/v1/patient/profile` — Patient profile + active primary trusted contact.
  - `GET /api/v1/patient/people` — Active approved people + linked recordings (`private_notes` strictly stripped).
  - `GET /api/v1/patient/recordings` — Active approved recordings with signed URLs and explicit `"Recorded voice message"` label.
  - `GET /api/v1/patient/reminders` & `POST /api/v1/patient/reminders/{reminder_id}/events` — Today's timezone-aware occurrences + next due reminder + `client_event_id` UUID idempotency (`acknowledged` / `dismissed`).
  - `POST /api/v1/patient/help-request` — Logs `initiated`, `confirmed`, and `cancelled` with `client_event_id` idempotency; reveals contact details on `confirmed`.
  - `POST /api/v1/patient/voice` — Groq Whisper STT (`whisper-large-v3-turbo`) + constrained Groq LLM (`openai/gpt-oss-20b`) 6-intent router (`IDENTIFY_PERSON`, `PLAY_RECORDING`, `GET_NEXT_REMINDER`, `GET_TODAY_ROUTINE`, `REQUEST_HELP`, `UNKNOWN_INTENT`) with deterministic keyword/`phonetic_aliases` fallback and metadata-only logging to `voice_interactions` (raw audio discarded immediately).

### 2. Frontend Web App (`apps/web` — Next.js + TypeScript + Tailwind CSS)
- **Home (`/`):** Live backend DB + storage status indicator, Patient Mode & Caregiver Portal entry cards, Quick Start summary, and link to How to Use.
- **Role-Aware Login (`/login`):**
  - **Caregiver Tab:** Supports both **Sign In** and **Create Caregiver Account**.
  - **Patient Device Tab:** **Login Only** (no self-signup) — caregiver signs in and chooses which patient profile the device will run in locked-down Patient Mode.
- **How to Use (`/how-to-use`):** Step-by-step guide covering Caregiver setup, Patient device pairing, daily Patient features, and safety/privacy commitments.
- **Caregiver Portal (`/caregiver`):**
  - Multi-patient dropdown, **+ Add Patient** form, Quick-Unlock PIN setup, and **Switch to Patient Mode →**.
  - **Trusted People tab:** Add/Edit/Deactivate people, private notes, phonetic aliases, **Preview Patient View**, and 1–3 photo Face Enrolment uploader.
  - **Familiar Voices tab:** In-browser microphone recorder (`MediaRecorder`) + audio file uploader, person linker, audio player, and delete.
  - **Reminders tab:** Schedule creator (`once`/`daily`/`weekdays`/`weekends`/`weekly`), pause/resume/delete, and recent patient acknowledgement log.
  - **Trusted Contacts tab:** Add/manage contacts and primary contact toggle.
  - **Audit Log tab:** Chronological caregiver audit trail and privacy-safe recognition telemetry.
- **Patient Mode (`/patient`):**
  - Calm, high-contrast touch UI with **Caregiver Unlock** PIN modal and **How to Use** link.
  - **Who is this? & Trusted People:** Single-frame webcam capture (or photo picker) calling `/patient/recognition`, plus approved people cards with **Read Aloud** (`window.speechSynthesis`) and always-visible **Stop Speaking** button.
  - **Familiar Voices:** Explicitly badged *"Recorded voice message"* cards with Play, Stop, and Volume controls.
  - **My Reminders:** Next Due Reminder banner + Today's Routine list with **Got it** (`acknowledged`) and **Dismiss** (`dismissed`) buttons.
  - **Voice & Text Assistant:** Push-to-talk mic button, typed query box, and quick-tap chips.
  - **I Need Help:** Explicit confirmation modal before showing the `tel:` call action.
  - **Offline Resilience (`src/lib/offline.ts`):** IndexedDB snapshot caching for people, voices, and reminders plus an offline reminder-acknowledgement outbox that syncs automatically on reconnect.

---

## Remaining / Optional Enhancements
- WebAuthn OS Biometric passkey unlock (Touch ID / Face ID / Windows Hello).
- Service Worker asset precaching for offline audio blob playback when completely disconnected.
- Threshold tuning (`FACE_MATCH_THRESHOLD`, `FACE_MARGIN_THRESHOLD`) across real demo lighting conditions.
