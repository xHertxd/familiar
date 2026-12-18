# MemoCare — Live Session Handoff

**Last Updated:** 2026-12-18  
**Current Phase:** MemoCare Branded 404 & Structured Exceptions, Passkey PIN Prompt, and Map-First Live Walk Home GPS Complete (`25/25` pytest, `eslint` 0 errors / 0 warnings, `npm run build` static export)

---

## What Is Built & Verified
- [x] Architecture, 15-table SQL schema (`memory_moments`, `recordings.is_reassurance`, `reminders.person_profile_id`), API contract, 24h build plan, teammate guide, pitch Q&A, UI/UX handoff, and collaboration rules (`AGENTS.md`, `COLLAB_RULES.md`, `.agents/rules/collab_rules.md`)
- [x] **Google Stitch UI Integration & Responsive Desktop Scaling (`apps/web/src/`):**
  - Unified Pantone-matched design system in `globals.css` + `layout.tsx` (`#F7F5EF` Warm Ivory, `#174C45` Deep Teal, `#A9BDAA` Soft Sage, `#C58D50` Muted Amber, `#D9C6A5` Warm Sand, `#292F2D` Charcoal, `#B84A39` Urgent) with `Plus Jakarta Sans`, `JetBrains Mono` (removed serif `Fraunces`), and bundled offline-safe vector SVG icons (`src/components/AppIcon.tsx`).
  - Brand-new 4-step `/onboarding` survey pre-populating `/login?signup=1`, extracted Stitch artwork (`public/welcome-hero.png`), Entry Landing dual-mode cards, Auth leading-icon inputs, top-sliding due reminder banner, 2-step Help confirmation modal, full-screen Deep Teal Drop-In & animated `voiceWave` Listening + TTS Speaking overlays (plus live wave bars in Drop-In and floating `"Now playing"` audio bar), Caregiver Unlock overlay, strict **Mobile Basic vs. Desktop Sanctuary/Portal** separation (mobile 4-block home -> reminders -> help -> voice dock stack + Caregiver 5-tab pill bottom dock & full-page hamburger menu on `<md`, desktop 2-column Sanctuary & pill-tab Portal on `md+`/`lg+`). Reference Stitch exports archived under `screens/`.
- [x] **Auth, Auto-Refresh, Recovery, Rate Limiting & Hard Mode Isolation (`apps/api/app/routers/auth.py`, `app/ratelimit.py`, `app/security.py`, `app/services/passkey.py`):**
  - Caregiver signup (with consent acknowledgement), login (with show/hide password toggle & show/hide PIN toggles), password recovery (`POST /auth/caregiver/recover`), `POST /auth/caregiver/refresh` automatic token renewal, Argon2id 4–6 digit PIN with 5-attempt lockout, scoped `pat_...` patient session tokens (`403` on `/caregiver/*`), **WebAuthn Passkeys**, and sliding-window rate limits (`app/ratelimit.py`).
- [x] **Caregiver Portal, Co-Caregivers, Paired Devices, Moments, Consent & Daily Digest (`apps/api/app/routers/caregiver.py`, `apps/web/src/app/caregiver/page.tsx`):**
  - Multi-patient create/edit/delete (`DELETE /caregiver/patients/{id}` cascades DB + private storage for `primary_caregiver`), **Co-Caregiver invite & revoke**, `person_profiles` CRUD (`avatar_url` thumbnails, individual face sample list & revoke), `recordings` private storage + Drop-Ins + **Calm Reassurance pin** (`PATCH /caregiver/recordings/{id}/reassurance`), **Memory Moments** (`MomentsPanel.tsx`), `reminders` CRUD (with optional person portrait), `trusted_contacts` CRUD, **Paired Patient Devices** viewer & revoke, **Daily Digest** summary, fixed-position tab bar above digest cards, and **Audit & Telemetry** (`AuditPanel.tsx` with accuracy bar + important-only human-readable events).
- [x] **3-State Face Recognition (`apps/api/app/services/face.py`):**
  - InsightFace (`buffalo_sc` ONNX) + OpenCV quality checks + strict `MATCH` / `UNKNOWN` / `UNCERTAIN` / `NO_FACE` / `POOR_QUALITY` states + `recognition_attempts` telemetry.
- [x] **Patient Mode, Day Clock, Memory Moments, Hindi Localization, SSE Push, Browser Alerts & Voice AI (`apps/api/app/routers/patient.py`, `app/events.py`, `apps/web/src/lib/i18n.ts`):**
  - **Day Clock** orientation header (`en`/`hi`), **1-tap Calm Reassurance** card, **Memory Moments** view (`GET /patient/moments`, never a quiz), **GPS Safe-Places & Take Me Home Navigation** (`SafePlaceMap.tsx` + `PatientNavigationView.tsx` + `SafePlacesPanel.tsx` using live browser `navigator.geolocation`, Leaflet/OpenStreetMap, OSRM walking directions, Google Maps turn-by-turn launcher, & `NAVIGATE_HOME` voice command), vertical **Gentle Day Timeline** (`RemindersSidebar.tsx`, `due-pulse`), & persistent **Need Help** amber card on sub-screens, resilient `useEffect` webcam mounting + `{ video: true }` fallback (`WhoIsThisScanner.tsx` without below-camera Trusted People list, `PeoplePanel.tsx`), `/patient/stream` Server-Sent Events live push, full English (`en`) & Hindi (`hi`) localization, `RemindersSidebar` portrait/chime/Snooze/browser `Notification` alerts, `/patient/profile`, `/patient/people` (strips `private_notes`), `/patient/recordings`, `/patient/reminders` + `client_event_id` idempotency, `/patient/help-request`, `/patient/recognition`, and `/patient/voice`.
