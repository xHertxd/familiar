# FAMILIAR (Memocare) — AI Agent & Collaborator Guide

**Read this file + `docs/COLLAB_RULES.md` + `docs/HANDOFF.md` BEFORE writing or changing any code.**

## 1. Source of Truth Docs
Never deviate from these without explicitly updating them first and noting it in `docs/HANDOFF.md`:
- `docs/COLLAB_RULES.md` — Multi-human & multi-agent workflow, ownership locks, and Git version control rules.
- `docs/TEAMMATE_GUIDE.md` — Complete feature-by-feature product & setup overview.
- `docs/ARCHITECTURE.md` — System design, 2-mode session boundary, 3-layer AI pipeline, offline PWA rules.
- `docs/SCHEMA.sql` — Authoritative PostgreSQL schema (14 tables). Do not rename tables/columns silently.
- `docs/API_CONTRACT.md` — Authoritative REST endpoints and response shapes (`/api/v1/*`).
- `docs/BUILD_PLAN_24H.md` — 24-hour phased sprint checklist.
- `docs/HANDOFF.md` — Live progress baton: what works, who owns what, and exact next step.

## 2. Non-Negotiable Architecture & Safety Rules
1. **Never guess identity:** Face recognition returns strictly `MATCH`, `UNKNOWN`, `UNCERTAIN`, `NO_FACE`, or `POOR_QUALITY`. Only `MATCH` shows a name. Never use an LLM to decide identity.
2. **Hard Caregiver vs. Patient isolation:** Switching to Patient Mode clears the caregiver JWT and issues a scoped `patient` token. Patient tokens MUST return `403` on all `/caregiver/*` endpoints.
3. **Never expose `private_notes`:** Strip `person_profiles.private_notes` from all `/patient/*` responses.
4. **Reminder semantics:** `acknowledged` does NOT mean medication was taken. Support `client_event_id` idempotency.
5. **No raw biometrics persisted:** Discard raw camera recognition frames and voice command audio clips immediately after inference.
6. **Backend is authoritative:** Next.js (`apps/web`) never connects directly to Postgres or uses `SUPABASE_SERVICE_ROLE_KEY`.

## 3. Local Dev & Verification Commands
- **Backend (`apps/api`, Python 3.11 via `uv`):**
  - Install/sync: `cd apps/api && uv sync --extra dev`
  - Run server: `cd apps/api && .\.venv\Scripts\uvicorn.exe app.main:app --reload --reload-dir app --port 8000`
  - Run tests: `cd apps/api && .\.venv\Scripts\python.exe -m pytest -v`
- **Frontend (`apps/web`, Next.js + TS + Tailwind):**
  - Install: `cd apps/web && npm install`
  - Run server: `cd apps/web && npm run dev`
  - Build check: `cd apps/web && npm run build`

## 4. Multi-Agent / Parallel Work & Version Control Rules
- Follow all rules in `docs/COLLAB_RULES.md` strictly.
- Do NOT have two agents edit the same file at once (especially `apps/api/app/main.py`, `apps/web/src/lib/api.ts`, or `docs/SCHEMA.sql`).
- Assign disjoint scopes (e.g., one agent owns a backend router + service, another owns a frontend page).
- **Mandatory after every completed step:** run `pytest` and `npm run build`, update `docs/HANDOFF.md`, and make a clean conventional Git commit + push.
