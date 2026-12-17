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
    <div className="grid grid-cols-1 lg:grid-cols-[410px_1fr] gap-gutter-lg items-start">
      <form
        onSubmit={handleCreate}
        className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div>
          <h2 className="font-headline text-headline-sm text-on-surface">
            Add Memory Moment
          </h2>
          <p className="font-body text-body-sm text-on-surface-muted mt-1">
            Share joyful life stories with warm sentences—never as a test or quiz.
          </p>
        </div>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">Title *</span>
          <input
            type="text"
            required
            placeholder="e.g. Sunday Cricket with Rahul"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">
            Photo (optional, JPEG/PNG/WebP)
          </span>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
            className="min-h-[44px] p-gutter-sm bg-surface border border-outline-variant rounded-sm font-body text-body-sm text-on-surface-muted"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">Warm Story / Caption *</span>
          <textarea
            required
            rows={3}
            placeholder="e.g. Look at this sunny afternoon cheering for India with Rahul and Riya."
            value={storyText}
            onChange={(e) => setStoryText(e.target.value)}
            className="p-gutter-sm bg-surface border border-outline-variant rounded-sm font-body text-body-sm"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">
            Person Featured (optional)
          </span>
          <select
            value={personId}
            onChange={(e) => setPersonId(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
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
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">
            Linked Voice Message (optional)
          </span>
          <select
            value={recordingId}
            onChange={(e) => setRecordingId(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          >
            <option value="">No audio attached</option>
            {recordings.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        </label>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[52px] bg-primary text-on-primary rounded-full font-label text-label-lg disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save Memory Moment"}
        </button>
      </form>

      <div className="flex flex-col gap-gutter-md">
        <h3 className="font-headline text-headline-sm text-on-surface">
          Saved Memory Moments ({moments.length})
        </h3>
        {moments.length === 0 ? (
          <p className="bg-surface-elevated rounded-md border border-dashed border-outline p-gutter-lg text-center font-body text-body-sm text-on-surface-muted">
            No memory moments added yet.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            {moments.map((m) => (
              <article
                key={m.id}
                className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm"
              >
                <div className="flex flex-col gap-gutter-sm">
                  {m.photo_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={m.photo_url}
                      alt={m.title}
                      className="h-44 w-full rounded-sm object-cover border border-outline-variant"
                    />
                  )}
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div>
                      <h4 className="font-headline text-headline-sm text-on-surface">{m.title}</h4>
                      {m.person_name && (
                        <span className="inline-flex mt-1 px-gutter-sm py-gutter-xs bg-tertiary-container rounded-sm font-label text-label-sm text-primary">
                          With {m.person_name}
                          {m.person_relationship ? ` · ${m.person_relationship}` : ""}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(m)}
                      className="min-h-[36px] px-gutter-sm bg-urgent-container rounded-sm font-label text-label-sm text-on-urgent-container shrink-0"
                    >
                      Delete
                    </button>
                  </div>
                  <p className="font-body text-body-sm text-on-surface">{m.story_text}</p>
                </div>
                {m.recording_title && (
                  <p className="font-label text-label-sm text-on-surface-muted">
                    Linked audio: {m.recording_title}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
