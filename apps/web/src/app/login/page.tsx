"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { apiFetch, setCaregiverSession } from "@/lib/api";

type AuthResponse = {
  access_token: string | null;
  patient_id?: string | null;
  patients?: Array<{ id: string; display_name: string }>;
  email_confirmation_required?: boolean;
};

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [patientName, setPatientName] = useState("Demo Patient");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === "signup") {
        const res = await apiFetch<AuthResponse>("/auth/caregiver/signup", {
          method: "POST",
          body: JSON.stringify({ email, password, patient_name: patientName }),
        });
        if (res.email_confirmation_required || !res.access_token) {
          setNotice("Account created! Please confirm your email in Supabase (or disable email confirm for hackathon testing), then sign in.");
          setMode("login");
          return;
        }
        setCaregiverSession(res.access_token, res.patient_id ?? null);
        router.push("/caregiver");
      } else {
        const res = await apiFetch<AuthResponse>("/auth/caregiver/login", {
          method: "POST",
          body: JSON.stringify({ email, password }),
        });
        if (!res.access_token) throw new Error("No access token returned.");
        const firstPatientId = res.patients?.[0]?.id ?? null;
        setCaregiverSession(res.access_token, firstPatientId);
        router.push("/caregiver");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-2xl font-bold text-slate-900">
            {mode === "login" ? "Caregiver Sign-In" : "Create Caregiver Account"}
          </h1>
          <Link href="/" className="text-sm text-teal-700 hover:underline">
            Back
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Patient Display Name
              </label>
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
          </div>

          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {notice && <p className="rounded-lg bg-teal-50 p-3 text-sm text-teal-800">{notice}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-teal-600 px-4 py-2.5 text-base font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
          >
            {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
          </button>
        </form>

        <div className="mt-4 text-center text-sm text-slate-600">
          {mode === "login" ? (
            <button type="button" onClick={() => setMode("signup")} className="text-teal-700 hover:underline">
              New caregiver? Create an account
            </button>
          ) : (
            <button type="button" onClick={() => setMode("login")} className="text-teal-700 hover:underline">
              Already have an account? Sign in
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
