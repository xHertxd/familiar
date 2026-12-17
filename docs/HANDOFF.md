# FAMILIAR — Live Session Handoff

**Last Updated:** 2026-12-17  
**Current Phase:** Block 1 Complete → Ready for Block 2

---

## What Is Built & Verified
- [x] Architecture, 14-table SQL schema, API contract, 24h build plan, teammate guide, and collaboration rules in `docs/` (`AGENTS.md`, `COLLAB_RULES.md`, `TEAMMATE_GUIDE.md`)
- [x] `apps/api` FastAPI scaffold with Python 3.11 (`uv`), DB pool (`psycopg`), Supabase/local storage adapter, Argon2 PIN unlock, dual-token RBAC (`caregiver` vs `patient`), and `/health`, `/auth/*`, `/caregiver/patients*`, `/patient/profile`
- [x] `apps/api` tests passing (`4/4` in `tests/test_foundation.py`)
- [x] `apps/web` Next.js shell with `/`, `/login`, `/caregiver`, `/patient` and session-swapping `src/lib/api.ts`
- [x] `apps/web` production build passing (`npm run build`)

## Active Blockers / Setup Needed
- Supabase Postgres (all 14 tables from `docs/SCHEMA.sql`) and private `familiar-media` bucket are provisioned and verified (`GET /api/v1/health` → `database.connected: true`).
- Teammates only need to copy `.env` / `.env.local` privately and add `GROQ_API_KEY` before Block 5 (Voice AI).

## Exact Next Tasks (Block 2 — Caregiver Core CRUD)
1. **Backend (`apps/api/app/routers/caregiver.py` + `audit.py`):**
   - `person_profiles` CRUD (`GET`, `POST`, `PATCH`, `DELETE`/deactivate)
   - `recordings` upload (private storage), signed URL list, and delete
   - `reminders` CRUD + `trusted_contacts` CRUD
   - `audit_events` read endpoint + automatic audit insert helper on every mutation
2. **Frontend (`apps/web/src/app/caregiver/*`):**
   - Caregiver tabs/pages for People, Familiar Voices, Reminders, Trusted Contacts, and Audit Log.

## Ownership Lock (Update when working in parallel)
- **Teammate A:** _(unassigned)_
- **Teammate B:** _(unassigned)_
