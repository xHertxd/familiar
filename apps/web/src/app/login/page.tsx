"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch, enterPatientSession, setCaregiverSession } from "@/lib/api";
import type { PatientRow } from "@/lib/types";

type AuthResponse = {
  access_token: string | null;
  refresh_token?: string | null;
  patient_id?: string | null;
  patients?: PatientRow[];
  email_confirmation_required?: boolean;
};

export default function LoginPage() {
  const router = useRouter();
  const [roleTab, setRoleTab] = useState<"caregiver" | "patient">("caregiver");
  const [caregiverAction, setCaregiverAction] = useState<"login" | "signup" | "forgot">("login");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [patientName, setPatientName] = useState("My Loved One");
  const [preferredLanguage, setPreferredLanguage] = useState<"en" | "hi">("en");
  const [consentAccepted, setConsentAccepted] = useState(false);

  // Used when pairing a patient device with a caregiver who manages multiple patients
  const [pairingAuthToken, setPairingAuthToken] = useState<string | null>(null);
  const [pairingPatients, setPairingPatients] = useState<PatientRow[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "patient") {
      queueMicrotask(() => setRoleTab("patient"));
    }
  }, []);

  async function launchPatientModeFor(caregiverJwt: string, patientId: string) {
    const res = await apiFetch<{ patient_token: string; patient_id: string }>(
      `/caregiver/patients/${patientId}/patient-session`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${caregiverJwt}` },
        body: JSON.stringify({ device_label: "Patient Device Login" }),
      }
    );
    // Strict boundary: drops any caregiver JWT and stores only the scoped patient token
    enterPatientSession(res.patient_token, res.patient_id);
    router.push("/patient");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      if (roleTab === "caregiver" && caregiverAction === "forgot") {
        const res = await apiFetch<{ ok: boolean; message: string }>("/auth/caregiver/recover", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        setNotice(res.message);
        setCaregiverAction("login");
        return;
      }

      if (roleTab === "caregiver" && caregiverAction === "signup") {
        if (!consentAccepted) {
          setError("Please confirm the consent & safety acknowledgement before creating an account.");
          return;
        }
        const res = await apiFetch<AuthResponse>("/auth/caregiver/signup", {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            patient_name: patientName,
            preferred_language: preferredLanguage,
          }),
        });
        if (res.email_confirmation_required || !res.access_token) {
          setNotice(
            "Caregiver account created! Please confirm your email in Supabase (or disable email confirm for local testing), then sign in."
          );
          setCaregiverAction("login");
          return;
        }
        setCaregiverSession(res.access_token, res.patient_id ?? null, res.refresh_token ?? null);
        router.push("/caregiver");
        return;
      }

      // Caregiver Login OR Patient Device Login (uses caregiver credentials; patient tab is login-only)
      const res = await apiFetch<AuthResponse>("/auth/caregiver/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (!res.access_token) throw new Error("No access token returned.");

      const patients = res.patients ?? [];
      if (roleTab === "caregiver") {
        setCaregiverSession(res.access_token, patients[0]?.id ?? null, res.refresh_token ?? null);
        router.push("/caregiver");
        return;
      }

      // Patient Device Login flow
      if (patients.length === 0) {
        setError(
          "No patient profiles exist under this caregiver account yet. Sign into Caregiver Portal to add a patient first."
        );
        return;
      }
      if (patients.length === 1) {
        await launchPatientModeFor(res.access_token, patients[0].id);
        return;
      }
      // Multiple patients: let the caregiver choose which patient this device belongs to
      setPairingAuthToken(res.access_token);
      setPairingPatients(patients);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSelectPairingPatient(patientId: string) {
    if (!pairingAuthToken) return;
    setError(null);
    setLoading(true);
    try {
      await launchPatientModeFor(pairingAuthToken, patientId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start Patient Mode.");
    } finally {
      setLoading(false);
    }
  }

  function switchRoleTab(tab: "caregiver" | "patient") {
    setRoleTab(tab);
    setError(null);
    setNotice(null);
    setPairingAuthToken(null);
    setPairingPatients([]);
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold text-teal-700 hover:underline">
            <img src="/logo.png" alt="FAMILIAR logo" className="h-7 w-7 rounded-lg" />
            <span>FAMILIAR</span>
          </Link>
          <Link href="/how-to-use" className="text-sm text-slate-600 hover:underline">
            How to Use
          </Link>
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => switchRoleTab("caregiver")}
            className={`rounded-lg py-2 transition ${
              roleTab === "caregiver"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Caregiver
          </button>
          <button
            type="button"
            onClick={() => switchRoleTab("patient")}
            className={`rounded-lg py-2 transition ${
              roleTab === "patient"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Patient Device
          </button>
        </div>

        {pairingPatients.length > 0 ? (
          <div className="space-y-4">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Select Patient for This Device</h1>
              <p className="mt-1 text-sm text-slate-600">
                Choose whose Patient Mode this device should open. Caregiver edit access is locked
                immediately after selection.
              </p>
            </div>
            <div className="space-y-2">
              {pairingPatients.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={loading}
                  onClick={() => handleSelectPairingPatient(p.id)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left hover:border-teal-500 hover:bg-teal-50 disabled:opacity-60"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{p.display_name}</p>
                    <p className="text-xs text-slate-500">
                      Language: {p.preferred_language.toUpperCase()} • {p.timezone}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-teal-700">Open →</span>
                </button>
              ))}
            </div>
            {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          </div>
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-bold text-slate-900">
                {roleTab === "patient"
                  ? "Patient Device Login"
                  : caregiverAction === "login"
                  ? "Caregiver Sign-In"
                  : caregiverAction === "forgot"
                  ? "Reset Caregiver Password"
                  : "Create Caregiver Account"}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {roleTab === "patient"
                  ? "Login only. Patient profiles are created by the caregiver—sign in with your caregiver email & password to open Patient Mode on this device."
                  : caregiverAction === "login"
                  ? "Manage your patients, trusted people, voice messages, and reminders."
                  : caregiverAction === "forgot"
                  ? "Enter your caregiver email to receive a password reset link."
                  : "Create your caregiver account and first patient profile."}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {roleTab === "caregiver" && caregiverAction === "signup" && (
                <>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      First Patient&apos;s Name
                    </label>
                    <input
                      type="text"
                      required
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      Patient Preferred Language
                    </label>
                    <select
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value as "en" | "hi")}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base bg-white"
                    >
                      <option value="en">English</option>
                      <option value="hi">Hindi (हिन्दी)</option>
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Caregiver Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
                />
              </div>

              {!(roleTab === "caregiver" && caregiverAction === "forgot") && (
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="block text-sm font-medium text-slate-700">Password</label>
                    {roleTab === "caregiver" && caregiverAction === "login" && (
                      <button
                        type="button"
                        onClick={() => {
                          setCaregiverAction("forgot");
                          setError(null);
                          setNotice(null);
                        }}
                        className="text-xs font-medium text-teal-700 hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
                  />
                </div>
              )}

              {roleTab === "caregiver" && caregiverAction === "signup" && (
                <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={consentAccepted}
                    onChange={(e) => setConsentAccepted(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I confirm I have appropriate consent from the patient or authorised representative
                    to manage familiar profiles and voice messages, and I understand FAMILIAR is not
                    a medical diagnostic or emergency service.
                  </span>
                </label>
              )}

              {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
              {notice && (
                <p className="rounded-lg bg-teal-50 p-3 text-sm text-teal-800">{notice}</p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-base font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
              >
                {loading
                  ? "Please wait..."
                  : roleTab === "patient"
                  ? "Sign In & Open Patient Mode"
                  : caregiverAction === "login"
                  ? "Sign In to Caregiver Portal"
                  : caregiverAction === "forgot"
                  ? "Send Password Reset Link"
                  : "Create Caregiver Account"}
              </button>
            </form>

            {roleTab === "caregiver" ? (
              <div className="text-center text-sm text-slate-600">
                {caregiverAction === "login" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCaregiverAction("signup");
                      setError(null);
                    }}
                    className="text-teal-700 font-medium hover:underline"
                  >
                    New caregiver? Create an account
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCaregiverAction("login");
                      setError(null);
                    }}
                    className="text-teal-700 font-medium hover:underline"
                  >
                    {caregiverAction === "forgot"
                      ? "Back to caregiver sign-in"
                      : "Already have a caregiver account? Sign in"}
                  </button>
                )}
              </div>
            ) : (
              <p className="rounded-lg bg-slate-50 p-3 text-center text-xs text-slate-500">
                Patient accounts cannot be self-created. Need to add a patient? Switch to the{" "}
                <button
                  type="button"
                  onClick={() => switchRoleTab("caregiver")}
                  className="font-semibold text-teal-700 hover:underline"
                >
                  Caregiver
                </button>{" "}
                tab.
              </p>
            )}
          </>
        )}
      </div>
    </main>
  );
}
