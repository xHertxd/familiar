"use client";

import { AppIcon } from "@/components/AppIcon";
import { SanctuaryFooter } from "@/components/SanctuaryFooter";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";

type LegalTab = "privacy" | "terms" | "both";

type Props = {
  initialTab: LegalTab;
};

type LegalSection = {
  id: string;
  number: string;
  title: string;
  summary: string;
  icon: Parameters<typeof AppIcon>[0]["name"];
  body: string[];
};

const PRIVACY_SECTIONS: LegalSection[] = [
  {
    id: "privacy-01",
    number: "01",
    title: "What Family Information Is Stored",
    summary: "Caregiver-approved profiles, recordings, routines & safe places only",
    icon: "group",
    body: [
      "MemoCare stores only the information caregivers intentionally enter to support a loved one: caregiver account email, patient display preferences (language, font scale, timezone, voice rate), trusted family member profiles (names, relationships, gentle introductions, conversation prompts, and phonetic aliases), family-recorded greeting audio, Memory Moments photos and captions, daily routine schedules, emergency phone contacts, and caregiver-pinned safe-place coordinates.",
      "Caregiver private notes attached to a person profile remain strictly isolated in caregiver-only endpoints and are stripped server-side before any response reaches Patient Mode.",
    ],
  },
  {
    id: "privacy-02",
    number: "02",
    title: "Ephemeral Camera Frames & Voice Clips",
    summary: "Recognition probes & voice queries are discarded immediately after inference",
    icon: "photo_camera",
    body: [
      "When a patient uses “Who is this?”, the captured camera snapshot is transmitted directly for in-memory embedding extraction and discarded immediately after matching finishes. Raw recognition frames are never written to disk, cloud storage, or long-term logs.",
      "Voice Assistant clips recorded in Patient Mode are transcribed in memory for deterministic or constrained 6-intent routing and discarded right after inference. Only intentionally recorded caregiver greetings are persisted in private storage.",
    ],
  },
  {
    id: "privacy-03",
    number: "03",
    title: "Deterministic Recognition Safety",
    summary: "Names are never guessed—strict 5-state matching without LLM image inference",
    icon: "face",
    body: [
      "Face identification runs strictly against caregiver-enrolled embeddings using mathematical similarity thresholds and separation margins. Every scan returns one of five explicit states: MATCH, UNKNOWN, UNCERTAIN, NO_FACE, or POOR_QUALITY.",
      "A name is revealed only on a verified MATCH. No language model is ever given camera imagery or asked to guess who a person might be.",
    ],
  },
  {
    id: "privacy-04",
    number: "04",
    title: "Strict Caregiver vs. Patient Mode Isolation",
    summary: "Patient tokens receive 403 Forbidden on every caregiver route",
    icon: "shield_lock",
    body: [
      "Switching a shared phone or tablet into Patient Mode clears caregiver JWT credentials and replaces them with a scoped patient session token. Every caregiver endpoint enforces server-side RBAC and returns 403 Forbidden to patient tokens.",
      "Caregivers protect mode switching with an Argon2id-hashed 4–6 digit PIN (rate-limited after 5 failed attempts) or a hardware WebAuthn Passkey.",
    ],
  },
  {
    id: "privacy-05",
    number: "05",
    title: "Offline Cache, Sessions & Cascading Deletion",
    summary: "Sanitized local offline cache & full one-click family data erasure",
    icon: "verified_user",
    body: [
      "To keep Patient Mode dependable when internet access drops, MemoCare caches sanitized family cards, scheduled daily reminders, saved safe-place coordinates, and greeting audio locally in your browser's IndexedDB and Service Worker cache.",
      "Caregivers can revoke paired patient devices, deactivate profiles, remove individual face samples, or permanently delete a patient workspace at any time from Caregiver Settings. Deleting a patient cascades across database tables and private storage objects.",
    ],
  },
];

