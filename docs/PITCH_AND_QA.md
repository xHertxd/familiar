# FAMILIAR (Memocare) — Pitch & Judge Q&A Prep Sheet

**Purpose:** Read this before presenting so you can explain every technical, AI, security, and safety decision clearly under pressure. *(Updated side-by-side as new blocks ship.)*

---

## 1. The 30-Second Pitch
> **FAMILIAR** is a voice-first assistive companion for people living with Alzheimer's disease and their caregivers. When a patient points the camera at someone and taps **"Who is this?"**, a dedicated facial-recognition AI checks whether it's a verified match—and if uncertain, it **never guesses**. On a verified match, it gently shares caregiver-approved context (*"This is Rahul, your son. You both enjoy talking about cricket."*) and lets them play recorded family voice messages, check daily reminders, or ask simple questions in English or Hindi—while locking all edits behind caregiver-only backend permissions.

---

## 2. Architecture Summary (In Plain English)
- **Responsive Web App (Next.js + TypeScript + Tailwind):** One codebase working on phones, tablets, and laptops, with an offline-friendly PWA layer.
- **Authoritative Backend (FastAPI, Python 3.11):** Handles all business logic, RBAC enforcement, face embeddings, audio signed URLs, and AI calls. Next.js **never** touches the database directly.
- **Database & Private Storage (Supabase Postgres + Private Bucket `familiar-media`):** Stores 14 normalized tables, 512-d mathematical face embeddings, and private voice recordings served via short-lived signed URLs.

---

## 3. The 3-Layer AI Stack (And Why We Chose Each)

1. **Vision AI — InsightFace (`SCRFD` + `ArcFace` via ONNX Runtime):**
   - Runs locally on CPU inside FastAPI (~60–150 ms, zero third-party face API needed).
   - Converts a single captured frame into a **512-d normalized embedding** and compares cosine similarity against enrolled embeddings.
   - Enforces **strict state separation**: `MATCH`, `UNKNOWN`, `UNCERTAIN`, `NO_FACE`, `POOR_QUALITY`.
2. **Speech AI — Groq `whisper-large-v3-turbo`:**
   - Transcribes short push-to-talk audio clips in **English, Hindi, and Hinglish** (~300 ms).
3. **Language AI — Groq `openai/gpt-oss-20b` (Constrained & Fact-Grounded) + Rule Fallback:**
   - Only maps speech into **6 fixed intents** (`IDENTIFY_PERSON`, `PLAY_RECORDING`, `GET_NEXT_REMINDER`, `GET_TODAY_ROUTINE`, `REQUEST_HELP`, `UNKNOWN_INTENT`) and phrases short, calm replies **strictly from database records**.
   - If internet or Groq fails, deterministic keyword/fuzzy matching (`phonetic_aliases`) takes over seamlessly.

---

## 4. Top Judge Questions & Exact Answers

### Q1: "Why didn't you just send the camera photo to GPT-4o / Gemini Vision to recognize faces?"
**Answer:** General-purpose multimodal LLMs are not biometric matchers—they hallucinate names or force guesses on similar-looking people. Our dedicated **SCRFD + ArcFace** pipeline outputs deterministic cosine similarity scores so we can enforce a hard `T_MATCH` threshold and `T_MARGIN` gap between the top-1 and top-2 candidates. If there's any doubt, we return `UNCERTAIN` (*"I'm not sure who this is"*) rather than lying to an Alzheimer's patient.

### Q2: "What happens if the patient accidentally taps delete or opens DevTools in Patient Mode?"
**Answer:** Switching from Caregiver Mode to Patient Mode **deletes the caregiver JWT** from the browser and issues an opaque, patient-scoped token (`pat_...`) stored hashed in `patient_sessions`. Every `/caregiver/*` endpoint checks `ctx.role == "caregiver"` on the server and returns **`403 Forbidden`** to patient tokens—even via direct `curl` or API requests. Returning to Caregiver Mode requires backend verification (PIN hash with 5-attempt lockout, email/password, or WebAuthn passkey).

### Q3: "How do you handle privacy and sensitive biometric data?"
**Answer:**
- **Zero raw camera scan retention:** Frames sent to `/patient/recognition` are processed in memory and discarded immediately—never saved to disk or logged.
- **Zero raw voice-command retention:** Push-to-talk clips go straight to STT and are discarded; only the transcript and intent metadata are logged for quality tuning.
- **Embeddings, not raw photos:** `face_enrolments` stores mathematical 512-d vectors (`DOUBLE PRECISION[]`), and any optional profile avatars or family recordings live in a **private** storage bucket (`public: false`) accessed only via short-lived signed URLs.
- **Private caregiver notes:** `person_profiles.private_notes` is stripped at the backend from all `/patient/*` endpoints.

