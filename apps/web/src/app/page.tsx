"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch, getCaregiverToken, getPatientToken } from "@/lib/api";

type HealthResponse = {
  status: string;
  database: { connected: boolean; detail: string };
  storage_backend: string;
};

export default function HomePage() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [hasPatientSession, setHasPatientSession] = useState(false);
  const [hasCaregiverSession, setHasCaregiverSession] = useState(false);

  useEffect(() => {
    setHasPatientSession(Boolean(getPatientToken()));
    setHasCaregiverSession(Boolean(getCaregiverToken()));
    apiFetch<HealthResponse>("/health")
      .then(setHealth)
      .catch((err: Error) => setHealthError(err.message));
  }, []);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-6 py-12">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="FAMILIAR logo" className="h-10 w-10 rounded-xl shadow-sm" />
            <p className="text-sm font-semibold uppercase tracking-wider text-teal-700">
              FAMILIAR (Memocare)
            </p>
          </div>
          <Link
            href="/how-to-use"
            className="rounded-full border border-teal-200 bg-teal-50 px-4 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-100"
          >
            How to Use →
          </Link>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Help familiar people and daily routines feel easier to access.
        </h1>
        <p className="text-base text-slate-600">
          Voice-first assistive companion for Alzheimer&apos;s care. Not a diagnostic or emergency
          service—personal details come only from caregiver-approved records.
        </p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
        {health ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-slate-700">
              Backend:{" "}
              <span className={health.database.connected ? "text-emerald-700" : "text-amber-700"}>
                {health.database.connected
                  ? "Connected"
                  : `Waiting for DB (${health.database.detail})`}
              </span>
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
              Storage: {health.storage_backend}
            </span>
          </div>
        ) : (
          <p className="text-amber-700">
            {healthError
              ? `Backend unreachable (${healthError}). Start FastAPI on port 8000.`
              : "Checking backend status..."}
          </p>
        )}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Link
          href={hasPatientSession ? "/patient" : "/login?mode=patient"}
          className="flex flex-col justify-between rounded-2xl border-2 border-teal-600 bg-teal-600 p-6 text-white shadow-sm transition hover:bg-teal-700"
        >
          <div className="space-y-2">
            <span className="inline-block rounded-full bg-teal-700 px-2.5 py-0.5 text-xs font-semibold text-teal-50">
              {hasPatientSession ? "Paired Device" : "Login Only"}
            </span>
            <h2 className="text-2xl font-bold">Patient Mode</h2>
            <p className="text-sm text-teal-50">
              {hasPatientSession
                ? "Open Trusted People, Familiar Voices, Reminders, and Voice Help."
                : "Caregiver signs in here to pair this device with an existing patient profile."}
            </p>
          </div>
          <span className="mt-6 text-sm font-semibold underline underline-offset-4">
            {hasPatientSession ? "Open Patient Home →" : "Patient Device Login →"}
          </span>
        </Link>

        <Link
          href={hasCaregiverSession ? "/caregiver" : "/login?mode=caregiver"}
          className="flex flex-col justify-between rounded-2xl border-2 border-slate-300 bg-white p-6 text-slate-900 shadow-sm transition hover:border-slate-400"
        >
          <div className="space-y-2">
            <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              Sign In or Create Account
            </span>
            <h2 className="text-2xl font-bold">Caregiver Portal</h2>
            <p className="text-sm text-slate-600">
              Create your caregiver account, add patients, manage trusted people, voice recordings,
              reminders, contacts, and audit logs.
            </p>
          </div>
          <span className="mt-6 text-sm font-semibold text-teal-700 underline underline-offset-4">
            {hasCaregiverSession ? "Open Caregiver Portal →" : "Caregiver Login / Sign Up →"}
          </span>
        </Link>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Quick Start Guide</h2>
          <Link href="/how-to-use" className="text-sm font-semibold text-teal-700 hover:underline">
            Full Guide →
          </Link>
        </div>
        <ol className="grid gap-3 text-sm text-slate-600 sm:grid-cols-3">
          <li className="rounded-lg bg-slate-50 p-3">
            <span className="font-semibold text-slate-900">1. Caregiver Setup</span>
            <p className="mt-1">
              Create a caregiver account, add patients, and set up people, voice notes, and reminders.
            </p>
          </li>
          <li className="rounded-lg bg-slate-50 p-3">
            <span className="font-semibold text-slate-900">2. Pair Patient Device</span>
            <p className="mt-1">
              On the patient&apos;s phone/tablet, choose Patient Device Login and select the patient.
            </p>
          </li>
          <li className="rounded-lg bg-slate-50 p-3">
            <span className="font-semibold text-slate-900">3. Safe Daily Use</span>
            <p className="mt-1">
              Patient mode locks out edits. Caregiver PIN unlocks editing whenever needed.
            </p>
          </li>
        </ol>
      </section>
    </main>
  );
}