const TERMS_SECTIONS: LegalSection[] = [
  {
    id: "terms-01",
    number: "01",
    title: "Not a Diagnostic Tool or Emergency Service",
    summary: "Daily comfort companion—not a medical device or 911/112 dispatch replacement",
    icon: "notifications_active",
    body: [
      "MemoCare is an everyday memory, orientation, and family communication companion designed for comfort and dignity. It is not a medical device, does not diagnose, treat, cure, or prevent cognitive decline or Alzheimer's disease, and must never replace clinical judgment.",
      "The “I Need Help” feature initiates a direct phone call or gentle alert to a caregiver-configured family contact. It does not contact emergency medical services, police, or 911 / 112 dispatchers.",
    ],
  },
  {
    id: "terms-02",
    number: "02",
    title: "Family Authority & Consent to Enroll Media",
    summary: "Caregivers confirm consent before uploading portraits, audio & home GPS",
    icon: "check_circle",
    body: [
      "By creating a Caregiver account and uploading family photos, voice greetings, or GPS addresses, you represent that you have full legal authority and consent from both the patient (or their legal representative) and any pictured or recorded individuals to use their likeness and voice inside your private family circle.",
      "You remain responsible for keeping emergency phone numbers, safe-place addresses, and co-caregiver invitations accurate and up to date.",
    ],
  },
  {
    id: "terms-03",
    number: "03",
    title: "Reminder Acknowledgement Semantics",
    summary: "Tapping “Got it” proves the reminder was seen—never medication consumption",
    icon: "schedule",
    body: [
      "When a loved one taps “Got it” on a daily reminder, MemoCare records only that the reminder prompt was seen on screen at that timestamp. An acknowledgement never certifies that medication was swallowed, meals were finished, or physical care tasks were completed.",
      "Family caregivers and care professionals retain sole responsibility for verifying critical health and medication routines.",
    ],
  },
  {
    id: "terms-04",
    number: "04",
    title: "Walk Home GPS & Outdoor Navigation",
    summary: "Pedestrian compass guidance depends on live device GPS and supervision",
    icon: "navigation",
    body: [
      "Walk Home GPS uses live browser geolocation, device compass heading where supported, OpenStreetMap geocoding, and OSRM pedestrian routing to display calm directional guidance toward caregiver-pinned Safe Places.",
      "GPS accuracy, network availability, sidewalk closures, and magnetic compass interference vary in real-world environments. MemoCare cannot guarantee unobstructed pedestrian paths and does not replace appropriate in-person supervision.",
    ],
  },
  {
    id: "terms-05",
    number: "05",
    title: "Account Continuity, Security & Ownership",
    summary: "Long-lived persistent sessions protected by caregiver PIN & Passkeys",
    icon: "lock",
    body: [
      "Persistent sessions remain signed in across MemoCare domains until an explicit Sign Out or device revocation occurs, so paired patient devices do not unexpectedly lock out a loved one. Caregivers should pair only trusted family hardware and maintain a strong PIN or Passkey.",
      "MemoCare is built and maintained by Hemang Luthra and Atharv Garg, inspired by UN Sustainable Development Goal 3 (Good Health and Well-Being). We may update these terms and privacy commitments as the platform evolves, reflecting changes directly on this page.",
    ],
  },
];

