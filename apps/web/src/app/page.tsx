"use client";

import { AppIcon } from "@/components/AppIcon";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch, getCaregiverToken, getPatientToken } from "@/lib/api";
import { useClientSnapshot } from "@/lib/clientHooks";

type HealthResponse = {
  status: string;
  database: { connected: boolean; detail: string };
  storage_backend: string;
};

export default function HomePage() {
  const router = useRouter();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const hasPatientSession = useClientSnapshot(() => Boolean(getPatientToken()), false);
  const hasCaregiverSession = useClientSnapshot(() => Boolean(getCaregiverToken()), false);
  const isLoggedIn = hasPatientSession || hasCaregiverSession;

  useEffect(() => {
    if (isLoggedIn) {
      router.replace("/patient");
      return;
    }
    apiFetch<HealthResponse>("/health")
      .then(setHealth)
      .catch((err: Error) => setHealthError(err.message));
  }, [isLoggedIn, router]);

  if (isLoggedIn) {
    return (
      <main className="min-h-screen bg-surface-canvas flex flex-col items-center justify-center p-gutter-lg text-center">
        <div className="bg-surface-elevated border border-outline-variant rounded-xl px-gutter-xl py-gutter-lg shadow-sm max-w-sm w-full space-y-2">
          <p className="font-display text-title-md font-bold text-on-surface">Opening Patient Sanctuary...</p>
          <p className="font-body text-body-sm text-on-surface-muted">
            Taking you directly to your active session.
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col justify-between">
      <div className="w-full max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg lg:px-gutter-xl py-gutter-md sm:py-gutter-lg flex-1 flex flex-col justify-between gap-gutter-lg lg:gap-gutter-xl">
        {/* Top Header */}
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="FAMILIAR logo" className="w-8 h-8 rounded-sm object-cover" />
            <span className="font-headline text-headline-sm text-primary tracking-tight">
              FAMILIAR
            </span>
          </div>
          <div className="flex items-center gap-gutter-md">
            <Link
              href="/how-to-use"
              className="hidden sm:inline-flex items-center min-h-[40px] font-label text-label-md text-on-surface-muted hover:text-on-surface"
            >
              How it works
            </Link>
            <Link
              href={
                hasCaregiverSession
                  ? "/caregiver"
                  : hasPatientSession
                  ? "/patient"
                  : "/login"
              }
              className="inline-flex items-center min-h-[40px] px-gutter-md rounded-full bg-surface-elevated border border-outline-variant font-label text-label-md text-primary hover:bg-surface-cream transition-colors"
            >
              {hasCaregiverSession
                ? "Caregiver Portal"
                : hasPatientSession
                ? "Patient Home"
                : "Sign In"}
            </Link>
          </div>
        </header>

        {/* Main Responsive Content: Single-column Stitch stack on mobile, spacious 2-column layout on desktop */}
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-gutter-lg lg:gap-gutter-xl items-start my-auto">
          {/* Left Column: Hero Copy, Artwork (on mobile), CTAs, Status */}
          <section className="flex flex-col gap-gutter-md lg:gap-gutter-lg">
            <div className="flex flex-col gap-gutter-sm">
              <span className="inline-flex self-start items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-sm bg-tertiary-container text-on-tertiary-container font-label text-label-sm">
                <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
                Voice-First Assistive Companion
              </span>
              <h1 className="font-headline text-headline-lg lg:text-editorial-display text-on-surface text-balance">
                A calm memory companion for the people you love.
              </h1>
              <p className="font-body text-body-md lg:text-body-lg text-on-surface-muted text-pretty">
                Help a loved one recognize family faces, hear familiar voices, and follow gentle
                daily routines—on one quiet screen.
              </p>
            </div>

            {/* Mobile artwork placement matches Stitch mobile design */}
            <div className="bg-surface-elevated rounded-md overflow-hidden border border-outline-variant lg:hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/welcome-hero.png"
                alt="Warm family living room memory companion illustration"
                className="w-full h-56 sm:h-72 object-cover"
              />
            </div>

            {/* Primary CTA Buttons */}
            <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row gap-gutter-sm">
              <Link
                href="/onboarding"
                className="flex-1 min-h-[52px] px-gutter-lg bg-primary text-on-primary rounded-full sanctuary-shadow font-label text-label-lg flex items-center justify-center gap-gutter-xs hover:opacity-95 transition-opacity"
              >
                <span>Get Started</span>
                <AppIcon name="arrow_forward" className="text-[20px]" />
              </Link>
              <Link
                href="/login"
                className="flex-1 min-h-[52px] px-gutter-lg bg-surface-elevated border border-outline-variant rounded-full font-label text-label-md text-on-surface flex items-center justify-center hover:bg-surface-cream transition-colors"
              >
                I already have an account
              </Link>
            </div>

            {/* Active Session Quick Banner when device is already paired or caregiver signed in */}
            {(hasPatientSession || hasCaregiverSession) && (
              <div className="bg-tertiary-container rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-primary">
                    {hasCaregiverSession ? "Caregiver session ready" : "Patient device paired"}
                  </span>
                  <span className="font-body text-body-sm text-on-tertiary-container">
                    {hasCaregiverSession
                      ? "Manage people, voices, moments, and daily routines."
                      : "Open your loved one's quiet home screen directly."}
                  </span>
                </div>
                <Link
                  href={hasCaregiverSession ? "/caregiver" : "/patient"}
                  className="min-h-[44px] px-gutter-md bg-primary text-on-primary rounded-full font-label text-label-md inline-flex items-center justify-center gap-gutter-xs shrink-0"
                >
                  <span>{hasCaregiverSession ? "Open Portal" : "Open Patient Home"}</span>
                  <AppIcon name="arrow_forward" className="text-[18px]" />
                </Link>
              </div>
            )}

            {/* Live Backend Connectivity Pill */}
            <div className="bg-surface-elevated rounded-md p-gutter-md border border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              {health ? (
                <>
                  <span className="inline-flex items-center gap-gutter-sm font-label text-label-md text-on-surface">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        health.database.connected ? "bg-primary" : "bg-secondary"
                      }`}
                      aria-hidden="true"
                    />
                    Backend:{" "}
                    {health.database.connected
                      ? "Connected"
                      : `Waiting for DB (${health.database.detail})`}
                  </span>
                  <span className="px-gutter-sm py-gutter-xs rounded-sm bg-surface font-mono text-mono-sm text-on-surface-muted">
                    Storage: {health.storage_backend}
                  </span>
                </>
              ) : (
                <span className="font-body text-body-sm text-on-surface-muted">
                  {healthError
                    ? `Backend unreachable (${healthError}). Start FastAPI on port 8000.`
                    : "Checking backend status..."}
                </span>
              )}
            </div>
          </section>

          {/* Right Column: Artwork (desktop) + Inset Feature List + Quick Links */}
          <section className="flex flex-col gap-gutter-md">
            <div className="hidden lg:block bg-surface-elevated rounded-md overflow-hidden border border-outline-variant">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/welcome-hero.png"
                alt="Warm family living room memory companion illustration"
                className="w-full h-72 xl:h-80 object-cover"
              />
            </div>

            {/* Inset-Grouped Feature List */}
            <div className="flex flex-col gap-gutter-xs">
              <span className="px-gutter-sm font-label text-label-sm text-on-surface-muted">
                What FAMILIAR includes
              </span>
              <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden">
                <div className="p-gutter-md flex items-center gap-gutter-md">
                  <div className="w-10 h-10 rounded-sm bg-tertiary-container flex items-center justify-center text-primary shrink-0">
                    <AppIcon name="photo_camera" className="text-[20px]" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-label text-label-md text-on-surface">Who is this?</span>
                    <span className="font-body text-body-sm text-on-surface-muted">
                      Gentle face check, Memory Moments &amp; offline family cards
                    </span>
                  </div>
                </div>

                <div className="p-gutter-md flex items-center gap-gutter-md">
                  <div className="w-10 h-10 rounded-sm bg-tertiary-container flex items-center justify-center text-primary shrink-0">
                    <AppIcon name="headphones" className="text-[20px]" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-label text-label-md text-on-surface">
                      Familiar Voices
                    </span>
                    <span className="font-body text-body-sm text-on-surface-muted">
                      Saved family greetings, calm reassurance &amp; live voice drop-ins
                    </span>
                  </div>
                </div>

                <div className="p-gutter-md flex items-center gap-gutter-md">
                  <div className="w-10 h-10 rounded-sm bg-secondary-container flex items-center justify-center text-on-secondary-container shrink-0">
                    <AppIcon name="notifications_active" className="text-[20px]" />
                  </div>
                  <div className="flex flex-col">
                    <span className="font-label text-label-md text-on-surface">
                      Calm Daily Routines
                    </span>
                    <span className="font-body text-body-sm text-on-surface-muted">
                      Day clock orientation, unhurried reminders &amp; one-tap family call
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Links */}
            <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden">
              <Link
                href="/how-to-use"
                className="min-h-[48px] px-gutter-md flex items-center justify-between gap-gutter-sm hover:bg-surface-cream transition-colors"
              >
                <span className="font-body text-body-md text-on-surface">How FAMILIAR works</span>
                <AppIcon name="chevron_right" className="text-[18px] text-on-surface-muted" />
              </Link>
              <Link
                href={hasPatientSession ? "/patient" : "/login?mode=patient"}
                className="min-h-[48px] px-gutter-md flex items-center justify-between gap-gutter-sm hover:bg-surface-cream transition-colors"
              >
                <span className="font-body text-body-md text-on-surface">
                  {hasPatientSession ? "Open paired Patient Mode" : "Pair a Patient Device"}
                </span>
                <AppIcon name="chevron_right" className="text-[18px] text-on-surface-muted" />
              </Link>
              <Link
                href={hasCaregiverSession ? "/caregiver" : "/login?mode=caregiver"}
                className="min-h-[48px] px-gutter-md flex items-center justify-between gap-gutter-sm hover:bg-surface-cream transition-colors"
              >
                <span className="font-body text-body-md text-on-surface">
                  {hasCaregiverSession ? "Open Caregiver Portal" : "Caregiver Sign-In"}
                </span>
                <AppIcon name="chevron_right" className="text-[18px] text-on-surface-muted" />
              </Link>
            </div>
          </section>
        </main>

        {/* Two Side-by-Side Stitch Entry Mode Cards (EntryLanding.html) */}
        <section
          aria-label="Choose your mode"
          className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg items-stretch"
        >
          <Link
            href={hasPatientSession ? "/patient" : "/login?mode=patient"}
            className="bg-primary text-on-primary rounded-xl p-gutter-xl sanctuary-shadow flex flex-col justify-between gap-gutter-lg transition-transform hover:-translate-y-0.5"
          >
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs bg-surface-elevated/15 text-on-primary rounded-full font-label text-label-sm">
                  Voice-First · High Contrast
                </span>
                <AppIcon name="face" className="text-[28px] text-on-primary" />
              </div>
              <h2 className="font-editorial text-editorial-md text-on-primary">Patient Mode</h2>
              <p className="font-body text-body-md text-on-primary/90 text-pretty">
                Check who someone is, listen to recorded family voice messages, see today&apos;s
                gentle reminders, or call your primary caregiver.
              </p>
            </div>
            <div className="pt-gutter-md border-t border-on-primary/20 flex items-center justify-between gap-gutter-sm">
              <span className="inline-flex items-center gap-gutter-xs min-h-[44px] px-gutter-lg bg-surface text-primary rounded-full font-label text-label-md">
                <span>{hasPatientSession ? "Open Patient Mode" : "Pair Patient Device"}</span>
                <AppIcon name="arrow_forward" className="text-[18px]" />
              </span>
              <span className="font-body text-body-sm text-on-primary/80">
                {hasPatientSession ? "Device paired" : "Login-only setup"}
              </span>
            </div>
          </Link>

          <Link
            href={hasCaregiverSession ? "/caregiver" : "/login?mode=caregiver"}
            className="bg-surface-elevated text-on-surface border border-outline rounded-xl p-gutter-xl sanctuary-shadow flex flex-col justify-between gap-gutter-lg transition-transform hover:-translate-y-0.5"
          >
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs bg-surface border border-outline rounded-full font-label text-label-sm text-on-surface">
                  Family &amp; Care Team
                </span>
                <AppIcon name="shield_lock" className="text-[28px] text-primary" />
              </div>
              <h2 className="font-editorial text-editorial-md text-on-surface">Caregiver Portal</h2>
              <p className="font-body text-body-md text-on-surface-muted text-pretty">
                Manage trusted people and face enrolment, record familiar voices, schedule daily
                reminders, pair patient devices, and review activity logs.
              </p>
            </div>
            <div className="pt-gutter-md border-t border-outline-variant flex items-center justify-between gap-gutter-sm">
              <span className="inline-flex items-center gap-gutter-xs min-h-[44px] px-gutter-lg bg-primary text-on-primary rounded-full font-label text-label-md">
                <span>{hasCaregiverSession ? "Open Caregiver Portal" : "Caregiver Sign-In"}</span>
                <AppIcon name="arrow_forward" className="text-[18px]" />
              </span>
              <span className="font-body text-body-sm text-on-surface-muted">
                {health ? `Storage: ${health.storage_backend}` : "Encrypted Sync"}
              </span>
            </div>
          </Link>
        </section>

        {/* Calm Safety Footer */}
        <footer className="pt-gutter-xs text-center border-t border-outline-variant/60">
          <p className="font-body text-body-sm text-on-surface-muted text-pretty">
            Private to your family circle. Not a diagnostic or emergency service. Personal details
            come only from caregiver-approved records.
          </p>
        </footer>
      </div>
    </div>
  );
}
