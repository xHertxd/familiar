"use client";

import { AppIcon } from "@/components/AppIcon";
import { FormEvent, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { CaregiverPerson, RecordingItem } from "@/lib/types";

type Props = {
  patientId: string;
  patientName?: string;
  people: CaregiverPerson[];
  recordings: RecordingItem[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
};

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function VoicesPanel({
  patientId,
  patientName = "your loved one",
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

  const titleInputRef = useRef<HTMLInputElement | null>(null);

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
    <div className="flex flex-col gap-gutter-lg">
      {/* Desktop Header + Drop-In Composer Hero (Stitch DesktopCaregiverVoices.html) */}
      <div className="hidden md:flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-on-surface">
              Familiar Voices &amp; Drop-In
            </h1>
            <p className="font-body text-body-md text-on-surface-muted">
              Record warm greetings and send calm voice drop-ins to {patientName}&apos;s screen.
            </p>
          </div>
          <button
            type="button"
            onClick={() => titleInputRef.current?.focus()}
            className="min-h-[48px] px-gutter-lg rounded-full bg-primary text-on-primary inline-flex items-center gap-gutter-xs font-label text-label-md hover:opacity-95"
          >
            <AppIcon name="mic" className="text-[20px]" />
            <span>Record Voice Note</span>
          </button>
        </header>

        <section className="bg-primary text-on-primary rounded-xl p-gutter-xl flex items-center justify-between gap-gutter-lg glow-teal">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-primary/80">
              Recorded voice message · Not a live phone call
            </span>
            <h2 className="font-headline text-headline-md text-on-primary">
              Send a calming Voice Drop-In
            </h2>
            <p className="font-body text-body-md text-on-primary/90">
              Plays gently on {patientName}&apos;s screen with your photo and name.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSendAsDropin(true);
              titleInputRef.current?.focus();
            }}
            className="min-h-[48px] px-gutter-xl rounded-full bg-surface text-primary inline-flex items-center gap-gutter-xs font-label text-label-md shrink-0 hover:opacity-95"
          >
            <AppIcon name="send" className="text-[20px]" />
            <span>Compose Drop-In</span>
          </button>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[410px_1fr] gap-gutter-lg items-start">
      {/* Record & Upload Form (Stitch mobile_basic_record_voice + desktop_caregiver_record_voice) */}
      <form
        onSubmit={handleUpload}
        className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-sm text-on-surface">Record Voice Note</h2>
          <p className="font-body text-body-sm text-on-surface-muted">
            Saved as a calm recorded voice message—never mistaken for a live phone call.
          </p>
        </div>

        {/* Centered Mic Recorder Box */}
        <div className="bg-surface md:bg-tertiary-container/50 rounded-xl p-gutter-md flex flex-col items-center text-center gap-gutter-sm">
          {!isRecording ? (
            <button
              type="button"
              onClick={startMicRecording}
              className="w-20 h-20 rounded-full bg-urgent text-on-urgent flex items-center justify-center shadow-md hover:opacity-95 transition-opacity"
              aria-label="Start recording voice note"
            >
              <AppIcon name="mic" className="text-[36px]" />
            </button>
          ) : (
            <button
              type="button"
              onClick={stopMicRecording}
              className="w-20 h-20 rounded-full bg-charcoal text-on-charcoal flex items-center justify-center shadow-md animate-pulse"
              aria-label="Stop recording voice note"
            >
              <AppIcon name="stop" className="text-[36px]" />
            </button>
          )}
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-mono text-headline-md text-on-surface tabular-nums">
              {formatClock(seconds)}
            </span>
            <span className="font-body text-body-sm text-on-surface-muted">
              {isRecording
                ? "Tap to finish recording"
                : "Tap mic to record in browser, or upload an audio file"}
            </span>
          </div>

          <label className="w-full min-h-[40px] bg-surface-elevated border border-outline-variant rounded-sm font-label text-label-sm text-on-surface flex items-center justify-center gap-gutter-xs cursor-pointer hover:bg-surface-cream">
            <AppIcon name="upload_file" className="text-[18px]" />
            <span>{selectedFile ? selectedFile.name : "Upload Audio File"}</span>
            <input
              type="file"
              accept="audio/*"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setSelectedFile(f);
                setRecordedPreviewUrl(f ? URL.createObjectURL(f) : null);
              }}
              className="hidden"
            />
          </label>
        </div>

        {recordedPreviewUrl && (
          <div className="bg-surface rounded-sm p-gutter-sm flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-muted">Preview audio:</span>
            <audio controls src={recordedPreviewUrl} className="w-full" />
          </div>
        )}

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">Message Title *</span>
          <input
            ref={titleInputRef}
            type="text"
            required
            placeholder="e.g. Sunday Morning Hello"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">
            From (Shown on Patient Screen)
          </span>
          <input
            type="text"
            placeholder="e.g. Rahul"
            value={senderName}
            onChange={(e) => setSenderName(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">Link to Trusted Person</span>
          <select
            value={personId}
            onChange={(e) => setPersonId(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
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
        </label>

        <label className="flex items-center justify-between gap-gutter-sm p-gutter-sm bg-tertiary-container rounded-sm cursor-pointer">
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-on-tertiary-container">
              Send immediately as Live Drop-In
            </span>
            <span className="font-body text-body-sm text-on-tertiary-container">
              Opens right away on the patient screen
            </span>
          </div>
          <input
            type="checkbox"
            checked={sendAsDropin}
            onChange={(e) => setSendAsDropin(e.target.checked)}
            className="w-5 h-5 accent-primary shrink-0"
          />
        </label>

        <label className="flex items-center justify-between gap-gutter-sm p-gutter-sm bg-surface rounded-sm border border-outline-variant cursor-pointer">
          <span className="font-body text-body-sm text-on-surface">
            Pin as 1-tap Calm Reassurance on Patient Home
          </span>
          <input
            type="checkbox"
            checked={pinAsReassurance}
            onChange={(e) => setPinAsReassurance(e.target.checked)}
            className="w-5 h-5 accent-primary shrink-0"
          />
        </label>

        <button
          type="submit"
          disabled={uploading}
          className="w-full min-h-[52px] bg-primary text-on-primary rounded-full font-label text-label-lg disabled:opacity-60"
        >
          {uploading
            ? "Sending..."
            : sendAsDropin
            ? "Save & Send Voice Drop-In"
            : "Save Voice Note"}
        </button>
      </form>

      {/* Saved Voice Messages List */}
      <div className="flex flex-col gap-gutter-md">
        <h3 className="font-headline text-headline-sm text-on-surface">
          Saved Voice Messages ({recordings.length})
        </h3>
        {recordings.length === 0 ? (
          <p className="bg-surface-elevated rounded-md border border-dashed border-outline p-gutter-lg text-center font-body text-body-sm text-on-surface-muted">
            No recordings uploaded yet.
          </p>
        ) : (
          <div className="flex flex-col gap-gutter-sm">
            {recordings.map((rec) => (
              <article
                key={rec.id}
                className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm"
              >
                <div className="flex items-baseline justify-between gap-gutter-sm">
                  <div className="flex flex-wrap items-center gap-gutter-xs">
                    <h4 className="font-headline text-headline-sm text-on-surface">{rec.title}</h4>
                    {rec.is_reassurance && (
                      <span className="px-gutter-sm py-gutter-xs bg-tertiary-container rounded-sm font-label text-label-sm text-primary">
                        Calm Reassurance
                      </span>
                    )}
                  </div>
                  {rec.duration_seconds ? (
                    <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                      {formatClock(rec.duration_seconds)}
                    </span>
                  ) : null}
                </div>

                <p className="font-body text-body-sm text-on-surface-muted">
                  {rec.person_name ? `From ${rec.person_name}` : "General family message"}
                </p>

                {rec.playback_url && <audio controls src={rec.playback_url} className="w-full" />}

                <div className="flex flex-wrap gap-gutter-xs pt-gutter-xs">
                  <button
                    type="button"
                    onClick={() => void handleTriggerDropin(rec)}
                    className="flex-1 min-w-[140px] min-h-[40px] px-gutter-md bg-primary text-on-primary rounded-sm font-label text-label-sm"
                  >
                    Send Drop-In
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleReassurance(rec)}
                    className={`min-h-[40px] px-gutter-md rounded-sm font-label text-label-sm ${
                      rec.is_reassurance
                        ? "bg-tertiary-container text-on-tertiary-container"
                        : "bg-surface border border-outline-variant text-on-surface"
                    }`}
                  >
                    {rec.is_reassurance ? "Pinned Calm ✓" : "Pin Calm Note"}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(rec)}
                    className="min-h-[40px] px-gutter-md bg-urgent-container rounded-sm font-label text-label-sm text-on-urgent-container"
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
    </div>
  );
}
