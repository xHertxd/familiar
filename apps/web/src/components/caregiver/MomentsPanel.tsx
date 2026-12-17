"use client";

import { FormEvent, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { CaregiverPerson, MemoryMoment, RecordingItem } from "@/lib/types";

type Props = {
  patientId: string;
  people: CaregiverPerson[];
  recordings: RecordingItem[];
  moments: MemoryMoment[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
};

export function MomentsPanel({
  patientId,
  people,
  recordings,
  moments,
  onRefresh,
  onError,
  onNotice,
}: Props) {
  const [title, setTitle] = useState("");
  const [storyText, setStoryText] = useState("");
  const [personId, setPersonId] = useState("");
  const [recordingId, setRecordingId] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    onError("");
    try {
      const form = new FormData();
      form.append("title", title.trim());
      form.append("story_text", storyText.trim());
      if (personId) form.append("person_profile_id", personId);
      if (recordingId) form.append("recording_id", recordingId);
      if (photoFile) form.append("file", photoFile);

      await apiFetch(`/caregiver/patients/${patientId}/moments`, {
        method: "POST",
        authMode: "caregiver",
        body: form,
      });
      setTitle("");
      setStoryText("");
      setPersonId("");
      setRecordingId("");
      setPhotoFile(null);
      onNotice("Added Memory Moment (declarative life-story card).");
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save memory moment.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(moment: MemoryMoment) {
    onError("");
    try {
      await apiFetch(`/caregiver/moments/${moment.id}`, {
        method: "DELETE",
        authMode: "caregiver",
      });
      onNotice(`Removed "${moment.title}".`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div>
          <h3 className="text-lg font-semibold text-slate-900">
            Add Memory Moment (Digital Life Story)
          </h3>
          <p className="text-xs text-slate-500">
            Share joyful, positive memories as warm stories—never as a quiz or harsh correction.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Title *</label>
            <input
              type="text"
              required
              placeholder="e.g. Sunday Cricket with Rahul"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Photo (optional, JPEG/PNG/WebP)
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600 pt-1.5"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Warm Story / Caption *
          </label>
          <textarea
            required
            rows={2}
            placeholder="e.g. Look at this sunny afternoon cheering for India with Rahul and Riya."
            value={storyText}
            onChange={(e) => setStoryText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Person Featured (optional)
            </label>
            <select
              value={personId}
              onChange={(e) => setPersonId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Family / General</option>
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
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Linked Voice Message (optional)
            </label>
            <select
              value={recordingId}
              onChange={(e) => setRecordingId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">No audio attached</option>
              {recordings.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Memory Moment"}
        </button>
      </form>

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">
          Saved Memory Moments ({moments.length})
        </h3>
        {moments.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No memory moments added yet.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {moments.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-2"
              >
                {m.photo_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.photo_url}
                    alt={m.title}
                    className="h-40 w-full rounded-lg object-cover border border-slate-100"
                  />
                )}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-semibold text-slate-900">{m.title}</h4>
                    {m.person_name && (
                      <p className="text-xs text-teal-700">
                        With {m.person_name}
                        {m.person_relationship ? ` (${m.person_relationship})` : ""}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDelete(m)}
                    className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    Delete
                  </button>
                </div>
                <p className="text-sm text-slate-700">{m.story_text}</p>
                {m.recording_title && (
                  <p className="text-xs text-slate-500">Linked audio: {m.recording_title}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
