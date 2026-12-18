"use client";

import { AppIcon } from "@/components/AppIcon";
import { SanctuaryFooter } from "@/components/SanctuaryFooter";
import { ThemeToggle } from "@/components/ThemeToggle";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type LegalTab = "privacy" | "terms";

type Props = {
  initialTab: LegalTab;
};

const PRIVACY_SECTIONS = [
  {
    number: "01",
    title: "What Family Information Is Stored",
    icon: "group" as const,
    body: [
      "MemoCare stores only the information caregivers intentionally enter to support a loved one: caregiver account email, patient display preferences (language, font scale, timezone, voice rate), trusted family member profiles (names, relationships, gentle introductions, conversation prompts, and phonetic aliases), family-recorded greeting audio, Memory Moments photos and captions, daily routine schedules, emergency phone contacts, and caregiver-pinned safe-place coordinates.",
      "Caregiver private notes attached to a person profile remain strictly encrypted in caregiver-only endpoints and are stripped server-side before any response reaches Patient Mode.",
    ],
  },
  {
    number: "02",
    title: "Ephemeral Camera Frames & Voice Clips",
    icon: "photo_camera" as const,
    body: [
      "When a patient uses “Who is this?”, the captured camera snapshot is transmitted directly for in-memory embedding extraction and discarded immediately after matching finishes. Raw recognition frames are never written to disk, cloud storage, or long-term logs.",
      "Voice Assistant clips recorded in Patient Mode are transcribed in memory for deterministic or constrained 6-intent routing and discarded right after inference. Only intentionally recorded caregiver greetings are persisted in private storage.",
    ],
  },
  {
    number: "03",
    title: "Deterministic Recognition Safety",
    icon: "face" as const,
    body: [
      "Face identification runs strictly against caregiver-enrolled embeddings using mathematical similarity thresholds and separation margins. Every scan returns one of five explicit states: MATCH, UNKNOWN, UNCERTAIN, NO_FACE, or POOR_QUALITY.",
      "A name is revealed only on a verified MATCH. No language model is ever given camera imagery or asked to guess who a person might be.",
    ],
  },
  {
    number: "04",
    title: "Strict Caregiver vs. Patient Mode Isolation",
    icon: "shield_lock" as const,
    body: [
      "Switching a shared phone or tablet into Patient Mode clears caregiver JWT credentials and replaces them with a scoped patient session token. Every caregiver endpoint enforces server-side RBAC and returns 403 Forbidden to patient tokens.",
      "Caregivers protect mode switching with an Argon2id-hashed 4–6 digit PIN (rate-limited after 5 failed attempts) or a hardware WebAuthn Passkey.",
    ],
  },
  {
    number: "05",
    title: "Offline Cache, Sessions & Data Deletion",
    icon: "verified_user" as const,
    body: [
      "To keep Patient Mode dependable when internet access drops, MemoCare caches sanitized family cards, scheduled daily reminders, saved safe-place coordinates, and greeting audio locally in your browser's IndexedDB and Service Worker cache.",
      "Caregivers can revoke paired patient devices, deactivate profiles, remove individual face samples, or permanently delete a patient workspace at any time from Caregiver Settings. Deleting a patient cascades across database tables and private storage objects.",
    ],
  },
];

