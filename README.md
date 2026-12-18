<div align="center">

<img src="apps/web/public/logo.png" alt="MemoCare M-Heart Crest" width="88" height="88" />

# MemoCare (FAMILIAR)

**A calm, voice-first memory & daily-routine companion for people living with Alzheimer's—and total peace of mind for their family caregivers.**

*Inspired by UN Sustainable Development Goal 3 — Good Health & Well-Being*

[![Next.js](https://img.shields.io/badge/Next.js-16.5-174C45?style=for-the-badge&logo=nextdotjs&logoColor=white)](apps/web)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-174C45?style=for-the-badge&logo=fastapi&logoColor=white)](apps/api)
[![PostgreSQL](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Storage-C58D50?style=for-the-badge&logo=supabase&logoColor=white)](docs/SCHEMA.sql)
[![PWA](https://img.shields.io/badge/Offline-PWA%20%2B%20IndexedDB-4C9F38?style=for-the-badge)](apps/web/public/sw.js)
[![UN SDG 3](https://img.shields.io/badge/UN%20SDG-Goal%203-4C9F38?style=for-the-badge)](#-safety--privacy-guarantees)

[Architecture](#-system-architecture) · [Core Features](#-two-interfaces-one-family-circle) · [Safety Guarantees](#-safety--privacy-guarantees) · [Local Setup](#-local-development-setup) · [API & Docs](#-documentation)

</div>

---

## Why MemoCare Exists

Most apps overwhelm older adults experiencing memory loss with tiny typography, login walls, clinical quizzes (*"Do you remember who this is?"*), and cluttered menus.

**MemoCare** replaces clinical friction with dignity:
- Warm, glare-free sanctuary surfaces with large, tremor-friendly `48px+` touch targets.
- Declarative reassurance instead of stressful testing (*"This is Rahul, your son. He lives nearby and visits every evening."*).
- Bilingual **English (`en`)** and **Hindi (`हिन्दी`)** support with configurable font scaling (`Normal`, `Large`, `Extra Large`) and adjustable voice playback speed.
- Strictly non-clinical transparency: confirms when a reminder is seen without claiming medication intake, and never replaces emergency dispatch (`911`/`112`).

---

## Two Interfaces, One Family Circle

### 1. Patient Sanctuary (`/patient`)
Designed so a loved one never manages passwords, settings, or navigation traps:
- **Day Clock Header:** Displays day of week, time of day, sync status, and a grounding reassurance cue (*"You are safe at home"*).
- **Who Is This? (3-State Face Check + Offline Family Cards):** Single-tap camera frame verification using **InsightFace (`buffalo_sc` ONNX)** + OpenCV quality checks—paired with instant offline family photo cards.
- **Familiar Voices, 1-Tap Calm Reassurance & Live Drop-Ins:** Play pre-recorded greetings from family members, trigger a pinned 1-tap calming message, or receive real-time **Server-Sent Event (SSE)** voice drop-ins from caregivers anywhere.
- **Walk Home GPS (Live Turning Compass + Mini Map):** Map-first safe-place selector with in-app turn-by-turn pedestrian routing (**OSRM + OpenStreetMap**), automatic GPS step progression (~12 m), revolving live compass heading arrow, and spoken bilingual guidance—zero redirects out of the app.
- **Urgent Reminders Sidebar & Chime:** Permanent routine timeline with gentle Web Audio chime, opt-in browser notifications, 10-minute Snooze, and 1-tap **"Got it"** acknowledgement (plus offline IndexedDB outbox queuing).
- **Bilingual Voice Assistant:** Push-to-talk **Groq Whisper (`whisper-large-v3-turbo`)** speech-to-text, quick question chips, and grounded **LLM (`openai/gpt-oss-20b`) + deterministic fallback** with mobile `SpeechSynthesis` audio unlock and a prominent **"Tap to Hear Aloud" / Stop** control.
- **2-Step "I Need Help" Call Flow:** Explicit confirmation modal before revealing direct `tel:` links to primary family contacts.

### 2. Caregiver Portal (`/caregiver`)
Fixed full-height desktop workspace + mobile pill-dock interface protected by email/password auth, **Argon2id PIN**, and hardware **WebAuthn Passkeys**:
- **Trusted People & Webcam Face Enrolment:** Full CRUD (`Add`, `Edit`, `Deactivate/Reactivate`, and permanent `Delete` with cascading storage cleanup), individual face sample revocation, phonetic aliases (`EN`/`HI`), live **Patient Mode Card Preview**, and private caregiver-only notes.
- **Voices, Drop-Ins & Memory Moments:** Record browser audio directly via `MediaRecorder` or upload audio files, pin 1-tap Calm Reassurance notes, push live SSE Drop-Ins, and curate warm non-quizzing **Memory Moments** (Digital Life Stories).
- **Interactive Safe Places Map Picker:** Search addresses via Nominatim, capture current device GPS, or click anywhere on the **Leaflet** map to pin `Home` and safe destinations.
- **Audit Telemetry & Daily Digest:** Live scan accuracy metrics (`MATCH`, `UNCERTAIN`, `UNKNOWN`, `NO_FACE`, `POOR_QUALITY`), human-readable important security/care events, co-caregiver invites, paired device revocation, and cross-domain cookie/handoff session sync.

---

## Safety & Privacy Guarantees

These rules are enforced at the **FastAPI & PostgreSQL layer**, not merely hidden in UI code:

| Guarantee | How MemoCare Enforces It |
| :--- | :--- |
| **Never Guess Identity** | Face matching returns strictly `MATCH`, `UNKNOWN`, `UNCERTAIN`, `NO_FACE`, or `POOR_QUALITY`. A name is revealed **only** on `MATCH` above calibrated similarity + margin thresholds. Images are never sent to an LLM. |
| **Zero Raw Biometrics Retained** | Recognition camera snapshots and patient voice-command audio clips are processed in memory and **discarded immediately** after inference. |
| **Hard Mode & RBAC Isolation** | Entering Patient Mode clears caregiver JWTs cleanly and issues an opaque `pat_...` token. Every `/caregiver/*` endpoint returns **`403 Forbidden`** to patient tokens. |
| **Private Notes Stripped** | `person_profiles.private_notes` is never selected in SQL or serialized in any `/patient/*` response. |
| **Reminder Semantics & Idempotency** | Tapping **"Got it"** records `acknowledged` (*prompt seen*), never medication consumption. Offline reminder events support `client_event_id` idempotency. |
| **Authoritative Backend** | Next.js (`apps/web`) ships as a pure static export (`output: "export"`) and never touches Postgres directly or holds Supabase service-role keys. |

---

## System Architecture

```mermaid
flowchart LR
    subgraph Client ["Next.js 16 Responsive PWA (Static Export)"]
        PT["Patient Sanctuary (/patient)<br/>Day Clock · Face Scan · Voices · GPS · Timeline"]
        CG["Caregiver Portal (/caregiver)<br/>Fixed Sidebar · People · Reminders · Audit · Passkeys"]
        OFF["Offline Resilience<br/>Service Worker + IndexedDB Snapshot & Outbox"]
    end

    subgraph API ["FastAPI Backend (Python 3.11/3.12 · uv)"]
        AUTH["Auth, Argon2id PIN, WebAuthn Passkeys,<br/>Rate Limiting & Cross-Domain Session Bridge"]
        FACE["Vision Pipeline<br/>InsightFace buffalo_sc ONNX + OpenCV"]
        VOICE["Voice AI Pipeline<br/>Groq Whisper STT -> Constrained Intent / Fallback"]
        SSE["Live Event Broker (/patient/stream)<br/>Instant SSE Drop-Ins & Sync"]
    end

    subgraph Data ["Supabase Infrastructure"]
        PG[("PostgreSQL (15 Tables)<br/>Float8[] Embeddings & Audit Events")]
        ST["Private Storage Bucket<br/>Avatars · Moments · Family Audio"]
    end

    PT -- "Scoped pat_ Token (403 on /caregiver/*)" --> AUTH
    CG -- "Caregiver JWT / HttpOnly Cookie" --> AUTH
    PT <-. "Real-time SSE" .-> SSE
    AUTH --> FACE & VOICE
    API --> PG & ST
    PT -. "Offline Fallback" .- OFF
```

---

## Tech Stack

- **Frontend (`apps/web`):** Next.js `16.5.3` (App Router, static export), React `19.3`, TypeScript `5`, Tailwind CSS `4.3`, **GSAP `3.15`** (`ScrollTrigger` choreography & bespoke M-Heart loader), **Leaflet `1.9.4`**, OpenStreetMap + OSRM routing, Montserrat Black + Plus Jakarta Sans + JetBrains Mono.
- **Backend (`apps/api`):** FastAPI `>=0.115`, Python `3.11/3.12` (`uv`), Psycopg 3 connection pool, Argon2id (`argon2-cffi`), PyJWT, `webauthn >=3.0.1`, sliding-window rate limiter, structured `ErrorCode` exceptions with `X-Request-ID`.
- **AI & Vision:** InsightFace (`buffalo_sc` ONNX) + `onnxruntime` + OpenCV headless, Groq Whisper (`whisper-large-v3-turbo`) + Groq Chat (`openai/gpt-oss-20b`) with deterministic multilingual rule fallback.
- **Deployment Targets:** Cloudflare Workers static assets ([wrangler.jsonc](wrangler.jsonc)) + Render Docker backend ([Dockerfile](Dockerfile), [render.yaml](render.yaml)) + Supabase PostgreSQL & private storage.

---

## Local Development Setup

### Prerequisites
- **Python 3.11 or 3.12** with [`uv`](https://docs.astral.sh/uv/)
- **Node.js 20+** and `npm`
- **Supabase project** (PostgreSQL + private storage bucket `familiar-media` + `docs/SCHEMA.sql` applied)

### 1. Backend API (`http://127.0.0.1:8000`)

```bash
cd apps/api
uv sync --extra dev --extra face
# Configure apps/api/.env (DATABASE_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_ANON_KEY, APP_SECRET_KEY, GROQ_API_KEY)
.\.venv\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --port 8000
```

> On macOS/Linux, run `.venv/bin/uvicorn app.main:app --reload --reload-dir app --port 8000`.

### 2. Frontend Web App (`http://localhost:3000`)

```bash
cd apps/web
npm install
# Optional: set NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:8000/api/v1 in apps/web/.env.local
npm run dev
```

---

## Verification & Testing

| Suite | Command | Verified Result |
| :--- | :--- | :--- |
| **Backend Pytest** | `cd apps/api && .\.venv\Scripts\python.exe -m pytest -v` | **28 / 28 passing** |
| **Frontend Lint** | `cd apps/web && npm run lint` | **0 errors, 0 warnings** |
| **Production Static Export** | `cd apps/web && npm run build` | **18 / 18 static routes built** |

---

## Repository Structure

```text
Memocare/
├── apps/
│   ├── api/                  # FastAPI backend, routers, InsightFace/Voice/Passkey services, pytest suite
│   └── web/                  # Next.js 16 App Router PWA, Patient Sanctuary, Caregiver Portal, Stitch UI
├── docs/
│   ├── ARCHITECTURE.md       # System design, 2-mode boundary & offline architecture
│   ├── API_CONTRACT.md       # Authoritative /api/v1/* endpoints and JSON contracts
│   ├── SCHEMA.sql            # Authoritative PostgreSQL schema (15 tables)
│   ├── TEAMMATE_GUIDE.md     # End-to-end feature walkthrough & setup guide
│   └── HANDOFF.md            # Live build & verification log
├── screens/                  # Reference Google Stitch Mobile & Desktop HTML exports
├── Dockerfile                # Production API container (InsightFace + uvicorn)
├── render.yaml               # Render backend deployment config
└── wrangler.jsonc            # Cloudflare Workers static assets config
```

---

## Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [REST API Contract (`/api/v1/*`)](docs/API_CONTRACT.md)
- [PostgreSQL Schema](docs/SCHEMA.sql)
- [Feature & Setup Guide](docs/TEAMMATE_GUIDE.md)
- [Live Handoff Log](docs/HANDOFF.md)

---

<div align="center">

**Crafted with care by [Hemang Luthra](https://github.com/xHertxd) and Atharv Garg**  
*Inspired by UN Sustainable Development Goal 3 — Good Health & Well-Being*

</div>
