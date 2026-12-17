# FAMILIAR — Live Session Handoff

**Last Updated:** 2026-12-17  
**Current Phase:** Production Hardening & UX Upgrade Complete (`17/17` pytest, `npm run build` clean)

---

## What Is Built & Verified
- [x] Architecture, 14-table SQL schema, API contract, 24h build plan, teammate guide, and collaboration rules (`AGENTS.md`, `COLLAB_RULES.md`, `.agents/rules/collab_rules.md`)
- [x] **Auth, Auto-Refresh, Rate Limiting & Hard Mode Isolation (`apps/api/app/routers/auth.py`, `app/ratelimit.py`, `app/security.py`, `app/services/passkey.py`):**
  - Caregiver signup/login via Supabase Auth + `POST /auth/caregiver/refresh` automatic token renewal on `401` in `apps/web/src/lib/api.ts`, Argon2id 4–6 digit PIN with 5-attempt lockout, scoped `pat_...` patient session tokens (`403` on `/caregiver/*`), **OS Biometrics / WebAuthn Passkeys**, and sliding-window rate limits (`app/ratelimit.py`) on `/auth/*`, `/patient/voice`, and `/patient/recognition`.
- [x] **Caregiver Portal, Paired Devices, Preferences & Daily Digest (`apps/api/app/routers/caregiver.py`, `apps/web/src/app/caregiver/page.tsx`):**
  - Multi-patient create/edit (`font_scale`, `tts_rate`, `auto_read_match` via `care_preferences`), `person_profiles` CRUD (`avatar_url` thumbnails, individual face sample list & revoke), `recordings` private storage + remote Drop-In push, `reminders` CRUD, `trusted_contacts` CRUD, **Paired Patient Devices** viewer & revoke (`GET /caregiver/patients/{id}/patient-sessions`, `DELETE /caregiver/patient-sessions/{id}`), **Daily Digest** summary (`GET /caregiver/patients/{id}/digest`), and `audit_events`.
- [x] **3-State Face Recognition (`apps/api/app/services/face.py`):**
  - InsightFace (`buffalo_sc` ONNX) + OpenCV quality checks + strict `MATCH` / `UNKNOWN` / `UNCERTAIN` / `NO_FACE` / `POOR_QUALITY` states + `recognition_attempts` telemetry.
- [x] **Patient Mode, Hindi Localization, SSE Push & Voice AI (`apps/api/app/routers/patient.py`, `app/events.py`, `apps/web/src/lib/i18n.ts`):**
  - `/patient/stream` Server-Sent Events live push (`fetch` stream with 15s polling safety net), full English (`en`) & Hindi (`hi`) Patient Mode localization (`i18n.ts`), `RemindersSidebar` gentle Web Audio chime & 10-minute Snooze button, `/patient/profile`, `/patient/people` (strips `private_notes`), `/patient/recordings`, `/patient/reminders` + `client_event_id` idempotent events, `/patient/help-request`, `/patient/recognition`, and `/patient/voice`.
- [x] **Frontend & Offline PWA (`apps/web`):**
  - Custom FAMILIAR logo & app icons (`src/app/favicon.ico`, `src/app/icon.png`, `src/app/apple-icon.png`, `public/logo.png`, `public/icon-192.png`, `public/icon-512.png`), `/manifest.webmanifest`, Service Worker (`public/sw.js`), IndexedDB snapshot/audio/outbox offline cache, Cloudflare Workers static export (`wrangler.jsonc` + `output: "export"`).
- [x] `apps/api` tests passing (`17/17` in `tests/test_foundation.py`, `tests/test_caregiver_and_patient.py`, `tests/test_improvements.py`)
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
