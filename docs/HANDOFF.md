# FAMILIAR — Live Session Handoff

**Last Updated:** 2026-12-17  
**Current Phase:** Blocks 2–5 Core Features Complete (Caregiver CRUD + Face Pipeline + Patient Mode + Voice AI + How-to-Use)

---

## What Is Built & Verified
- [x] Architecture, 14-table SQL schema, API contract, 24h build plan, teammate guide, and collaboration rules in `docs/`
- [x] `apps/api` FastAPI scaffold, Supabase Postgres pool, private Supabase Storage (`familiar-media`), Argon2 PIN unlock, dual-token RBAC (`caregiver` vs `patient`)
- [x] **Block 2 Caregiver Core CRUD (`apps/api/app/routers/caregiver.py`, `app/audit.py`):**
  - Multi-patient creation & updates (`GET/POST /caregiver/patients`, `PATCH /caregiver/patients/{id}`)
  - `person_profiles` CRUD (`GET/POST/PATCH/DELETE` soft-deactivate + `private_notes` + `phonetic_aliases`)
  - `recordings` upload (private storage), signed URL list, and delete
  - `reminders` CRUD + `trusted_contacts` CRUD + automatic `audit_events` logging
- [x] **Block 3 Face Recognition (`apps/api/app/services/face.py`):**
  - InsightFace (`buffalo_sc` ONNX) + OpenCV quality checks + 3-state matcher (`MATCH` / `UNKNOWN` / `UNCERTAIN` + `NO_FACE` / `POOR_QUALITY`)
  - `POST /caregiver/people/{id}/enrolment`, `DELETE /caregiver/enrolments/{id}`, `POST /patient/recognition`, `GET /caregiver/patients/{id}/telemetry/recognition`
- [x] **Block 4 & 5 Patient Mode & Voice AI (`apps/api/app/routers/patient.py`, `app/services/reminders.py`, `app/services/voice.py`):**
  - `/patient/profile`, `/patient/people` (strips `private_notes`), `/patient/recordings` (`"Recorded voice message"`), `/patient/reminders`, `/patient/reminders/{id}/events` (`client_event_id` idempotent), `/patient/help-request`
  - `POST /patient/voice` (Groq Whisper STT + constrained Groq LLM 6-intent router + deterministic fallback)
- [x] **Frontend (`apps/web`):**
  - `/` home, `/how-to-use` guide, `/login` (**Caregiver**: Login + Create Account; **Patient Device**: Login Only via caregiver credentials + patient picker)
  - `/caregiver` full dashboard (multi-patient + Add Patient, Quick PIN, People + Patient View Preview + Face Enrolment, Familiar Voices mic recorder/upload, Reminders, Trusted Contacts, Audit Log)
  - `/patient` full Patient Mode (`Who is this?` single-frame scanner, Trusted People + Read Aloud + Stop Speaking, Familiar Voices player, Today's Reminders, Voice/Text Assistant, I Need Help confirmation modal, IndexedDB offline cache & outbox)
- [x] `apps/api` tests passing (`9/9` across `tests/test_foundation.py` and `tests/test_caregiver_and_patient.py`)
- [x] `apps/web` production build passing (`npm run build`)
- [x] Summary documented in `Familiar.md`

## Active Blockers / Setup Needed
- Ensure `apps/api/.env` has live Supabase + `GROQ_API_KEY` values (already verified `/api/v1/health` → `database.connected: true`, `voice_stt_configured: true`).

## Exact Next Tasks (Block 6 — Polish & Demo Rehearsal)
1. Optional: WebAuthn passkey unlock endpoints (`/auth/webauthn/*`) and Service Worker audio blob caching.
2. Live end-to-end walkthrough in browser with real face photos & threshold tuning (`FACE_MATCH_THRESHOLD` / `FACE_MARGIN_THRESHOLD`).
3. Keep `docs/HANDOFF.md` & `Familiar.md` updated as any refinements land.

## Ownership Lock (Update when working in parallel)
- **Teammate A:** _(unassigned)_
- **Teammate B:** _(unassigned)_
