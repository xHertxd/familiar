# FAMILIAR — Live Session Handoff

**Last Updated:** 2026-12-17  
**Current Phase:** All `TEAMMATE_GUIDE.md` Features Complete & Verified (`12/12` pytest, `npm run build` clean)

---

## What Is Built & Verified
- [x] Architecture, 14-table SQL schema, API contract, 24h build plan, teammate guide, and collaboration rules (`AGENTS.md`, `COLLAB_RULES.md`, `.agents/rules/collab_rules.md`)
- [x] **Auth, Hard Mode Isolation & Quick Unlock (`apps/api/app/routers/auth.py`, `app/security.py`, `app/services/passkey.py`):**
  - Caregiver signup/login via Supabase Auth, Argon2id 4–6 digit PIN with 5-attempt lockout, scoped `pat_...` patient session tokens (`403` on `/caregiver/*`), and **OS Biometrics / WebAuthn Passkeys** (`register/options`, `register/verify`, `unlock/options`, `unlock/verify`).
- [x] **Caregiver Core CRUD (`apps/api/app/routers/caregiver.py`, `app/audit.py`):**
  - Multi-patient create/edit (`GET/POST/PATCH /caregiver/patients*`), `person_profiles` CRUD (`private_notes`, `phonetic_aliases`), `recordings` private storage + signed URLs, `reminders` CRUD, `trusted_contacts` CRUD, and automatic `audit_events`.
- [x] **3-State Face Recognition (`apps/api/app/services/face.py`):**
  - InsightFace (`buffalo_sc` ONNX) + OpenCV quality checks + strict `MATCH` / `UNKNOWN` / `UNCERTAIN` / `NO_FACE` / `POOR_QUALITY` states + `recognition_attempts` telemetry.
- [x] **Patient Mode & Voice AI (`apps/api/app/routers/patient.py`, `app/services/reminders.py`, `app/services/voice.py`):**
  - `/patient/profile`, `/patient/people` (strips `private_notes`), `/patient/recordings` (`"Recorded voice message"`), `/patient/reminders` + `client_event_id` idempotent events, `/patient/help-request`, `/patient/recognition`, and `/patient/voice` (Groq Whisper STT + constrained LLM + deterministic fallback).
- [x] **Frontend & Offline PWA (`apps/web`):**
  - `/`, `/how-to-use`, `/login` (Caregiver login+signup; Patient Device login-only), `/caregiver` (+ `/caregiver/people` alias, edit patient/reminder/contact, webcam face enrolment, mic recorder + remote Drop-In sender, WebAuthn registration, offline guard), `/patient` (+ `/patient/voices` & `/patient/reminders` aliases, permanent urgency-colored Reminders Sidebar with flashing-red medicine/due alerts, full-screen Caregiver Voice Drop-In overlay with Play/ignore, 5s live sync, Pause/Resume/Stop/Volume, Read Aloud + Stop Speaking, biometric unlock, `Who is this?` single-frame scanner, Help confirmation modal).
  - Cloudflare Workers static export config (`wrangler.jsonc` + `output: "export"`).
  - Installable PWA manifest (`/manifest.webmanifest`), Service Worker (`public/sw.js`), IndexedDB snapshot cache, IndexedDB audio blob cache, and offline reminder outbox.
- [x] `apps/api` tests passing (`12/12` in `tests/test_foundation.py` & `tests/test_caregiver_and_patient.py`)
- [x] `apps/web` production build passing (`npm run build`)
- [x] Summary updated in `Familiar.md`

## Active Blockers / Setup Needed
- None for local development (`apps/api/.env` verified connected to Supabase Postgres + Storage + Groq).

## Exact Next Tasks (Block 6 — Demo Rehearsal & Deployment)
1. Test end-to-end with live face photos & voice clips in browser; tune `FACE_MATCH_THRESHOLD` / `FACE_MARGIN_THRESHOLD` if needed based on `recognition_attempts`.
2. Rehearse demo walkthrough against `docs/PITCH_AND_QA.md`.

## Ownership Lock (Update when working in parallel)
- **Teammate A:** _(unassigned)_
- **Teammate B:** _(unassigned)_
