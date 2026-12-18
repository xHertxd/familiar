export type SafePlace = {
  id: string;
  label: string;
  category: "home" | "safe_place" | "custom";
  address: string;
  lat: number;
  lng: number;
  is_home?: boolean;
};

export type CarePreferences = {
  font_scale?: "normal" | "large" | "xlarge";
  tts_rate?: number;
  auto_read_match?: boolean;
  safe_places?: SafePlace[];
};

export type PatientRow = {
  id: string;
  display_name: string;
  timezone: string;
  preferred_language: "en" | "hi";
  care_preferences?: CarePreferences;
  role?: string;
  has_pin?: boolean;
  passkey_count?: number;
};

export type FaceEnrolmentSample = {
  id: string;
  detector_score: number | null;
  created_at: string;
};

export type CaregiverPerson = {
  id: string;
  patient_id: string;
  display_name: string;
  relationship: string;
  introduction: string | null;
  conversation_prompt: string | null;
  private_notes: string | null;
  phonetic_aliases: string[];
  avatar_url: string | null;
  is_active: boolean;
  enrolment_count: number;
  enrolments?: FaceEnrolmentSample[];
  created_at: string;
  updated_at: string;
};

export type PatientPerson = {
  id: string;
  display_name: string;
  relationship: string;
  introduction: string | null;
  conversation_prompt: string | null;
  phonetic_aliases: string[];
  avatar_url: string | null;
  recordings: Array<{
    id: string;
    title: string;
    duration_seconds: number | null;
    label: string;
    playback_url: string | null;
  }>;
};

export type RecordingItem = {
  id: string;
  patient_id?: string;
  person_profile_id: string | null;
  person_name?: string | null;
  person_relationship?: string | null;
  title: string;
  mime_type: string;
  duration_seconds: number | null;
  is_reassurance?: boolean;
  label?: string;
  playback_url: string | null;
  created_at: string;
};

export type MemoryMoment = {
  id: string;
  patient_id?: string;
  person_profile_id: string | null;
  recording_id: string | null;
  title: string;
  story_text: string;
  photo_url: string | null;
  person_name?: string | null;
  person_relationship?: string | null;
  recording_title?: string | null;
  playback_url?: string | null;
  created_at: string;
};

export type VoiceDropIn = {
  id: string;
  recording_id: string;
  title: string;
  sender_name: string;
  label: string;
  playback_url: string | null;
  created_at: string;
};

export type CaregiverReminder = {
  id: string;
  patient_id: string;
  person_profile_id?: string | null;
  person_name?: string | null;
  person_avatar_url?: string | null;
  title: string;
  instruction: string | null;
  time_of_day: string;
  timezone: string;
  recurrence_rule: "once" | "daily" | "weekdays" | "weekends" | "weekly";
  days_of_week: number[];
  start_date: string;
  status: "active" | "paused" | "archived";
};

export type ReminderEventRow = {
  id: string;
  reminder_id: string;
  scheduled_for: string;
  event_type: "scheduled" | "sent" | "acknowledged" | "dismissed" | "cancelled";
  actor_type: string;
  occurred_at: string;
};

export type PatientReminderOccurrence = {
  reminder_id: string;
  title: string;
  instruction: string | null;
  person_profile_id?: string | null;
  person_name?: string | null;
  person_relationship?: string | null;
  person_avatar_url?: string | null;
  time_of_day: string;
  timezone: string;
  recurrence_rule: string;
  scheduled_for: string;
  status: "scheduled" | "sent" | "acknowledged" | "dismissed" | "cancelled";
  is_due: boolean;
};

export type TrustedContact = {
  id: string;
  patient_id?: string;
  name: string;
  relationship: string;
  phone_number: string;
  is_primary: boolean;
  is_active?: boolean;
};

export type AuditEventRow = {
  id: string;
  patient_id: string;
  actor_id: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  change_summary: Record<string, unknown>;
  created_at: string;
};

export type VoiceCommandResponse = {
  intent:
    | "IDENTIFY_PERSON"
    | "PLAY_RECORDING"
    | "GET_NEXT_REMINDER"
    | "GET_TODAY_ROUTINE"
    | "NAVIGATE_HOME"
    | "REQUEST_HELP"
    | "UNKNOWN_INTENT";
  transcript: string;
  speech_text: string;
  action: {
    type: string;
    recording_id?: string;
    title?: string;
    playback_url?: string | null;
    reminder?: PatientReminderOccurrence;
    primary_contact?: TrustedContact | null;
  };
  requires_confirmation: boolean;
};

export type CaregiverSessionRow = {
  id: string;
  patient_id: string;
  device_label: string;
  expires_at: string;
  created_at: string;
};

export type CaregiverMemberRow = {
  id: string;
  patient_id: string;
  user_id: string;
  email: string | null;
  role: "primary_caregiver" | "caregiver";
  status: string;
  is_self?: boolean;
  created_at: string;
};

export type CaregiverDigestResponse = {
  patient: {
    id: string;
    display_name: string;
    timezone: string;
    preferred_language: "en" | "hi";
  };
  reminders_summary: {
    total_today: number;
    acknowledged_count: number;
    pending_count: number;
    overdue_count: number;
    occurrences: PatientReminderOccurrence[];
  };
  recent_help_requests: Array<{
    id: string;
    trigger_source: string;
    status: string;
    created_at: string;
  }>;
  recent_voice_interactions: Array<{
    id: string;
    input_mode: string;
    language: string | null;
    transcript_text: string | null;
    mapped_intent: string | null;
    confidence: number | null;
    was_resolved: boolean;
    latency_ms: number | null;
    created_at: string;
  }>;
};
