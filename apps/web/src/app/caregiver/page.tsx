"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { AuditPanel } from "@/components/caregiver/AuditPanel";
import { MomentsPanel } from "@/components/caregiver/MomentsPanel";
import { PeoplePanel } from "@/components/caregiver/PeoplePanel";
import {
  ContactsPanel,
  RemindersPanel,
} from "@/components/caregiver/RemindersAndContactsPanel";
import { VoicesPanel } from "@/components/caregiver/VoicesPanel";
import {
  apiFetch,
  clearAllSessions,
  enterPatientSession,
  getCaregiverToken,
  getPairedPatientId,
} from "@/lib/api";
import { useClientSnapshot, useIsOnline } from "@/lib/clientHooks";
import { createPasskeyCredential, isWebAuthnSupported } from "@/lib/webauthn";
import type {
  AuditEventRow,
  CaregiverDigestResponse,
  CaregiverMemberRow,
  CaregiverPerson,
  CaregiverReminder,
  CaregiverSessionRow,
  MemoryMoment,
  PatientRow,
  RecordingItem,
  ReminderEventRow,
  TrustedContact,
} from "@/lib/types";

type TabId = "people" | "voices" | "moments" | "reminders" | "contacts" | "audit";

export default function CaregiverPage() {
  const router = useRouter();
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [tab, setTab] = useState<TabId>("people");
  const isOnline = useIsOnline();

  // Add / Edit patient inline forms
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [newPatientName, setNewPatientName] = useState("");
  const [newPatientLang, setNewPatientLang] = useState<"en" | "hi">("en");
  const [showEditPatient, setShowEditPatient] = useState(false);
  const [editPatientName, setEditPatientName] = useState("");
  const [editPatientLang, setEditPatientLang] = useState<"en" | "hi">("en");
  const [editPatientTz, setEditPatientTz] = useState("Asia/Kolkata");
  const [editFontScale, setEditFontScale] = useState<"normal" | "large" | "xlarge">("large");
  const [editTtsRate, setEditTtsRate] = useState<number>(0.95);
  const [editAutoReadMatch, setEditAutoReadMatch] = useState<boolean>(true);

  // Quick-unlock PIN + WebAuthn
  const [pin, setPin] = useState("");
  const webauthnReady = useClientSnapshot(() => isWebAuthnSupported(), false);
  const [registeringPasskey, setRegisteringPasskey] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Patient-scoped data
  const [people, setPeople] = useState<CaregiverPerson[]>([]);
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [moments, setMoments] = useState<MemoryMoment[]>([]);
  const [reminders, setReminders] = useState<CaregiverReminder[]>([]);
  const [recentEvents, setRecentEvents] = useState<ReminderEventRow[]>([]);
  const [contacts, setContacts] = useState<TrustedContact[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEventRow[]>([]);
  const [sessions, setSessions] = useState<CaregiverSessionRow[]>([]);
  const [caregivers, setCaregivers] = useState<CaregiverMemberRow[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitingCaregiver, setInvitingCaregiver] = useState(false);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [deletingPatient, setDeletingPatient] = useState(false);
  const [digest, setDigest] = useState<CaregiverDigestResponse | null>(null);
  const [revokingSessionId, setRevokingSessionId] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<{
    total_attempts: number;
    by_state: Record<string, number>;
    avg_latency_ms: number;
  } | null>(null);

  const loadPatientData = useCallback(async (pid: string) => {
    if (!pid) return;
    try {
      const [pplRes, recRes, remRes, conRes, audRes, telRes, sessRes, digRes, cgRes, momRes] = await Promise.all([
        apiFetch<{ people: CaregiverPerson[] }>(`/caregiver/patients/${pid}/people`, {
          authMode: "caregiver",
        }),
        apiFetch<{ recordings: RecordingItem[] }>(`/caregiver/patients/${pid}/recordings`, {
          authMode: "caregiver",
        }),
        apiFetch<{ reminders: CaregiverReminder[]; recent_events: ReminderEventRow[] }>(
          `/caregiver/patients/${pid}/reminders`,
          { authMode: "caregiver" }
        ),
        apiFetch<{ contacts: TrustedContact[] }>(`/caregiver/patients/${pid}/contacts`, {
          authMode: "caregiver",
        }),
        apiFetch<{ events: AuditEventRow[] }>(`/caregiver/patients/${pid}/audit`, {
          authMode: "caregiver",
        }),
        apiFetch<{
          total_attempts: number;
          by_state: Record<string, number>;
          avg_latency_ms: number;
        }>(`/caregiver/patients/${pid}/telemetry/recognition`, { authMode: "caregiver" }),
        apiFetch<{ sessions: CaregiverSessionRow[] }>(
          `/caregiver/patients/${pid}/patient-sessions`,
          { authMode: "caregiver" }
        ).catch(() => ({ sessions: [] })),
        apiFetch<CaregiverDigestResponse>(`/caregiver/patients/${pid}/digest`, {
          authMode: "caregiver",
        }).catch(() => null),
        apiFetch<{ caregivers: CaregiverMemberRow[] }>(
          `/caregiver/patients/${pid}/caregivers`,
          { authMode: "caregiver" }
        ).catch(() => ({ caregivers: [] })),
        apiFetch<{ moments: MemoryMoment[] }>(
          `/caregiver/patients/${pid}/moments`,
          { authMode: "caregiver" }
        ).catch(() => ({ moments: [] })),
      ]);
      setPeople(pplRes.people);
      setRecordings(recRes.recordings);
      setMoments(momRes.moments);
      setReminders(remRes.reminders);
      setRecentEvents(remRes.recent_events);
      setContacts(conRes.contacts);
      setAuditEvents(audRes.events);
      setTelemetry(telRes);
      setSessions(sessRes.sessions);
      setDigest(digRes);
      setCaregivers(cgRes.caregivers);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load patient records.");
    }
  }, []);

  useEffect(() => {
    if (!getCaregiverToken()) {
      router.replace("/login");
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const qTab = params.get("tab") as TabId | null;
    if (qTab && ["people", "voices", "moments", "reminders", "contacts", "audit"].includes(qTab)) {
      queueMicrotask(() => setTab(qTab));
    }

    apiFetch<{ patients: PatientRow[] }>("/caregiver/patients", { authMode: "caregiver" })
      .then((res) => {
        setPatients(res.patients);
        const preferred = getPairedPatientId();
        const found = res.patients.find((p) => p.id === preferred) || res.patients[0];
        if (found) setSelectedId(found.id);
      })
      .catch((err: Error) => setError(err.message));
  }, [router]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadPatientData(selectedId);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedId, loadPatientData]);

  async function handleAddPatient(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ patient: PatientRow }>("/caregiver/patients", {
        method: "POST",
        authMode: "caregiver",
        body: JSON.stringify({
          display_name: newPatientName,
          preferred_language: newPatientLang,
        }),
      });
      const created = { ...res.patient, has_pin: false };
      setPatients((prev) => [...prev, created]);
      setSelectedId(created.id);
      setNewPatientName("");
      setShowAddPatient(false);
      setStatusMsg(`Added patient profile "${created.display_name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add patient.");
    }
  }

  function openEditPatient() {
    if (!activePatient) return;
    setEditPatientName(activePatient.display_name);
    setEditPatientLang(activePatient.preferred_language);
    setEditPatientTz(activePatient.timezone || "Asia/Kolkata");
    const prefs = activePatient.care_preferences || {};
    const fs = prefs.font_scale;
    setEditFontScale(fs === "normal" || fs === "xlarge" ? fs : "large");
    setEditTtsRate(typeof prefs.tts_rate === "number" ? prefs.tts_rate : 0.95);
    setEditAutoReadMatch(prefs.auto_read_match !== false);
    setShowEditPatient((v) => !v);
    setShowAddPatient(false);
  }

  async function handleUpdatePatient(e: FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ patient: PatientRow }>(`/caregiver/patients/${selectedId}`, {
        method: "PATCH",
        authMode: "caregiver",
        body: JSON.stringify({
          display_name: editPatientName,
          preferred_language: editPatientLang,
          timezone: editPatientTz,
          care_preferences: {
            font_scale: editFontScale,
            tts_rate: editTtsRate,
            auto_read_match: editAutoReadMatch,
          },
        }),
      });
      setPatients((prev) =>
        prev.map((p) => (p.id === selectedId ? { ...p, ...res.patient } : p))
      );
      setShowEditPatient(false);
      setStatusMsg(`Updated settings for "${res.patient.display_name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update patient.");
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setRevokingSessionId(sessionId);
    setError(null);
    try {
      await apiFetch(`/caregiver/patient-sessions/${sessionId}`, {
        method: "DELETE",
        authMode: "caregiver",
      });
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setStatusMsg("Revoked paired patient device session.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke device session.");
    } finally {
      setRevokingSessionId(null);
    }
  }

  async function handleInviteCaregiver(e: FormEvent) {
    e.preventDefault();
    if (!selectedId || !inviteEmail.trim()) return;
    setInvitingCaregiver(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await apiFetch<{ caregiver: CaregiverMemberRow }>(
        `/caregiver/patients/${selectedId}/caregivers`,
        {
          method: "POST",
          authMode: "caregiver",
          body: JSON.stringify({ email: inviteEmail.trim(), role: "caregiver" }),
        }
      );
      setCaregivers((prev) => [...prev, res.caregiver]);
      setInviteEmail("");
      setStatusMsg(`Granted caregiver access to ${res.caregiver.email || "user"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not invite caregiver.");
    } finally {
      setInvitingCaregiver(false);
    }
  }

  async function handleRevokeCaregiver(membershipId: string) {
    setError(null);
    setStatusMsg(null);
    try {
      await apiFetch(`/caregiver/caregivers/${membershipId}`, {
        method: "DELETE",
        authMode: "caregiver",
      });
      setCaregivers((prev) => prev.filter((c) => c.id !== membershipId));
      setStatusMsg("Revoked co-caregiver access.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not revoke caregiver.");
    }
  }

  async function handleDeletePatient(e: FormEvent) {
    e.preventDefault();
    if (!activePatient || deleteConfirmName.trim() !== activePatient.display_name) {
      setError(`Type "${activePatient?.display_name}" exactly to confirm deletion.`);
      return;
    }
    setDeletingPatient(true);
    setError(null);
    setStatusMsg(null);
    try {
      await apiFetch(`/caregiver/patients/${activePatient.id}`, {
        method: "DELETE",
        authMode: "caregiver",
      });
      const remaining = patients.filter((p) => p.id !== activePatient.id);
      setPatients(remaining);
      setSelectedId(remaining[0]?.id ?? "");
      setDeleteConfirmName("");
      setStatusMsg(`Deleted patient "${activePatient.display_name}" and all associated data.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete patient.");
    } finally {
      setDeletingPatient(false);
    }
  }

  async function handleRegisterBiometrics() {
    if (!selectedId) return;
    setRegisteringPasskey(true);
    setError(null);
    setStatusMsg(null);
    try {
      const optRes = await apiFetch<{ options: Record<string, unknown>; challenge_token: string }>(
        "/auth/webauthn/register/options",
        {
          method: "POST",
          authMode: "caregiver",
          body: JSON.stringify({ device_name: navigator.platform || "Caregiver Device" }),
        }
      );
      const credential = await createPasskeyCredential(optRes.options);
      await apiFetch("/auth/webauthn/register/verify", {
        method: "POST",
        authMode: "caregiver",
        body: JSON.stringify({
          patient_id: selectedId,
          device_name: navigator.platform || "Caregiver Device",
          challenge_token: optRes.challenge_token,
          credential,
        }),
      });
      setPatients((prev) =>
        prev.map((p) => ({ ...p, passkey_count: (p.passkey_count || 0) + 1 }))
      );
      setStatusMsg(
        "Device biometrics registered! You can now use Fingerprint / Face ID / Windows Hello from Patient Mode Caregiver Unlock."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Biometric registration failed.");
    } finally {
      setRegisteringPasskey(false);
    }
  }

  async function handleSavePin(e: FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    setError(null);
    setStatusMsg(null);
    try {
      await apiFetch("/auth/caregiver/pin", {
        method: "POST",
        authMode: "caregiver",
        body: JSON.stringify({ patient_id: selectedId, pin }),
      });
      setPin("");
      setStatusMsg(
        "Quick-unlock PIN saved! You can now switch to Patient Mode and unlock with this PIN."
      );
      setPatients((prev) =>
        prev.map((p) => (p.id === selectedId ? { ...p, has_pin: true } : p))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save PIN.");
    }
  }

  async function handleSwitchToPatientMode() {
    if (!selectedId) return;
    setError(null);
    try {
      const res = await apiFetch<{ patient_token: string; patient_id: string }>(
        `/caregiver/patients/${selectedId}/patient-session`,
        {
          method: "POST",
          authMode: "caregiver",
          body: JSON.stringify({ device_label: "Browser Patient Mode" }),
        }
      );
      enterPatientSession(res.patient_token, res.patient_id);
      router.push("/patient");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not launch Patient Mode.");
    }
  }

  function handleSignOut() {
    clearAllSessions();
    router.push("/");
  }

  const activePatient = patients.find((p) => p.id === selectedId);

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "people", label: `Trusted People (${people.length})` },
    { id: "voices", label: `Familiar Voices (${recordings.length})` },
    { id: "moments", label: `Memory Moments (${moments.length})` },
    { id: "reminders", label: `Reminders (${reminders.length})` },
    { id: "contacts", label: `Trusted Contacts (${contacts.length})` },
    { id: "audit", label: "Audit Log" },
  ];

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="FAMILIAR logo" className="h-10 w-10 rounded-xl shadow-sm" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              Caregiver Portal
            </p>
            <h1 className="text-2xl font-bold text-slate-900">
              {activePatient ? `Managing ${activePatient.display_name}` : "Caregiver Dashboard"}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/how-to-use"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
          >
            How to Use
          </Link>
          <button
            type="button"
            onClick={handleSwitchToPatientMode}
            disabled={!selectedId}
            className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
          >
            Switch to Patient Mode →
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-100"
          >
            Sign Out
          </button>
        </div>
      </header>

      {!isOnline && (
        <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-950">
          Offline — reconnect to save caregiver changes or upload recordings.
        </p>
      )}
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {statusMsg && (
        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{statusMsg}</p>
      )}

      {/* Patient selector + Add Patient + Quick-Unlock PIN */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Patient Profiles</h2>
            <div className="flex gap-2">
              {activePatient && (
                <button
                  type="button"
                  onClick={openEditPatient}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  {showEditPatient ? "Cancel Edit" : "Edit Patient"}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowAddPatient((v) => !v);
                  setShowEditPatient(false);
                }}
                className="rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
              >
                {showAddPatient ? "Cancel" : "+ Add Patient"}
              </button>
            </div>
          </div>

          {patients.length > 0 ? (
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name} ({p.preferred_language.toUpperCase()})
                </option>
              ))}
            </select>
          ) : (
            <p className="text-sm text-slate-500">No patients yet. Click &ldquo;+ Add Patient&rdquo;.</p>
          )}

          {showAddPatient && (
            <form onSubmit={handleAddPatient} className="space-y-3 border-t border-slate-100 pt-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  placeholder="Patient display name"
                  value={newPatientName}
                  onChange={(e) => setNewPatientName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={newPatientLang}
                  onChange={(e) => setNewPatientLang(e.target.value as "en" | "hi")}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={!isOnline}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Create Patient Profile
              </button>
            </form>
          )}

          {showEditPatient && activePatient && (
            <form onSubmit={handleUpdatePatient} className="space-y-3 border-t border-slate-100 pt-3">
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  value={editPatientName}
                  onChange={(e) => setEditPatientName(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={editPatientLang}
                  onChange={(e) => setEditPatientLang(e.target.value as "en" | "hi")}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                </select>
                <input
                  type="text"
                  required
                  value={editPatientTz}
                  onChange={(e) => setEditPatientTz(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-3">
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Patient Text Size</span>
                  <select
                    value={editFontScale}
                    onChange={(e) =>
                      setEditFontScale(e.target.value as "normal" | "large" | "xlarge")
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  >
                    <option value="normal">Normal</option>
                    <option value="large">Large (Recommended)</option>
                    <option value="xlarge">Extra Large</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs font-medium text-slate-700">
                  <span>Voice Readout Speed ({editTtsRate.toFixed(2)}x)</span>
                  <input
                    type="range"
                    min="0.7"
                    max="1.2"
                    step="0.05"
                    value={editTtsRate}
                    onChange={(e) => setEditTtsRate(parseFloat(e.target.value))}
                    className="w-full accent-teal-600"
                  />
                </label>
                <label className="flex items-center gap-2 pt-4 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={editAutoReadMatch}
                    onChange={(e) => setEditAutoReadMatch(e.target.checked)}
                    className="h-4 w-4 rounded accent-teal-600"
                  />
                  <span>Auto-read face matches aloud</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={!isOnline}
                className="rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
              >
                Save Patient Settings
              </button>
            </form>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Quick-Unlock (PIN &amp; Biometrics)</h2>
          <p className="text-xs text-slate-600">
            Unlock Caregiver Mode from the patient&apos;s device without re-typing email &amp; password.
            {activePatient?.has_pin ? " PIN: Configured." : " PIN: Not set."}
            {activePatient?.passkey_count ? ` Biometrics: ${activePatient.passkey_count} passkey(s).` : ""}
          </p>
          <form onSubmit={handleSavePin} className="flex flex-wrap items-center gap-3">
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4,6}"
              required
              placeholder="4-6 digit PIN"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="w-40 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={!selectedId || !isOnline}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Save PIN
            </button>
            {webauthnReady && (
              <button
                type="button"
                disabled={!selectedId || !isOnline || registeringPasskey}
                onClick={() => void handleRegisterBiometrics()}
                className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-50"
              >
                {registeringPasskey ? "Waiting for Biometrics..." : "Register Device Biometrics"}
              </button>
            )}
          </form>
        </div>
      </section>

      {selectedId && (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Daily Digest (Last 24h)</h2>
              {digest && (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  {digest.reminders_summary.acknowledged_count}/{digest.reminders_summary.total_today} reminders done
                </span>
              )}
            </div>
            {digest ? (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg bg-emerald-50 p-2.5 text-emerald-900">
                    <p className="text-lg font-bold">{digest.reminders_summary.acknowledged_count}</p>
                    <p>Acknowledged</p>
                  </div>
                  <div className="rounded-lg bg-amber-50 p-2.5 text-amber-900">
                    <p className="text-lg font-bold">{digest.reminders_summary.pending_count}</p>
                    <p>Remaining</p>
                  </div>
                  <div className="rounded-lg bg-red-50 p-2.5 text-red-900">
                    <p className="text-lg font-bold">{digest.reminders_summary.overdue_count}</p>
                    <p>Urgent Due</p>
                  </div>
                </div>
                {digest.recent_help_requests.length > 0 && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-red-900">
                    <p className="font-semibold">
                      Recent Help Requests ({digest.recent_help_requests.length})
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {digest.recent_help_requests.slice(0, 3).map((hr) => (
                        <li key={hr.id}>
                          • {hr.status} ({hr.trigger_source}) —{" "}
                          {new Date(hr.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div>
                  <p className="font-semibold text-slate-700">
                    Recent Assistant Questions ({digest.recent_voice_interactions.length})
                  </p>
                  {digest.recent_voice_interactions.length === 0 ? (
                    <p className="text-slate-500">No assistant queries in the last 24 hours.</p>
                  ) : (
                    <ul className="mt-1 space-y-1 text-slate-600">
                      {digest.recent_voice_interactions.slice(0, 3).map((vi) => (
                        <li key={vi.id} className="truncate">
                          • [{vi.mapped_intent || "QUERY"}] &ldquo;
                          {vi.transcript_text || vi.input_mode}&rdquo;
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Loading digest...</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Paired Patient Devices</h2>
              <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800">
                {sessions.length} active
              </span>
            </div>
            {sessions.length === 0 ? (
              <p className="text-xs text-slate-500">
                No active Patient Mode device sessions right now. Open Patient Mode on a tablet or
                phone to pair it.
              </p>
            ) : (
              <ul className="space-y-2">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-800">{s.device_label}</p>
                      <p className="text-slate-500">
                        Paired {new Date(s.created_at).toLocaleDateString()} · Expires{" "}
                        {new Date(s.expires_at).toLocaleDateString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={revokingSessionId === s.id}
                      onClick={() => void handleRevokeSession(s.id)}
                      className="rounded-lg border border-red-200 bg-white px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      {revokingSessionId === s.id ? "Revoking..." : "Revoke"}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {selectedId && activePatient && (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Co-Caregivers</h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                {caregivers.length} authorised
              </span>
            </div>
            <ul className="space-y-2 text-xs">
              {caregivers.map((cg) => (
                <li
                  key={cg.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <div>
                    <p className="font-semibold text-slate-800">
                      {cg.email || cg.user_id} {cg.is_self ? "(You)" : ""}
                    </p>
                    <p className="text-slate-500">{cg.role}</p>
                  </div>
                  {activePatient.role === "primary_caregiver" && !cg.is_self && (
                    <button
                      type="button"
                      onClick={() => void handleRevokeCaregiver(cg.id)}
                      className="rounded-lg border border-red-200 bg-white px-2.5 py-1 font-semibold text-red-700 hover:bg-red-50"
                    >
                      Revoke
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {activePatient.role === "primary_caregiver" && (
              <form onSubmit={handleInviteCaregiver} className="flex flex-wrap gap-2 pt-1">
                <input
                  type="email"
                  required
                  placeholder="Co-caregiver email (already signed up)"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={!isOnline || invitingCaregiver}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {invitingCaregiver ? "Adding..." : "Add Caregiver"}
                </button>
              </form>
            )}
          </div>

          <div className="rounded-xl border border-red-200 bg-white p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Privacy, Consent &amp; Data Deletion</h2>
            <p className="text-xs text-slate-600">
              Raw camera recognition frames and voice command clips are discarded immediately after
              processing. Embeddings and private recordings are stored solely for{" "}
              <strong>{activePatient.display_name}</strong> and can be permanently erased anytime.
            </p>
            {activePatient.role === "primary_caregiver" && (
              <form onSubmit={handleDeletePatient} className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  placeholder={`Type "${activePatient.display_name}" to delete all data`}
                  value={deleteConfirmName}
                  onChange={(e) => setDeleteConfirmName(e.target.value)}
                  className="flex-1 min-w-[200px] rounded-lg border border-red-200 px-3 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={!isOnline || deletingPatient}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {deletingPatient ? "Deleting..." : "Delete Patient Data"}
                </button>
              </form>
            )}
          </div>
        </section>
      )}

      {/* Tabs */}
      {selectedId && (
        <>
          <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                  tab === t.id
                    ? "bg-teal-600 text-white"
                    : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          {tab === "people" && (
            <PeoplePanel
              patientId={selectedId}
              people={people}
              onRefresh={() => loadPatientData(selectedId)}
              onError={(msg) => setError(msg || null)}
              onNotice={(msg) => setStatusMsg(msg || null)}
            />
          )}
          {tab === "voices" && (
            <VoicesPanel
              patientId={selectedId}
              people={people}
              recordings={recordings}
              onRefresh={() => loadPatientData(selectedId)}
              onError={(msg) => setError(msg || null)}
              onNotice={(msg) => setStatusMsg(msg || null)}
            />
          )}
          {tab === "moments" && (
            <MomentsPanel
              patientId={selectedId}
              people={people}
              recordings={recordings}
              moments={moments}
              onRefresh={() => loadPatientData(selectedId)}
              onError={(msg) => setError(msg || null)}
              onNotice={(msg) => setStatusMsg(msg || null)}
            />
          )}
          {tab === "reminders" && (
            <RemindersPanel
              patientId={selectedId}
              patientTimezone={activePatient?.timezone || "Asia/Kolkata"}
              people={people}
              reminders={reminders}
              recentEvents={recentEvents}
              onRefresh={() => loadPatientData(selectedId)}
              onError={(msg) => setError(msg || null)}
              onNotice={(msg) => setStatusMsg(msg || null)}
            />
          )}
          {tab === "contacts" && (
            <ContactsPanel
              patientId={selectedId}
              contacts={contacts}
              onRefresh={() => loadPatientData(selectedId)}
              onError={(msg) => setError(msg || null)}
              onNotice={(msg) => setStatusMsg(msg || null)}
            />
          )}
          {tab === "audit" && <AuditPanel events={auditEvents} telemetry={telemetry} />}
        </>
      )}

      <footer className="text-sm text-slate-500">
        <Link href="/" className="hover:underline">
          ← Home
        </Link>
      </footer>
    </main>
  );
}
