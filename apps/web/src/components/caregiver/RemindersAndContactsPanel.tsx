"use client";

import { FormEvent, useState } from "react";
import { apiFetch } from "@/lib/api";
import type {
  CaregiverPerson,
  CaregiverReminder,
  ReminderEventRow,
  TrustedContact,
} from "@/lib/types";

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const RECURRENCE_OPTIONS: Array<{
  value: CaregiverReminder["recurrence_rule"];
  label: string;
}> = [
  { value: "daily", label: "Daily" },
  { value: "once", label: "Once" },
  { value: "weekdays", label: "Weekdays" },
  { value: "weekends", label: "Weekends" },
  { value: "weekly", label: "Weekly Mon–Sun" },
];

type RemindersProps = {
  patientId: string;
  patientTimezone: string;
  people: CaregiverPerson[];
  reminders: CaregiverReminder[];
  recentEvents: ReminderEventRow[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
};

export function RemindersPanel({
  patientId,
  patientTimezone,
  people,
  reminders,
  recentEvents,
  onRefresh,
  onError,
  onNotice,
}: RemindersProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [instruction, setInstruction] = useState("");
  const [personId, setPersonId] = useState("");
  const [timeOfDay, setTimeOfDay] = useState("09:00");
  const [recurrence, setRecurrence] = useState<CaregiverReminder["recurrence_rule"]>("daily");
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([0, 2, 4]);
  const [saving, setSaving] = useState(false);

  function resetForm() {
    setEditingId(null);
    setTitle("");
    setInstruction("");
    setPersonId("");
    setTimeOfDay("09:00");
    setRecurrence("daily");
    setDaysOfWeek([0, 2, 4]);
  }

  function startEdit(r: CaregiverReminder) {
    setEditingId(r.id);
    setTitle(r.title);
    setInstruction(r.instruction || "");
    setPersonId(r.person_profile_id || "");
    setTimeOfDay(r.time_of_day.slice(0, 5));
    setRecurrence(r.recurrence_rule);
    setDaysOfWeek(r.days_of_week || []);
  }

  function toggleDay(dayIdx: number) {
    setDaysOfWeek((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx]
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    onError("");
    try {
      const payload = {
        title,
        instruction: instruction || null,
        person_profile_id: personId || null,
        time_of_day: timeOfDay,
        timezone: patientTimezone || "Asia/Kolkata",
        recurrence_rule: recurrence,
        days_of_week: recurrence === "weekly" ? daysOfWeek : [],
      };
      if (editingId) {
        await apiFetch(`/caregiver/reminders/${editingId}`, {
          method: "PATCH",
          authMode: "caregiver",
          body: JSON.stringify(payload),
        });
        onNotice(`Updated reminder "${title}".`);
      } else {
        await apiFetch(`/caregiver/patients/${patientId}/reminders`, {
          method: "POST",
          authMode: "caregiver",
          body: JSON.stringify(payload),
        });
        onNotice("Reminder created.");
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save reminder.");
    } finally {
      setSaving(false);
    }
  }

  async function handleTogglePause(r: CaregiverReminder) {
    onError("");
    const nextStatus = r.status === "active" ? "paused" : "active";
    try {
      await apiFetch(`/caregiver/reminders/${r.id}`, {
        method: "PATCH",
        authMode: "caregiver",
        body: JSON.stringify({ status: nextStatus }),
      });
      onNotice(`Reminder ${nextStatus === "active" ? "resumed" : "paused"}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to update reminder.");
    }
  }

  async function handleArchive(r: CaregiverReminder) {
    onError("");
    try {
      await apiFetch(`/caregiver/reminders/${r.id}`, {
        method: "DELETE",
        authMode: "caregiver",
      });
      onNotice(`Archived "${r.title}".`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to archive reminder.");
    }
  }

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Desktop Header (Stitch DesktopCaregiverReminders.html) */}
      <header className="hidden md:flex flex-wrap items-center justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">
            Daily Reminders &amp; Alerts
          </h1>
          <p className="font-body text-body-md text-on-surface-muted">
            Schedule calm daily routines. Confirming a reminder shows it was seen, not that medication was taken.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[410px_1fr] gap-gutter-lg items-start">
      {/* Create Reminder Form (Stitch mobile_basic_create_reminder + desktop_caregiver_create_reminder) */}
      <form
        onSubmit={handleSubmit}
        className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-on-surface">
            {editingId ? "Edit Reminder" : "Create Reminder"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="font-label text-label-sm text-primary hover:underline"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">Reminder Title *</span>
          <input
            type="text"
            required
            placeholder="e.g. Morning Hydration"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">Time *</span>
          <input
            type="time"
            required
            value={timeOfDay}
            onChange={(e) => setTimeOfDay(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          />
        </label>

        {/* Repeat Chips */}
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">Repeat</span>
          <div className="flex flex-wrap gap-gutter-xs">
            {RECURRENCE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setRecurrence(opt.value)}
                className={`min-h-[40px] px-gutter-md rounded-sm font-label text-label-sm transition-colors ${
                  recurrence === opt.value
                    ? "bg-primary text-on-primary"
                    : "bg-surface border border-outline-variant text-on-surface"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {recurrence === "weekly" && (
          <div className="flex flex-wrap gap-gutter-xs">
            {DAY_LABELS.map((lbl, idx) => (
              <button
                key={lbl}
                type="button"
                onClick={() => toggleDay(idx)}
                className={`min-h-[36px] px-gutter-sm rounded-sm font-label text-label-sm ${
                  daysOfWeek.includes(idx)
                    ? "bg-primary text-on-primary"
                    : "bg-surface border border-outline-variant text-on-surface"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">
            Calm Spoken Prompt (optional)
          </span>
          <textarea
            rows={2}
            placeholder="e.g. Time for a glass of water, Dadaji."
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            className="p-gutter-sm bg-surface border border-outline-variant rounded-sm font-body text-body-sm"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">
            From Person (shows portrait)
          </span>
          <select
            value={personId}
            onChange={(e) => setPersonId(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          >
            <option value="">General reminder</option>
            {people
              .filter((p) => p.is_active)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name} ({p.relationship})
                </option>
              ))}
          </select>
        </label>

        <p className="font-body text-body-sm text-on-surface-muted bg-surface rounded-sm p-gutter-sm">
          Patient view always includes: &ldquo;Confirming does not mean medicine was taken.&rdquo;
        </p>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[52px] bg-primary text-on-primary rounded-full font-label text-label-lg disabled:opacity-60"
        >
          {saving ? "Saving..." : editingId ? "Save Changes" : "Save Reminder"}
        </button>
      </form>

      {/* Right Column: Scheduled Reminders + Recent Acknowledgements */}
      <div className="flex flex-col gap-gutter-md">
        <h3 className="font-headline text-headline-sm text-on-surface">
          Scheduled Reminders ({reminders.length})
        </h3>
        {reminders.length === 0 ? (
          <p className="bg-surface-elevated rounded-md border border-dashed border-outline p-gutter-lg text-center font-body text-body-sm text-on-surface-muted">
            No reminders configured yet.
          </p>
        ) : (
          <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden">
            {reminders.map((r) => (
              <article
                key={r.id}
                className="p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    <h4 className="font-headline text-headline-sm text-on-surface">{r.title}</h4>
                    {r.status === "paused" && (
                      <span className="px-gutter-sm py-gutter-xs bg-secondary-container rounded-sm font-label text-label-sm text-on-secondary-container">
                        Paused
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                    {r.time_of_day} · {r.recurrence_rule}
                  </p>
                  {r.instruction && (
                    <p className="mt-1 font-body text-body-sm text-on-surface">{r.instruction}</p>
                  )}
                  {r.person_name && (
                    <p className="mt-0.5 font-label text-label-sm text-primary">
                      Shows photo from: {r.person_name}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => startEdit(r)}
                    className="min-h-[40px] px-gutter-md bg-surface rounded-sm font-label text-label-sm text-on-surface"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePause(r)}
                    className="min-h-[40px] px-gutter-md bg-surface rounded-sm font-label text-label-sm text-on-surface"
                  >
                    {r.status === "active" ? "Pause" : "Resume"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchive(r)}
                    className="min-h-[40px] px-gutter-md bg-urgent-container rounded-sm font-label text-label-sm text-on-urgent-container"
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {recentEvents.length > 0 && (
          <section className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <h4 className="font-headline text-headline-sm text-on-surface">
              Recent Acknowledgements (Seen ≠ Medication Taken)
            </h4>
            <div className="max-h-56 overflow-y-auto divide-y divide-outline-variant">
              {recentEvents.map((ev) => (
                <div key={ev.id} className="flex items-center justify-between py-gutter-sm">
                  <span className="font-label text-label-sm text-on-surface">
                    {ev.event_type.toUpperCase()} ({ev.actor_type})
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                    {new Date(ev.occurred_at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
    </div>
  );
}

type ContactsProps = {
  patientId: string;
  contacts: TrustedContact[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
};

export function ContactsPanel({
  patientId,
  contacts,
  onRefresh,
  onError,
  onNotice,
}: ContactsProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [phone, setPhone] = useState("");
  const [isPrimary, setIsPrimary] = useState(true);
  const [saving, setSaving] = useState(false);

  function resetForm() {
    setEditingId(null);
    setName("");
    setRelationship("");
    setPhone("");
    setIsPrimary(true);
  }

  function startEdit(c: TrustedContact) {
    setEditingId(c.id);
    setName(c.name);
    setRelationship(c.relationship);
    setPhone(c.phone_number);
    setIsPrimary(c.is_primary);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    onError("");
    try {
      const payload = {
        name,
        relationship,
        phone_number: phone,
        is_primary: isPrimary,
      };
      if (editingId) {
        await apiFetch(`/caregiver/contacts/${editingId}`, {
          method: "PATCH",
          authMode: "caregiver",
          body: JSON.stringify(payload),
        });
        onNotice(`Updated contact ${name}.`);
      } else {
        await apiFetch(`/caregiver/patients/${patientId}/contacts`, {
          method: "POST",
          authMode: "caregiver",
          body: JSON.stringify(payload),
        });
        onNotice("Trusted contact added.");
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save contact.");
    } finally {
      setSaving(false);
    }
  }

  async function setPrimaryContact(c: TrustedContact) {
    onError("");
    try {
      await apiFetch(`/caregiver/contacts/${c.id}`, {
        method: "PATCH",
        authMode: "caregiver",
        body: JSON.stringify({ is_primary: true, is_active: true }),
      });
      onNotice(`${c.name} set as primary contact.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Update failed.");
    }
  }

  async function toggleContactActive(c: TrustedContact) {
    onError("");
    try {
      await apiFetch(`/caregiver/contacts/${c.id}`, {
        method: "PATCH",
        authMode: "caregiver",
        body: JSON.stringify({ is_active: !c.is_active }),
      });
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Update failed.");
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[410px_1fr] gap-gutter-lg items-start">
      <form
        onSubmit={handleSubmit}
        className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-headline text-headline-sm text-on-surface">
            {editingId ? "Edit Trusted Contact" : "Add Trusted Contact"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="font-label text-label-sm text-primary hover:underline"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">Name *</span>
          <input
            type="text"
            required
            placeholder="e.g. Rahul"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">Relationship *</span>
          <input
            type="text"
            required
            placeholder="e.g. Son"
            value={relationship}
            onChange={(e) => setRelationship(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">Phone Number *</span>
          <input
            type="tel"
            required
            placeholder="+91 98765 43210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          />
        </label>

        <label className="flex items-center gap-gutter-sm p-gutter-sm bg-surface rounded-sm cursor-pointer">
          <input
            type="checkbox"
            checked={isPrimary}
            onChange={(e) => setIsPrimary(e.target.checked)}
            className="w-5 h-5 accent-primary shrink-0"
          />
          <span className="font-body text-body-sm text-on-surface">
            Set as primary contact for &ldquo;I Need Help&rdquo;
          </span>
        </label>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[52px] bg-primary text-on-primary rounded-full font-label text-label-lg disabled:opacity-60"
        >
          {saving ? "Saving..." : editingId ? "Save Changes" : "+ Add Trusted Contact"}
        </button>
      </form>

      <div className="flex flex-col gap-gutter-md">
        <h3 className="font-headline text-headline-sm text-on-surface">
          Trusted Contacts ({contacts.length})
        </h3>
        {contacts.length === 0 ? (
          <p className="bg-surface-elevated rounded-md border border-dashed border-outline p-gutter-lg text-center font-body text-body-sm text-on-surface-muted">
            No trusted contacts configured yet.
          </p>
        ) : (
          <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden">
            {contacts.map((c) => (
              <article
                key={c.id}
                className={`p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm ${
                  c.is_active ? "" : "opacity-60"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    <h4 className="font-headline text-headline-sm text-on-surface">
                      {c.name} ({c.relationship})
                    </h4>
                    {c.is_primary && c.is_active && (
                      <span className="px-gutter-sm py-gutter-xs bg-tertiary-container rounded-sm font-label text-label-sm text-on-tertiary-container">
                        Primary
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                    {c.phone_number}
                  </p>
                </div>
                <div className="flex flex-wrap gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => startEdit(c)}
                    className="min-h-[40px] px-gutter-md bg-surface rounded-sm font-label text-label-sm text-on-surface"
                  >
                    Edit
                  </button>
                  {!c.is_primary && (
                    <button
                      type="button"
                      onClick={() => setPrimaryContact(c)}
                      className="min-h-[40px] px-gutter-md bg-tertiary-container rounded-sm font-label text-label-sm text-on-tertiary-container"
                    >
                      Make Primary
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleContactActive(c)}
                    className="min-h-[40px] px-gutter-md bg-surface rounded-sm font-label text-label-sm text-on-surface-muted"
                  >
                    {c.is_active ? "Deactivate" : "Reactivate"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
