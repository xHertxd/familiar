# FAMILIAR (Memocare) — API Contract (v0.1)

Base URL: `/api/v1`  
All endpoints except `/health` and `/auth/*` require a valid Bearer token (`Caregiver JWT` or `Patient Session Token`).

---

## 1. Auth & Mode Switching (`/auth`)

| Method | Path | Caller | Purpose |
|---|---|---|---|
| `GET` | `/health` | Public | Returns DB + face model readiness (`200 OK`) |
| `POST` | `/auth/caregiver/signup` | Public | Create caregiver account + initial patient profile |
| `POST` | `/auth/caregiver/login` | Public | Email/password login → Caregiver JWT |
| `POST` | `/auth/caregiver/refresh` | Public | Exchange refresh token for fresh Caregiver JWT |
| `POST` | `/auth/caregiver/recover` | Public | Send Supabase password reset email (rate-limited) |
| `POST` | `/auth/caregiver/pin` | Caregiver | Set or update 4–6 digit quick-unlock PIN |
| `POST` | `/auth/caregiver/unlock` | Paired Device | Verify PIN (rate-limited) + `patient_id` → fresh Caregiver JWT |
| `POST` | `/auth/webauthn/register/options` | Caregiver | Start OS biometric passkey registration |
| `POST` | `/auth/webauthn/register/verify` | Caregiver | Save verified WebAuthn credential |
| `POST` | `/auth/webauthn/unlock/options` | Paired Device | Get biometric challenge for Caregiver unlock |
| `POST` | `/auth/webauthn/unlock/verify` | Paired Device | Verify biometric signature → fresh Caregiver JWT |

---

## 2. Caregiver Endpoints (`/caregiver`) — **Caregiver JWT Required**

Any request using a Patient Session Token receives `403 Forbidden`.  
Every mutation writes an entry to `audit_events`.

### Patient, Co-Caregivers & Mode Setup
- `GET /caregiver/patients` — List patients accessible to this caregiver.
- `POST /caregiver/patients` — Create a new patient profile (caller becomes `primary_caregiver`).
- `PATCH /caregiver/patients/{patient_id}` — Update `display_name`, `timezone`, `preferred_language`, `care_preferences`.
- `DELETE /caregiver/patients/{patient_id}` — Permanently delete patient, cascaded DB records, and private media (`primary_caregiver` only).
- `GET /caregiver/patients/{patient_id}/caregivers` — List active co-caregivers for this patient.
- `POST /caregiver/patients/{patient_id}/caregivers` — Grant caregiver access to an existing caregiver account by email (`primary_caregiver` only).
- `DELETE /caregiver/caregivers/{membership_id}` — Revoke co-caregiver access (`primary_caregiver` only).
- `GET /caregiver/patients/{patient_id}/patient-sessions` — List active paired Patient Mode device sessions.
- `POST /caregiver/patients/{patient_id}/patient-session` — Issue a scoped `patient`-role session token for Patient Mode.
- `DELETE /caregiver/patient-sessions/{session_id}` — Revoke an active patient session.

### Trusted People & Face Enrolment
- `GET /caregiver/patients/{patient_id}/people` — List all profiles (includes `private_notes` and enrolment count).
- `POST /caregiver/patients/{patient_id}/people` — Create `person_profile`.
- `PATCH /caregiver/people/{person_id}` — Edit fields, `phonetic_aliases`, `private_notes`, or `is_active`.
- `DELETE /caregiver/people/{person_id}` — Soft-deactivate or delete profile + revoke active face enrolments.
- `POST /caregiver/people/{person_id}/enrolment` — Multipart upload (1–3 photos) → quality check + extract embedding → store in `face_enrolments` (discards raw frames; optional avatar crop if `save_avatar=true`).
- `DELETE /caregiver/enrolments/{enrolment_id}` — Revoke a specific face enrolment.

### Familiar Voices (Recordings) & Memory Moments
- `GET /caregiver/patients/{patient_id}/recordings` — List all recordings + signed playback URLs (`is_reassurance` included).
- `POST /caregiver/patients/{patient_id}/recordings` — Multipart audio upload (`title`, optional `person_profile_id`, `duration_seconds`, `is_dropin`, `is_reassurance`).
- `PATCH /caregiver/recordings/{recording_id}/reassurance` — Pin or unpin a recording as the 1-tap Calm Reassurance message.
- `POST /caregiver/recordings/{recording_id}/dropin` — Push an instant SSE Drop-In notification to Patient Mode.
- `DELETE /caregiver/recordings/{recording_id}` — Deactivate & remove recording from storage.
- `GET /caregiver/patients/{patient_id}/moments` — List active Digital Life Story Memory Moments.
- `POST /caregiver/patients/{patient_id}/moments` — Create declarative Memory Moment (`title`, `story_text`, optional photo, person, and recording).
- `DELETE /caregiver/moments/{moment_id}` — Deactivate & delete Memory Moment photo from storage.