- [x] **Frontend & Offline PWA (`apps/web`):**
  - Custom FAMILIAR logo & app icons, `/manifest.webmanifest`, Service Worker (`public/sw.js`), IndexedDB snapshot/audio/moments/outbox offline cache, Cloudflare Workers static export (`wrangler.jsonc` + `output: "export"`).
- [x] **Persistent Sessions & Direct Patient Sanctuary Redirect (`apps/api/app/config.py`, `apps/web/src/lib/api.ts`, `apps/web/src/app/page.tsx`, `apps/web/src/app/patient/page.tsx`):**
  - Extended default session lifetimes (`patient_session_ttl_hours = 24 * 365 * 10`, `caregiver_unlock_ttl_minutes = 60 * 24 * 365`), added proactive JWT expiry-window refresh (`ensureFreshCaregiverToken`), stopped `401` token deletion so sessions persist until explicit sign-out (`clearAllSessions()`), redirected logged-in users at `/` directly to `/patient`, removed the `Backend: Connected / Storage: supabase` status pill from `/`, and allowed `/patient` to run smoothly under both `patient_token` (locked mode) and `caregiver_token` (direct `/caregiver` access + `patient_id` scoping).
- [x] **Caregiver Passkey PIN Prompt & Origin Normalization (`apps/api/app/services/passkey.py`, `apps/api/app/routers/auth.py`, `apps/web/src/lib/webauthn.ts`, `apps/web/src/app/caregiver/page.tsx`):**
  - Saving a Caregiver PIN prompts immediately (`"PIN Saved! Add a Passkey too?"`) to register a device Passkey on the spot; updated WebAuthn RP/origin resolution for `localhost` + HTTPS `.xhertxd.me`/`.workers.dev`/`.pages.dev`, `rawId`/`id` matching, and actionable `DOMException` messages.
- [x] **In-App Turn-by-Turn Walk Home GPS & Turning Compass (`apps/web/src/components/patient/PatientNavigationView.tsx`, `apps/web/src/app/globals.css`, `apps/web/src/app/patient/page.tsx`):**
  - Map-first Walk Home sanctuary (`SafePlaceMap` -> **"See Directions"** button -> full-screen Deep Teal live compass view with ZERO manual Next/Prev buttons and ZERO external Google Maps redirects); automatically re-routes and advances steps every ~12m of GPS movement, computes live arrow rotation from `DeviceOrientationEvent`/GPS heading toward the next waypoint with `.compass-revolve` + `.arrow-float`, speaks new steps aloud, and preserves Soft Sage `"Take Me Home"` home card + `Call <Caregiver>` / `I'm Home` controls.
- [x] **Structured Backend Exceptions, Error Codes & Sanctuary 404/Error Pages (`apps/api/app/exceptions.py`, `apps/api/app/main.py`, `apps/web/src/lib/errors.ts`, `apps/web/src/lib/api.ts`, `apps/web/src/components/SanctuaryErrorView.tsx`, `apps/web/src/app/not-found.tsx`, `apps/web/src/app/error.tsx`, `apps/web/src/app/global-error.tsx`):**
  - Added `ErrorCode` enum + typed `MemoCareException` hierarchy, unified FastAPI/Starlette/Pydantic/Unhandled exception handlers with `X-Request-ID`, typed frontend `ApiError` + `ERROR_CATALOG`, and Warm Ivory/Deep Teal Sanctuary `404` & error recovery views with expandable diagnostic details.
- [x] `apps/api` tests passing (`25/25` in `tests/test_foundation.py`, `tests/test_caregiver_and_patient.py`, `tests/test_improvements.py`)
- [x] `apps/web` lint (`npm run lint`, 0 errors / 0 warnings) & production build (`npm run build`, 15 static pages including `/onboarding`) passing
- [x] Docs & summary updated in `docs/` (`UI_UX_HANDOFF.md` for design handoff) and `Familiar.md`

## Active Blockers / Setup Needed
- None for local development (`apps/api/.env` verified connected to Supabase Postgres + Storage + Groq).

## Exact Next Tasks (Block 6 — Demo Rehearsal & Deployment)
1. Test end-to-end with live face photos & voice clips in browser; tune `FACE_MATCH_THRESHOLD` / `FACE_MARGIN_THRESHOLD` if needed based on `recognition_attempts`.
2. Rehearse demo walkthrough against `docs/PITCH_AND_QA.md`.

## Ownership Lock (Update when working in parallel)
- **Teammate A:** _(unassigned)_
- **Teammate B:** _(unassigned)_