export function LegalPageView({ initialTab }: Props) {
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
        { y: 24, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.65, ease: "power3.out" }
      );
      gsap.utils.toArray<HTMLElement>("[data-legal-card]").forEach((card) => {
        gsap.fromTo(
          card,
          { y: 28, scale: 0.98, opacity: 0 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.55,
            ease: "power3.out",
            scrollTrigger: {
              trigger: card,
              start: "top 88%",
              toggleActions: "play none none reverse",
            },
          }
        );
      });
      requestAnimationFrame(() => ScrollTrigger.refresh());
    }, root);

    return () => ctx.revert();
  }, [initialTab]);

  const showPrivacy = initialTab === "privacy" || initialTab === "both";
  const showTerms = initialTab === "terms" || initialTab === "both";
  const tocItems = [
    ...(showPrivacy ? PRIVACY_SECTIONS.map((s) => ({ ...s, group: "Privacy" })) : []),
    ...(showTerms ? TERMS_SECTIONS.map((s) => ({ ...s, group: "Terms" })) : []),
  ];

  const pageTitle =
    initialTab === "privacy"
      ? "Privacy Policy"
      : initialTab === "terms"
      ? "Terms of Use"
      : "Terms & Privacy";

  const pageSubtitle =
    initialTab === "privacy"
      ? "How MemoCare protects your family circle, discards camera frames and voice clips immediately after inference, and isolates Patient Mode."
      : initialTab === "terms"
      ? "Clear safety commitments, reminder semantics, and family consent rules for using MemoCare alongside personal care."
      : "Complete privacy protections, biometric safeguards, reminder semantics, and terms of use for your MemoCare family sanctuary.";

  return (
    <div ref={rootRef} className="min-h-screen bg-surface text-on-surface flex flex-col">
      <div className="w-full max-w-6xl mx-auto px-gutter-md sm:px-gutter-xl pt-4 pb-16 lg:pb-24 flex-1 flex flex-col gap-10 lg:gap-12">
        <header className="md:sticky md:top-3 z-30 flex items-center justify-between gap-gutter-sm md:bg-surface-elevated/85 md:backdrop-blur-md md:border md:border-outline-variant md:rounded-full md:px-5 md:py-2.5 md:sanctuary-shadow">
          <Link href="/" className="inline-flex items-center gap-gutter-sm min-w-0">
            <Image
              src="/logo.png"
              alt="MemoCare logo"
              width={36}
              height={36}
              className="w-9 h-9 rounded-full object-cover border border-outline-variant shrink-0"
            />
            <span className="font-headline text-headline-sm text-primary tracking-tight">
              MemoCare
            </span>
          </Link>

          <nav aria-label="Legal navigation" className="flex items-center gap-2 sm:gap-5">
            <Link
              href="/"
              className="min-h-[40px] inline-flex items-center font-label text-label-sm sm:text-label-md text-on-surface-muted hover:text-on-surface transition-colors"
            >
              Home
            </Link>
            <Link
              href="/privacy"
              className={`min-h-[40px] inline-flex items-center font-label text-label-sm sm:text-label-md transition-colors ${
                initialTab === "privacy"
                  ? "text-primary font-semibold"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              className={`min-h-[40px] inline-flex items-center font-label text-label-sm sm:text-label-md transition-colors ${
                initialTab === "terms"
                  ? "text-primary font-semibold"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              Terms
            </Link>
            <Link
              href="/login"
              className="min-h-[40px] px-4 sm:px-5 bg-primary text-on-primary rounded-full font-label text-label-sm inline-flex items-center justify-center hover:opacity-95 glow-teal transition-opacity"
            >
              Sign In
            </Link>
          </nav>
        </header>

        <section
          data-legal-hero
          className="relative overflow-hidden rounded-3xl bg-[#0E2B26] text-[#FAF8F3] border border-white/12 p-7 sm:p-10 lg:p-12 shadow-2xl glow-teal flex flex-col gap-6"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 w-[28rem] h-[28rem] rounded-full bg-[#C58D50]/20 blur-[110px]"
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 font-mono text-[12px] text-[#EBF2EB]">
              <AppIcon name="verified_user" className="text-[16px] text-[#C58D50]" />
              <span>Privacy &amp; Safety Architecture</span>
            </span>
            <span className="font-mono text-[12px] text-[#A9BDAA]">
              Effective December 18, 2026
            </span>
          </div>

          <div className="relative z-10 flex flex-col gap-3 max-w-3xl">
            <h1 className="font-hero-black font-black text-[clamp(2.25rem,5.2vw,3.75rem)] leading-[1.02] tracking-[-0.03em] text-[#FAF8F3]">
              {pageTitle}
            </h1>
            <p className="font-body text-body-lg text-[#EBF2EB]/85 text-pretty">
              {pageSubtitle}
            </p>
          </div>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="rounded-2xl bg-white/8 border border-white/12 p-4 flex flex-col gap-1">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#C58D50]">
                Biometrics
              </span>
              <span className="font-headline text-headline-sm text-white">
                0 raw scans stored
              </span>
            </div>
            <div className="rounded-2xl bg-white/8 border border-white/12 p-4 flex flex-col gap-1">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#A9BDAA]">
                Isolation
              </span>
              <span className="font-headline text-headline-sm text-white">
                403 Caregiver RBAC
              </span>
            </div>
            <div className="rounded-2xl bg-white/8 border border-white/12 p-4 flex flex-col gap-1">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#C58D50]">
                Safety Notice
              </span>
              <span className="font-headline text-headline-sm text-white">
                Non-diagnostic companion
              </span>
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-8 lg:gap-10 items-start">
          <aside className="hidden lg:flex flex-col gap-5 sticky top-24">
            <div className="bg-surface-elevated border border-outline-variant rounded-2xl p-5 sanctuary-shadow flex flex-col gap-3">
              <span className="font-mono text-[11px] uppercase tracking-widest text-on-surface-muted">
                On this page
              </span>
              <nav aria-label="Document sections" className="flex flex-col gap-1.5">
                {tocItems.map((item) => (
                  <a
                    key={item.id}
                    href={`#${item.id}`}
                    className="px-3 py-2 rounded-xl hover:bg-surface text-body-sm font-body text-on-surface-muted hover:text-primary transition-colors flex items-baseline gap-2.5"
                  >
                    <span className="font-mono text-[11px] text-secondary shrink-0">
                      {item.number}
                    </span>
                    <span className="truncate">{item.title}</span>
                  </a>
                ))}
              </nav>
            </div>

            {initialTab !== "both" && (
              <Link
                href={initialTab === "privacy" ? "/terms" : "/privacy"}
                className="bg-tertiary-container border border-tertiary rounded-2xl p-5 flex flex-col gap-2 hover:opacity-95 transition-opacity"
              >
                <span className="font-mono text-[11px] uppercase tracking-wider text-primary">
                  Companion Document
                </span>
                <span className="font-headline text-headline-sm text-on-tertiary-container">
                  {initialTab === "privacy" ? "Read Terms of Use" : "Read Privacy Policy"}
                </span>
                <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary pt-1">
                  <span>Open document</span>
                  <AppIcon name="arrow_forward" className="text-[16px]" />
                </span>
              </Link>
            )}
          </aside>

          <main className="flex flex-col gap-10">
            {showPrivacy && (
              <section className="flex flex-col gap-5">
                {initialTab === "both" && (
                  <div className="flex flex-col gap-1 pb-2 border-b border-outline-variant">
                    <span className="font-mono text-mono-sm uppercase tracking-wider text-primary">
                      Part I
                    </span>
                    <h2 className="font-headline text-editorial-md text-on-surface">
                      Privacy Policy
                    </h2>
                  </div>
                )}
                {PRIVACY_SECTIONS.map((section) => (
                  <article
                    id={section.id}
                    key={section.id}
                    data-legal-card
                    className="scroll-mt-24 bg-surface-elevated border border-outline-variant rounded-2xl p-6 sm:p-8 sanctuary-shadow flex flex-col gap-4 card-interactive"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-xl bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                          <AppIcon name={section.icon} className="text-[22px]" />
                        </div>
                        <div className="flex flex-col">
                          <span className="font-mono text-[12px] text-secondary font-semibold">
                            Clause {section.number}
                          </span>
                          <h3 className="font-headline text-headline-md text-on-surface">
                            {section.title}
                          </h3>
                        </div>
                      </div>
                    </div>

                    <p className="px-3.5 py-2 rounded-xl bg-tertiary-container/45 border border-tertiary/40 font-label text-label-sm text-primary">
                      {section.summary}
                    </p>

                    <div className="flex flex-col gap-3">
                      {section.body.map((paragraph, idx) => (
                        <p
                          key={idx}
                          className="font-body text-body-md text-on-surface-muted leading-relaxed text-pretty"
                        >
                          {paragraph}
                        </p>
                      ))}
                    </div>
                  </article>
                ))}
              </section>
            )}

            {showTerms && (
              <section className="flex flex-col gap-5">
                {initialTab === "both" && (
                  <div className="flex flex-col gap-1 pb-2 border-b border-outline-variant">
                    <span className="font-mono text-mono-sm uppercase tracking-wider text-secondary">
                      Part II
                    </span>
                    <h2 className="font-headline text-editorial-md text-on-surface">
                      Terms of Use &amp; Safety Commitments
                    </h2>
                  </div>
                )}
                {TERMS_SECTIONS.map((section) => (
                  <article
                    id={section.id}
                    key={section.id}
                    data-legal-card
                    className="scroll-mt-24 bg-surface-elevated border border-outline-variant rounded-2xl p-6 sm:p-8 sanctuary-shadow flex flex-col gap-4 card-interactive"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-xl bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
                          <AppIcon name={section.icon} className="text-[22px]" />
                        </div>
                        <div className="flex flex-col">
                          <span className="font-mono text-[12px] text-secondary font-semibold">
                            Clause {section.number}
                          </span>
                          <h3 className="font-headline text-headline-md text-on-surface">
                            {section.title}
                          </h3>
                        </div>
                      </div>
                    </div>

                    <p className="px-3.5 py-2 rounded-xl bg-secondary-container/55 border border-secondary/35 font-label text-label-sm text-on-secondary-container">
                      {section.summary}
                    </p>

                    <div className="flex flex-col gap-3">
                      {section.body.map((paragraph, idx) => (
                        <p
                          key={idx}
                          className="font-body text-body-md text-on-surface-muted leading-relaxed text-pretty"
                        >
                          {paragraph}
                        </p>
                      ))}
                    </div>
                  </article>
                ))}
              </section>
            )}
          </main>
        </div>
      </div>

      <SanctuaryFooter />
    </div>
  );
}