const TERMS_SECTIONS = [
  {
    number: "01",
    title: "Not a Diagnostic Tool or Emergency Service",
    icon: "notifications_active" as const,
    body: [
      "MemoCare is an everyday memory, orientation, and family communication companion designed for comfort and dignity. It is not a medical device, does not diagnose, treat, cure, or prevent cognitive decline or Alzheimer's disease, and must never replace clinical judgment.",
      "The “I Need Help” feature initiates a direct phone call or gentle alert to a caregiver-configured family contact. It does not contact emergency medical services, police, or 911 / 112 dispatchers.",
    ],
  },
  {
    number: "02",
    title: "Family Authority & Consent to Enroll Media",
    icon: "check_circle" as const,
    body: [
      "By creating a Caregiver account and uploading family photos, voice greetings, or GPS addresses, you represent that you have full legal authority and consent from both the patient (or their legal representative) and any pictured or recorded individuals to use their likeness and voice inside your private family circle.",
      "You remain responsible for keeping emergency phone numbers, safe-place addresses, and co-caregiver invitations accurate and up to date.",
    ],
  },
  {
    number: "03",
    title: "Reminder Acknowledgement Semantics",
    icon: "schedule" as const,
    body: [
      "When a loved one taps “Got it” on a daily reminder, MemoCare records only that the reminder prompt was seen on screen at that timestamp. An acknowledgement never certifies that medication was swallowed, meals were finished, or physical care tasks were completed.",
      "Family caregivers and care professionals retain sole responsibility for verifying critical health and medication routines.",
    ],
  },
  {
    number: "04",
    title: "Walk Home GPS & Outdoor Navigation",
    icon: "navigation" as const,
    body: [
      "Walk Home GPS uses live browser geolocation, device compass heading where supported, OpenStreetMap geocoding, and OSRM pedestrian routing to display calm directional guidance toward caregiver-pinned Safe Places.",
      "GPS accuracy, network availability, sidewalk closures, and magnetic compass interference vary in real-world environments. MemoCare cannot guarantee unobstructed pedestrian paths and does not replace appropriate in-person supervision.",
    ],
  },
  {
    number: "05",
    title: "Account Continuity, Security & Ownership",
    icon: "lock" as const,
    body: [
      "Persistent sessions remain signed in across MemoCare domains until an explicit Sign Out or device revocation occurs, so paired patient devices do not unexpectedly lock out a loved one. Caregivers should pair only trusted family hardware and maintain a strong PIN or Passkey.",
      "MemoCare is built and maintained by Hemang Luthra and Atharv Garg. We may update these terms and privacy commitments as the platform evolves, reflecting changes directly on this page.",
    ],
  },
];

