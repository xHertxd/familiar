"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { CaregiverPerson } from "@/lib/types";

type Props = {
  patientId: string;
  people: CaregiverPerson[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
};

export function PeoplePanel({ patientId, people, onRefresh, onError, onNotice }: Props) {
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
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      });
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
          onNotice(`Enrolled ${res.enrolled_ids.length} webcam photo for ${webcamPerson.display_name}.`);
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
      if (p.is_active) {
        await apiFetch(`/caregiver/people/${p.id}`, {
          method: "DELETE",
          authMode: "caregiver",
        });
        onNotice(`${p.display_name} deactivated (hidden from Patient Mode).`);
      } else {
        await apiFetch(`/caregiver/people/${p.id}`, {
          method: "PATCH",
          authMode: "caregiver",
          body: JSON.stringify({ is_active: true }),
        });
        onNotice(`${p.display_name} reactivated.`);
      }
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Action failed.");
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

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-slate-900">
            {editingId ? "Edit Trusted Person" : "Add Trusted Person"}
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

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Name *</label>
            <input
              type="text"
              required
              placeholder="e.g. Rahul"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Relationship *</label>
            <input
              type="text"
              required
              placeholder="e.g. Son, Daughter, Doctor"
              value={relationship}
              onChange={(e) => setRelationship(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Gentle Introduction (Shown to Patient)
          </label>
          <input
            type="text"
            placeholder="e.g. Rahul lives nearby and visits on Sundays."
            value={introduction}
            onChange={(e) => setIntroduction(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Conversation Prompt (Shown to Patient)
            </label>
            <input
              type="text"
              placeholder="e.g. You both enjoy talking about cricket."
              value={conversationPrompt}
              onChange={(e) => setConversationPrompt(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Phonetic Aliases (comma-separated, Hindi/English)
            </label>
            <input
              type="text"
              placeholder="e.g. Raahul, राहुल"
              value={aliasesText}
              onChange={(e) => setAliasesText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-amber-900">
            Caregiver Private Notes (Strictly hidden from Patient Mode)
          </label>
          <textarea
            rows={2}
            placeholder="Private context only caregivers should see..."
            value={privateNotes}
            onChange={(e) => setPrivateNotes(e.target.value)}
            className="w-full rounded-lg border border-amber-300 bg-amber-50/40 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
        >
          {saving ? "Saving..." : editingId ? "Save Changes" : "Add Person"}
        </button>
      </form>

      {webcamPerson && (
        <div className="rounded-xl border-2 border-slate-300 bg-white p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-base font-bold text-slate-900">
              Webcam Face Enrolment for {webcamPerson.display_name}
            </h4>
            <button
              type="button"
              onClick={closeWebcamEnrol}
              className="text-xs font-semibold text-slate-600 underline"
            >
              Close Camera
            </button>
          </div>
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full max-w-md rounded-lg bg-slate-900"
          />
          <button
            type="button"
            disabled={enrollingId === webcamPerson.id}
            onClick={() => void captureWebcamEnrol()}
            className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            {enrollingId === webcamPerson.id ? "Enrolling..." : "Capture & Enrol Photo"}
          </button>
        </div>
      )}

      {previewPerson && (
        <div className="rounded-xl border-2 border-teal-500 bg-teal-50 p-5 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-800">
              Patient View Preview (Private notes stripped)
            </p>
            <button
              type="button"
              onClick={() => setPreviewPerson(null)}
              className="text-xs font-semibold text-teal-900 underline"
            >
              Close Preview
            </button>
          </div>
          <h4 className="text-xl font-bold text-slate-900">
            This is {previewPerson.display_name}, your {previewPerson.relationship.toLowerCase()}.
          </h4>
          {previewPerson.introduction && (
            <p className="text-base text-slate-800">{previewPerson.introduction}</p>
          )}
          {previewPerson.conversation_prompt && (
            <p className="text-sm text-teal-900">{previewPerson.conversation_prompt}</p>
          )}
        </div>
      )}

      <div className="space-y-3">
        <h3 className="text-base font-semibold text-slate-900">
          Configured People ({people.length})
        </h3>
        {localErr && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{localErr}</p>}
        {localMsg && (
          <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{localMsg}</p>
        )}
        {people.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
            No trusted people added yet. Add a family member or caregiver above.
          </p>
        ) : (
          <div className="grid gap-3">
            {people.map((p) => (
              <div
                key={p.id}
                className={`rounded-xl border bg-white p-4 flex flex-wrap items-start justify-between gap-4 ${
                  p.is_active ? "border-slate-200" : "border-slate-200 opacity-60"
                }`}
              >
                <div className="flex items-start gap-3 max-w-xl">
                  {p.avatar_url ? (
                    <img
                      src={p.avatar_url}
                      alt={p.display_name}
                      className="h-12 w-12 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-100 text-sm font-bold text-teal-800">
                      {p.display_name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-bold text-slate-900">{p.display_name}</span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                        {p.relationship}
                      </span>
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
                        {p.enrolment_count} face sample(s)
                      </span>
                      {!p.is_active && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">
                          Inactive
                        </span>
                      )}
                    </div>
                    {p.introduction && <p className="text-sm text-slate-700">{p.introduction}</p>}
                    {p.conversation_prompt && (
                      <p className="text-xs text-teal-700">Prompt: {p.conversation_prompt}</p>
                    )}
                    {p.private_notes && (
                      <p className="text-xs text-amber-800 bg-amber-50 px-2 py-1 rounded">
                        Private note (hidden from patient): {p.private_notes}
                      </p>
                    )}
                    {p.phonetic_aliases?.length > 0 && (
                      <p className="text-xs text-slate-500">
                        Aliases: {p.phonetic_aliases.join(", ")}
                      </p>
                    )}
                    {p.enrolments && p.enrolments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {p.enrolments.map((sample, idx) => (
                          <span
                            key={sample.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] text-slate-700"
                          >
                            Sample #{idx + 1}
                            {typeof sample.detector_score === "number"
                              ? ` (${Math.round(sample.detector_score * 100)}%)`
                              : ""}
                            <button
                              type="button"
                              onClick={() => void handleRevokeSample(sample.id)}
                              className="font-bold text-red-600 hover:text-red-800"
                              title="Remove this face sample"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="cursor-pointer rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                    {enrollingId === p.id ? "Enrolling..." : "Enrol Face (1-3 photos)"}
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
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                  >
                    Snap Webcam
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewPerson(p)}
                    className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    Preview Patient View
                  </button>
                  <button
                    type="button"
                    onClick={() => startEdit(p)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleActive(p)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {p.is_active ? "Deactivate" : "Reactivate"}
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
