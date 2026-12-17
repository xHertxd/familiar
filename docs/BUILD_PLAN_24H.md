# FAMILIAR — 24-Hour Hackathon Build Plan

**Goal:** Deliver a reliable, end-to-end functioning responsive web app matching every item in `PRD.md` §15 (Definition of Done) and §16 (Demo Script) within 24 hours.

**Environment Note:** Windows host with `node`, `npm`, `python 3.13`, `uv` (use `uv venv --python 3.11` for FastAPI/InsightFace compatibility), and no Docker. Recommended setup: **Supabase Free Tier** (Postgres + Private Storage) + **local FastAPI & Next.js** during build.

---

## Hour-by-Hour Sprint Schedule

### Block 1: Foundation & Schema (Hours 0–3) — COMPLETE
- [x] Initialize monorepo (`apps/web` Next.js + Tailwind, `apps/api` FastAPI via `uv`).
- [x] Provision Supabase project (Postgres + Private Storage) and execute `docs/SCHEMA.sql` (14 tables).
- [x] Create private Supabase Storage bucket `familiar-media` (for recordings & optional avatars).
- [x] Implement FastAPI config, DB connection pool, `/health` endpoint, and structured logging.
- [x] Implement Caregiver signup/login + PIN setup + `patient_sessions` token issuance.
- [x] Implement RBAC dependency guards (`require_caregiver`, `require_patient_or_caregiver`) and verify patient tokens get `403` on caregiver routes.

**Milestone 1:** Caregiver can sign in, create a patient session, and protected endpoints block patient tokens.

---

### Block 2: Caregiver Core CRUD & Storage (Hours 3–7) — COMPLETE
- [x] Build Caregiver APIs:
  - `person_profiles` CRUD (including `private_notes` & `phonetic_aliases`).
  - `recordings` upload (stream to private storage) + signed URL playback + delete.
  - `reminders` CRUD + timezone/recurrence handling.
  - `trusted_contacts` CRUD.
  - `audit_events` automatic logging on every caregiver mutation.
- [x] Build Caregiver Portal UI (`/caregiver/*`):
  - Sign-in + Quick PIN setup.
  - People list + Add/Edit/Deactivate form + "Patient View Preview".
  - Voice recorder/uploader widget in browser.
  - Reminders manager + Trusted Contacts manager + Audit log viewer.

**Milestone 2:** Caregiver can configure Rahul, upload a recording, create a reminder, and see audit logs.

---

### Block 3: Face Recognition Pipeline (Hours 7–11) — COMPLETE
- [x] Install `insightface` + `onnxruntime` + `opencv-python-headless` + `numpy` in `apps/api`.
- [x] Implement `face_service`:
  - Quality checks (face count, box size, brightness, blur).
  - Embedding extraction (`buffalo_sc` or `buffalo_l`).
  - 3-state cosine matcher (`MATCH` / `UNKNOWN` / `UNCERTAIN`) + `NO_FACE` / `POOR_QUALITY`.
  - Telemetry logging to `recognition_attempts`.
- [x] Wire `POST /caregiver/people/{id}/enrolment` and `POST /patient/recognition`.
- [x] Wire Caregiver Enrolment UI (upload photos) + live single-frame scanner in Patient Mode.

**Milestone 3:** Enrolled demo volunteer matches reliably; unknown volunteers consistently return `UNKNOWN`/`UNCERTAIN`.

---

### Block 4: Patient Experience & Quick Unlock (Hours 11–16) — COMPLETE
- [x] Build Patient Mode UI (`/patient/*`) with large, calm, high-contrast touch targets:
  - Patient Home (4 clear cards + Help button).
  - **Who is this?** camera screen (single-frame capture, never continuous upload; clear result card or neutral "Not sure" card + optional Play Recording button).
  - **Familiar Voices** player (explicitly labelled *"Recorded message"*, instant Play/Pause/Resume/Stop/Volume).
  - **My Reminders** screen + due-reminder banner with **"Got it"** (`acknowledged`) and **"Dismiss"** (`dismissed`).
  - **I Need Help** flow with explicit confirmation modal before calling/showing contact.
- [x] Build **"Switch to Patient Mode"**, **Patient Device Login (Login Only)**, & **"Caregiver Unlock"** (PIN + WebAuthn biometrics) flow.

**Milestone 4:** Complete Demo Script (PRD §16) works end-to-end visually without developer shortcuts.

---

### Block 5: Voice Assistant & Offline PWA Layer (Hours 16–20) — COMPLETE
- [x] Implement `POST /patient/voice` using Groq Whisper STT (with text/tap fallback).
- [x] Implement 6-intent constrained Groq LLM + deterministic/fuzzy matcher (`phonetic_aliases` for Hindi/English names) + `voice_interactions` logging.
- [x] Add browser `window.speechSynthesis` TTS with always-visible **Stop Speaking** button.
- [x] Add PWA manifest, Service Worker shell caching, IndexedDB audio blob & profile cache, and IndexedDB outbox for offline reminder acknowledgements + Offline status banner.

**Milestone 5:** Voice commands work in English/Hindi; turning off Wi-Fi still allows viewing saved people, playing cached voices, and acknowledging reminders.

---

### Block 6: Hardening, Tests & Demo Rehearsal (Hours 20–24) — COMPLETE
- [x] Write & run pytest integration suite (23/23 passing across `test_foundation.py`, `test_caregiver_and_patient.py`, `test_improvements.py`):
  - Patient token blocked (`403`) on all `/caregiver/*` endpoints (including `moments` & `reassurance`).
  - Deactivated profile never matches or appears in `/patient/people`.
  - `private_notes` absent from all `/patient/*` payloads.
  - Reminder `acknowledged` event does not imply medication taken & handles duplicate `client_event_id`.
  - Auth token refresh, password recovery (`/auth/caregiver/recover`), rate limiting (`429`), paired device listing, Daily Digest, face enrolment sample listing/revocation, co-caregiver invite/revoke (`primary_caregiver` enforced), and full patient data deletion (`DELETE /caregiver/patients/{id}`).
- [x] Add real-time SSE push (`/patient/stream`), PNG PWA icons, Hindi UI (`i18n.ts`), caregiver accessibility preferences (`font_scale`, `tts_rate`, `auto_read_match`), reminder chime/snooze, opt-in browser `Notification` alerts, and signup consent acknowledgement.
- [x] Add research-backed clinical enhancements: **Day Clock** orientation header (`en`/`hi`), **Memory Moments** (Digital Life Story cards per Cochrane 2018 *Woods et al.*), **1-Tap Calm Reassurance Message** (`is_reassurance`), and **Caregiver Portrait on Reminders** (`reminders.person_profile_id`).
- [x] Integrate Google Stitch Pantone-matched UI & responsive desktop layouts (`globals.css`, `layout.tsx`, `/onboarding` 4-step survey, `public/welcome-hero.png`, top-sliding reminder alert banner, 2-step help check, responsive multi-column grids across Patient Mode & Caregiver Portal).
- [x] Verify frontend `npm run lint` (0 errors, 0 warnings) and `npm run build` (15/15 static pages) + production deployment configs (`wrangler.jsonc`, Render Docker).

---

## Non-Negotiable Cut Line (If Behind Schedule at Hour 18)
If running tight on time:
1. Keep **PIN unlock** rock-solid; treat **WebAuthn biometrics** as a bonus if not already finished.
2. Keep **PWA IndexedDB cache + offline banner** working for profiles & reminders; skip background audio pre-fetching if buggy.
3. Keep **Tap-based UI + Text command box + 6-intent backend** rock-solid; never let flaky STT break the demo.
