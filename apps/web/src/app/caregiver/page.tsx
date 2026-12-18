"use client";

import { AppIcon } from "@/components/AppIcon";
import { LoadingSplash } from "@/components/LoadingSplash";
import { ThemeToggle } from "@/components/ThemeToggle";
import gsap from "gsap";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { AuditPanel } from "@/components/caregiver/AuditPanel";
import { MomentsPanel } from "@/components/caregiver/MomentsPanel";
import { PeoplePanel } from "@/components/caregiver/PeoplePanel";
import {
  ContactsPanel,
  RemindersPanel,
} from "@/components/caregiver/RemindersAndContactsPanel";
import { SafePlacesPanel } from "@/components/caregiver/SafePlacesPanel";
import { VoicesPanel } from "@/components/caregiver/VoicesPanel";
import {
  apiFetch,
  clearAllSessions,
  createDomainHandoffUrl,
  ensureCrossDomainSession,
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
  | "places"
  | "audit"
  | "settings";

export default function CaregiverPage() {
  const router = useRouter();
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [tab, setTab] = useState<TabId>("people");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [menuSwitchOpen, setMenuSwitchOpen] = useState(false);
  const [booting, setBooting] = useState(true);
  const portalRef = useRef<HTMLDivElement | null>(null);
  const isOnline = useIsOnline();

  const [showAddPatient, setShowAddPatient] = useState(false);
  const [newPatientName, setNewPatientName] = useState("");
  const [newPatientLang, setNewPatientLang] = useState<"en" | "hi">("en");
  const [editPatientName, setEditPatientName] = useState("");
  const [editPatientLang, setEditPatientLang] = useState<"en" | "hi">("en");
  const [editPatientTz, setEditPatientTz] = useState("Asia/Kolkata");
  const [editFontScale, setEditFontScale] = useState<"normal" | "large" | "xlarge">("large");
  const [editTtsRate, setEditTtsRate] = useState<number>(0.95);
  const [editAutoReadMatch, setEditAutoReadMatch] = useState<boolean>(true);

  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const webauthnReady = useClientSnapshot(() => isWebAuthnSupported(), false);
  const [registeringPasskey, setRegisteringPasskey] = useState(false);
  const [showPasskeyPrompt, setShowPasskeyPrompt] = useState(false);
  const [targetDomainInput, setTargetDomainInput] = useState("https://familiar.xhertxd.me");
  const [handoffCopied, setHandoffCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const qTab = params.get("tab") as TabId | null;
    if (
      qTab &&
      ["people", "voices", "moments", "reminders", "contacts", "places", "audit", "settings"].includes(qTab)
    ) {
      queueMicrotask(() => setTab(qTab));
    }

    async function bootCaregiver() {
      if (!getCaregiverToken()) {
        await ensureCrossDomainSession();
      }
      if (!active) return;
      if (!getCaregiverToken()) {
        router.replace("/login");
        return;
      }

      try {
        const res = await apiFetch<{ patients: PatientRow[] }>("/caregiver/patients", {
          authMode: "caregiver",
        });
        if (!active) return;
        setPatients(res.patients);
        const preferred = getPairedPatientId();
        const found = res.patients.find((p) => p.id === preferred) || res.patients[0];
        if (found) setSelectedId(found.id);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load patient records.");
        }
      } finally {
        if (active) setBooting(false);
      }
    }

    void bootCaregiver();
    return () => {
      active = false;
    };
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

  useEffect(() => {
    if (!selectedId) return;
    const root = portalRef.current;
    if (!root) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-gsap-cg]",
        { y: 12, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.4, stagger: 0.05, ease: "power2.out" }
      );
    }, root);
    return () => ctx.revert();
  }, [selectedId, tab]);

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

  async function handleRegisterPasskey() {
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
      setShowPasskeyPrompt(false);
      setStatusMsg(
        "Passkey registered! You can now unlock Patient Mode using your passkey."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Passkey registration failed.");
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
      if (webauthnReady) {
        setShowPasskeyPrompt(true);
      }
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

  const activeSafePlaces = activePatient?.care_preferences?.safe_places ?? [];

  const tabs: Array<{
    id: TabId;
    label: string;
    icon: Parameters<typeof AppIcon>[0]["name"];
  }> = [
    { id: "people", label: `People (${people.length})`, icon: "group" },
    { id: "voices", label: `Voices (${recordings.length})`, icon: "graphic_eq" },
    { id: "moments", label: `Moments (${moments.length})`, icon: "photo_library" },
    { id: "reminders", label: `Reminders (${reminders.length})`, icon: "event_note" },
    { id: "contacts", label: `Contacts (${contacts.length})`, icon: "call" },
    { id: "places", label: `Safe Places (${activeSafePlaces.length})`, icon: "home" },
    { id: "audit", label: "Audit & Telemetry", icon: "monitoring" },
    { id: "settings", label: "Settings & Digest", icon: "settings" },
  ];

  const mobileDockTabs: Array<{
    id: TabId;
    shortLabel: string;
    icon: Parameters<typeof AppIcon>[0]["name"];
  }> = [
    { id: "people", shortLabel: "People", icon: "group" },
    { id: "voices", shortLabel: "Voices", icon: "mic" },
    { id: "reminders", shortLabel: "Alerts", icon: "notifications" },
    { id: "contacts", shortLabel: "Calls", icon: "call" },
    { id: "settings", shortLabel: "Settings", icon: "settings" },
  ];

  if (booting) {
    return <LoadingSplash statusText="Opening Caregiver Portal" />;
  }

  return (
    <div
      ref={portalRef}
      className="min-h-screen w-full bg-surface text-on-surface flex flex-col"
    >
      <aside className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-64 xl:w-72 lg:h-dvh bg-surface-elevated border-r border-outline-variant px-5 py-5 flex-col justify-between gap-4">
        <div className="flex flex-col gap-4 min-h-0 flex-1">
          <Link href="/" className="flex items-center gap-gutter-sm shrink-0">
            <img
              src="/logo.png"
              alt="MemoCare logo"
              className="w-10 h-10 rounded-full object-cover shrink-0"
            />
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-headline-sm text-primary leading-tight">
                MemoCare
              </span>
              <span className="font-label text-label-sm text-on-surface-muted leading-tight">
                Caregiver Portal
              </span>
            </div>
          </Link>

          <div className="flex flex-col gap-1.5 shrink-0">
            {patients.length > 0 && (
              <select
                aria-label="Active patient"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="min-h-[42px] px-3 bg-surface border border-outline-variant rounded-xl font-label text-label-md text-on-surface"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name} · {p.preferred_language.toUpperCase()}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setShowAddPatient((v) => !v)}
              className="min-h-[36px] px-3 bg-surface border border-outline-variant rounded-xl font-label text-label-sm text-on-surface hover:bg-surface-cream inline-flex items-center justify-center"
            >
              {showAddPatient ? "Cancel New Patient" : "+ Add Patient"}
            </button>
          </div>

          {selectedId && (
            <nav
              className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-1 pr-0.5"
              aria-label="Caregiver desktop navigation"
            >
              {tabs.map((item) => {
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`min-h-[40px] px-3 rounded-xl inline-flex items-center gap-2.5 font-label text-label-md text-left transition-colors shrink-0 ${
                      active
                        ? "bg-primary text-on-primary shadow-xs"
                        : "text-on-surface-muted hover:bg-surface hover:text-on-surface"
                    }`}
                  >
                    <AppIcon name={item.icon} className="text-[18px] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        <div className="flex flex-col gap-1.5 pt-3 border-t border-outline-variant shrink-0">
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="font-label text-label-sm text-on-surface-muted">Theme</span>
            <ThemeToggle compact />
          </div>
          <button
            type="button"
            onClick={handleSwitchToPatientMode}
            disabled={!selectedId}
            className="min-h-[40px] px-3 rounded-xl bg-tertiary-container text-primary inline-flex items-center justify-center gap-2 font-label text-label-md disabled:opacity-50"
          >
            <AppIcon name="visibility" className="text-[18px]" />
            <span>Patient Preview</span>
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <Link
              href="/how-to-use"
              className="min-h-[38px] px-2 rounded-xl text-on-surface-muted hover:bg-surface inline-flex items-center justify-center gap-1.5 font-label text-label-sm"
            >
              <AppIcon name="help_outline" className="text-[16px]" />
              <span>Guide</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="min-h-[38px] px-2 rounded-xl text-urgent hover:bg-urgent-container inline-flex items-center justify-center gap-1.5 font-label text-label-sm"
            >
              <AppIcon name="logout" className="text-[16px]" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      <header className="md:hidden sticky top-0 z-30 bg-surface/95 backdrop-blur px-gutter-md pt-gutter-md pb-gutter-sm flex items-center justify-between gap-2 border-b border-outline-variant/60">
        {patients.length > 0 ? (
          <select
            aria-label="Select patient"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="min-h-[44px] flex-1 min-w-0 max-w-[175px] px-3 bg-surface-elevated border border-outline-variant rounded-full font-label text-label-sm text-on-surface truncate"
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.display_name} · {p.preferred_language.toUpperCase()}
              </option>
            ))}
          </select>
        ) : (
          <span className="font-headline text-headline-sm text-primary whitespace-nowrap">MemoCare</span>
        )}

        <div className="flex items-center gap-gutter-xs shrink-0">
          <ThemeToggle compact />
          <button
            type="button"
            onClick={handleSwitchToPatientMode}
            disabled={!selectedId}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 sm:px-gutter-md bg-tertiary-container rounded-full font-label text-label-sm text-primary disabled:opacity-50 whitespace-nowrap"
          >
            <AppIcon name="visibility" className="text-[16px]" />
            <span>Patient</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMenuSwitchOpen(false);
              setMobileMenuOpen(true);
            }}
            aria-label="Open menu"
            aria-expanded={mobileMenuOpen}
            className="w-11 h-11 bg-surface-elevated border border-outline-variant rounded-full inline-flex items-center justify-center text-on-surface shrink-0 card-interactive"
          >
            <AppIcon name="menu" className="text-[20px]" />
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Caregiver menu"
          onKeyDown={(e) => {
            if (e.key === "Escape") setMobileMenuOpen(false);
          }}
          className="md:hidden fixed inset-0 z-50 bg-surface max-w-md mx-auto flex flex-col justify-between px-gutter-lg py-gutter-lg overflow-y-auto menu-reveal shadow-2xl"
        >
          <div className="flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-2.5">
                <img src="/logo.png" alt="MemoCare" className="w-8 h-8 rounded-lg object-cover border border-outline-variant" />
                <h2 className="font-headline text-headline-lg text-on-surface">Menu</h2>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close menu"
                className="w-11 h-11 bg-surface-elevated border border-outline-variant rounded-full inline-flex items-center justify-center text-on-surface shrink-0 card-interactive"
              >
                <AppIcon name="close" className="text-[20px]" />
              </button>
            </div>

            <nav aria-label="Caregiver full menu" className="flex flex-col gap-gutter-md">
              <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden sanctuary-shadow">
                <button
                  type="button"
                  onClick={() => {
                    setTab("people");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[56px] px-gutter-lg flex items-center justify-between text-left transition-colors ${
                    ["people", "voices", "reminders", "contacts"].includes(tab)
                      ? "text-primary bg-tertiary-container/40 font-semibold"
                      : "text-on-surface hover:bg-surface-cream"
                  }`}
                >
                  <span className="font-body text-body-lg">Caregiver Portal</span>
                  <AppIcon
                    name="dashboard"
                    className={`text-[20px] ${
                      ["people", "voices", "reminders", "contacts"].includes(tab)
                        ? "text-primary"
                        : "text-on-surface-muted"
                    }`}
                  />
                </button>

                <div>
                  <button
                    type="button"
                    aria-expanded={menuSwitchOpen}
                    onClick={() => setMenuSwitchOpen((v) => !v)}
                    className="w-full min-h-[56px] px-gutter-lg flex items-center justify-between text-left text-on-surface hover:bg-surface-cream transition-colors"
                  >
                    <div className="flex flex-col min-w-0">
                      <span className="font-body text-body-lg">Switch Patient</span>
                      {activePatient && (
                        <span className="font-label text-label-sm text-on-surface-muted">
                          Active: {activePatient.display_name} ({activePatient.preferred_language.toUpperCase()})
                        </span>
                      )}
                    </div>
                    <AppIcon name="swap_horiz" className="text-[20px] text-on-surface-muted shrink-0" />
                  </button>
                  {menuSwitchOpen && (
                    <div className="bg-surface px-gutter-lg py-gutter-sm flex flex-col gap-2 border-t border-outline-variant surface-enter">
                      {patients.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedId(p.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`min-h-[42px] px-4 rounded-full font-label text-label-md flex items-center justify-between transition-colors ${
                            p.id === selectedId
                              ? "bg-primary text-on-primary"
                              : "bg-surface-elevated border border-outline-variant text-on-surface"
                          }`}
                        >
                          <span>{p.display_name}</span>
                          <span className="text-[12px] opacity-80">{p.preferred_language.toUpperCase()}</span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddPatient(true);
                          setMobileMenuOpen(false);
                        }}
                        className="min-h-[42px] px-4 rounded-full bg-tertiary-container text-on-tertiary-container font-label text-label-sm inline-flex items-center justify-center gap-1.5"
                      >
                        <span>+ Add New Patient</span>
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!selectedId}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void handleSwitchToPatientMode();
                  }}
                  className="w-full min-h-[56px] px-gutter-lg flex items-center justify-between text-left text-primary hover:bg-surface-cream disabled:opacity-50 transition-colors"
                >
                  <span className="font-body text-body-lg">Open Patient Mode</span>
                  <AppIcon name="visibility" className="text-[20px] text-primary" />
                </button>
              </div>

              <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden sanctuary-shadow">
                <button
                  type="button"
                  onClick={() => {
                    setTab("moments");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[56px] px-gutter-lg flex items-center justify-between text-left transition-colors ${
                    tab === "moments"
                      ? "text-primary bg-tertiary-container/40 font-semibold"
                      : "text-on-surface hover:bg-surface-cream"
                  }`}
                >
                  <span className="font-body text-body-lg">Memory Moments</span>
                  <AppIcon
                    name="photo_library"
                    className={`text-[20px] ${tab === "moments" ? "text-primary" : "text-on-surface-muted"}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("places");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[56px] px-gutter-lg flex items-center justify-between text-left transition-colors ${
                    tab === "places"
                      ? "text-primary bg-tertiary-container/40 font-semibold"
                      : "text-on-surface hover:bg-surface-cream"
                  }`}
                >
                  <span className="font-body text-body-lg">Safe Places &amp; GPS</span>
                  <AppIcon
                    name="home"
                    className={`text-[20px] ${tab === "places" ? "text-primary" : "text-on-surface-muted"}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("audit");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[56px] px-gutter-lg flex items-center justify-between text-left transition-colors ${
                    tab === "audit"
                      ? "text-primary bg-tertiary-container/40 font-semibold"
                      : "text-on-surface hover:bg-surface-cream"
                  }`}
                >
                  <span className="font-body text-body-lg">Audit &amp; Telemetry</span>
                  <AppIcon
                    name="monitoring"
                    className={`text-[20px] ${tab === "audit" ? "text-primary" : "text-on-surface-muted"}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab("settings");
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[56px] px-gutter-lg flex items-center justify-between text-left transition-colors ${
                    tab === "settings"
                      ? "text-primary bg-tertiary-container/40 font-semibold"
                      : "text-on-surface hover:bg-surface-cream"
                  }`}
                >
                  <span className="font-body text-body-lg">Full Settings &amp; Digest</span>
                  <AppIcon
                    name="tune"
                    className={`text-[20px] ${tab === "settings" ? "text-primary" : "text-on-surface-muted"}`}
                  />
                </button>
                <Link
                  href="/how-to-use"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[56px] px-gutter-lg flex items-center justify-between text-on-surface hover:bg-surface-cream transition-colors"
                >
                  <span className="font-body text-body-lg">How to Use</span>
                  <AppIcon name="help_outline" className="text-[20px] text-on-surface-muted" />
                </Link>
              </div>

              <div className="bg-surface-elevated rounded-md border border-outline-variant overflow-hidden sanctuary-shadow">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleSignOut();
                  }}
                  className="w-full min-h-[56px] px-gutter-lg flex items-center justify-between text-left text-urgent hover:bg-urgent-container transition-colors"
                >
                  <span className="font-body text-body-lg">Sign Out</span>
                  <AppIcon name="logout" className="text-[20px]" />
                </button>
              </div>
            </nav>
          </div>

          <p className="text-center font-body text-body-sm text-on-surface-muted pt-gutter-lg">
            MemoCare · Caregiver Portal
          </p>
        </div>
      )}

      <div className="w-full max-w-md md:max-w-full lg:pl-64 xl:pl-72 mx-auto lg:mx-0 flex-1 flex flex-col min-w-0">
        {selectedId && activePatient && (
          <div className="hidden lg:flex items-center justify-between gap-4 px-8 py-3 bg-surface-elevated/85 backdrop-blur border-b border-outline-variant sticky top-0 z-20">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
              <span className="font-label text-label-md text-on-surface truncate">
                {activePatient.display_name}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-surface border border-outline-variant font-label text-label-sm text-on-surface-muted">
                {activePatient.preferred_language.toUpperCase()}
              </span>
            </div>

            {digest && (
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-3 py-1 rounded-full bg-tertiary-container text-on-tertiary-container font-label text-label-sm tabular-nums">
                  {digest.reminders_summary.acknowledged_count} Done
                </span>
                <span className="px-3 py-1 rounded-full bg-surface border border-outline-variant text-on-surface-muted font-label text-label-sm tabular-nums">
                  {digest.reminders_summary.pending_count} Pending
                </span>
                {digest.reminders_summary.overdue_count > 0 && (
                  <span className="px-3 py-1 rounded-full bg-urgent-container text-on-urgent-container font-label text-label-sm tabular-nums">
                    {digest.reminders_summary.overdue_count} Overdue
                  </span>
                )}
                <span className="px-3 py-1 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm tabular-nums">
                  {digest.recent_help_requests.length} Help
                </span>
              </div>
            )}
          </div>
        )}

        <div className="w-full max-w-6xl mx-auto px-gutter-md md:px-8 py-gutter-md md:py-7 flex-1 flex flex-col gap-6">
        <header className="hidden md:flex lg:hidden flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm flex-wrap">
              <img src="/logo.png" alt="MemoCare logo" className="w-10 h-10 rounded-md object-cover" />
              <span className="font-headline text-headline-md text-primary mr-gutter-xs">
                Caregiver Portal
              </span>
              {patients.length > 0 && (
                <select
                  aria-label="Select patient"
                  value={selectedId}
                  onChange={(e) => setSelectedId(e.target.value)}
                  className="min-h-[40px] px-gutter-md bg-surface-elevated border border-outline rounded-full font-label text-label-md text-on-surface"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.display_name} · {p.preferred_language.toUpperCase()}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={() => setShowAddPatient((v) => !v)}
                className="inline-flex items-center min-h-[40px] px-gutter-md bg-surface-elevated border border-outline rounded-full font-label text-label-md text-on-surface hover:bg-surface-cream"
              >
                {showAddPatient ? "Cancel" : "+ Add Patient"}
              </button>
              <button
                type="button"
                onClick={() => setTab("settings")}
                className="inline-flex items-center min-h-[40px] px-gutter-md bg-surface-elevated border border-outline rounded-full font-label text-label-md text-on-surface hover:bg-surface-cream"
              >
                Settings
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              <ThemeToggle compact />
              <Link
                href="/how-to-use"
                className="font-label text-label-md text-on-surface-muted hover:text-on-surface px-gutter-xs"
              >
                How to Use
              </Link>
              <button
                type="button"
                onClick={handleSwitchToPatientMode}
                disabled={!selectedId}
                className="min-h-[44px] px-gutter-lg bg-primary text-on-primary rounded-full font-label text-label-md inline-flex items-center justify-center hover:opacity-95 disabled:opacity-50"
              >
                Patient Mode →
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="font-label text-label-md text-on-surface-muted hover:text-on-surface px-gutter-xs"
              >
                Sign Out
              </button>
            </div>
          </div>
        </header>

        {showAddPatient && (
          <form
            onSubmit={handleAddPatient}
            className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md flex flex-wrap items-end gap-gutter-sm"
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

        {selectedId && (
          <nav
            aria-label="Caregiver tablet sections"
            className="hidden md:flex lg:hidden flex-wrap gap-gutter-sm border-b border-outline pb-gutter-md"
          >
            {tabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-gutter-xs min-h-[44px] px-gutter-md rounded-full font-label text-label-md transition-colors ${
                    active
                      ? "bg-primary text-on-primary"
                      : "bg-surface-elevated text-on-surface border border-outline hover:bg-surface-cream"
                  }`}
                >
                  <AppIcon name={item.icon} className="text-[18px]" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {selectedId && digest && tab !== "settings" && (
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm lg:hidden">
            <div data-gsap-cg className="bg-tertiary-container rounded-xl border border-tertiary p-gutter-sm text-center card-interactive">
              <div className="font-headline text-headline-sm tabular-nums text-on-tertiary-container">
                {digest.reminders_summary.acknowledged_count}
              </div>
              <div className="font-label text-label-sm text-on-tertiary-container">Done today</div>
            </div>
            <div data-gsap-cg className="bg-surface-elevated border border-outline-variant rounded-xl p-gutter-sm text-center card-interactive">
              <div className="font-headline text-headline-sm tabular-nums text-on-surface">
                {digest.reminders_summary.pending_count}
              </div>
              <div className="font-label text-label-sm text-on-surface-muted">Remaining</div>
            </div>
            <div
              data-gsap-cg
              className={`rounded-xl border p-gutter-sm text-center card-interactive ${
                digest.reminders_summary.overdue_count > 0
                  ? "bg-urgent-container border-urgent text-on-urgent-container"
                  : "bg-surface-elevated border-outline-variant text-on-surface"
              }`}
            >
              <div className="font-headline text-headline-sm tabular-nums">
                {digest.reminders_summary.overdue_count}
              </div>
              <div className="font-label text-label-sm">Overdue</div>
            </div>
            <div data-gsap-cg className="bg-secondary-container border border-secondary/40 rounded-xl p-gutter-sm text-center card-interactive glow-amber">
              <div className="font-headline text-headline-sm tabular-nums text-on-secondary-container">
                {digest.recent_help_requests.length}
              </div>
              <div className="font-label text-label-sm text-on-secondary-container">
                Help requests
              </div>
            </div>
          </section>
        )}

        {selectedId && (tab === "moments" || tab === "places" || tab === "audit") && (
          <div className="md:hidden flex items-center justify-between gap-gutter-sm">
            <h1 className="font-headline text-headline-md text-on-surface">
              {tab === "moments"
                ? "Memory Moments"
                : tab === "places"
                ? "Safe Places (GPS)"
                : "Audit & Telemetry"}
            </h1>
            <button
              type="button"
              onClick={() => setTab("people")}
              className="font-label text-label-sm text-primary"
            >
              Back to People
            </button>
          </div>
        )}

        {selectedId && (
          <main key={tab} className="flex-1 surface-enter">
            {tab === "people" && (
              <PeoplePanel
                patientId={selectedId}
                patientName={activePatient?.display_name}
                people={people}
                onRefresh={() => loadPatientData(selectedId)}
                onError={(msg) => setError(msg || null)}
                onNotice={(msg) => setStatusMsg(msg || null)}
              />
            )}
            {tab === "voices" && (
              <VoicesPanel
                patientId={selectedId}
                patientName={activePatient?.display_name}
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
            {tab === "places" && (
              <SafePlacesPanel
                patientId={selectedId}
                safePlaces={activeSafePlaces}
                onRefresh={async () => {
                  const res = await apiFetch<{ patients: PatientRow[] }>("/caregiver/patients", {
                    authMode: "caregiver",
                  });
                  setPatients(res.patients);
                  await loadPatientData(selectedId);
                }}
                onError={(msg) => setError(msg || null)}
                onNotice={(msg) => setStatusMsg(msg || null)}
              />
            )}
            {tab === "audit" && (
              <AuditPanel
                events={auditEvents}
                telemetry={telemetry}
                patientName={activePatient?.display_name}
                homePlaceLabel={
                  activeSafePlaces[0]
                    ? activeSafePlaces[0].address || activeSafePlaces[0].label
                    : null
                }
                onOpenSafePlaces={() => setTab("places")}
              />
            )}

            {tab === "settings" && (
              <div className="flex flex-col gap-gutter-lg">
                <header className="hidden md:flex flex-col gap-gutter-xs">
                  <h1 className="font-headline text-headline-lg text-on-surface">
                    Caregiver Settings &amp; Pairing
                  </h1>
                  <p className="font-body text-body-md text-on-surface-muted">
                    Configure Patient Mode accessibility, PIN &amp; passkey unlock, and paired devices.
                  </p>
                </header>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg items-start">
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

                  <section className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <h2 className="font-headline text-headline-sm text-on-surface">
                        Quick PIN &amp; Passkey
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
                      onClick={() => void handleRegisterPasskey()}
                      className="w-full min-h-[44px] bg-surface border border-outline-variant rounded-full font-label text-label-md text-on-surface inline-flex items-center justify-center gap-gutter-xs disabled:opacity-50"
                    >
                      <AppIcon name="passkey" className="text-[20px]" />
                      <span>
                        {registeringPasskey
                          ? "Adding Passkey..."
                          : webauthnReady
                          ? "Add a Passkey"
                          : "Passkeys Unavailable"}
                      </span>
                    </button>
                  </section>

                  <section className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-headline text-headline-sm text-on-surface">
                        Cross-Domain Session Sync
                      </h2>
                      <span className="px-gutter-sm py-0.5 bg-tertiary-container rounded-full font-label text-label-sm text-on-tertiary-container">
                        Auto Cookie Sync
                      </span>
                    </div>
                    <p className="font-body text-body-sm text-on-surface-muted">
                      Your login stays active across MemoCare domains automatically. For Safari or strict private tabs, open or copy a one-tap transfer link below:
                    </p>
                    <input
                      type="url"
                      aria-label="Target domain URL"
                      value={targetDomainInput}
                      onChange={(e) => setTargetDomainInput(e.target.value)}
                      placeholder="https://familiar.xhertxd.me"
                      className="min-h-[44px] px-gutter-sm bg-surface border border-outline-variant rounded-sm font-mono text-mono-sm"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                      <button
                        type="button"
                        onClick={async () => {
                          setError(null);
                          try {
                            const url = await createDomainHandoffUrl(targetDomainInput);
                            window.open(url, "_blank", "noopener");
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Could not open target domain.");
                          }
                        }}
                        className="min-h-[44px] px-4 bg-primary text-on-primary rounded-full font-label text-label-sm inline-flex items-center justify-center gap-1.5"
                      >
                        <AppIcon name="navigation" className="text-[16px]" />
                        <span>Open Logged In</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setError(null);
                          try {
                            const url = await createDomainHandoffUrl(targetDomainInput);
                            await navigator.clipboard.writeText(url);
                            setHandoffCopied(true);
                            setTimeout(() => setHandoffCopied(false), 2500);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Failed to copy transfer link.");
                          }
                        }}
                        className="min-h-[44px] px-4 bg-surface border border-outline-variant rounded-full font-label text-label-sm text-on-surface"
                      >
                        {handoffCopied ? "Copied Login Link!" : "Copy Login Link"}
                      </button>
                    </div>
                  </section>
                </div>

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
              </div>
            )}
          </main>
        )}

        <footer className="hidden md:block pt-gutter-sm text-center border-t border-outline-variant/60">
          <Link href="/patient" className="font-label text-label-sm text-primary hover:underline">
            ← Open Patient Sanctuary
          </Link>
        </footer>
        </div>
      </div>

      {selectedId && (
        <div className="md:hidden sticky bottom-0 z-30 px-2 pb-gutter-md pt-gutter-xs pointer-events-none">
          <nav
            aria-label="Caregiver mobile bottom sections"
            className="pointer-events-auto max-w-md mx-auto bg-surface-elevated border border-outline-variant rounded-full p-1 shadow-md grid grid-cols-5 items-center gap-0.5"
          >
            {mobileDockTabs.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`min-h-[50px] px-1 rounded-full flex flex-col items-center justify-center gap-0.5 font-label text-label-sm transition-colors min-w-0 ${
                    active
                      ? "bg-tertiary-container text-primary"
                      : "text-on-surface-muted hover:text-on-surface"
                  }`}
                >
                  <AppIcon name={item.icon} className="text-[20px]" />
                  <span className="text-[11px] leading-tight whitespace-nowrap truncate max-w-full">
                    {item.shortLabel}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      )}

      {showPasskeyPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add a Passkey"
          className="fixed inset-0 z-50 bg-charcoal/50 backdrop-blur-[2px] flex items-center justify-center p-gutter-md"
        >
          <div className="bg-surface-elevated border border-outline rounded-xl p-gutter-lg max-w-md w-full shadow-xl flex flex-col gap-gutter-md surface-enter">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="w-12 h-12 rounded-full bg-tertiary-container text-primary flex items-center justify-center">
                <AppIcon name="passkey" className="text-[24px]" />
              </div>
              <span className="px-gutter-sm py-0.5 bg-tertiary-container rounded-full font-label text-label-sm text-on-tertiary-container">
                PIN Saved
              </span>
            </div>

            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-md text-on-surface">
                Add a Passkey too?
              </h2>
              <p className="font-body text-body-md text-on-surface-muted text-pretty">
                A Passkey lets you unlock Patient Mode in one tap on this device or your phone — no
                PIN typing required.
              </p>
            </div>

            {error && (
              <p className="rounded-sm bg-urgent-container p-gutter-sm font-body text-body-sm text-on-urgent-container">
                {error}
              </p>
            )}

            <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
              <button
                type="button"
                disabled={registeringPasskey}
                onClick={() => void handleRegisterPasskey()}
                className="w-full min-h-[48px] bg-primary text-on-primary rounded-full font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs disabled:opacity-50"
              >
                <AppIcon name="passkey" className="text-[20px]" />
                <span>{registeringPasskey ? "Adding Passkey..." : "Add Passkey Now"}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPasskeyPrompt(false)}
                className="w-full min-h-[44px] bg-surface border border-outline-variant rounded-full font-label text-label-md text-on-surface"
              >
                Skip for now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
