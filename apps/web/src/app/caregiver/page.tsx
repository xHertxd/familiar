"use client";

import { AppIcon } from "@/components/AppIcon";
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
import { createPasskeyCredential, isWebAuthnSupported } from "@/lib/webauthn";

type TabId =
  | "people"
  | "voices"
  | "moments"
  | "reminders"
  | "contacts"
  | "audit"
  | "settings";

export default function CaregiverPage() {
  const router = useRouter();
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [tab, setTab] = useState<TabId>("people");
  const isOnline = useIsOnline();

  // Add / Edit patient forms
  const [showAddPatient, setShowAddPatient] = useState(false);
  const [newPatientName, setNewPatientName] = useState("");
  const [newPatientLang, setNewPatientLang] = useState<"en" | "hi">("en");
  const [editPatientName, setEditPatientName] = useState("");
  const [editPatientLang, setEditPatientLang] = useState<"en" | "hi">("en");
  const [editPatientTz, setEditPatientTz] = useState("Asia/Kolkata");
  const [editFontScale, setEditFontScale] = useState<"normal" | "large" | "xlarge">("large");
  const [editTtsRate, setEditTtsRate] = useState<number>(0.95);
  const [editAutoReadMatch, setEditAutoReadMatch] = useState<boolean>(true);

  // Quick-unlock PIN + WebAuthn
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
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
      const [pplRes, recRes, remRes, conRes, audRes, telRes, sessRes, digRes, cgRes, momRes] =
        await Promise.all([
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
          apiFetch<{ moments: MemoryMoment[] }>(`/caregiver/patients/${pid}/moments`, {
            authMode: "caregiver",
          }).catch(() => ({ moments: [] })),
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
    if (
      qTab &&
      ["people", "voices", "moments", "reminders", "contacts", "audit", "settings"].includes(qTab)
    ) {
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

  const activePatient = patients.find((p) => p.id === selectedId);

  useEffect(() => {
    if (!activePatient) return;
    queueMicrotask(() => {
      setEditPatientName(activePatient.display_name);
      setEditPatientLang(activePatient.preferred_language);
      setEditPatientTz(activePatient.timezone || "Asia/Kolkata");
      const prefs = activePatient.care_preferences || {};
      const fs = prefs.font_scale;
      setEditFontScale(fs === "normal" || fs === "xlarge" ? fs : "large");
      setEditTtsRate(typeof prefs.tts_rate === "number" ? prefs.tts_rate : 0.95);
      setEditAutoReadMatch(prefs.auto_read_match !== false);
    });
  }, [activePatient]);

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

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "people", label: `People (${people.length})` },
    { id: "voices", label: `Voices (${recordings.length})` },
    { id: "moments", label: `Moments (${moments.length})` },
    { id: "reminders", label: `Reminders (${reminders.length})` },
    { id: "contacts", label: `Contacts (${contacts.length})` },
    { id: "audit", label: "Audit" },
    { id: "settings", label: "Settings & Digest" },
  ];

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      <div className="w-full max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-md sm:py-gutter-lg flex-1 flex flex-col gap-gutter-md">
        {/* Top Header (Stitch mobile_basic_caregiver_portal scaled cleanly across desktop) */}
        <header className="flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm flex-wrap">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo.png" alt="FAMILIAR logo" className="w-9 h-9 rounded-sm" />
              {patients.length > 0 ? (
                <select
                  aria-label="Select patient"
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="min-h-[44px] px-gutter-md bg-surface-elevated border border-outline rounded-sm font-label text-label-md text-on-surface"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.display_name} ({p.preferred_language.toUpperCase()})
                    </option>
                  ))}
                </select>
              ) : (
                <span className="font-headline text-headline-sm text-on-surface">
                  Caregiver Portal
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowAddPatient((v) => !v)}
                className="min-h-[44px] px-gutter-md bg-tertiary-container rounded-sm font-label text-label-sm text-on-tertiary-container"
              >
                {showAddPatient ? "Cancel" : "+ New Patient"}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <Link
                href="/how-to-use"
                className="font-label text-label-sm text-on-surface-muted hover:text-on-surface"
              >
                How to Use
              </Link>
              <button
                type="button"
                onClick={handleSwitchToPatientMode}
                disabled={!selectedId}
                className="min-h-[44px] px-gutter-lg bg-surface-elevated border border-outline text-primary rounded-full font-label text-label-md inline-flex items-center justify-center hover:bg-surface-cream disabled:opacity-50"
              >
                Switch to Patient Mode →
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="font-label text-label-md text-on-surface-muted hover:text-on-surface underline px-gutter-xs"
              >
                Sign Out
              </button>
            </div>
          </div>

          {showAddPatient && (
            <form
              onSubmit={handleAddPatient}
              className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md flex flex-wrap items-end gap-gutter-sm"
            >
              <label className="flex-1 min-w-[200px] flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-on-surface">Patient Name *</span>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dadi"
                  value={newPatientName}
                  onChange={(e) => setNewPatientName(e.target.value)}
                  className="min-h-[44px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-on-surface">Language</span>
                <select
                  value={newPatientLang}
                  onChange={(e) => setNewPatientLang(e.target.value as "en" | "hi")}
                  className="min-h-[44px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi (हिन्दी)</option>
                </select>
              </label>
              <button
                type="submit"
                className="min-h-[44px] px-gutter-lg bg-primary text-on-primary rounded-full font-label text-label-md"
              >
                Create Patient
              </button>
            </form>
          )}
        </header>

        {!isOnline && (
          <p className="rounded-md bg-secondary-container p-gutter-md font-body text-body-sm text-on-secondary-container">
            Offline — reconnect to save caregiver changes or upload recordings.
          </p>
        )}
        {error && (
          <p className="rounded-md bg-urgent-container p-gutter-md font-body text-body-sm text-on-urgent-container">
            {error}
          </p>
        )}
        {statusMsg && (
          <p className="rounded-md bg-tertiary-container p-gutter-md font-body text-body-sm text-on-tertiary-container">
            {statusMsg}
          </p>
        )}

        {/* Compact Daily Digest Summary Strip when visible outside Settings */}
        {selectedId && digest && tab !== "settings" && (
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm">
            <div className="bg-tertiary-container rounded-md p-gutter-sm text-center">
              <div className="font-headline text-headline-sm tabular-nums text-on-tertiary-container">
                {digest.reminders_summary.acknowledged_count}
              </div>
              <div className="font-label text-label-sm text-on-tertiary-container">Done today</div>
            </div>
            <div className="bg-surface-elevated border border-outline-variant rounded-md p-gutter-sm text-center">
              <div className="font-headline text-headline-sm tabular-nums text-on-surface">
                {digest.reminders_summary.pending_count}
              </div>
              <div className="font-label text-label-sm text-on-surface-muted">Remaining</div>
            </div>
            <div
              className={`rounded-md p-gutter-sm text-center ${
                digest.reminders_summary.overdue_count > 0
                  ? "bg-urgent-container text-on-urgent-container"
                  : "bg-surface-elevated border border-outline-variant text-on-surface"
              }`}
            >
              <div className="font-headline text-headline-sm tabular-nums">
                {digest.reminders_summary.overdue_count}
              </div>
              <div className="font-label text-label-sm">Overdue</div>
            </div>
            <div className="bg-secondary-container rounded-md p-gutter-sm text-center">
              <div className="font-headline text-headline-sm tabular-nums text-on-secondary-container">
                {digest.recent_help_requests.length}
              </div>
              <div className="font-label text-label-sm text-on-secondary-container">
                Help requests
              </div>
            </div>
          </section>
        )}

        {/* Clean Underline Tab Bar (Stitch mobile_basic_caregiver_portal) */}
        {selectedId && (
          <nav
            aria-label="Caregiver sections"
            className="flex items-center gap-gutter-md sm:gap-gutter-lg border-b border-outline overflow-x-auto"
          >
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[44px] px-gutter-xs border-b-2 font-label text-label-md shrink-0 transition-colors ${
                    active
                      ? "border-primary text-primary"
                      : "border-transparent text-on-surface-muted hover:text-on-surface"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}

        {/* Active Tab Content */}
        {selectedId && (
          <main className="flex-1">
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

            {/* SETTINGS & DIGEST TAB (Stitch mobile_basic_caregiver_settings_digest scaled to desktop grid) */}
            {tab === "settings" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-start">
                {/* Left Column: Patient Accessibility + Quick PIN & Biometrics */}
                <div className="flex flex-col gap-gutter-md">
                  <form
                    onSubmit={handleUpdatePatient}
                    className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md"
                  >
                    <h2 className="font-headline text-headline-sm text-on-surface">
                      Patient Accessibility &amp; Profile
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm text-on-surface">
                          Display Name
                        </span>
                        <input
                          type="text"
                          required
                          value={editPatientName}
                          onChange={(e) => setEditPatientName(e.target.value)}
                          className="min-h-[44px] px-gutter-sm bg-surface border border-outline-variant rounded-sm font-body text-body-md"
                        />
                      </label>
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm text-on-surface">Language</span>
                        <select
                          value={editPatientLang}
                          onChange={(e) => setEditPatientLang(e.target.value as "en" | "hi")}
                          className="min-h-[44px] px-gutter-sm bg-surface border border-outline-variant rounded-sm font-body text-body-md"
                        >
                          <option value="en">English (en)</option>
                          <option value="hi">Hindi (हिन्दी)</option>
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm text-on-surface">Font Scale</span>
                        <select
                          value={editFontScale}
                          onChange={(e) =>
                            setEditFontScale(e.target.value as "normal" | "large" | "xlarge")
                          }
                          className="min-h-[44px] px-gutter-sm bg-surface border border-outline-variant rounded-sm font-body text-body-sm"
                        >
                          <option value="normal">Normal</option>
                          <option value="large">Large</option>
                          <option value="xlarge">Extra Large</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm text-on-surface">
                          Voice Speed (TTS)
                        </span>
                        <select
                          value={String(editTtsRate)}
                          onChange={(e) => setEditTtsRate(Number(e.target.value))}
                          className="min-h-[44px] px-gutter-sm bg-surface border border-outline-variant rounded-sm font-body text-body-sm"
                        >
                          <option value="0.8">Slower (0.8×)</option>
                          <option value="0.95">Calm (0.95×)</option>
                          <option value="1.05">Standard (1.05×)</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm text-on-surface">Timezone</span>
                        <input
                          type="text"
                          value={editPatientTz}
                          onChange={(e) => setEditPatientTz(e.target.value)}
                          className="min-h-[44px] px-gutter-sm bg-surface border border-outline-variant rounded-sm font-body text-body-sm"
                        />
                      </label>
                    </div>

                    <label className="flex items-center justify-between gap-gutter-sm pt-gutter-xs cursor-pointer">
                      <span className="font-body text-body-md text-on-surface">
                        Auto-read face matches aloud
                      </span>
                      <input
                        type="checkbox"
                        checked={editAutoReadMatch}
                        onChange={(e) => setEditAutoReadMatch(e.target.checked)}
                        className="w-5 h-5 accent-primary shrink-0"
                      />
                    </label>

                    <button
                      type="submit"
                      className="min-h-[48px] bg-primary text-on-primary rounded-full font-label text-label-md"
                    >
                      Save Accessibility Settings
                    </button>
                  </form>

                  {/* Quick PIN & Biometrics */}
                  <section className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <h2 className="font-headline text-headline-sm text-on-surface">
                        Quick PIN &amp; Biometrics
                      </h2>
                      <div className="flex items-center gap-gutter-xs">
                        <span
                          className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-sm ${
                            activePatient?.has_pin
                              ? "bg-tertiary-container text-on-tertiary-container"
                              : "bg-secondary-container text-on-secondary-container"
                          }`}
                        >
                          {activePatient?.has_pin ? "PIN Active" : "No PIN"}
                        </span>
                        {(activePatient?.passkey_count || 0) > 0 && (
                          <span className="px-gutter-sm py-gutter-xs rounded-sm bg-tertiary-container font-label text-label-sm text-on-tertiary-container">
                            {activePatient?.passkey_count} Passkey
                          </span>
                        )}
                      </div>
                    </div>

                    <form onSubmit={handleSavePin} className="flex gap-gutter-xs">
                      <div className="relative flex-1 min-w-0 flex items-center">
                        <input
                          type={showPin ? "text" : "password"}
                          inputMode="numeric"
                          pattern="\d{4,6}"
                          maxLength={6}
                          required
                          placeholder="4–6 digit PIN"
                          value={pin}
                          onChange={(e) => setPin(e.target.value)}
                          className="w-full min-w-0 min-h-[44px] pl-gutter-md pr-10 bg-surface border border-outline-variant rounded-sm font-mono text-body-md text-center"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPin((v) => !v)}
                          aria-label={showPin ? "Hide PIN" : "Show PIN"}
                          aria-pressed={showPin}
                          className="absolute right-1 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-sm text-on-surface-muted hover:text-on-surface"
                        >
                          <AppIcon
                            name={showPin ? "visibility_off" : "visibility"}
                            className="text-[18px]"
                          />
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={!selectedId}
                        className="min-h-[44px] px-gutter-lg bg-primary text-on-primary rounded-full font-label text-label-md shrink-0 disabled:opacity-50"
                      >
                        Save PIN
                      </button>
                    </form>

                    <button
                      type="button"
                      disabled={!selectedId || !webauthnReady || registeringPasskey}
                      onClick={() => void handleRegisterBiometrics()}
                      className="w-full min-h-[44px] bg-surface border border-outline-variant rounded-full font-label text-label-md text-on-surface inline-flex items-center justify-center gap-gutter-xs disabled:opacity-50"
                    >
                      <AppIcon name="fingerprint" className="text-[20px]" />
                      <span>
                        {registeringPasskey
                          ? "Registering Biometrics..."
                          : webauthnReady
                          ? "Enable Biometrics (Passkey)"
                          : "Biometrics Unavailable"}
                      </span>
                    </button>
                  </section>
                </div>

                {/* Right Column: Daily Digest, Paired Devices, Co-Caregivers & Danger Zone */}
                <div className="flex flex-col gap-gutter-md">
                  {digest && (
                    <section className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
                      <h2 className="font-headline text-headline-sm text-on-surface">
                        Daily Digest · {digest.patient.display_name}
                      </h2>
                      <div className="grid grid-cols-3 gap-gutter-xs text-center">
                        <div className="p-gutter-md bg-tertiary-container rounded-md">
                          <div className="font-headline text-headline-md tabular-nums text-on-tertiary-container">
                            {digest.reminders_summary.acknowledged_count}
                          </div>
                          <div className="font-label text-label-sm text-on-tertiary-container">
                            Done
                          </div>
                        </div>
                        <div className="p-gutter-md bg-surface rounded-md">
                          <div className="font-headline text-headline-md tabular-nums text-on-surface">
                            {digest.reminders_summary.pending_count}
                          </div>
                          <div className="font-label text-label-sm text-on-surface-muted">Left</div>
                        </div>
                        <div className="p-gutter-md bg-urgent-container rounded-md">
                          <div className="font-headline text-headline-md tabular-nums text-on-urgent-container">
                            {digest.reminders_summary.overdue_count}
                          </div>
                          <div className="font-label text-label-sm text-on-urgent-container">
                            Overdue
                          </div>
                        </div>
                      </div>
                      <p className="font-body text-body-sm text-on-surface-muted">
                        Help taps logged: {digest.recent_help_requests.length} · Reminders
                        acknowledged: {digest.reminders_summary.acknowledged_count}/
                        {digest.reminders_summary.total_today} (seen ≠ medication taken)
                      </p>
                      {digest.recent_voice_interactions.length > 0 && (
                        <div className="flex flex-col gap-gutter-xs pt-gutter-xs border-t border-outline-variant">
                          <span className="font-label text-label-sm text-on-surface-muted">
                            Recent Voice Assistant Queries
                          </span>
                          {digest.recent_voice_interactions.map((q) => (
                            <p key={q.id} className="font-body text-body-sm text-on-surface">
                              <span className="font-mono text-mono-sm text-primary mr-2">
                                {q.mapped_intent || "QUERY"}
                              </span>
                              &ldquo;{q.transcript_text || "Voice audio query"}&rdquo;
                            </p>
                          ))}
                        </div>
                      )}
                    </section>
                  )}

                  {/* Paired Patient Devices */}
                  <section className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-sm">
                    <h2 className="font-headline text-headline-sm text-on-surface">
                      Paired Patient Devices ({sessions.length})
                    </h2>
                    {sessions.length === 0 ? (
                      <p className="font-body text-body-sm text-on-surface-muted">
                        No active paired patient devices.
                      </p>
                    ) : (
                      <div className="divide-y divide-outline-variant">
                        {sessions.map((s) => (
                          <div
                            key={s.id}
                            className="py-gutter-sm flex items-center justify-between gap-gutter-sm"
                          >
                            <div className="flex flex-col">
                              <span className="font-label text-label-md text-on-surface">
                                {s.device_label || "Patient Device"}
                              </span>
                              <span className="font-mono text-mono-sm text-on-surface-muted">
                                Expires {new Date(s.expires_at).toLocaleDateString()}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={revokingSessionId === s.id}
                              onClick={() => void handleRevokeSession(s.id)}
                              className="min-h-[36px] px-gutter-md bg-urgent-container rounded-sm font-label text-label-sm text-on-urgent-container disabled:opacity-50"
                            >
                              {revokingSessionId === s.id ? "Revoking..." : "Revoke"}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Co-Caregivers */}
                  <section className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
                    <h2 className="font-headline text-headline-sm text-on-surface">
                      Co-Caregivers ({caregivers.length})
                    </h2>
                    {activePatient?.role === "primary_caregiver" && (
                      <form onSubmit={handleInviteCaregiver} className="flex gap-gutter-xs">
                        <input
                          type="email"
                          required
                          placeholder="Invite co-caregiver by email..."
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                          className="flex-1 min-w-0 min-h-[44px] px-gutter-sm bg-surface border border-outline-variant rounded-sm font-body text-body-md"
                        />
                        <button
                          type="submit"
                          disabled={invitingCaregiver}
                          className="min-h-[44px] px-gutter-md bg-primary text-on-primary rounded-sm font-label text-label-sm shrink-0 disabled:opacity-50"
                        >
                          {invitingCaregiver ? "Inviting..." : "Invite"}
                        </button>
                      </form>
                    )}
                    <div className="divide-y divide-outline-variant">
                      {caregivers.map((cg) => (
                        <div
                          key={cg.id}
                          className="py-gutter-sm flex items-center justify-between gap-gutter-sm"
                        >
                          <div>
                            <p className="font-body text-body-md text-on-surface">
                              {cg.email || cg.user_id}
                            </p>
                            <p className="font-label text-label-sm text-on-surface-muted">
                              {cg.role === "primary_caregiver" ? "Primary Caregiver" : "Co-Caregiver"}
                            </p>
                          </div>
                          {activePatient?.role === "primary_caregiver" &&
                            cg.role !== "primary_caregiver" && (
                              <button
                                type="button"
                                onClick={() => void handleRevokeCaregiver(cg.id)}
                                className="min-h-[36px] px-gutter-sm bg-urgent-container rounded-sm font-label text-label-sm text-on-urgent-container"
                              >
                                Revoke
                              </button>
                            )}
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Danger Zone */}
                  {activePatient?.role === "primary_caregiver" && (
                    <form
                      onSubmit={handleDeletePatient}
                      className="bg-urgent-container rounded-md p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-sm"
                    >
                      <h2 className="font-headline text-headline-sm text-urgent">
                        Delete Patient Data
                      </h2>
                      <p className="font-body text-body-sm text-on-urgent-container text-pretty">
                        Permanently erases all face photos, voice notes, Memory Moments, and
                        reminders for <strong>{activePatient.display_name}</strong>. Type{" "}
                        <span className="font-mono">{activePatient.display_name}</span> to confirm.
                      </p>
                      <input
                        type="text"
                        placeholder={`Type ${activePatient.display_name} to confirm`}
                        value={deleteConfirmName}
                        onChange={(e) => setDeleteConfirmName(e.target.value)}
                        className="min-h-[44px] px-gutter-sm bg-surface-elevated border border-urgent rounded-sm font-body text-body-md"
                      />
                      <button
                        type="submit"
                        disabled={
                          deletingPatient ||
                          deleteConfirmName.trim() !== activePatient.display_name
                        }
                        className="w-full min-h-[48px] bg-urgent text-on-urgent rounded-sm font-label text-label-md disabled:opacity-50"
                      >
                        {deletingPatient ? "Deleting..." : "Delete Patient Data"}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            )}
          </main>
        )}

        <footer className="pt-gutter-sm text-center border-t border-outline-variant/60">
          <Link href="/" className="font-label text-label-sm text-primary hover:underline">
            ← Back to Welcome
          </Link>
        </footer>
      </div>
    </div>
  );
}
