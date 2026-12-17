"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch, clearAllSessions, enterPatientSession, getCaregiverToken } from "@/lib/api";

type PatientRow = {
  id: string;
  display_name: string;
  timezone: string;
  preferred_language: string;
  role: string;
  has_pin: boolean;
};

export default function CaregiverPage() {
  const router = useRouter();
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [pin, setPin] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getCaregiverToken()) {
      router.replace("/login");
      return;
    }
    apiFetch<{ patients: PatientRow[] }>("/caregiver/patients", { authMode: "caregiver" })
      .then((res) => {
        setPatients(res.patients);
        if (res.patients[0]) setSelectedId(res.patients[0].id);
      })
      .catch((err: Error) => setError(err.message));
  }, [router]);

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
      setStatusMsg("Quick-unlock PIN saved! You can now switch to Patient Mode and unlock with this PIN.");
      setPatients((prev) => prev.map((p) => (p.id === selectedId ? { ...p, has_pin: true } : p)));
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

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-6 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
            Caregiver Portal
          </p>
          <h1 className="text-2xl font-bold text-slate-900">
            {activePatient ? `Managing ${activePatient.display_name}` : "Caregiver Dashboard"}
          </h1>
        </div>
        <div className="flex items-center gap-3">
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

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {statusMsg && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{statusMsg}</p>}

      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Quick-Unlock PIN (4–6 digits)</h2>
        <p className="text-sm text-slate-600">
          Set a PIN so you can unlock Caregiver Mode from Patient Mode without re-typing your email and password.
          {activePatient?.has_pin ? " (PIN is currently configured.)" : " (Not configured yet.)"}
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
            className="w-44 rounded-lg border border-slate-300 px-3 py-2 text-base"
          />
          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Save PIN
          </button>
        </form>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold text-slate-900">Trusted People & Face Enrolment</h3>
          <p className="mt-1 text-sm text-slate-600">Coming in Block 2 & 3.</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="font-semibold text-slate-900">Familiar Voices & Reminders</h3>
          <p className="mt-1 text-sm text-slate-600">Coming in Block 2.</p>
        </div>
      </section>

      <footer className="text-sm text-slate-500">
        <Link href="/" className="hover:underline">
          ← Home
        </Link>
      </footer>
    </main>
  );
}
