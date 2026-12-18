"use client";

import { AppIcon } from "@/components/AppIcon";
import { FormEvent, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { CaregiverPerson } from "@/lib/types";

type Props = {
  patientId: string;
  patientName?: string;
  people: CaregiverPerson[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
};

export function PeoplePanel({
  patientId,
  patientName = "your loved one",
  people,
  onRefresh,
  onError,
  onNotice,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewPerson, setPreviewPerson] = useState<CaregiverPerson | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [introduction, setIntroduction] = useState("");
  const [conversationPrompt, setConversationPrompt] = useState("");
  const [privateNotes, setPrivateNotes] = useState("");
  const [aliasesText, setAliasesText] = useState("");
  const [saving, setSaving] = useState(false);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [localMsg, setLocalMsg] = useState<string | null>(null);
  const [localErr, setLocalErr] = useState<string | null>(null);
  const [webcamPerson, setWebcamPerson] = useState<CaregiverPerson | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (webcamPerson && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => undefined);
    }
  }, [webcamPerson]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function closeWebcamEnrol() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setWebcamPerson(null);
  }

  async function openWebcamEnrol(p: CaregiverPerson) {
    onError("");
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      onError("Camera API is unavailable here. Use HTTPS or localhost, or upload photos instead.");
      return;
    }
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      streamRef.current = stream;
      setWebcamPerson(p);
    } catch {
      closeWebcamEnrol();
      onError("Webcam permission denied or unavailable. You can upload photos instead.");
    }
  }

  async function captureWebcamEnrol() {
    if (!webcamPerson || !videoRef.current) return;
    const video = videoRef.current;
    if (!video.videoWidth || !video.videoHeight) {
      onError("Camera is still warming up—wait a second and try again.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        setEnrollingId(webcamPerson.id);
        onError("");
        try {
          const form = new FormData();
          form.append("save_avatar", "true");
          form.append("files", blob, "webcam-enrol.jpg");
          const res = await apiFetch<{ enrolled_ids: string[] }>(
            `/caregiver/people/${webcamPerson.id}/enrolment`,
            {
              method: "POST",
              authMode: "caregiver",
              body: form,
            }
          );
          onNotice(
            `Enrolled ${res.enrolled_ids.length} webcam photo for ${webcamPerson.display_name}.`
          );
          closeWebcamEnrol();
          await onRefresh();
        } catch (err) {
          onError(err instanceof Error ? err.message : "Webcam enrolment failed.");
        } finally {
          setEnrollingId(null);
        }
      },
      "image/jpeg",
      0.9
    );
  }

  function resetForm() {
    setEditingId(null);
    setDisplayName("");
    setRelationship("");
    setIntroduction("");
    setConversationPrompt("");
    setPrivateNotes("");
    setAliasesText("");
  }

  function startEdit(p: CaregiverPerson) {
    setEditingId(p.id);
    setDisplayName(p.display_name);
    setRelationship(p.relationship);
    setIntroduction(p.introduction || "");
    setConversationPrompt(p.conversation_prompt || "");
    setPrivateNotes(p.private_notes || "");
    setAliasesText((p.phonetic_aliases || []).join(", "));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    onError("");
    try {
      const phonetic_aliases = aliasesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        display_name: displayName,
        relationship,
        introduction: introduction || null,
        conversation_prompt: conversationPrompt || null,
        private_notes: privateNotes || null,
        phonetic_aliases,
      };

      if (editingId) {
        await apiFetch(`/caregiver/people/${editingId}`, {
          method: "PATCH",
          authMode: "caregiver",
          body: JSON.stringify(payload),
        });
        onNotice(`Updated ${displayName}.`);
      } else {
        await apiFetch(`/caregiver/patients/${patientId}/people`, {
          method: "POST",
          authMode: "caregiver",
          body: JSON.stringify(payload),
        });
        onNotice(`Added ${displayName} to trusted people.`);
      }
      resetForm();
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save person.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(p: CaregiverPerson) {
    onError("");
    try {
      await apiFetch(`/caregiver/people/${p.id}`, {
        method: "PATCH",
        authMode: "caregiver",
        body: JSON.stringify({ is_active: !p.is_active }),
      });
      onNotice(
        p.is_active
          ? `${p.display_name} deactivated (hidden from Patient Mode).`
          : `${p.display_name} reactivated.`
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Action failed.");
    }
  }

  async function handleDeletePerson(p: CaregiverPerson) {
    setDeletingId(p.id);
    setLocalErr(null);
    setLocalMsg(null);
    onError("");
    try {
      await apiFetch(`/caregiver/people/${p.id}`, {
        method: "DELETE",
        authMode: "caregiver",
      });
      if (editingId === p.id) resetForm();
      if (previewPerson?.id === p.id) setPreviewPerson(null);
      setConfirmDeleteId(null);
      const msg = `Deleted ${p.display_name} from trusted people.`;
      setLocalMsg(msg);
      onNotice(msg);
      await onRefresh();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Delete failed.";
      setLocalErr(errMsg);
      onError(errMsg);
    } finally {
      setDeletingId(null);
    }
  }

  async function handleEnrolPhotos(p: CaregiverPerson, files: FileList | null) {
    if (!files || files.length === 0) return;
    if (files.length > 3) {
      const msg = "Please select at most 3 photos at a time.";
      setLocalErr(msg);
      onError(msg);
      return;
    }
    setEnrollingId(p.id);
    setLocalErr(null);
    setLocalMsg(null);
    onError("");
    try {
      const form = new FormData();
      form.append("save_avatar", "true");
      Array.from(files).forEach((f) => form.append("files", f));
      const res = await apiFetch<{ enrolled_ids: string[]; rejected: Array<{ reason: string }> }>(
        `/caregiver/people/${p.id}/enrolment`,
        {
          method: "POST",
          authMode: "caregiver",
          body: form,
        }
      );
      const okMsg =
        `Enrolled ${res.enrolled_ids.length} face sample(s) for ${p.display_name}.` +
        (res.rejected.length ? ` (${res.rejected.length} skipped: ${res.rejected[0].reason})` : "");
      setLocalMsg(okMsg);
      onNotice(okMsg);
      await onRefresh();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Face enrolment failed.";
      setLocalErr(errMsg);
      onError(errMsg);
    } finally {
      setEnrollingId(null);
    }
  }

  async function handleRevokeSample(enrolmentId: string) {
    setLocalErr(null);
    setLocalMsg(null);
    onError("");
    try {
      await apiFetch(`/caregiver/enrolments/${enrolmentId}`, {
        method: "DELETE",
        authMode: "caregiver",
      });
      setLocalMsg("Removed face sample.");
      onNotice("Removed face sample.");
      await onRefresh();
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : "Failed to remove face sample.";
      setLocalErr(errMsg);
      onError(errMsg);
    }
  }

  const activePeople = people.filter((p) => p.is_active);
  const enrolledCount = activePeople.filter((p) => p.enrolment_count > 0).length;

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="hidden md:flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-on-surface">Trusted People</h1>
            <p className="font-body text-body-md text-on-surface-muted">
              Faces and gentle relationship notes shown in {patientName}&apos;s Patient Mode.
            </p>
          </div>
          <a
            href="#add-person-form"
            className="min-h-[48px] px-gutter-lg rounded-full bg-primary text-on-primary inline-flex items-center gap-gutter-xs font-label text-label-md hover:opacity-95"
          >
            <AppIcon name="person_add" className="text-[20px]" />
            <span>Add Trusted Person</span>
          </a>
        </header>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md items-stretch">
          <div className="bg-surface-elevated border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-xs h-full card-interactive">
            <span className="font-label text-label-sm text-on-surface-muted">Circle Members</span>
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {activePeople.length} {activePeople.length === 1 ? "person" : "people"}
            </span>
          </div>
          <div className="bg-surface-elevated border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-xs h-full card-interactive">
            <span className="font-label text-label-sm text-on-surface-muted">Offline Face Cards</span>
            <span className="font-headline text-headline-lg text-primary">
              {enrolledCount > 0 ? "Synced" : "Pending Photo"}
            </span>
          </div>
          <div className="bg-surface-elevated border border-outline-variant rounded-xl p-gutter-lg flex flex-col gap-gutter-xs h-full card-interactive">
            <span className="font-label text-label-sm text-on-surface-muted">Enrolled Faces</span>
            <span className="font-headline text-headline-lg text-on-surface tabular-nums">
              {enrolledCount} / {activePeople.length}
            </span>
          </div>
        </section>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[380px_1fr] gap-gutter-lg items-start">
      <form
        id="add-person-form"
        onSubmit={handleSubmit}
        className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md"
      >
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-headline text-headline-sm text-on-surface">
            {editingId ? "Edit Trusted Person" : "Add Trusted Person"}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-gutter-sm">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface">Full Name *</span>
            <input
              type="text"
              required
              placeholder="e.g. Rahul"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface">Relationship *</span>
            <input
              type="text"
              required
              placeholder="e.g. Son, Daughter"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
            />
          </label>
        </div>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">
            Gentle Introduction (Shown to Patient)
          </span>
          <input
            type="text"
            placeholder="e.g. Rahul lives 10 mins away and visits on Sundays."
            value={introduction}
            onChange={(e) => setIntroduction(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">
            Conversation Prompt (Shown to Patient)
          </span>
          <input
            type="text"
            placeholder="e.g. Ask him about cricket or Ananya's school play."
            value={conversationPrompt}
            onChange={(e) => setConversationPrompt(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-on-surface">
            Phonetic Aliases (English / Hindi variants)
          </span>
          <input
            type="text"
            placeholder="e.g. Raahul, राहुल"
            value={aliasesText}
            onChange={(e) => setAliasesText(e.target.value)}
            className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="flex items-center justify-between gap-gutter-xs font-label text-label-sm text-on-surface">
            <span>Private Caregiver Notes</span>
            <span className="text-urgent font-label text-label-sm">Hidden from patient</span>
          </span>
          <textarea
            rows={2}
            placeholder="Private context only caregivers should see..."
            value={privateNotes}
            onChange={(e) => setPrivateNotes(e.target.value)}
            className="p-gutter-sm bg-secondary-container/40 border border-outline rounded-sm font-body text-body-sm"
          />
        </label>

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-[52px] bg-primary text-on-primary rounded-full font-label text-label-lg disabled:opacity-60"
        >
          {saving ? "Saving..." : editingId ? "Save Person Profile" : "+ Add Person"}
        </button>
      </form>

      <div className="flex flex-col gap-gutter-md">
        {webcamPerson && (
          <section className="bg-surface-elevated rounded-md border-2 border-primary p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h3 className="font-headline text-headline-sm text-on-surface">
                Webcam Enrolment · {webcamPerson.display_name}
              </h3>
              <button
                type="button"
                onClick={closeWebcamEnrol}
                className="font-label text-label-sm text-on-surface-muted underline"
              >
                Close Camera
              </button>
            </div>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full max-w-md rounded-sm bg-charcoal"
            />
            <button
              type="button"
              disabled={enrollingId === webcamPerson.id}
              onClick={() => void captureWebcamEnrol()}
              className="self-start min-h-[44px] px-gutter-lg bg-primary text-on-primary rounded-full font-label text-label-md disabled:opacity-50"
            >
              {enrollingId === webcamPerson.id ? "Enrolling..." : "Capture & Enrol Photo"}
            </button>
          </section>
        )}

        {(displayName.trim() || relationship.trim() || introduction.trim()) && (
          <section className="hidden md:flex bg-surface-elevated border border-outline-variant rounded-xl p-gutter-lg flex-col gap-gutter-sm">
            <span className="font-label text-label-sm text-on-surface-muted">
              Live Patient Mode Preview (Private notes stripped)
            </span>
            <div className="p-gutter-lg rounded-xl bg-tertiary-container flex flex-col gap-gutter-xs">
              <span className="self-start px-gutter-sm py-gutter-xs rounded-full bg-surface-elevated font-label text-label-sm text-primary">
                MATCH
              </span>
              <h3 className="font-headline text-headline-md text-on-tertiary-container">
                {displayName.trim() || "Person Name"}
              </h3>
              <span className="font-label text-label-md text-primary">
                {relationship.trim() || "Relationship"}
              </span>
              <p className="font-body text-body-md text-on-tertiary-container">
                {introduction.trim() ||
                  "Calm reassurance notes added here will appear cleanly to your loved one."}
              </p>
            </div>
          </section>
        )}

        {previewPerson && (
          <section className="bg-tertiary-container rounded-md p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-label text-label-sm text-on-tertiary-container">
                Preview Patient View (Private notes stripped)
              </span>
              <button
                type="button"
                onClick={() => setPreviewPerson(null)}
                className="font-label text-label-sm text-primary underline"
              >
                Close Preview
              </button>
            </div>
            <div className="bg-surface-elevated rounded-md p-gutter-md flex items-center gap-gutter-md">
              {previewPerson.avatar_url ? (
                <img
                  src={previewPerson.avatar_url}
                  alt={previewPerson.display_name}
                  className="w-14 h-14 rounded-md object-cover shrink-0"
                />
              ) : (
                <div className="w-14 h-14 rounded-md bg-tertiary-container text-primary flex items-center justify-center font-headline text-headline-sm shrink-0">
                  {previewPerson.display_name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="flex flex-col">
                <span className="font-headline text-headline-sm text-on-surface">
                  This is {previewPerson.display_name}
                </span>
                <span className="font-body text-body-sm text-on-surface-muted">
                  Your {previewPerson.relationship.toLowerCase()}
                  {previewPerson.introduction ? ` · ${previewPerson.introduction}` : ""}
                </span>
                {previewPerson.conversation_prompt && (
                  <span className="font-body text-body-sm text-primary mt-1">
                    {previewPerson.conversation_prompt}
                  </span>
                )}
              </div>
            </div>
          </section>
        )}

        <div className="flex items-center justify-between">
          <h3 className="font-headline text-headline-sm text-on-surface">
            Trusted People ({people.length})
          </h3>
        </div>

        {localErr && (
          <p className="rounded-sm bg-urgent-container p-gutter-md font-body text-body-sm text-on-urgent-container">
            {localErr}
          </p>
        )}
        {localMsg && (
          <p className="rounded-sm bg-tertiary-container p-gutter-md font-body text-body-sm text-on-tertiary-container">
            {localMsg}
          </p>
        )}

        {people.length === 0 ? (
          <p className="bg-surface-elevated rounded-md border border-dashed border-outline p-gutter-lg text-center font-body text-body-sm text-on-surface-muted">
            No trusted people added yet. Add a family member or caregiver on the left.
          </p>
        ) : (
          <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden">
            {people.map((p) => (
              <article
                key={p.id}
                className={`p-gutter-md flex flex-col gap-gutter-sm ${
                  p.is_active ? "" : "opacity-60"
                }`}
              >
                <div className="flex items-start justify-between gap-gutter-md">
                  <div className="flex items-start gap-gutter-md min-w-0">
                    {p.avatar_url ? (
                      <img
                        src={p.avatar_url}
                        alt={p.display_name}
                        className="w-12 h-12 rounded-md object-cover border border-outline-variant shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-md bg-tertiary-container text-primary flex items-center justify-center font-headline text-label-md shrink-0">
                        {p.display_name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="flex flex-col gap-gutter-xs min-w-0">
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <h4 className="font-headline text-headline-sm text-on-surface">
                          {p.display_name}
                        </h4>
                        <span className="font-body text-body-sm text-on-surface-muted">
                          {p.relationship} · {p.enrolment_count} face sample(s)
                        </span>
                        {!p.is_active && (
                          <span className="px-gutter-sm py-gutter-xs bg-urgent-container rounded-sm font-label text-label-sm text-on-urgent-container">
                            Inactive
                          </span>
                        )}
                      </div>
                      {p.introduction && (
                        <p className="font-body text-body-sm text-on-surface">{p.introduction}</p>
                      )}
                      {p.conversation_prompt && (
                        <p className="font-body text-body-sm text-primary">
                          Prompt: {p.conversation_prompt}
                        </p>
                      )}
                      {p.private_notes && (
                        <p className="font-body text-body-sm text-on-secondary-container bg-secondary-container rounded-sm px-gutter-sm py-gutter-xs">
                          Private note (hidden from patient): {p.private_notes}
                        </p>
                      )}
                      {p.phonetic_aliases?.length > 0 && (
                        <p className="font-body text-body-sm text-on-surface-muted">
                          Aliases: {p.phonetic_aliases.join(", ")}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {p.enrolments && p.enrolments.length > 0 && (
                  <div className="flex flex-wrap gap-gutter-xs pt-gutter-xs">
                    {p.enrolments.map((sample, idx) => (
                      <span
                        key={sample.id}
                        className="inline-flex items-center gap-gutter-xs rounded-sm bg-surface border border-outline-variant px-gutter-sm py-gutter-xs font-label text-label-sm text-on-surface"
                      >
                        Sample #{idx + 1}
                        {typeof sample.detector_score === "number"
                          ? ` (${Math.round(sample.detector_score * 100)}%)`
                          : ""}
                        <button
                          type="button"
                          onClick={() => void handleRevokeSample(sample.id)}
                          className="ml-1 font-bold text-urgent hover:underline"
                          title="Remove this face sample"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-gutter-xs pt-gutter-xs">
                  <label className="cursor-pointer min-h-[40px] px-gutter-md bg-tertiary-container text-on-tertiary-container rounded-sm font-label text-label-sm inline-flex items-center justify-center gap-gutter-xs">
                    <AppIcon name="upload" className="text-[16px]" />
                    <span>
                      {enrollingId === p.id ? "Enrolling..." : "Add Photo (1-3)"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={enrollingId === p.id}
                      className="hidden"
                      onChange={(e) => {
                        void handleEnrolPhotos(p, e.target.files);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={enrollingId === p.id}
                    onClick={() => void openWebcamEnrol(p)}
                    className="min-h-[40px] px-gutter-md bg-surface rounded-sm border border-outline-variant font-label text-label-sm text-on-surface inline-flex items-center justify-center gap-gutter-xs"
                  >
                    <AppIcon name="photo_camera" className="text-[16px]" />
                    <span>Snap Webcam</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewPerson(p)}
                    className="min-h-[40px] px-gutter-md bg-surface rounded-sm border border-outline-variant font-label text-label-sm text-on-surface"
                  >
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(p)}
                    className="min-h-[40px] px-gutter-md bg-surface rounded-sm border border-outline-variant font-label text-label-sm text-on-surface"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(p)}
                    className="min-h-[40px] px-gutter-md bg-surface rounded-sm border border-outline-variant font-label text-label-sm text-on-surface"
                  >
                    {p.is_active ? "Deactivate" : "Reactivate"}
                  </button>
                  {confirmDeleteId === p.id ? (
                    <div className="inline-flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        disabled={deletingId === p.id}
                        onClick={() => void handleDeletePerson(p)}
                        className="min-h-[40px] px-gutter-md bg-urgent text-on-urgent rounded-sm font-label text-label-sm disabled:opacity-50"
                      >
                        {deletingId === p.id ? "Deleting..." : "Confirm Delete"}
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === p.id}
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[40px] px-gutter-sm bg-surface rounded-sm border border-outline-variant font-label text-label-sm text-on-surface-muted"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(p.id)}
                      className="min-h-[40px] px-gutter-md bg-urgent-container rounded-sm font-label text-label-sm text-on-urgent-container"
                    >
                      Delete
                    </button>
                  )}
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
