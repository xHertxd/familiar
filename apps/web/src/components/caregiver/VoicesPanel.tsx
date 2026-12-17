"use client";

import { FormEvent, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { CaregiverPerson, RecordingItem } from "@/lib/types";

type Props = {
  patientId: string;
  people: CaregiverPerson[];
  recordings: RecordingItem[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
};

export function VoicesPanel({
  patientId,
  people,
  recordings,
  onRefresh,
  onError,
  onNotice,
}: Props) {
  const [title, setTitle] = useState("");
  const [personId, setPersonId] = useState("");
  const [senderName, setSenderName] = useState("");
  const [sendAsDropin, setSendAsDropin] = useState(true);
  const [pinAsReassurance, setPinAsReassurance] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  async function startMicRecording() {
    onError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      setSeconds(0);

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (timerRef.current) clearInterval(timerRef.current);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const file = new File([blob], "recorded-message.webm", {
          type: blob.type || "audio/webm",
        });
        setSelectedFile(file);
        setRecordedPreviewUrl(URL.createObjectURL(blob));
        setIsRecording(false);
      };

      recorder.start();
      recorderRef.current = recorder;
      setIsRecording(true);
      timerRef.current = setInterval(() => {
        setSeconds((s) => s + 1);
      }, 1000);
    } catch {
      onError("Microphone permission denied or unavailable. You can still upload an audio file.");
    }
  }

  function stopMicRecording() {
    recorderRef.current?.stop();
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      onError("Please record a message or choose an audio file first.");
      return;
    }
    setUploading(true);
    onError("");
    try {
      const form = new FormData();
      form.append("title", title.trim());
      if (personId) form.append("person_profile_id", personId);
      if (seconds > 0) form.append("duration_seconds", String(seconds));
      form.append("is_dropin", sendAsDropin ? "true" : "false");
      form.append("is_reassurance", pinAsReassurance ? "true" : "false");
      if (senderName.trim()) form.append("sender_name", senderName.trim());
      form.append("file", selectedFile);

      await apiFetch(`/caregiver/patients/${patientId}/recordings`, {
        method: "POST",
        authMode: "caregiver",
        body: form,
      });

      setTitle("");
      setPersonId("");
      setSenderName("");
      setPinAsReassurance(false);
      setSelectedFile(null);
      setRecordedPreviewUrl(null);
      setSeconds(0);
      onNotice(
        sendAsDropin
          ? "Voice message saved and sent immediately to Patient Mode screen!"
          : "Voice recording uploaded to private storage."
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleTriggerDropin(rec: RecordingItem) {
    onError("");
    try {
      const form = new FormData();
      if (rec.person_name) form.append("sender_name", rec.person_name);
      await apiFetch(`/caregiver/recordings/${rec.id}/dropin`, {
        method: "POST",
        authMode: "caregiver",
        body: form,
      });
      onNotice(`Sent "${rec.title}" as an immediate screen drop-in to the patient device!`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not send drop-in.");
    }
  }

  async function handleToggleReassurance(rec: RecordingItem) {
    onError("");
    const nextVal = !rec.is_reassurance;
    try {
      await apiFetch(`/caregiver/recordings/${rec.id}/reassurance`, {
        method: "PATCH",
        authMode: "caregiver",
        body: JSON.stringify({ is_reassurance: nextVal }),
      });
      onNotice(
        nextVal
          ? `Pinned "${rec.title}" as the 1-tap Calm Reassurance message on Patient Home.`
          : `Unpinned "${rec.title}" from Calm Reassurance.`
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not update reassurance pin.");
    }
  }

  async function handleDelete(rec: RecordingItem) {
    onError("");
    try {
      await apiFetch(`/caregiver/recordings/${rec.id}`, {
        method: "DELETE",
        authMode: "caregiver",
      });
      onNotice(`Removed "${rec.title}".`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleUpload}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <h3 className="text-lg font-semibold text-slate-900">
          Send Voice Drop-In or Save Familiar Voice
        </h3>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Message Title *</label>
            <input
              type="text"
              required
              placeholder="e.g. Time for evening walk"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              From (Shown on Patient Screen)
            </label>
            <input
              type="text"
              placeholder="e.g. Rahul (or Caregiver)"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Link to Person (optional)
            </label>
            <select
              value={personId}
              onChange={(e) => setPersonId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">General family message</option>
              {people
                .filter((p) => p.is_active)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name} ({p.relationship})
                  </option>
                ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 p-3">
          {!isRecording ? (
            <button
              type="button"
              onClick={startMicRecording}
              className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Record in Browser
            </button>
          ) : (
            <button
              type="button"
              onClick={stopMicRecording}
              className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white"
            >
              Stop Recording ({seconds}s)
            </button>
          )}
          <span className="text-xs text-slate-500">or choose an audio file:</span>
          <input
            type="file"
            accept="audio/*"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              setSelectedFile(f);
              setRecordedPreviewUrl(f ? URL.createObjectURL(f) : null);
            }}
            className="text-xs text-slate-600"
          />
        </div>

        {recordedPreviewUrl && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-600">Preview before sending:</p>
            <audio controls src={recordedPreviewUrl} className="w-full" />
          </div>
        )}

        <label className="flex items-center gap-2 text-sm font-medium text-teal-900">
          <input
            type="checkbox"
            checked={sendAsDropin}
            onChange={(e) => setSendAsDropin(e.target.checked)}
          />
          Send immediately as full-screen Drop-In on patient&apos;s device
        </label>

        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
          <input
            type="checkbox"
            checked={pinAsReassurance}
            onChange={(e) => setPinAsReassurance(e.target.checked)}
          />
          Pin as 1-tap Calm / Reassurance message on Patient Home (for sundowning/anxiety)
        </label>

        <button
          type="submit"
          disabled={uploading}
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
        >
          {uploading
            ? "Sending..."
            : sendAsDropin
            ? "Send Voice Drop-In Now"
            : "Save Voice Message"}
        </button>
      </form>

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">
          Saved Voice Messages ({recordings.length})
        </h3>
        {recordings.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No recordings uploaded yet.
          </p>
        ) : (
          <div className="grid gap-3">
            {recordings.map((rec) => (
              <div
                key={rec.id}
                className="rounded-xl border border-slate-200 bg-white p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">{rec.title}</p>
                    <p className="text-xs text-slate-500">
                      {rec.person_name ? `From ${rec.person_name}` : "General family message"}
                      {rec.duration_seconds ? ` • ${rec.duration_seconds}s` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleToggleReassurance(rec)}
                      className={`rounded-lg border px-3 py-1 text-xs font-semibold ${
                        rec.is_reassurance
                          ? "border-emerald-400 bg-emerald-50 text-emerald-900"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {rec.is_reassurance ? "✓ Calm Reassurance" : "Pin as Reassurance"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleTriggerDropin(rec)}
                      className="rounded-lg bg-teal-50 border border-teal-300 px-3 py-1 text-xs font-semibold text-teal-900 hover:bg-teal-100"
                    >
                      Send Drop-In Now
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(rec)}
                      className="rounded-lg border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                {rec.playback_url ? (
                  <audio controls src={rec.playback_url} className="w-full" />
                ) : (
                  <p className="text-xs text-amber-700">Signed playback URL unavailable.</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