### Reminders & Trusted Contacts
- `GET /caregiver/patients/{patient_id}/reminders` — List reminders + recent `reminder_events`.
- `POST /caregiver/patients/{patient_id}/reminders` — Create reminder.
- `PATCH /caregiver/reminders/{reminder_id}` — Edit schedule, instruction, or pause/resume.
- `DELETE /caregiver/reminders/{reminder_id}` — Archive/delete reminder.
- `GET /caregiver/patients/{patient_id}/contacts` — List trusted contacts.
- `POST /caregiver/patients/{patient_id}/contacts` — Add trusted contact.
- `PATCH /caregiver/contacts/{contact_id}` — Edit / deactivate trusted contact.

### Audit, Digest & Evaluation Telemetry
- `GET /caregiver/patients/{patient_id}/audit` — Chronological `audit_events`.
- `GET /caregiver/patients/{patient_id}/telemetry/recognition` — Aggregated `MATCH`/`UNKNOWN`/`UNCERTAIN` stats & average latency.
- `GET /caregiver/patients/{patient_id}/digest` — Daily summary of reminders, help requests, and voice queries.

---

## 3. Patient Endpoints (`/patient`) — **Patient Token (or Caregiver Test)**

All responses automatically strip `private_notes` and inactive items (`is_active = false`).

### Profile, Live Stream & Approved People
- `GET /patient/profile` — Patient display name, language, `care_preferences`, and active primary trusted contact.
- `GET /patient/stream` — Server-Sent Events (SSE) push stream for live caregiver updates and Voice Drop-Ins.
- `GET /patient/people` — Active approved `person_profiles` (name, relationship, intro, prompt, avatar signed URL, linked recording IDs) — **for offline IndexedDB sync & browsing**.

### Face Recognition (`Who is this?`)
- `POST /patient/recognition` — Multipart single camera frame (max 5 MB).
  - **Response (`200 OK`):**
    ```json
    {
      "state": "MATCH",
      "message": "This is Rahul, your son.",
      "person": {
        "id": "...",
        "display_name": "Rahul",
        "relationship": "Son",
        "introduction": "Rahul lives nearby and visits on Sundays.",
        "conversation_prompt": "You both enjoy talking about cricket.",
        "recordings": [{ "id": "...", "title": "Hello from Rahul" }]
      }
    }
    ```
  - When `state` is `UNKNOWN` or `UNCERTAIN`: `person` is `null` and `message` is neutral (e.g., `"I'm not sure who this is."`).
  - When `state` is `NO_FACE` or `POOR_QUALITY`: `person` is `null` with a simple camera/lighting hint.

### Familiar Voices & Memory Moments
- `GET /patient/recordings` — Active approved recordings with short-lived signed playback URLs + explicit label `"Recorded voice message"` + pinned `reassurance_recording`.
- `GET /patient/moments` — Caregiver-curated declarative Digital Life Story cards (`photo_url`, `title`, `story_text`, optional linked audio).

### Reminders
- `GET /patient/reminders` — Today's calculated occurrences (including optional linked `person_avatar_url` & `person_name`) + next due reminder + current event status (`scheduled`/`sent`/`acknowledged`/`dismissed`).
- `POST /patient/reminders/{reminder_id}/events` — Record `sent`, `acknowledged`, or `dismissed` with `client_event_id` (UUID) for idempotent offline sync.

### Voice Assistant & Help
- `POST /patient/voice` — Accepts either audio file (`audio/webm` / `audio/wav`, max 10s) OR `text` fallback.
  - **Response (`200 OK`):**
    ```json
    {
      "intent": "PLAY_RECORDING",
      "transcript": "Play Rahul's message",
      "speech_text": "Here is a recorded message from Rahul.",
      "action": {
        "type": "PLAY_RECORDING",
        "recording_id": "...",
        "playback_url": "..."
      },
      "requires_confirmation": false
    }
    ```
- `POST /patient/help-request` — Logs `initiated`, `confirmed`, or `cancelled` (with `client_event_id`). When `confirmed`, returns primary `trusted_contact` details for dialing.

---

## 4. Standard Error Shape

All `4xx`/`5xx` errors return predictable JSON (never raw stack traces or secrets):

```json
{
  "error": {
    "code": "FORBIDDEN_CAREGIVER_ONLY",
    "message": "This action requires an authorised caregiver."
  }
}
```
