# FAMILIAR (Memocare) — Project Overview & Built Features

## Project Description
**FAMILIAR (Memocare)** is a voice-first, responsive web application (PWA) built to help people living with **Alzheimer's disease** recognize trusted people, hear familiar family voice messages, and follow gentle daily routine reminders—while keeping caregivers in full control.

FAMILIAR is **not** a medical diagnostic tool, does **not** claim to restore memory, does **not** verify whether medication was actually swallowed, and is **not** an emergency 911/112 replacement.

---

## Account & Device Access Model
- **Caregiver Accounts (Sign In & Create Account):** Caregivers register or sign in with their own email and password at `/login` (`Caregiver` tab), add/edit one or more patient profiles inside `/caregiver`, and configure trusted people, face enrolments, voice recordings, reminders, trusted contacts, a 4–6 digit Quick-Unlock PIN, and OS Biometric Passkeys (WebAuthn).
- **Patient Device Login (Login Only — No Patient Sign-Up):** Patient accounts are never self-created. On the patient's device, the caregiver opens `/login` → **Patient Device** tab, signs in with caregiver credentials, and selects the patient profile for that device. The frontend immediately erases the caregiver JWT from browser storage and activates a restricted `patient` session token (`pat_...`) for `/patient`.
- **In-App Guide:** A dedicated **How to Use** guide is built into `/how-to-use` (linked from Home, Login, Caregiver Portal, and Patient Mode).

---

## What Is Built (All 9 Features from `TEAMMATE_GUIDE.md`)

### 1. Hard Caregiver vs. Patient Mode Separation + Quick Unlock
- `POST /api/v1/auth/caregiver/signup` & `POST /api/v1/auth/caregiver/login` via Supabase Auth.
- `POST /api/v1/auth/caregiver/pin` & `POST /api/v1/auth/caregiver/unlock` using Argon2id PIN hashing with 5-attempt lockout.
- **OS Biometrics / WebAuthn Passkeys (`app/services/passkey.py`, `src/lib/webauthn.ts`):** `POST /api/v1/auth/webauthn/register/options`, `register/verify`, `unlock/options`, `unlock/verify` stored in `webauthn_credentials` (public key + sign count only, zero raw biometric data).
- `POST /api/v1/caregiver/patients/{patient_id}/patient-session` & `DELETE /api/v1/caregiver/patient-sessions/{session_id}` for scoped `pat_...` tokens; patient tokens receive `403 Forbidden` on all `/caregiver/*` routes.

### 2. Trusted People & Contextual Familiarity
- Multi-patient management (`GET/POST /caregiver/patients`, `PATCH /caregiver/patients/{patient_id}`).
- `person_profiles` CRUD (`GET/POST/PATCH/DELETE` soft-deactivate + revoke face enrolments), supporting `introduction`, `conversation_prompt`, `phonetic_aliases` (English/Hindi), and caregiver-only `private_notes`.
- Caregiver **Preview Patient View**, file-upload and **Snap Webcam** face enrolment (1–3 photos), and `/caregiver/people` route support.
- `private_notes` strictly stripped from all `/patient/*` endpoints.

### 3. "Who Is This?" (3-State Face Recognition)
- **Dedicated Vision AI (`app/services/face.py`):** InsightFace (`buffalo_sc` via ONNX Runtime) + OpenCV quality checks (face count, bounding box size, detector score, brightness, blur).
- **Single-Frame Capture (`WhoIsThisScanner.tsx`):** Captures one frame only on deliberate patient tap (or photo select) and discards raw frames immediately after inference.
- **Strict 3+2 Result States:** `MATCH` (passes `T_MATCH` and `T_MARGIN`), `UNKNOWN`, `UNCERTAIN` (narrow margin or multiple faces), `NO_FACE`, `POOR_QUALITY`. Never guesses identity.

