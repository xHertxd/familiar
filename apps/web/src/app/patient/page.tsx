"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import {
  apiFetch,
  getPairedPatientId,
  getPatientToken,
  setCaregiverSession,
} from "@/lib/api";

type PatientProfileResponse = {
  patient: { id: string; display_name: string; preferred_language: string };
  primary_contact: { name: string; relationship: string; phone_number: string } | null;
  mode: string;
};

export default function PatientHomePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<PatientProfileResponse | null>(null);
  const [showUnlock, setShowUnlock] = useState(false);
  const [pin, setPin] = useState("");
  const [unlockError, setUnlockError] = useState<string | null>(null);

  useEffect(() => {
    if (!getPatientToken()) {
      router.replace("/");
      return;
    }
    apiFetch<PatientProfileResponse>("/patient/profile", { authMode: "patient" })
      .then(setProfile)
      .catch(() => {
        // Offline or expired session fallback
      });
  }, [router]);

  async function handleUnlock(e: FormEvent) {
    e.preventDefault();
    const patientId = profile?.patient.id || getPairedPatientId();
    if (!patientId) return;
    setUnlockError(null);
    try {
      const res = await apiFetch<{ access_token: string; patient_id: string }>(
        "/auth/caregiver/unlock",
        {
          method: "POST",
          body: JSON.stringify({ patient_id: patientId, pin }),
        }
      );
      setCaregiverSession(res.access_token, res.patient_id);
      router.push("/caregiver");
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : "Incorrect PIN.");
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-8">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-teal-700">FAMILIAR</p>
          <h1 className="text-3xl font-bold text-slate-900">
            Hello{profile ? `, ${profile.patient.display_name}` : ""}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowUnlock((v) => !v)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100"
        >
          Caregiver Unlock
        </button>
      </header>

      {showUnlock && (
        <form
          onSubmit={handleUnlock}
          className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm space-y-3"
        >
          <p className="text-sm font-semibold text-slate-800">Enter Caregiver PIN</p>
          <div className="flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4,6}"
              required
              placeholder="PIN"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="w-36 rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              Unlock
            </button>
            <button
              type="button"
              onClick={() => router.push("/login")}
              className="rounded-lg px-3 py-2 text-xs text-teal-700 hover:underline"
            >
              Use Password
            </button>
          </div>
          {unlockError && <p className="text-sm text-red-700">{unlockError}</p>}
        </form>
      )}

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border-2 border-teal-600 bg-teal-600 p-6 text-white">
          <h2 className="text-2xl font-bold">Who is this?</h2>
          <p className="mt-2 text-base text-teal-50">
            Point the camera to see a familiar name and relationship. (Block 3 & 4)
          </p>
        </div>

        <div className="rounded-2xl border-2 border-slate-200 bg-white p-6">
          <h2 className="text-2xl font-bold text-slate-900">Familiar Voices</h2>
          <p className="mt-2 text-base text-slate-600">
            Listen to recorded messages from family. (Block 4)
          </p>
        </div>

        <div className="rounded-2xl border-2 border-slate-200 bg-white p-6">
          <h2 className="text-2xl font-bold text-slate-900">My Reminders</h2>
          <p className="mt-2 text-base text-slate-600">
            See today&apos;s gentle routine reminders. (Block 4)
          </p>
        </div>

        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-6">
          <h2 className="text-2xl font-bold text-amber-950">I Need Help</h2>
          <p className="mt-2 text-base text-amber-900">
            {profile?.primary_contact
              ? `Contact ${profile.primary_contact.name} (${profile.primary_contact.relationship})`
              : "Contact your caregiver (configured in Caregiver Portal)."}
          </p>
        </div>
      </section>
    </main>
  );
}
