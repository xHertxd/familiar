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

## What Is Built (All 9 Features + Post-Launch Enhancements)

### 1. Hard Caregiver vs. Patient Mode Separation + Auto-Refresh + Co-Caregivers
- `POST /api/v1/auth/caregiver/signup` (with consent acknowledgement), `login`, `recover` (password reset email), & `POST /api/v1/auth/caregiver/refresh` (with transparent 401 auto-refresh retry in `apps/web/src/lib/api.ts`).
- `POST /api/v1/auth/caregiver/pin` & `POST /api/v1/auth/caregiver/unlock` using Argon2id PIN hashing with 5-attempt lockout.
- Sliding-window rate limiting (`app/ratelimit.py`) protecting auth signup/login/recover/unlock, `/patient/voice`, and `/patient/recognition`.
- **OS Biometrics / WebAuthn Passkeys (`app/services/passkey.py`, `src/lib/webauthn.ts`)** stored in `webauthn_credentials` (public key + sign count only).
- **Co-Caregivers & Full Data Deletion:** Primary caregivers can invite/revoke additional authorised caregivers by email (`GET/POST /caregiver/patients/{id}/caregivers`, `DELETE /caregiver/caregivers/{id}`) and permanently erase a patient profile plus all private media (`DELETE /caregiver/patients/{id}`).
- **Paired Patient Devices Manager:** `GET/POST /caregiver/patients/{id}/patient-sessions` and `DELETE /caregiver/patient-sessions/{session_id}` let caregivers view and remotely revoke active Patient Mode devices; patient tokens receive `403 Forbidden` on all `/caregiver/*` routes.

### 2. Trusted People, Avatar Thumbnails & Sample Management
- Multi-patient management (`GET/POST /caregiver/patients`, `PATCH /caregiver/patients/{patient_id}`) with customizable `care_preferences` (`font_scale`, `tts_rate`, `auto_read_match`).
- `person_profiles` CRUD (`GET/POST/PATCH/DELETE` soft-deactivate + revoke face enrolments), supporting `avatar_url` thumbnails, individual face sample inspection/revocation (`DELETE /caregiver/enrolments/{id}`), `introduction`, `conversation_prompt`, `phonetic_aliases` (English/Hindi), and caregiver-only `private_notes` strictly stripped from all `/patient/*` endpoints.

### 3. "Who Is This?" (3-State Face Recognition)
- **Dedicated Vision AI (`app/services/face.py`):** InsightFace (`buffalo_sc` ONNX) + OpenCV quality checks.
- **Single-Frame Capture (`WhoIsThisScanner.tsx`):** Displays `avatar_url`, respects `auto_read_match` + `tts_rate`, captures one frame only on deliberate tap, and discards raw frames immediately.
- **Strict Result States:** `MATCH`, `UNKNOWN`, `UNCERTAIN`, `NO_FACE`, `POOR_QUALITY`. Never guesses identity.

### 4. Familiar Voices, 1-Tap Calm Reassurance & Instant SSE Remote Drop-Ins
- Caregiver browser microphone recorder (`MediaRecorder`) and audio upload to private Supabase Storage (`familiar-media`) with short-lived signed URLs.
- **1-Tap Calm Reassurance (`is_reassurance`):** Caregivers can pin a soothing voice message (`PATCH /api/v1/caregiver/recordings/{id}/reassurance`) that appears directly on Patient Home for immediate playback during sundowning or anxiety.
- **Real-Time SSE Drop-Ins (`GET /api/v1/patient/stream` + `app/events.py`):** Caregiver changes and Drop-Ins push immediately to active Patient Mode screens (with 15s polling safety net), rendering a full-screen overlay (`"Voice message from <name>"` + giant **Play** button + small **ignore** link).

### 5. Daily Reminders, Caregiver Portraits, Gentle Chime, 10-Min Snooze & Caregiver Digest
- Caregiver reminder CRUD with optional **smiling caregiver portrait & name** (`person_profile_id` → `person_avatar_url`) + **Daily Digest** card (`GET /api/v1/caregiver/patients/{id}/digest`) showing today's acknowledged/remaining/overdue counts, 24h help requests, and recent voice assistant activity.
- **Permanent Urgency-Colored Reminders Sidebar (`RemindersSidebar.tsx`):** Always visible in Patient Mode; due reminders **flash red** with a gentle one-time Web Audio chime, opt-in **browser `Notification` alerts**, optional linked person portrait, **Got it** acknowledgement, 10-minute local **Snooze**, **Dismiss**, and **Read Aloud** (with explicit disclaimer that acknowledgement never proves medication intake).

### 6. Bilingual English & Hindi Interface + Voice Assistant
- Complete Patient Mode UI translation in English (`en`) and Hindi (`hi`) via `apps/web/src/lib/i18n.ts` alongside font scaling (`normal`, `large`, `xlarge`) and TTS speed (`tts_rate`).
- Push-to-talk audio clip (Groq `whisper-large-v3-turbo`), typed command box, and quick-tap chips (`POST /api/v1/patient/voice`) with constrained Groq LLM (`openai/gpt-oss-20b`) + deterministic fallback and always-visible **Stop Speaking** button.

### 7. "I Need Help" Contact Flow
- Caregiver `trusted_contacts` CRUD and Patient explicit confirmation modal before revealing `tel:` call links, logging in `help_requests`.

### 8. Hybrid Online / Offline PWA Mode
- Installable PWA manifest (`/manifest.webmanifest` with PNG `icon-192.png` / `icon-512.png` and SVG fallbacks), Service Worker (`public/sw.js`), IndexedDB snapshot/audio/outbox cache (`src/lib/offline.ts`).

### 9. Audit Log & Privacy-Safe Telemetry
- Automatic `audit_events`, `recognition_attempts`, and `voice_interactions` logging (metadata only, zero raw images or voice clips).

### 10. Day Clock Orientation & Memory Moments (Digital Life Story Cards)
- **Day Clock Orientation Header:** Always-visible bilingual (`en` / `hi`) Patient Mode header showing day of week, part of day (Morning/Afternoon/Evening/Night), formatted date, and a calm reassurance message (`"You are safe at home"`).
- **Memory Moments (`memory_moments` table + `MomentsPanel.tsx`):** Caregiver-curated Digital Life Story cards with photo, warm declarative story (strictly non-quizzing reminiscence storytelling, never testing memory), optional linked person, and optional voice recording—cached in IndexedDB for offline access (`GET /api/v1/patient/moments`, `/caregiver/patients/{id}/moments`).

---

## Verification Status
- **Backend tests (`apps/api`):** `pytest -v` → **23 passed** (`tests/test_foundation.py` + `tests/test_caregiver_and_patient.py` + `tests/test_improvements.py`).
- **Frontend checks (`apps/web`):** `npm run lint` (**0 errors, 0 warnings**) and `npm run build` (**15 static routes**, including `/onboarding`, compiled cleanly in Stitch Pantone-matched responsive theme).
- **Workspace Rules:** `.agents/rules/collab_rules.md` active alongside `AGENTS.md` and `COLLAB_RULES.md`.