- **Familiar Voices & Remote Drop-Ins:**
  - Caregiver browser microphone recorder (`MediaRecorder`) and audio file upload to private Supabase Storage (`familiar-media`) with short-lived signed URLs + delete.
  - **Immediate Screen Drop-Ins (`POST /caregiver/recordings/{id}/dropin` / `is_dropin=true`):** Caregivers anywhere can push a voice message immediately to the patient's screen—Patient Mode polls every 5s and displays a full-screen overlay (`"Voice message from <name>"` + giant **Play** button + small **ignore** link), explicitly badged as *"Recorded voice message"*.
  - Patient player (`/patient`, `/patient/voices`) explicitly labels every clip as **"Recorded voice message"**, never auto-plays, and provides **Play**, **Pause**, **Resume**, **Stop**, and **Volume** controls.

### 5. Daily Reminders & Routine Tracking
- Caregiver create, edit, pause/resume, and archive reminders (`once`, `daily`, `weekdays`, `weekends`, `weekly` with `days_of_week`) + recent patient event history.
- **Permanent Urgency-Colored Reminders Sidebar (`RemindersSidebar.tsx`):** Always visible in Patient Mode without clicking a separate tab—due/medicine reminders **flash red** until acknowledged (**"Got it"**), upcoming soon show **amber**, later today show **sky blue**, and acknowledged/dismissed reminders turn **calm green** (using UUID `client_event_id` idempotency; `acknowledged` never means medication intake).

### 6. Constrained Bilingual Voice Assistant (English + Hindi)
- Push-to-talk audio clip (Groq `whisper-large-v3-turbo`), typed command box, and quick-tap chips (`POST /api/v1/patient/voice`).
- Constrained Groq LLM (`openai/gpt-oss-20b`) 6-intent classifier (`IDENTIFY_PERSON`, `PLAY_RECORDING`, `GET_NEXT_REMINDER`, `GET_TODAY_ROUTINE`, `REQUEST_HELP`, `UNKNOWN_INTENT`) grounded strictly in DB facts with deterministic/`phonetic_aliases` fallback.
- Browser `window.speechSynthesis` TTS with always-visible **Stop Speaking** button.

### 7. "I Need Help" Contact Flow
- Caregiver `trusted_contacts` CRUD (create, edit, set primary, deactivate/reactivate).
- Patient **I Need Help** button and `REQUEST_HELP` voice intent always show an explicit confirmation modal before revealing the `tel:` call button, logging `initiated`, `confirmed`, and `cancelled` in `help_requests`.

### 8. Hybrid Online / Offline PWA Mode
- **PWA Manifest & Service Worker:** `src/app/manifest.ts` (`/manifest.webmanifest`), `public/sw.js`, `public/icon-192.svg`, `public/icon-512.svg`, registered via `PwaRegistrar`.
- **IndexedDB Cache & Outbox (`src/lib/offline.ts`):** Caches patient profile, approved people, today's reminders, and **Familiar Voices audio blobs** for offline playback, plus queues offline reminder acknowledgements/dismissals (`client_event_id`) and syncs automatically on reconnect.
- Offline status banner in Patient Mode and Caregiver offline write guard.

### 9. Audit Log & Privacy-Safe Telemetry
- Automatic `audit_events` logging on every caregiver mutation (`GET /caregiver/patients/{id}/audit`).
- `recognition_attempts` & `voice_interactions` log metadata only (zero raw images or voice clips), surfaced in Caregiver Audit Log & Recognition Telemetry.

---

## Verification Status
- **Backend tests (`apps/api`):** `pytest -v` → **12 passed** (`tests/test_foundation.py` + `tests/test_caregiver_and_patient.py`).
- **Frontend build (`apps/web`):** `npm run build` → compiled with zero TypeScript/Turbopack errors (10 app routes).
- **Workspace Rules:** `.agents/rules/collab_rules.md` active alongside `AGENTS.md` and `COLLAB_RULES.md`.
