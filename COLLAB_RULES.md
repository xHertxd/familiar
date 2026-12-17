# FAMILIAR (Memocare) — Multi-Human & Multi-Agent Collaboration Rules

**Share this file (alongside `AGENTS.md` and `docs/HANDOFF.md`) with every teammate and every AI coding agent before starting work.**

---

## 1. Mandatory Pre-Flight Reading (Before Editing Any File)
Every AI agent or collaborator **MUST** read these files in order at the start of a session:
1. `AGENTS.md` — Non-negotiable safety & architecture constraints.
2. `docs/COLLAB_RULES.md` — This file (workflow, boundaries, Git version control).
3. `docs/HANDOFF.md` — Current live status, who owns what, and exact next tasks.
4. `docs/SCHEMA.sql` & `docs/API_CONTRACT.md` — Source of truth for DB tables and REST contracts.

Do **NOT** start coding from memory or invent new endpoint names, table names, or architectures that conflict with those docs.

---

## 2. Non-Negotiable Safety & Architecture Rules
1. **Identity is never guessed:** Face recognition must strictly return `MATCH`, `UNKNOWN`, `UNCERTAIN`, `NO_FACE`, or `POOR_QUALITY`. Only `MATCH` reveals a name. Never pass face images to an LLM for identity decisions.
2. **Backend enforces all RBAC:** Never rely on UI hiding alone. Patient tokens (`pat_...`) must return `403` on every `/caregiver/*` endpoint.
3. **Caregiver privacy:** `person_profiles.private_notes` must NEVER appear in any `/patient/*` payload.
4. **Reminder semantics:** `acknowledged` does NOT mean medication was taken. All patient reminder/help writes must support `client_event_id` idempotency.
5. **No raw biometric persistence:** Raw camera recognition frames and voice command clips must be discarded immediately after inference.
6. **Backend is authoritative:** `apps/web` must never import Supabase service-role keys or query Postgres directly.

---

## 3. Contract-First & Shared-File Discipline
- **Do NOT silently change `docs/SCHEMA.sql` or `docs/API_CONTRACT.md`.** If a schema or contract change is genuinely needed:
  1. Update the doc first.
  2. Apply the SQL change once to the shared Supabase project.
  3. Record it in `docs/HANDOFF.md` and notify your teammate immediately.
- **Avoid simultaneous edits to shared glue files:**
  - `apps/api/app/main.py` (router registration)
  - `apps/api/app/config.py` / `pyproject.toml`
  - `apps/web/src/lib/api.ts`
  - `apps/web/package.json`
- **Assign disjoint scopes when running parallel agents or working simultaneously:**
  - *Example split:* Agent/Person A owns `apps/api/app/routers/people.py` + `app/services/face_service.py`; Agent/Person B owns `apps/api/app/routers/reminders.py` + `apps/web/src/app/caregiver/reminders/*`.

---

## 4. Mandatory Git Version Control After Every Step
Every human and AI agent **MUST** follow strict Git hygiene so work is never lost, overwritten, or broken:

1. **Pull before starting:**
   - Always run `git status` and `git pull origin main` (or rebase your feature branch) before writing new code.
2. **Work on clean feature branches for parallel work:**
   - Branch naming: `feat/<scope>` (e.g., `feat/caregiver-people`, `feat/face-pipeline`, `feat/patient-voices`) or `fix/<issue>`.
   - Never force-push (`git push --force`) to `main`.
3. **Commit & push after EVERY completed, verified step (atomic commits):**
   - Do **not** batch 5 unrelated features into one giant commit. Each completed step or sub-milestone gets its own clean commit.
   - **Pre-commit verification gate (MANDATORY before committing):**
     - Backend changes: run `cd apps/api && .\.venv\Scripts\python.exe -m pytest -v` (all tests must pass).
     - Frontend changes: run `cd apps/web && npm run build` (must compile with zero errors).
   - **Commit message convention:**
     - `feat(api): ...`, `feat(web): ...`, `fix(auth): ...`, `docs: ...`, `test: ...`, `chore: ...`
     - Example: `feat(api): add caregiver person_profiles CRUD and audit logging`
4. **Update `docs/HANDOFF.md` (and `docs/BUILD_PLAN_24H.md` / `docs/PITCH_AND_QA.md` when features change) before finishing your turn/session:**
   - Mark completed items `[x]` in `docs/HANDOFF.md` and `docs/BUILD_PLAN_24H.md`, keep `docs/PITCH_AND_QA.md` aligned with real implemented behavior, clear/update the **Ownership Lock**, and state the exact next step—then include doc updates in your commit and `git push`.
5. **Never commit secrets or generated artifacts:**
   - Never commit `.env`, `.env.local`, `local_storage/`, `.venv/`, `node_modules/`, or `.next/`.

---

## 5. Standard Prompt Template for New AI Agents
Copy-paste this when starting a new agent session:

> Read `AGENTS.md`, `docs/COLLAB_RULES.md`, `docs/HANDOFF.md`, `docs/SCHEMA.sql`, and `docs/API_CONTRACT.md` first.  
> Your owned scope for this session is: **[exact files/feature]**.  
> Do not modify files outside your scope or alter DB schemas/contracts without updating the docs.  
> After completing and verifying your step (`pytest` / `npm run build`), update `docs/HANDOFF.md`, commit with a conventional commit message, and push your branch.
