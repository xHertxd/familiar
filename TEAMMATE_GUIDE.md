# FAMILIAR (Memocare) — Teammate Onboarding & Feature Guide

Welcome to the team! This document explains **everything** about FAMILIAR—what we are building, how every feature works, our safety rules, the AI & offline architecture, and how to run it on your machine in ~5 minutes.

---

## 1. What Is FAMILIAR?

FAMILIAR is a **voice-first, responsive web app (PWA)** designed to help people living with **Alzheimer's disease** recognize trusted people, hear familiar family voices, and follow gentle daily routine reminders—while keeping caregivers in full control.

**Core promise:** Help familiar people, personal context, and everyday routines feel easier to access.  
**What it is NOT:** It is not a medical diagnostic tool, does not claim to restore memory, does not track whether medication was actually swallowed, and is not an emergency service.

---

## 2. Feature-by-Feature Breakdown

### Feature 1: Hard Caregiver vs. Patient Mode Separation + Quick Unlock
- **Why:** A patient must never accidentally edit or delete people, voice messages, or medicine reminders—even if they tap randomly or if someone hits the API directly.
- **How it works:**
  1. Caregiver signs in once (via email/password backed by Supabase Auth) and sets a **4–6 digit Quick-Unlock PIN** (and optionally **OS Biometrics / WebAuthn** like fingerprint/Face ID).
  2. When switching to **Patient Mode**, the frontend deletes the caregiver JWT from browser storage and switches to a **Patient-scoped session token** (`pat_...`). While in Patient Mode, all `/caregiver/*` APIs return `403 Forbidden`.
  3. To return to Caregiver Mode, the caregiver taps **Caregiver Unlock** and enters their PIN (or uses biometrics)—FastAPI verifies the PIN hash (with 5-attempt lockout) and issues a fresh short-lived Caregiver JWT. No need to re-type email/password every time.

### Feature 2: Trusted People & Contextual Familiarity
- **Caregiver side (`/caregiver/people`):**
  - Add/edit/deactivate trusted people (`display_name`, `relationship`, `introduction`, `conversation_prompt`, `phonetic_aliases` for Hindi/English name matching, and caregiver-only `private_notes`).
  - Upload 1–3 consented photos for face enrolment.
  - Preview exactly what the patient will see.
- **Patient side:**
  - `private_notes` are **strictly stripped** from all `/patient/*` endpoints.
  - Information is presented gently and factually (*"This is Rahul, your son. You both enjoy talking about cricket."*)—never *"You remember Rahul, right?"*.

### Feature 3: "Who Is This?" (3-State Face Recognition)
- **Dedicated Vision AI (not an LLM):** Uses **InsightFace (`SCRFD` detection + `ArcFace` 512-d embeddings via ONNX Runtime)** inside FastAPI.
- **Zero continuous surveillance:** Camera only captures **one single frame** when the patient deliberately taps **"Who is this?"**. The frame is analyzed in memory and discarded immediately—never saved or logged.
- **Strict 3+2 Result States:**
  - `MATCH`: Top similarity passes `T_MATCH` **and** beats the runner-up by `T_MARGIN` → shows verified name, relationship, approved prompt, and optional voice message button.
  - `UNKNOWN`: Below match threshold → says *"I'm not sure who this is."*
  - `UNCERTAIN`: Top two candidates are too close, or multiple faces in frame → says *"I'm not sure who this is."*
  - `NO_FACE` / `POOR_QUALITY`: No face detected, too dark, blurry, or too far → gives a calm camera/lighting tip.
- **Rule:** Never force the closest match to appear as a fact.

### Feature 4: Familiar Voices (Approved Family Recordings)
- **Caregiver side:** Upload or record short voice messages in-browser and optionally link them to a person profile. Stored in a **private** Supabase Storage bucket (`familiar-media`) accessed only via short-lived signed URLs.
- **Patient side (`/patient/voices`):** Large, calm player with Play, Pause, Resume, Stop, and Volume controls.
- **Safety rule:** Every item is clearly labelled as a **recorded message** (never implied to be a live call), never auto-plays based on inferred emotion, and stops immediately when tapped.

