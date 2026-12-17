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
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">
            {editingId ? "Edit Reminder" : "Create Daily Reminder"}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-sm text-slate-600 hover:underline"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">Title *</label>
            <input
              type="text"
              required
              placeholder="e.g. Morning Walk or Evening Tea"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Time *</label>
            <input
              type="time"
              required
              value={timeOfDay}
              onChange={(e) => setTimeOfDay(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Gentle Instruction (optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Check with Rahul before taking evening tablets."
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              From Person (shows portrait)
            </label>
            <select
              value={personId}
              onChange={(e) => setPersonId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Repeat</label>
            <select
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as CaregiverReminder["recurrence_rule"])}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="daily">Every day</option>
              <option value="weekdays">Weekdays (Mon–Fri)</option>
              <option value="weekends">Weekends (Sat–Sun)</option>
              <option value="weekly">Specific days of week</option>
              <option value="once">Today only (once)</option>
            </select>
          </div>
        </div>

        {recurrence === "weekly" && (
          <div className="flex flex-wrap gap-2">
            {DAY_LABELS.map((lbl, idx) => (
              <button
                key={lbl}
                type="button"
                onClick={() => toggleDay(idx)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  daysOfWeek.includes(idx)
                    ? "bg-teal-600 text-white"
                    : "border border-slate-300 bg-white text-slate-700"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
        >
          {saving ? "Saving..." : editingId ? "Save Changes" : "Add Reminder"}
        </button>
      </form>

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">
          Scheduled Reminders ({reminders.length})
        </h3>
        {reminders.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No reminders configured yet.
          </p>
        ) : (
          <div className="grid gap-3">
            {reminders.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{r.time_of_day}</span>
                    <span className="font-semibold text-slate-900">{r.title}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                      {r.recurrence_rule}
                    </span>
                    {r.status === "paused" && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                        Paused
                      </span>
                    )}
                  </div>
                  {r.instruction && <p className="mt-1 text-sm text-slate-600">{r.instruction}</p>}
                  {r.person_name && (
                    <p className="mt-0.5 text-xs text-teal-700">Shows photo from: {r.person_name}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(r)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePause(r)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {r.status === "active" ? "Pause" : "Resume"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchive(r)}
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {recentEvents.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
          <h4 className="text-sm font-semibold text-slate-900">
            Recent Reminder Acknowledgements (Seen ≠ Medication Taken)
          </h4>
          <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 text-xs">
            {recentEvents.map((ev) => (
              <div key={ev.id} className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-800">
                  {ev.event_type.toUpperCase()} ({ev.actor_type})
                </span>
                <span className="text-slate-500">
                  {new Date(ev.occurred_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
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
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">
            {editingId ? "Edit Trusted Contact" : "Add Trusted Help Contact"}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-sm text-slate-600 hover:underline"
            >
              Cancel Edit
            </button>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Rahul"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Relationship *</label>
            <input
              type="text"
              required
              placeholder="e.g. Son"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Phone Number *</label>
            <input
              type="tel"
              required
              placeholder="+91 98765 43210"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={isPrimary}
            onChange={(e) => setIsPrimary(e.target.checked)}
          />
          Set as primary contact for &ldquo;I Need Help&rdquo;
        </label>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
        >
          {saving ? "Saving..." : editingId ? "Save Changes" : "Add Contact"}
        </button>
      </form>

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">
          Trusted Contacts ({contacts.length})
        </h3>
        {contacts.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No trusted contacts configured yet.
          </p>
        ) : (
          <div className="grid gap-3">
            {contacts.map((c) => (
              <div
                key={c.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4 ${
                  c.is_active ? "border-slate-200" : "border-slate-200 opacity-60"
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">{c.name}</span>
                    <span className="text-xs text-slate-600">({c.relationship})</span>
                    {c.is_primary && c.is_active && (
                      <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                        Primary
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-700">{c.phone_number}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(c)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Edit
                  </button>
                  {!c.is_primary && (
                    <button
                      type="button"
                      onClick={() => setPrimaryContact(c)}
                      className="rounded-lg border border-teal-300 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50"
                    >
                      Make Primary
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleContactActive(c)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {c.is_active ? "Deactivate" : "Reactivate"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
