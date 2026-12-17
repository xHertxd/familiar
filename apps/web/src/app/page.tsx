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
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-8 px-6 py-12">
      <header className="space-y-2">
        <p className="text-sm font-semibold uppercase tracking-wider text-teal-700">
          FAMILIAR
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          Help familiar people and daily routines feel easier to access.
        </h1>
        <p className="text-base text-slate-600">
          Not a diagnostic or emergency service. Personal details come only from caregiver-approved records.
        </p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-4 text-sm">
        {health ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-slate-700">
              Backend:{" "}
              <span className={health.database.connected ? "text-emerald-700" : "text-amber-700"}>
                {health.database.connected ? "Connected" : `Waiting for DB (${health.database.detail})`}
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
          href={hasPatientSession ? "/patient" : "/login"}
          className="flex flex-col justify-between rounded-2xl border-2 border-teal-600 bg-teal-600 p-6 text-white shadow-sm transition hover:bg-teal-700"
        >
          <div className="space-y-2">
            <h2 className="text-2xl font-bold">Patient Mode</h2>
            <p className="text-sm text-teal-50">
              {hasPatientSession
                ? "Open Who is this?, Familiar Voices, and Today's Reminders."
                : "Pair this device from Caregiver Mode first."}
            </p>
          </div>
          <span className="mt-6 text-sm font-semibold underline underline-offset-4">
            {hasPatientSession ? "Open Patient Home →" : "Sign in as Caregiver first →"}
          </span>
        </Link>

        <Link
          href={hasCaregiverSession ? "/caregiver" : "/login"}
          className="flex flex-col justify-between rounded-2xl border-2 border-slate-300 bg-white p-6 text-slate-900 shadow-sm transition hover:border-slate-400"
        >
          <div className="space-y-2">
            <h2 className="text-2xl font-bold">Caregiver Portal</h2>
            <p className="text-sm text-slate-600">
              Manage trusted people, face enrolment, voice recordings, reminders, and audit logs.
            </p>
          </div>
          <span className="mt-6 text-sm font-semibold text-teal-700 underline underline-offset-4">
            {hasCaregiverSession ? "Open Caregiver Portal →" : "Caregiver Sign-In →"}
          </span>
        </Link>
      </section>
    </main>
  );
}
