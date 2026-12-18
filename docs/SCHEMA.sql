-- ============================================================================
-- FAMILIAR (Memocare) — PostgreSQL / Supabase Schema (v0.1)
-- Compatible with Supabase Postgres and standard PostgreSQL 15+
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. Core Identity & Access Tables
-- ----------------------------------------------------------------------------

CREATE TABLE patients (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    display_name       TEXT NOT NULL CHECK (char_length(trim(display_name)) > 0),
    timezone           TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    preferred_language TEXT NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi')),
    care_preferences   JSONB NOT NULL DEFAULT '{"tts_rate": 0.95, "auto_read_match": true, "font_scale": "large"}'::jsonb,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Links authenticated caregiver users (e.g. Supabase auth.users.id) to patients.
-- Stores hashed quick-unlock PIN and brute-force lockout counters.
CREATE TABLE caregiver_memberships (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id          UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    user_id             UUID NOT NULL,
    role                TEXT NOT NULL DEFAULT 'primary_caregiver'
                            CHECK (role IN ('primary_caregiver', 'caregiver')),
    status              TEXT NOT NULL DEFAULT 'active'
                            CHECK (status IN ('active', 'revoked')),
    pin_hash            TEXT,
    pin_failed_attempts INT NOT NULL DEFAULT 0 CHECK (pin_failed_attempts >= 0),
    pin_locked_until    TIMESTAMPTZ,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (patient_id, user_id)
);

CREATE INDEX idx_caregiver_memberships_user ON caregiver_memberships(user_id) WHERE status = 'active';

-- WebAuthn / Passkey public keys for OS biometric quick unlock (Touch ID, Face ID, Windows Hello).
-- Raw biometric data is never stored or transmitted.
CREATE TABLE webauthn_credentials (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id        UUID NOT NULL,
    credential_id  TEXT NOT NULL UNIQUE,
    public_key     TEXT NOT NULL,
    sign_count     BIGINT NOT NULL DEFAULT 0 CHECK (sign_count >= 0),
    device_name    TEXT,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_used_at   TIMESTAMPTZ
);

CREATE INDEX idx_webauthn_user ON webauthn_credentials(user_id);

-- Scoped patient-mode browser/tablet sessions issued by an authorised caregiver.
CREATE TABLE patient_sessions (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id    UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    token_hash    TEXT NOT NULL UNIQUE,
    device_label  TEXT NOT NULL DEFAULT 'Patient Device',
    created_by    UUID NOT NULL,
    expires_at    TIMESTAMPTZ NOT NULL,
    revoked_at    TIMESTAMPTZ,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_patient_sessions_active ON patient_sessions(patient_id) WHERE revoked_at IS NULL;

-- ----------------------------------------------------------------------------
-- 2. Trusted Contacts & Familiar People
-- ----------------------------------------------------------------------------

CREATE TABLE trusted_contacts (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id    UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    name          TEXT NOT NULL CHECK (char_length(trim(name)) > 0),
    relationship  TEXT NOT NULL CHECK (char_length(trim(relationship)) > 0),
    phone_number  TEXT NOT NULL CHECK (char_length(trim(phone_number)) >= 3),
    is_primary    BOOLEAN NOT NULL DEFAULT false,
    is_active     BOOLEAN NOT NULL DEFAULT true,
    created_by    UUID NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_trusted_contacts_patient ON trusted_contacts(patient_id) WHERE is_active = true;

CREATE TABLE person_profiles (
    id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id           UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    display_name         TEXT NOT NULL CHECK (char_length(trim(display_name)) > 0),
    relationship         TEXT NOT NULL CHECK (char_length(trim(relationship)) > 0),
    introduction         TEXT,
    conversation_prompt  TEXT,
    private_notes        TEXT, -- Caregiver-only: NEVER exposed on /patient/* endpoints
    phonetic_aliases     TEXT[] NOT NULL DEFAULT '{}', -- Helps match Hindi/English STT variants
    avatar_storage_path  TEXT, -- Optional private object path
    is_active            BOOLEAN NOT NULL DEFAULT true,
    created_by           UUID NOT NULL,
    created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_person_profiles_patient ON person_profiles(patient_id) WHERE is_active = true;

-- Stores 512-d normalized face embeddings (no raw enrolment camera frames).
CREATE TABLE face_enrolments (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    person_profile_id  UUID NOT NULL REFERENCES person_profiles(id) ON DELETE CASCADE,
    patient_id         UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    embedding          DOUBLE PRECISION[] NOT NULL CHECK (array_length(embedding, 1) = 512),
    model_version      TEXT NOT NULL,
    detector_score     DOUBLE PRECISION NOT NULL CHECK (detector_score >= 0.0 AND detector_score <= 1.0),
    quality_metrics    JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by         UUID NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at         TIMESTAMPTZ
);

CREATE INDEX idx_face_enrolments_active ON face_enrolments(patient_id, model_version) WHERE revoked_at IS NULL;

-- ----------------------------------------------------------------------------
-- 3. Familiar Voices (Recordings)
-- ----------------------------------------------------------------------------

CREATE TABLE recordings (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id         UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    person_profile_id  UUID REFERENCES person_profiles(id) ON DELETE SET NULL,
    title              TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
    storage_path       TEXT NOT NULL,
    mime_type          TEXT NOT NULL DEFAULT 'audio/webm',
    duration_seconds   INT CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
    is_reassurance     BOOLEAN NOT NULL DEFAULT false,
    is_active          BOOLEAN NOT NULL DEFAULT true,
    created_by         UUID NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_recordings_patient ON recordings(patient_id) WHERE is_active = true;

-- ----------------------------------------------------------------------------
-- 4. Reminders & Routine Tracking
-- ----------------------------------------------------------------------------

CREATE TABLE reminders (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id         UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    person_profile_id  UUID REFERENCES person_profiles(id) ON DELETE SET NULL,
    title              TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
    instruction      TEXT,
    time_of_day      TIME NOT NULL,
    timezone         TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    recurrence_rule  TEXT NOT NULL DEFAULT 'daily'
                         CHECK (recurrence_rule IN ('once', 'daily', 'weekdays', 'weekends', 'weekly')),
    days_of_week     SMALLINT[] NOT NULL DEFAULT '{}', -- 0=Mon..6=Sun when recurrence_rule='weekly'
    start_date       DATE NOT NULL DEFAULT CURRENT_DATE,
    status           TEXT NOT NULL DEFAULT 'active'
                         CHECK (status IN ('active', 'paused', 'archived')),
    created_by       UUID NOT NULL,
    updated_by       UUID NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_reminders_patient ON reminders(patient_id) WHERE status = 'active';

-- Explicit state tracking; 'acknowledged' NEVER represents medication intake.
-- client_event_id ensures offline PWA outbox retries are safely idempotent.
CREATE TABLE reminder_events (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reminder_id      UUID NOT NULL REFERENCES reminders(id) ON DELETE CASCADE,
    patient_id       UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    scheduled_for    TIMESTAMPTZ NOT NULL,
    event_type       TEXT NOT NULL
                         CHECK (event_type IN ('scheduled', 'sent', 'acknowledged', 'dismissed', 'cancelled')),
    actor_type       TEXT NOT NULL DEFAULT 'patient'
                         CHECK (actor_type IN ('system', 'patient', 'caregiver')),
    actor_id         UUID,
    client_event_id  UUID UNIQUE,
    occurred_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_reminder_events_lookup ON reminder_events(patient_id, reminder_id, scheduled_for);

-- ----------------------------------------------------------------------------
-- 5. Audit Log & Privacy-Safe Operational Telemetry
-- ----------------------------------------------------------------------------

-- Append-only caregiver action audit log (no raw audio or face images).
CREATE TABLE audit_events (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id      UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    actor_id        UUID NOT NULL,
    action          TEXT NOT NULL,
    resource_type   TEXT NOT NULL,
    resource_id     UUID,
    change_summary  JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_events_patient ON audit_events(patient_id, created_at DESC);

-- Tracks recognition scores, thresholds, and latency for FAR/FRR tuning (no images).
CREATE TABLE recognition_attempts (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id          UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    matched_profile_id  UUID REFERENCES person_profiles(id) ON DELETE SET NULL,
    result_state        TEXT NOT NULL
                            CHECK (result_state IN ('MATCH', 'UNKNOWN', 'UNCERTAIN', 'NO_FACE', 'POOR_QUALITY')),
    top_score           DOUBLE PRECISION,
    second_score        DOUBLE PRECISION,
    margin              DOUBLE PRECISION,
    quality_metrics     JSONB NOT NULL DEFAULT '{}'::jsonb,
    model_version       TEXT NOT NULL,
    threshold_used      DOUBLE PRECISION NOT NULL,
    latency_ms          INT NOT NULL CHECK (latency_ms >= 0),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_recognition_attempts_patient ON recognition_attempts(patient_id, created_at DESC);

-- Tracks voice/text intent resolution without storing raw audio clips.
CREATE TABLE voice_interactions (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id       UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    input_mode       TEXT NOT NULL CHECK (input_mode IN ('voice', 'text', 'quick_tap')),
    language         TEXT,
    transcript_text  TEXT,
    mapped_intent    TEXT NOT NULL CHECK (mapped_intent IN (
                         'IDENTIFY_PERSON',
                         'PLAY_RECORDING',
                         'GET_NEXT_REMINDER',
                         'GET_TODAY_ROUTINE',
                         'NAVIGATE_HOME',
                         'REQUEST_HELP',
                         'UNKNOWN_INTENT'
                     )),
    confidence       DOUBLE PRECISION,
    stt_provider     TEXT,
    latency_ms       INT CHECK (latency_ms IS NULL OR latency_ms >= 0),
    was_resolved     BOOLEAN NOT NULL DEFAULT false,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_voice_interactions_patient ON voice_interactions(patient_id, created_at DESC);

-- Logs "I need help" activations and confirmations.
CREATE TABLE help_requests (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id       UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    contact_id       UUID REFERENCES trusted_contacts(id) ON DELETE SET NULL,
    trigger_source   TEXT NOT NULL CHECK (trigger_source IN ('button', 'voice')),
    status           TEXT NOT NULL CHECK (status IN ('initiated', 'confirmed', 'cancelled')),
    client_event_id  UUID UNIQUE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_help_requests_patient ON help_requests(patient_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. Digital Life Story / Memory Moments (Reminiscence Therapy)
-- ----------------------------------------------------------------------------

CREATE TABLE memory_moments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    patient_id          UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
    person_profile_id   UUID REFERENCES person_profiles(id) ON DELETE SET NULL,
    recording_id        UUID REFERENCES recordings(id) ON DELETE SET NULL,
    title               TEXT NOT NULL CHECK (char_length(trim(title)) > 0),
    story_text          TEXT NOT NULL CHECK (char_length(trim(story_text)) > 0),
    photo_storage_path  TEXT,
    is_active           BOOLEAN NOT NULL DEFAULT true,
    created_by          UUID NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_memory_moments_patient ON memory_moments(patient_id) WHERE is_active = true;
