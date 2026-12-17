---
title: FAMILIAR API
emoji: 🧠
colorFrom: teal
colorTo: slate
sdk: docker
app_port: 7860
---

# FAMILIAR (Memocare) — FastAPI Backend

Authoritative FastAPI backend for FAMILIAR (auth, RBAC, InsightFace 3-state face recognition, Groq Whisper + LLM voice assistant, and Supabase Postgres/Storage).

## Hugging Face Spaces Setup
1. Create a **Docker** Space on Hugging Face (`https://huggingface.co/new-space`).
2. Push the `apps/api` directory to your Space repo (e.g., `git subtree push --prefix apps/api <space-remote> main`).
3. Add your secrets/variables in **Space Settings → Variables and secrets**:
   - `APP_ENV=production`
   - `APP_SECRET_KEY`
   - `CORS_ORIGINS=http://localhost:3000,https://<your-worker>.workers.dev`
   - `DATABASE_URL`
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_JWT_SECRET`
   - `SUPABASE_STORAGE_BUCKET=familiar-media`
   - `STORAGE_BACKEND=supabase`
   - `GROQ_API_KEY`
4. Verify `https://<your-space>.hf.space/api/v1/health` returns `{"status": "ok"}`.
5. Set `NEXT_PUBLIC_API_BASE_URL=https://<your-space>.hf.space/api/v1` in Cloudflare Workers Build Variables and redeploy.
