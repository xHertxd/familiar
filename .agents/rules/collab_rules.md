---
trigger: always_on
description: FAMILIAR (Memocare) multi-human and multi-agent collaboration, safety, and Git workflow rules.
---

# FAMILIAR (Memocare) — Multi-Human & Multi-Agent Collaboration Rules

1. **Mandatory Pre-Flight Reading:** Read `AGENTS.md`, `COLLAB_RULES.md` (and `docs/COLLAB_RULES.md`), `docs/HANDOFF.md`, `docs/SCHEMA.sql`, and `docs/API_CONTRACT.md` before editing code.
2. **Non-Negotiable Safety & Architecture Rules:**
   - Identity is never guessed (`MATCH`, `UNKNOWN`, `UNCERTAIN`, `NO_FACE`, `POOR_QUALITY`; only `MATCH` reveals a name; never pass face images to an LLM).
   - Backend enforces all RBAC (`403` for patient tokens on `/caregiver/*`).
   - `person_profiles.private_notes` must NEVER appear in any `/patient/*` payload.
   - Reminder `acknowledged` does NOT mean medication was taken; support `client_event_id` idempotency.
   - Raw camera recognition frames and voice command clips must be discarded immediately after inference.
   - `apps/web` must never import Supabase service-role keys or query Postgres directly.
3. **Contract-First & Shared-File Discipline:** Do not silently alter `docs/SCHEMA.sql` or `docs/API_CONTRACT.md`. Avoid simultaneous edits to shared glue files.
4. **Mandatory Git Verification & Handoff:** Run `pytest -v` (backend) and `npm run build` (frontend) before committing. Use atomic conventional commits (`feat(api): ...`, `feat(web): ...`, `docs: ...`), update `docs/HANDOFF.md`, `docs/BUILD_PLAN_24H.md`, `docs/PITCH_AND_QA.md`, and `Familiar.md`, and never commit `.env`, `.env.local`, `local_storage/`, `.venv/`, `node_modules/`, or `.next/`.
