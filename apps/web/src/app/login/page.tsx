"use client";

import { AppIcon } from "@/components/AppIcon";
import { ThemeToggle } from "@/components/ThemeToggle";
import gsap from "gsap";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  apiFetch,
  ensureCrossDomainSession,
  enterPatientSession,
  getCaregiverToken,
  getPatientToken,
  setCaregiverSession,
} from "@/lib/api";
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
  const [showPassword, setShowPassword] = useState(false);
  const [patientName, setPatientName] = useState("Dadaji");
  const [preferredLanguage, setPreferredLanguage] = useState<"en" | "hi">("en");
  const [consentAccepted, setConsentAccepted] = useState(false);

  const [pairingAuthToken, setPairingAuthToken] = useState<string | null>(null);
  const [pairingPatients, setPairingPatients] = useState<PatientRow[]>([]);
  const [forgotSentEmail, setForgotSentEmail] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const loginRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = loginRef.current;
    if (!root) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-login-stagger]",
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.5, stagger: 0.08, ease: "power2.out" }
      );
    }, root);
    return () => ctx.revert();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const mode = params.get("mode");
    const signup = params.get("signup");
    const name = params.get("name");
    const lang = params.get("lang");
    void ensureCrossDomainSession().then((ok) => {
      if (!active || !ok) return;
      if (getPatientToken()) {
        router.replace("/patient");
        return;
      }
      if (getCaregiverToken()) {
        router.replace(mode === "patient" ? "/patient" : "/caregiver");
      }
    });
    queueMicrotask(() => {
      if (mode === "patient") setRoleTab("patient");
      if (signup === "1") {
        setRoleTab("caregiver");
        setCaregiverAction("signup");
      }
      if (name) setPatientName(name);
      if (lang === "hi" || lang === "en") setPreferredLanguage(lang);
    });
    return () => {
      active = false;
    };
  }, [router]);

  async function launchPatientModeFor(caregiverJwt: string, patientId: string) {
    const res = await apiFetch<{ patient_token: string; patient_id: string }>(
      `/caregiver/patients/${patientId}/patient-session`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${caregiverJwt}` },
        body: JSON.stringify({ device_label: "Patient Device Login" }),
      }
    );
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
        setForgotSentEmail(email);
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
    setForgotSentEmail(null);
    setPairingAuthToken(null);
    setPairingPatients([]);
  }

  return (
    <div ref={loginRef} className="relative min-h-screen overflow-hidden bg-surface text-on-surface flex flex-col">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(23,76,69,0.12),transparent_45%),radial-gradient(circle_at_80%_75%,rgba(197,141,80,0.12),transparent_42%)]"
      />
      <div className="relative z-10 w-full max-w-5xl mx-auto px-gutter-md sm:px-gutter-lg py-gutter-md sm:py-gutter-lg flex-1 flex flex-col justify-between gap-gutter-lg">
        <header className="flex items-center justify-between gap-gutter-sm">
          <Link
            href="/"
            className="inline-flex items-center gap-gutter-xs min-h-[40px] font-label text-label-md text-primary"
          >
            <AppIcon name="arrow_back" className="text-[20px]" />
            <span>MemoCare</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/how-to-use"
              className="inline-flex items-center min-h-[40px] px-2 font-label text-label-md text-on-surface-muted hover:text-on-surface"
            >
              How to Use
            </Link>
            <ThemeToggle compact />
          </div>
        </header>

        <main className="flex-1 grid grid-cols-1 md:grid-cols-[0.9fr_1.1fr] gap-gutter-lg lg:gap-gutter-xl items-center my-auto">
          <section data-login-stagger className="flex flex-col gap-gutter-md text-center md:text-left">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-center md:justify-start gap-gutter-sm">
                <img src="/logo.png" alt="MemoCare logo" className="w-10 h-10 rounded-sm" />
                <span className="font-headline text-display-lg-mobile text-primary">MemoCare</span>
              </div>
              <p className="font-body text-body-md lg:text-body-lg text-on-surface-muted">
                Calm memory &amp; routine companion for family caregivers and their loved ones.
              </p>
            </div>

            <div className="hidden md:flex flex-col gap-gutter-sm pt-gutter-sm">
              <div className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md flex items-start gap-gutter-sm">
                <AppIcon name="shield_lock" className="text-[22px] text-primary mt-0.5" />
                <div>
                  <p className="font-label text-label-md text-on-surface">Strict Mode Separation</p>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    Caregivers sign in once to manage profiles. Patient Mode locks edits behind your
                    4–6 digit PIN or passkey.
                  </p>
                </div>
              </div>
              <div className="bg-tertiary-container rounded-md p-gutter-md flex items-start gap-gutter-sm">
                <AppIcon name="devices" className="text-[22px] text-primary mt-0.5" />
                <div>
                  <p className="font-label text-label-md text-on-tertiary-container">
                    Pair Any Phone or Tablet
                  </p>
                  <p className="font-body text-body-sm text-on-tertiary-container">
                    Switch to the <strong>Patient Device</strong> tab on a loved one&apos;s phone or
                    living-room tablet to pair it cleanly.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md w-full max-w-xl mx-auto">
            {pairingPatients.length > 0 ? (
              <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-headline text-label-md text-primary">
                    MemoCare · Device Pairing
                  </span>
                  <h1 className="font-headline text-headline-lg text-on-surface">
                    Which patient is this device for?
                  </h1>
                  <p className="font-body text-body-md text-on-surface-muted">
                    Select who will use Patient Mode here. Caregiver edit access is locked
                    immediately after selection.
                  </p>
                </div>

                <div className="bg-surface rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden">
                  {pairingPatients.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={loading}
                      onClick={() => void handleSelectPairingPatient(p.id)}
                      className="w-full p-gutter-md flex items-center justify-between gap-gutter-md text-left hover:bg-surface-cream disabled:opacity-60 transition-colors"
                    >
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex items-center gap-gutter-xs">
                          <h2 className="font-headline text-headline-md text-on-surface">
                            {p.display_name}
                          </h2>
                          {idx === 0 && (
                            <span className="px-gutter-sm py-gutter-xs bg-tertiary-container rounded-sm font-label text-label-sm text-on-tertiary-container">
                              Primary
                            </span>
                          )}
                        </div>
                        <p className="font-body text-body-sm text-on-surface-muted">
                          {p.preferred_language === "hi" ? "Hindi" : "English"} · {p.timezone}
                        </p>
                      </div>
                      <AppIcon name="chevron_right" className="text-[24px] text-primary shrink-0" />
                    </button>
                  ))}
                </div>

                {error && (
                  <p className="rounded-sm bg-urgent-container p-gutter-md font-body text-body-sm text-on-urgent-container">
                    {error}
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setPairingAuthToken(null);
                    setPairingPatients([]);
                  }}
                  className="min-h-[44px] font-label text-label-md text-primary"
                >
                  Back to Sign In
                </button>
              </div>
            ) : forgotSentEmail ? (
              <div className="bg-tertiary-container rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <div className="w-12 h-12 rounded-md bg-surface-elevated flex items-center justify-center text-primary">
                  <AppIcon name="mark_email_read" className="text-[28px]" />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h1 className="font-headline text-headline-md text-on-tertiary-container">
                    Reset link sent
                  </h1>
                  <p className="font-body text-body-md text-on-tertiary-container text-pretty">
                    Check <span className="font-label">{forgotSentEmail}</span> for your password
                    reset instructions. {notice}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setForgotSentEmail(null);
                    setCaregiverAction("login");
                  }}
                  className="w-full min-h-[48px] bg-primary text-on-primary rounded-full font-label text-label-md flex items-center justify-center"
                >
                  Return to Sign In
                </button>
              </div>
            ) : (
              <>
                <div
                  role="tablist"
                  className="grid grid-cols-2 p-gutter-xs bg-surface rounded-full gap-gutter-xs"
                >
                  <button
                    role="tab"
                    type="button"
                    aria-selected={roleTab === "caregiver"}
                    onClick={() => switchRoleTab("caregiver")}
                    className={`min-h-[44px] rounded-full font-label text-label-md transition-colors ${
                      roleTab === "caregiver"
                        ? "bg-primary text-on-primary"
                        : "bg-transparent text-on-surface hover:bg-surface-cream"
                    }`}
                  >
                    Caregiver
                  </button>
                  <button
                    role="tab"
                    type="button"
                    aria-selected={roleTab === "patient"}
                    onClick={() => switchRoleTab("patient")}
                    className={`min-h-[44px] rounded-full font-label text-label-md transition-colors ${
                      roleTab === "patient"
                        ? "bg-primary text-on-primary"
                        : "bg-transparent text-on-surface hover:bg-surface-cream"
                    }`}
                  >
                    Patient Device
                  </button>
                </div>

                <div className="flex flex-col gap-gutter-xs">
                  <h1 className="font-headline text-headline-md text-on-surface">
                    {roleTab === "patient"
                      ? "Pair & Open Patient Mode"
                      : caregiverAction === "login"
                      ? "Caregiver Sign In"
                      : caregiverAction === "forgot"
                      ? "Reset password"
                      : "Create Caregiver Account"}
                  </h1>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    {roleTab === "patient"
                      ? "Caregiver signs in once to pair this phone or tablet in Patient Mode."
                      : caregiverAction === "login"
                      ? "Manage trusted people, voice greetings, Memory Moments, and reminders."
                      : caregiverAction === "forgot"
                      ? "Enter your caregiver email and we will send a sign-in reset link."
                      : "Set up your family circle and first patient profile."}
                  </p>
                </div>

                {roleTab === "patient" && (
                  <p className="p-gutter-md bg-secondary-container rounded-sm font-body text-body-sm text-on-secondary-container">
                    Patient accounts cannot be self-created. Sign in with your caregiver email and
                    password below to pair this device.
                  </p>
                )}

                <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
                  {roleTab === "caregiver" && caregiverAction === "signup" && (
                    <>
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm text-on-surface">
                          First Patient Name
                        </span>
                        <input
                          type="text"
                          required
                          placeholder="e.g., Dadaji"
                          value={patientName}
                          onChange={(e) => setPatientName(e.target.value)}
                          className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
                        />
                      </label>
                      <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm text-on-surface">
                          Patient Language
                        </span>
                        <select
                          value={preferredLanguage}
                          onChange={(e) => setPreferredLanguage(e.target.value as "en" | "hi")}
                          className="min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
                        >
                          <option value="en">English (en)</option>
                          <option value="hi">हिन्दी — Hindi (hi)</option>
                        </select>
                      </label>
                    </>
                  )}

                  <label className="flex flex-col gap-gutter-xs">
                    <span className="font-label text-label-sm text-on-surface">Email</span>
                    <div className="relative flex items-center">
                      <AppIcon
                        name="mail"
                        className="text-[18px] text-on-surface-muted absolute left-gutter-md pointer-events-none"
                      />
                      <input
                        type="email"
                        required
                        placeholder="you@familycare.org"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full min-h-[48px] pl-11 pr-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
                      />
                    </div>
                  </label>

                  {!(roleTab === "caregiver" && caregiverAction === "forgot") && (
                    <div className="flex flex-col gap-gutter-xs">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="login-password"
                          className="font-label text-label-sm text-on-surface"
                        >
                          Password
                        </label>
                        {roleTab === "caregiver" && caregiverAction === "login" && (
                          <button
                            type="button"
                            onClick={() => {
                              setCaregiverAction("forgot");
                              setError(null);
                              setNotice(null);
                            }}
                            className="font-label text-label-sm text-primary hover:underline"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative flex items-center">
                        <input
                          id="login-password"
                          type={showPassword ? "text" : "password"}
                          required
                          minLength={8}
                          placeholder="••••••••"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="w-full min-h-[48px] pl-gutter-md pr-12 bg-surface border border-outline-variant rounded-sm font-body text-body-md"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? "Hide password" : "Show password"}
                          aria-pressed={showPassword}
                          className="absolute right-1.5 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-sm text-on-surface-muted hover:text-on-surface"
                        >
                          <AppIcon
                            name={showPassword ? "visibility_off" : "visibility"}
                            className="text-[20px]"
                          />
                        </button>
                      </div>
                    </div>
                  )}

                  {roleTab === "caregiver" && caregiverAction === "signup" && (
                    <label className="flex items-start gap-gutter-sm p-gutter-sm bg-surface rounded-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={consentAccepted}
                        onChange={(e) => setConsentAccepted(e.target.checked)}
                        className="mt-1 w-5 h-5 rounded-sm border-outline text-primary accent-primary shrink-0"
                      />
                      <span className="font-body text-body-sm text-on-surface text-pretty">
                        I agree to the{" "}
                        <Link
                          href="/terms"
                          onClick={(e) => e.stopPropagation()}
                          className="text-primary font-label underline"
                        >
                          Terms of Use
                        </Link>{" "}
                        &amp;{" "}
                        <Link
                          href="/privacy"
                          onClick={(e) => e.stopPropagation()}
                          className="text-primary font-label underline"
                        >
                          Privacy Policy
                        </Link>
                        , confirm family consent to store photos and voice notes, and understand
                        MemoCare is not a diagnostic or emergency service.
                      </span>
                    </label>
                  )}

                  {error && (
                    <p className="rounded-sm bg-urgent-container p-gutter-md font-body text-body-sm text-on-urgent-container">
                      {error}
                    </p>
                  )}
                  {notice && (
                    <p className="rounded-sm bg-tertiary-container p-gutter-md font-body text-body-sm text-on-tertiary-container">
                      {notice}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[52px] bg-primary text-on-primary rounded-full font-label text-label-lg flex items-center justify-center disabled:opacity-60 hover:opacity-95 transition-opacity"
                  >
                    {loading
                      ? "Please wait..."
                      : roleTab === "patient"
                      ? "Pair & Open Patient Home"
                      : caregiverAction === "login"
                      ? "Sign In"
                      : caregiverAction === "forgot"
                      ? "Send reset link"
                      : "Create Account"}
                  </button>
                </form>

                {roleTab === "caregiver" ? (
                  <div className="flex flex-col items-center gap-gutter-xs">
                    {caregiverAction === "login" ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCaregiverAction("signup");
                          setError(null);
                        }}
                        className="min-h-[44px] font-label text-label-md text-primary hover:underline"
                      >
                        Create Caregiver Account
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setCaregiverAction("login");
                          setError(null);
                        }}
                        className="min-h-[44px] font-label text-label-md text-primary hover:underline"
                      >
                        Back to Sign In
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-center font-body text-body-sm text-on-surface-muted">
                    Need to add a patient first?{" "}
                    <button
                      type="button"
                      onClick={() => switchRoleTab("caregiver")}
                      className="font-label text-label-sm text-primary hover:underline"
                    >
                      Switch to Caregiver
                    </button>
                  </p>
                )}
              </>
            )}
          </section>
        </main>

        <footer className="text-center font-body text-body-sm text-on-surface-muted">
          Not a diagnostic or emergency service.
        </footer>
      </div>
    </div>
  );
}