### Feature 5: Daily Reminders & Routine Tracking
- **Caregiver side:** Create/edit/pause/delete reminders with title, optional instruction, time of day, timezone, and recurrence (`once`, `daily`, `weekdays`, `weekends`, `weekly`).
- **Patient side (`/patient/reminders`):** Shows today's routine and upcoming reminder banner. Patient can tap **"Got it"** (`acknowledged`) or **"Dismiss"** (`dismissed`).
- **Safety rule:** `acknowledged` **never** means "medication was taken." Every event carries a `client_event_id` UUID so offline retries never create duplicate records.

### Feature 6: Constrained Bilingual Voice Assistant (English + Hindi)
- **Speech AI:** Push-to-talk clip (max 10s) transcribed via **Groq Whisper (`whisper-large-v3-turbo`)**, plus a typed/quick-button fallback.
- **Language AI (Grounded LLM + Rule Fallback):** A fast constrained LLM (Groq Llama) classifies speech strictly into **6 intents** (`IDENTIFY_PERSON`, `PLAY_RECORDING`, `GET_NEXT_REMINDER`, `GET_TODAY_ROUTINE`, `REQUEST_HELP`, `UNKNOWN_INTENT`) and phrases warm 1–2 sentence replies **exclusively from verified database facts**. If offline or unconfigured, deterministic keyword matching takes over automatically.
- **TTS:** Browser native `window.speechSynthesis` with an always-visible **Stop Speaking** button.

### Feature 7: "I Need Help" Contact Flow
- Caregiver configures `trusted_contacts` (name, relationship, phone number).
- When the patient taps **I Need Help** (or asks by voice), the app **always asks for confirmation** before dialing or revealing the call action, and logs the event in `help_requests`.

### Feature 8: Hybrid Online / Offline PWA Mode
- **Online:** Full cloud features (Face Recognition, Groq Voice AI, Caregiver edits/uploads, live sync).
- **Offline (No Internet):** Service Worker + IndexedDB automatically keep working for **viewing cached people & context**, **playing cached Familiar Voices**, **viewing & acknowledging today's reminders** (queued in an offline outbox and synced when back online), and **browser TTS**. Cloud-only features (Face Scan, Cloud STT, Caregiver writes) disable cleanly with a calm notice.

### Feature 9: Audit Log & Privacy-Safe Telemetry
- `audit_events`: Tracks every caregiver mutation (profile/recording/reminder/contact changes) with actor, action, and minimal summary.
- `recognition_attempts` & `voice_interactions`: Logs scores, thresholds, latency, and intent resolution **without storing raw camera images or raw voice clips**, helping us tune recognition accuracy safely.

---

## 3. Tech Stack & Database Overview

- **Frontend (`apps/web`):** Next.js (App Router), TypeScript, Tailwind CSS, PWA + IndexedDB.
- **Backend (`apps/api`):** FastAPI (Python 3.11 via `uv`), `psycopg` connection pool, InsightFace ONNX, Groq Whisper + Llama.
- **Database & Storage:** Supabase (PostgreSQL + Auth + Private Storage `familiar-media`).
- **14 Tables (`docs/SCHEMA.sql`):**
  - *Core:* `patients`, `caregiver_memberships`, `webauthn_credentials`, `patient_sessions`, `trusted_contacts`, `person_profiles`, `face_enrolments`, `recordings`, `reminders`, `reminder_events`
  - *Audit & Telemetry:* `audit_events`, `recognition_attempts`, `voice_interactions`, `help_requests`

---

## 4. Quick Local Setup (5 Minutes)

1. **Pull the repo** and get the shared `.env` values privately from your teammate (never commit `.env`!).
2. **Backend (`apps/api`):**
   ```powershell
   cd apps/api
   uv venv --python 3.11
   uv sync --extra dev
   # Copy .env.example -> .env and paste shared keys
   .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
   ```
3. **Frontend (`apps/web`):**
   ```powershell
   cd apps/web
   npm install
   # Copy .env.example -> .env.local
   npm run dev
   ```
4. Open `http://localhost:3000` and verify **Backend: Connected**.

---

## 5. Reference Docs in `docs/`
- `AGENTS.md` — Core rules for AI agents & devs
- `docs/COLLAB_RULES.md` — Multi-human & multi-agent Git + workflow rules
- `docs/HANDOFF.md` — Current build progress & next task
- `docs/ARCHITECTURE.md` — Diagrams & pipeline specs
- `docs/SCHEMA.sql` — Authoritative 14-table Postgres schema
- `docs/API_CONTRACT.md` — Exact `/api/v1/*` routes & payloads
- `docs/BUILD_PLAN_24H.md` — 24-hour milestone checklist