### Q4: "Does tapping 'Got it' on a reminder confirm the patient took their medicine?"
**Answer:** **No—and that's a deliberate safety rule.** In `reminder_events`, our states distinguish `scheduled`, `sent`, `acknowledged`, and `dismissed`. Tapping "Got it" only logs that the patient *saw/acknowledged* the prompt. Claiming a screen tap proves pill intake is clinically unsafe; real intake verification would require separate caregiver confirmation or hardware sensing outside MVP scope.

### Q5: "How does your app avoid upsetting or gaslighting the patient?"
**Answer:** Prompts are phrased gently and neutrally: *"This is Rahul, your son. You both enjoy talking about cricket."* It **never** says *"You remember Rahul, right?"*, never fabricates memories, never implies a pre-recorded voice clip is a live phone call (explicitly labelled *"Recorded message"*), and never auto-plays emotional audio without deliberate patient action.

### Q6: "What happens if there is no internet?"
**Answer:** The PWA caches approved person profiles, family voice recordings, and today's reminder schedule in IndexedDB/Cache Storage so patients can still browse saved people, listen to recorded voices, use browser TTS, and acknowledge reminders (queued via `client_event_id` for idempotent sync on reconnect). Cloud-only features (Face Recognition, Groq STT, Caregiver writes) gracefully disable with a calm message instead of crashing or faking saves.

### Q7: "How do you measure if face recognition is actually accurate?"
**Answer:** Every scan logs **metadata only** (no images) to `recognition_attempts`: `result_state`, `top_score`, `second_score`, `margin`, brightness/blur metrics, `model_version`, `threshold_used`, and `latency_ms`. This lets us measure False Acceptance Rate (FAR) vs. False Rejection Rate (FRR) across lighting conditions and tune thresholds empirically—prioritizing **zero wrong identity announcements** over maximizing match rate.

### Q8: "What about 'I need help'—is this an emergency 911/112 replacement?"
**Answer:** No, we explicitly state it is not an emergency service. When the patient asks for help or taps **I Need Help**, the app shows their caregiver-configured `trusted_contact` and **always requires an explicit confirmation step** before initiating a call or logging `confirmed` in `help_requests`.

### Q9: "Till what stage of Alzheimer's is FAMILIAR valid, and what clinical research backs your features?"
**Answer:**
- **Stage scope:** Built for **MCI, Mild (early), and Early-Moderate** Alzheimer's—supporting independent use early on and shifting to caregiver-mediated prompts (Voice Drop-Ins, 1-tap Reassurance) in moderate stages. We explicitly state it is **not** designed for late/severe self-use.
- **Clinical grounding:** Our **Day Clock** header addresses temporal disorientation and sundowning; **Memory Moments** and **Calm Reassurance** apply **Individual Reminiscence Therapy** (*Woods et al., Cochrane 2018*, 22 RCTs, 1,972 patients) and **Digital Life Story** principles—using warm, declarative stories and familiar voices rather than harsh *"50 First Dates"*-style reality orientation, while never claiming to cure or reverse dementia.

---

## 5. Current Implementation Status (Live Check)
- **Built & Verified (Blocks 1–6 Complete):**
  - Architecture + 15-table Supabase Postgres schema + private `familiar-media` bucket + FastAPI auth/PIN/WebAuthn passkey/password recovery/RBAC/rate-limit/storage foundation.
  - Multi-patient & Co-Caregiver access control (`primary_caregiver` invite/revoke + full patient account/media erasure), `person_profiles`, `recordings` (with Drop-Ins & Calm Reassurance pin), `memory_moments`, `reminders` (with optional caregiver portrait), `trusted_contacts`, Daily Digest, and `audit_events`.
  - InsightFace (`buffalo_sc`) 3-state pipeline + Groq Whisper & grounded `openai/gpt-oss-20b` Voice AI.
  - Patient Mode screens (**Day Clock** header, `Who is this?`, `Memory Moments`, 1-tap `Calm Reassurance`, `Familiar Voices`, permanent urgency `RemindersSidebar` with chime/snooze/browser `Notification` alerts, `I Need Help` confirmation, English + Hindi UI, `How to Use`) + PWA manifest, Service Worker, and IndexedDB offline audio/moments/reminder outbox sync.
  - `pytest` (**23/23 passing**), `npm run lint` (**0 errors**), and `npm run build` (**14/14 static routes**) verified.
