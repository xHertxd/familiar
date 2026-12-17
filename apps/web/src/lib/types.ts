export type PatientRow = {
  id: string;
  display_name: string;
  timezone: string;
  preferred_language: "en" | "hi";
  care_preferences?: Record<string, unknown>;
  role?: string;
  has_pin?: boolean;
  passkey_count?: number;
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
  label?: string;
  playback_url: string | null;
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