export function LegalPageView({ initialTab }: Props) {
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-legal-hero]",
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.55, ease: "power3.out" }
      );
      gsap.utils.toArray<HTMLElement>("[data-legal-card]").forEach((card) => {
        gsap.fromTo(
          card,
          { y: 20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.5,
            ease: "power2.out",
            scrollTrigger: {
              trigger: card,
              start: "top 88%",
              once: true,
            },
          }
        );
      });
    }, root);

    return () => ctx.revert();
  }, [activeTab]);

  const sections = activeTab === "privacy" ? PRIVACY_SECTIONS : TERMS_SECTIONS;

  return (
    <div ref={rootRef} className="min-h-screen bg-surface text-on-surface flex flex-col">
      <div className="w-full max-w-5xl mx-auto px-gutter-md sm:px-gutter-xl py-gutter-lg flex-1 flex flex-col gap-gutter-xl">
        <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <Link href="/" className="inline-flex items-center gap-gutter-sm">
            <Image
              src="/logo.png"
              alt="MemoCare logo"
              width={36}
              height={36}
              className="w-9 h-9 rounded-full object-cover border border-outline-variant shrink-0"
            />
            <span className="font-headline text-headline-sm text-primary">MemoCare</span>
          </Link>

          <div className="flex items-center gap-gutter-sm">
            <ThemeToggle compact />
            <Link
              href="/how-to-use"
              className="hidden sm:inline-flex items-center min-h-[40px] px-gutter-md rounded-full bg-surface-elevated border border-outline-variant font-label text-label-sm text-on-surface hover:bg-surface-cream"
            >
              How to Use
            </Link>
            <Link
              href="/login"
              className="min-h-[40px] px-gutter-md bg-primary text-on-primary rounded-full font-label text-label-sm inline-flex items-center justify-center"
            >
              Sign In
            </Link>
          </div>
        </header>

        <section
          data-legal-hero
          className="bg-surface-elevated border border-outline-variant rounded-2xl p-gutter-lg sm:p-gutter-xl sanctuary-shadow flex flex-col gap-gutter-md glow-teal"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-tertiary-container text-primary font-label text-label-sm">
              <AppIcon name="verified_user" className="text-[16px]" />
              <span>Privacy &amp; Safety Architecture</span>
            </span>
            <span className="font-mono text-mono-sm text-on-surface-muted">
              Updated Dec 18, 2026
            </span>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg lg:text-editorial-lg text-on-surface text-balance">
              {activeTab === "privacy" ? "Privacy Policy" : "Terms of Use & Safety Commitments"}
            </h1>
            <p className="font-body text-body-md lg:text-body-lg text-on-surface-muted max-w-3xl text-pretty">
              {activeTab === "privacy"
                ? "How MemoCare protects your family circle, discards raw camera and voice clips immediately after inference, and separates caregiver controls from Patient Mode."
                : "Clear boundaries for using MemoCare safely as a daily memory companion alongside family care."}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Legal documents"
            className="inline-grid grid-cols-2 p-1 bg-surface border border-outline-variant rounded-full max-w-sm"
          >
            <Link
              href="/privacy"
              role="tab"
              aria-selected={activeTab === "privacy"}
              onClick={() => setActiveTab("privacy")}
              className={`min-h-[40px] px-gutter-md rounded-full font-label text-label-md flex items-center justify-center transition-colors ${
                activeTab === "privacy"
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              role="tab"
              aria-selected={activeTab === "terms"}
              onClick={() => setActiveTab("terms")}
              className={`min-h-[40px] px-gutter-md rounded-full font-label text-label-md flex items-center justify-center transition-colors ${
                activeTab === "terms"
                  ? "bg-primary text-on-primary"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              Terms of Use
            </Link>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
          <div
            data-legal-card
            className="bg-tertiary-container border border-tertiary rounded-xl p-gutter-md flex flex-col gap-gutter-xs"
          >
            <span className="font-label text-label-sm text-primary">Biometrics</span>
            <p className="font-headline text-headline-sm text-on-tertiary-container">
              Zero raw scans retained
            </p>
            <p className="font-body text-body-sm text-on-tertiary-container/85">
              Camera probes &amp; voice query clips vanish right after matching.
            </p>
          </div>
          <div
            data-legal-card
            className="bg-surface-elevated border border-outline-variant rounded-xl p-gutter-md flex flex-col gap-gutter-xs"
          >
            <span className="font-label text-label-sm text-primary">Access Boundary</span>
            <p className="font-headline text-headline-sm text-on-surface">
              403 RBAC &amp; private notes
            </p>
            <p className="font-body text-body-sm text-on-surface-muted">
              Caregiver notes never appear in Patient Mode responses.
            </p>
          </div>
          <div
            data-legal-card
            className="bg-secondary-container border border-secondary/40 rounded-xl p-gutter-md flex flex-col gap-gutter-xs"
          >
            <span className="font-label text-label-sm text-on-secondary-container">
              Clinical Notice
            </span>
            <p className="font-headline text-headline-sm text-on-secondary-container">
              Non-diagnostic companion
            </p>
            <p className="font-body text-body-sm text-on-secondary-container/85">
              Reminder taps confirm seen status—not clinical intake.
            </p>
          </div>
        </section>

        <main key={activeTab} className="flex flex-col gap-gutter-md pb-gutter-lg">
          {sections.map((section) => (
            <article
              key={section.number}
              data-legal-card
              className="bg-surface-elevated border border-outline-variant rounded-xl p-gutter-lg sanctuary-shadow flex flex-col gap-gutter-sm"
            >
              <div className="flex items-center gap-gutter-sm">
                <div className="w-10 h-10 rounded-xl bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                  <AppIcon name={section.icon} className="text-[20px]" />
                </div>
                <div className="flex flex-col">
                  <span className="font-mono text-[12px] text-on-surface-muted">
                    Section {section.number}
                  </span>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {section.title}
                  </h2>
                </div>
              </div>
              <div className="flex flex-col gap-gutter-sm pl-0 sm:pl-13">
                {section.body.map((paragraph, idx) => (
                  <p key={idx} className="font-body text-body-md text-on-surface-muted text-pretty">
                    {paragraph}
                  </p>
                ))}
              </div>
            </article>
          ))}
        </main>
      </div>

      <SanctuaryFooter />
    </div>
  );
}
