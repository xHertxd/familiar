"use client";

import { AppIcon } from "@/components/AppIcon";
import { SanctuaryFooter } from "@/components/SanctuaryFooter";
import { ThemeToggle } from "@/components/ThemeToggle";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ensureCrossDomainSession,
  getCaregiverToken,
  getPatientToken,
} from "@/lib/api";
import { useClientSnapshot } from "@/lib/clientHooks";

export default function HomePage() {
  const router = useRouter();
  const hasPatientSession = useClientSnapshot(() => Boolean(getPatientToken()), false);
  const hasCaregiverSession = useClientSnapshot(() => Boolean(getCaregiverToken()), false);
  const [restoredMode, setRestoredMode] = useState<"patient" | "caregiver" | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showcaseMode, setShowcaseMode] = useState<"patient" | "caregiver">("patient");
  const landingRef = useRef<HTMLDivElement | null>(null);

  const activeMode = hasPatientSession
    ? "patient"
    : hasCaregiverSession
    ? "caregiver"
    : restoredMode;
  const isLoggedIn = Boolean(activeMode);

  useEffect(() => {
    if (activeMode) {
      router.replace(activeMode === "patient" ? "/patient" : "/caregiver");
      return;
    }

    let cancelled = false;
    void ensureCrossDomainSession().then((restored) => {
      if (!cancelled && restored) {
        const mode: "patient" | "caregiver" = getPatientToken() ? "patient" : "caregiver";
        setRestoredMode(mode);
        router.replace(mode === "patient" ? "/patient" : "/caregiver");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeMode, router]);

  useEffect(() => {
    if (isLoggedIn) return;
    const root = landingRef.current;
    if (!root) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-scroll-progress]",
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: "none",
          scrollTrigger: {
            trigger: root,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.2,
          },
        }
      );

      gsap.to("[data-ambient-orb-1]", {
        y: 120,
        x: 36,
        ease: "none",
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: "bottom bottom",
          scrub: 1,
        },
      });

      gsap.to("[data-ambient-orb-2]", {
        y: -90,
        x: -36,
        ease: "none",
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: "bottom bottom",
          scrub: 1,
        },
      });

      gsap.to("[data-hero-frame]", {
        y: -36,
        scale: 0.94,
        opacity: 0.82,
        ease: "none",
        scrollTrigger: {
          trigger: "[data-hero-section]",
          start: "top top",
          end: "bottom top",
          scrub: 0.6,
        },
      });

      gsap.fromTo(
        "[data-back-to-top]",
        { y: 16, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.28,
          ease: "power2.out",
          scrollTrigger: {
            trigger: root,
            start: "360 top",
            toggleActions: "play none none reverse",
          },
        }
      );

      gsap.fromTo(
        "[data-hero-stagger]",
        { y: 22, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7, stagger: 0.08, ease: "power3.out" }
      );

      gsap.fromTo(
        "[data-hero-float]",
        { y: 18, scale: 0.94, opacity: 0 },
        { y: 0, scale: 1, opacity: 1, duration: 0.7, delay: 0.35, stagger: 0.14, ease: "back.out(1.4)" }
      );

      gsap.utils.toArray<HTMLElement>("[data-scroll-heading]").forEach((el) => {
        gsap.fromTo(
          el,
          { y: 36, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            ease: "power3.out",
            scrollTrigger: {
              trigger: el,
              start: "top 88%",
              toggleActions: "play none none reverse",
            },
          }
        );
      });

      gsap.utils.toArray<HTMLElement>("[data-scroll-group]").forEach((group) => {
        const items = group.querySelectorAll("[data-scroll-item]");
        if (items.length === 0) return;
        gsap.fromTo(
          items,
          { y: 44, scale: 0.94, opacity: 0 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.65,
            stagger: 0.09,
            ease: "power3.out",
            scrollTrigger: {
              trigger: group,
              start: "top 84%",
              toggleActions: "play none none reverse",
            },
          }
        );
      });

      gsap.fromTo(
        "[data-steps-line]",
        { scaleX: 0 },
        {
          scaleX: 1,
          ease: "none",
          scrollTrigger: {
            trigger: "[data-steps-track]",
            start: "top 80%",
            end: "center 52%",
            scrub: 0.4,
          },
        }
      );

      gsap.fromTo(
        "[data-step-badge]",
        { scale: 0.72, rotate: -18 },
        {
          scale: 1,
          rotate: 0,
          duration: 0.55,
          stagger: 0.14,
          ease: "back.out(1.6)",
          scrollTrigger: {
            trigger: "[data-steps-track]",
            start: "top 82%",
            toggleActions: "play none none reverse",
          },
        }
      );

      gsap.fromTo(
        "[data-scroll-left]",
        { x: -44, scale: 0.96, opacity: 0 },
        {
          x: 0,
          scale: 1,
          opacity: 1,
          duration: 0.75,
          ease: "power3.out",
          scrollTrigger: {
            trigger: "[data-scroll-split]",
            start: "top 84%",
            toggleActions: "play none none reverse",
          },
        }
      );

      gsap.fromTo(
        "[data-scroll-right]",
        { x: 44, scale: 0.96, opacity: 0 },
        {
          x: 0,
          scale: 1,
          opacity: 1,
          duration: 0.75,
          ease: "power3.out",
          scrollTrigger: {
            trigger: "[data-scroll-split]",
            start: "top 84%",
            toggleActions: "play none none reverse",
          },
        }
      );

      requestAnimationFrame(() => ScrollTrigger.refresh());
    }, root);

    return () => ctx.revert();
  }, [isLoggedIn]);

  if (isLoggedIn) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center p-gutter-lg">
        <div className="bg-surface-elevated border border-outline-variant rounded-xl px-gutter-xl py-gutter-lg sanctuary-shadow flex items-center gap-gutter-md">
          <Image
            src="/logo.png"
            alt="MemoCare"
            width={36}
            height={36}
            className="w-9 h-9 rounded-full object-cover border border-outline-variant"
          />
          <span className="font-headline text-headline-sm text-primary">
            {activeMode === "caregiver"
              ? "Opening Caregiver Portal..."
              : "Opening Patient Sanctuary..."}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={landingRef}
      className="relative min-h-screen overflow-x-hidden bg-surface text-on-surface flex flex-col"
    >
      <div
        data-scroll-progress
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 h-[3px] z-50 origin-left bg-gradient-to-r from-primary via-secondary to-primary scale-x-0"
      />
      <div
        data-ambient-orb-1
        aria-hidden="true"
        className="pointer-events-none absolute top-10 left-[8%] w-[36rem] h-[36rem] rounded-full bg-primary/12 blur-[120px]"
      />
      <div
        data-ambient-orb-2
        aria-hidden="true"
        className="pointer-events-none absolute top-40 right-[6%] w-[30rem] h-[30rem] rounded-full bg-secondary/15 blur-[120px]"
      />

      <div className="relative z-10 w-full max-w-md md:max-w-3xl lg:max-w-6xl mx-auto px-gutter-lg lg:px-gutter-xl py-gutter-md lg:py-gutter-lg flex flex-col gap-gutter-xl lg:gap-section">
        <header className="md:sticky md:top-3 z-30 flex items-center justify-between gap-gutter-sm md:bg-surface-elevated/85 md:backdrop-blur-md md:border md:border-outline-variant md:rounded-full md:px-5 md:py-2.5 md:sanctuary-shadow">
          <Link href="/" className="flex items-center gap-gutter-sm min-w-0">
            <Image
              src="/logo.png"
              alt="MemoCare"
              width={40}
              height={40}
              className="w-9 h-9 lg:w-10 lg:h-10 rounded-full object-cover border border-outline-variant shrink-0"
            />
            <span className="font-headline text-headline-sm lg:text-headline-md text-primary tracking-tight">
              MemoCare
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-gutter-md lg:gap-gutter-lg shrink-0">
            <a
              href="#why-memocare"
              className="min-h-[40px] inline-flex items-center font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors whitespace-nowrap"
            >
              Why MemoCare
            </a>
            <a
              href="#features"
              className="min-h-[40px] inline-flex items-center font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors whitespace-nowrap"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="min-h-[40px] inline-flex items-center font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors whitespace-nowrap"
            >
              How It Works
            </a>
            <Link
              href="/how-to-use"
              className="min-h-[40px] inline-flex items-center font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors whitespace-nowrap"
            >
              Guide
            </Link>
            <Link
              href="/login"
              className="min-h-[40px] px-gutter-md rounded-full bg-surface border border-outline-variant inline-flex items-center font-label text-label-md text-on-surface hover:bg-surface-cream transition-colors whitespace-nowrap"
            >
              Sign In
            </Link>
            <Link
              href="/onboarding"
              className="min-h-[40px] px-gutter-lg rounded-full bg-primary text-on-primary inline-flex items-center font-label text-label-md hover:opacity-95 glow-teal transition-opacity whitespace-nowrap"
            >
              Get Started
            </Link>
            <ThemeToggle compact />
          </nav>

          <div className="flex md:hidden items-center gap-2 shrink-0">
            <ThemeToggle compact />
            <Link
              href="/login"
              className="min-h-[42px] px-4 rounded-full bg-primary text-on-primary inline-flex items-center font-label text-label-sm whitespace-nowrap"
            >
              Sign In
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              className="w-11 h-11 rounded-full bg-surface-elevated border border-outline-variant inline-flex items-center justify-center text-on-surface card-interactive"
            >
              <AppIcon name={mobileMenuOpen ? "close" : "menu"} className="text-[20px]" />
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile menu"
            className="md:hidden bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden sanctuary-shadow menu-reveal"
          >
            <a
              href="#why-memocare"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[48px] px-gutter-md flex items-center justify-between font-body text-body-md text-on-surface hover:bg-surface-cream"
            >
              <span>Why MemoCare</span>
              <AppIcon name="chevron_right" className="text-[18px] text-on-surface-muted" />
            </a>
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[48px] px-gutter-md flex items-center justify-between font-body text-body-md text-on-surface hover:bg-surface-cream"
            >
              <span>Features</span>
              <AppIcon name="chevron_right" className="text-[18px] text-on-surface-muted" />
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[48px] px-gutter-md flex items-center justify-between font-body text-body-md text-on-surface hover:bg-surface-cream"
            >
              <span>How it works</span>
              <AppIcon name="help_outline" className="text-[18px] text-on-surface-muted" />
            </a>
            <Link
              href="/how-to-use"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[48px] px-gutter-md flex items-center justify-between font-body text-body-md text-on-surface hover:bg-surface-cream"
            >
              <span>Guide &amp; Safety</span>
              <AppIcon name="verified_user" className="text-[18px] text-on-surface-muted" />
            </Link>
            <Link
              href="/onboarding"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[48px] px-gutter-md flex items-center justify-between font-label text-label-md text-primary bg-tertiary-container/35"
            >
              <span>Get Started Free</span>
              <AppIcon name="arrow_forward" className="text-[18px] text-primary" />
            </Link>
          </nav>
        )}

        <main className="flex flex-col gap-gutter-xl lg:gap-section">
          <section
            data-hero-section
            className="grid grid-cols-1 lg:grid-cols-[1.04fr_0.96fr] gap-gutter-lg lg:gap-gutter-xl items-center pt-1 lg:pt-4"
          >
            <div className="flex flex-col gap-gutter-md lg:gap-gutter-lg">
              <div
                data-hero-stagger
                className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-tertiary-container border border-tertiary/50 text-primary glow-amber"
              >
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse" aria-hidden="true" />
                <span className="font-label text-label-sm">
                  Alzheimer&apos;s &amp; Family Companion · EN &amp; हिन्दी
                </span>
              </div>

              <h1
                data-hero-stagger
                className="font-headline font-bold text-[clamp(2.25rem,4.6vw,3.6rem)] leading-[1.06] tracking-[-0.03em] text-on-surface text-balance"
              >
                A calm memory companion for{" "}
                <span className="text-primary">the people you love.</span>
              </h1>

              <p
                data-hero-stagger
                className="font-body text-body-lg text-on-surface-muted text-pretty max-w-xl"
              >
                Help a loved one recognize family faces, hear familiar voices, follow daily
                routines, and walk safely back home—on one serene, glare-free sanctuary screen.
              </p>

              <div
                data-hero-stagger
                className="lg:hidden bg-surface-elevated rounded-xl border border-outline-variant overflow-hidden glow-teal"
              >
                <Image
                  src="/welcome-hero.png"
                  alt="Warm family illustration showing calm recognition and support"
                  width={1024}
                  height={1024}
                  priority
                  className="w-full h-56 sm:h-64 object-cover"
                />
              </div>

              <div
                data-hero-stagger
                className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-gutter-sm pt-1"
              >
                <Link
                  href="/onboarding"
                  className="w-full sm:w-auto min-h-[54px] px-7 bg-primary text-on-primary rounded-full font-label text-label-lg flex items-center justify-center gap-2 hover:opacity-95 glow-teal transition-opacity"
                >
                  <span>Start Family Setup</span>
                  <AppIcon name="arrow_forward" className="text-[20px]" />
                </Link>

                <a
                  href="#features"
                  className="min-h-[54px] px-6 rounded-full bg-surface-elevated border border-outline text-on-surface font-label text-label-md flex items-center justify-center gap-2 hover:bg-surface-cream transition-colors"
                >
                  <span>See How It Works</span>
                  <AppIcon name="arrow_downward" className="text-[18px]" />
                </a>
              </div>

              <div
                data-hero-stagger
                className="grid grid-cols-3 gap-3 pt-2 border-t border-outline-variant/80"
              >
                <div className="flex flex-col">
                  <span className="font-headline text-headline-sm text-primary tabular-nums">
                    5-State
                  </span>
                  <span className="font-label text-label-sm text-on-surface-muted">
                    Never guesses faces
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-headline text-headline-sm text-primary tabular-nums">
                    0 Saved
                  </span>
                  <span className="font-label text-label-sm text-on-surface-muted">
                    Raw scans discarded
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-headline text-headline-sm text-primary">Auto GPS</span>
                  <span className="font-label text-label-sm text-on-surface-muted">
                    Hands-free walk home
                  </span>
                </div>
              </div>
            </div>

            <div data-hero-stagger data-hero-frame className="hidden lg:block relative">
              <div className="bg-surface-elevated rounded-2xl border border-outline-variant p-2.5 sanctuary-shadow glow-teal">
                <div className="rounded-xl overflow-hidden relative">
                  <Image
                    src="/welcome-hero.png"
                    alt="Warm family illustration showing calm recognition and support"
                    width={1024}
                    height={1024}
                    priority
                    className="w-full h-[420px] object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0E2B26]/45 via-transparent to-transparent"
                  />
                </div>
              </div>

              <div
                data-hero-float
                className="absolute -top-4 -left-5 bg-surface-elevated/95 backdrop-blur-md border border-outline-variant rounded-2xl px-4 py-3 shadow-xl flex items-center gap-3 max-w-[260px]"
              >
                <div className="w-10 h-10 rounded-xl bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                  <AppIcon name="face" className="text-[22px]" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-primary font-semibold">
                    Verified Match
                  </span>
                  <span className="font-headline text-label-md text-on-surface truncate">
                    This is Rahul, your son
                  </span>
                </div>
              </div>

              <div
                data-hero-float
                className="absolute -bottom-5 -right-4 bg-primary text-on-primary border border-white/15 rounded-2xl px-4 py-3 shadow-2xl flex items-center gap-3 glow-teal"
              >
                <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <AppIcon name="navigation" className="text-[22px] arrow-float" />
                </div>
                <div className="flex flex-col">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-on-primary/80">
                    Walk Home GPS
                  </span>
                  <span className="font-headline text-label-md text-on-primary">
                    Straight ahead · 120 m
                  </span>
                </div>
              </div>
            </div>
          </section>

          <section id="why-memocare" className="flex flex-col gap-gutter-md lg:gap-gutter-lg scroll-mt-24">
            <div data-scroll-heading className="flex flex-col gap-gutter-xs max-w-2xl">
              <span className="font-mono text-mono-sm uppercase tracking-wider text-primary">
                Sanctuary Philosophy
              </span>
              <h2 className="font-headline text-headline-md lg:text-editorial-lg text-on-surface text-balance">
                Designed for dignity, never clinical.
              </h2>
              <p className="font-body text-body-md text-on-surface-muted text-pretty">
                Every interaction eliminates stress, quizzing, and confusing menus.
              </p>
            </div>

            <div data-scroll-group className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md lg:gap-gutter-lg">
              <div data-scroll-item className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-lg flex flex-col gap-gutter-sm sanctuary-shadow card-interactive">
                <div className="w-11 h-11 rounded-full bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                  <AppIcon name="psychology_alt" className="text-[22px]" />
                </div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Gentle framing, zero quizzing
                </h3>
                <p className="font-body text-body-md text-on-surface-muted text-pretty">
                  Never tests memory with &ldquo;Do you remember Rahul?&rdquo; Instead it calmly
                  reassures: &ldquo;This is Rahul, your son.&rdquo;
                </p>
              </div>

              <div data-scroll-item className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-lg flex flex-col gap-gutter-sm sanctuary-shadow card-interactive">
                <div className="w-11 h-11 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
                  <AppIcon name="visibility" className="text-[22px]" />
                </div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Glare-free &amp; effortless to tap
                </h3>
                <p className="font-body text-body-md text-on-surface-muted text-pretty">
                  Warm ivory contrast, oversized touch buttons, and instant English or Hindi voice
                  readout built for aging eyes.
                </p>
              </div>

              <div data-scroll-item className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-lg flex flex-col gap-gutter-sm sanctuary-shadow card-interactive">
                <div className="w-11 h-11 rounded-full bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                  <AppIcon name="lock" className="text-[22px]" />
                </div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Hard safety isolation
                </h3>
                <p className="font-body text-body-md text-on-surface-muted text-pretty">
                  Paired patient devices cannot access caregiver controls or private notes, and stay
                  signed in safely offline.
                </p>
              </div>
            </div>
          </section>

          <section
            data-scroll-group
            className="bg-surface-elevated rounded-2xl border border-outline-variant p-gutter-lg lg:p-gutter-xl sanctuary-shadow flex flex-col gap-gutter-lg glow-amber"
          >
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div data-scroll-heading className="flex flex-col gap-gutter-xs max-w-xl">
                <span className="font-mono text-mono-sm uppercase tracking-wider text-secondary">
                  Live Sanctuary Preview
                </span>
                <h2 className="font-headline text-headline-md lg:text-editorial-md text-on-surface">
                  One family account. Two serene interfaces.
                </h2>
              </div>

              <div
                role="tablist"
                aria-label="Preview interface mode"
                className="inline-grid grid-cols-2 p-1 bg-surface border border-outline-variant rounded-full self-start"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={showcaseMode === "patient"}
                  onClick={() => setShowcaseMode("patient")}
                  className={`min-h-[40px] px-4 rounded-full font-label text-label-sm transition-colors ${
                    showcaseMode === "patient"
                      ? "bg-primary text-on-primary"
                      : "text-on-surface-muted hover:text-on-surface"
                  }`}
                >
                  Patient Screen
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={showcaseMode === "caregiver"}
                  onClick={() => setShowcaseMode("caregiver")}
                  className={`min-h-[40px] px-4 rounded-full font-label text-label-sm transition-colors ${
                    showcaseMode === "caregiver"
                      ? "bg-primary text-on-primary"
                      : "text-on-surface-muted hover:text-on-surface"
                  }`}
                >
                  Caregiver Portal
                </button>
              </div>
            </div>

            {showcaseMode === "patient" ? (
              <div
                data-scroll-item
                className="bg-surface rounded-xl border border-outline-variant p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
              >
                <div className="lg:col-span-7 flex flex-col gap-4">
                  <div className="bg-surface-elevated border border-outline-variant rounded-xl px-4 py-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-label text-label-sm text-on-surface">
                      <AppIcon name="today" className="text-[18px] text-primary" />
                      <span>Friday Evening · You are safe at home</span>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-tertiary-container text-primary font-label text-label-sm">
                      Synced
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-surface-elevated border border-outline rounded-xl p-4 flex flex-col gap-2">
                      <div className="w-10 h-10 rounded-lg bg-tertiary-container text-primary flex items-center justify-center">
                        <AppIcon name="photo_camera" className="text-[22px]" />
                      </div>
                      <span className="font-headline text-headline-sm text-on-surface">
                        Who is this?
                      </span>
                      <span className="font-body text-body-sm text-on-surface-muted">
                        Tap to check a face or browse family photos
                      </span>
                    </div>

                    <div className="bg-surface-elevated border border-outline rounded-xl p-4 flex flex-col gap-2">
                      <div className="w-10 h-10 rounded-lg bg-tertiary-container text-primary flex items-center justify-center">
                        <AppIcon name="headphones" className="text-[22px]" />
                      </div>
                      <span className="font-headline text-headline-sm text-on-surface">
                        Familiar Voices
                      </span>
                      <span className="font-body text-body-sm text-on-surface-muted">
                        &ldquo;Good morning Papa, coming at 5 PM&rdquo;
                      </span>
                    </div>
                  </div>

                  <div className="bg-tertiary-container border border-tertiary rounded-xl p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-surface-elevated text-primary flex items-center justify-center">
                        <AppIcon name="navigation" className="text-[22px]" />
                      </div>
                      <div className="flex flex-col">
                        <span className="font-headline text-headline-sm text-on-tertiary-container">
                          Take Me Home
                        </span>
                        <span className="font-body text-body-sm text-on-tertiary-container/80">
                          One-tap live arrow guidance back home
                        </span>
                      </div>
                    </div>
                    <AppIcon name="arrow_forward" className="text-[20px] text-primary" />
                  </div>
                </div>

                <div className="lg:col-span-5 bg-surface-elevated border border-outline-variant rounded-xl p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between border-b border-outline-variant pb-2.5">
                    <span className="font-headline text-headline-sm text-on-surface">
                      Today&apos;s Reminders
                    </span>
                    <span className="font-mono text-mono-sm text-on-surface-muted">3 routines</span>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    <div className="p-3 rounded-lg bg-urgent-container border border-urgent/40 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-[11px] text-urgent block">05:00 PM · Due</span>
                        <span className="font-label text-label-md text-on-surface">
                          Evening Tea &amp; Water
                        </span>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-primary text-on-primary font-label text-label-sm">
                        Got it
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-tertiary-container/70 border border-tertiary flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-[11px] text-primary block">09:00 AM · Seen</span>
                        <span className="font-label text-label-md text-on-tertiary-container">
                          Morning Walk
                        </span>
                      </div>
                      <AppIcon name="check_circle" className="text-[20px] text-primary" />
                    </div>
                  </div>
                  <p className="font-body text-[12px] text-on-surface-muted">
                    Confirming shows the prompt was seen—not that medicine was taken.
                  </p>
                </div>
              </div>
            ) : (
              <div
                data-scroll-item
                className="bg-surface rounded-xl border border-outline-variant p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
              >
                <div className="lg:col-span-4 bg-surface-elevated border border-outline-variant rounded-xl p-4 flex flex-col justify-between gap-4">
                  <div className="flex flex-col gap-2">
                    <span className="font-headline text-headline-sm text-primary">
                      Caregiver Sidebar
                    </span>
                    <div className="px-3 py-2 rounded-lg bg-primary text-on-primary font-label text-label-sm flex items-center gap-2">
                      <AppIcon name="group" className="text-[16px]" />
                      <span>Trusted People (4)</span>
                    </div>
                    <div className="px-3 py-2 rounded-lg text-on-surface-muted font-label text-label-sm flex items-center gap-2">
                      <AppIcon name="mic" className="text-[16px]" />
                      <span>Voices &amp; Drop-In</span>
                    </div>
                    <div className="px-3 py-2 rounded-lg text-on-surface-muted font-label text-label-sm flex items-center gap-2">
                      <AppIcon name="monitoring" className="text-[16px]" />
                      <span>Audit &amp; Walk Home GPS</span>
                    </div>
                  </div>
                  <div className="px-3 py-2 rounded-lg bg-tertiary-container text-primary font-label text-label-sm flex items-center gap-2">
                    <AppIcon name="passkey" className="text-[16px]" />
                    <span>Passkey &amp; PIN Lock Active</span>
                  </div>
                </div>

                <div className="lg:col-span-8 flex flex-col gap-3">
                  <div className="bg-primary text-on-primary rounded-xl p-4 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-label text-label-sm text-on-primary/80 block">
                        Recorded Voice Drop-In
                      </span>
                      <span className="font-headline text-headline-sm text-on-primary">
                        Send a calming greeting straight to Dadaji&apos;s tablet
                      </span>
                    </div>
                    <span className="px-3.5 py-2 rounded-full bg-surface text-primary font-label text-label-sm shrink-0">
                      Send Note
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-surface-elevated border border-outline-variant rounded-xl p-4 flex flex-col gap-1.5">
                      <span className="font-label text-label-sm text-on-surface-muted">
                        Home Safe Anchor
                      </span>
                      <span className="font-headline text-headline-sm text-primary">
                        Pin once, navigate anytime
                      </span>
                      <span className="font-body text-body-sm text-on-surface-muted">
                        Interactive map picker sets the Home destination.
                      </span>
                    </div>
                    <div className="bg-surface-elevated border border-outline-variant rounded-xl p-4 flex flex-col gap-1.5">
                      <span className="font-label text-label-sm text-on-surface-muted">
                        Privacy Telemetry
                      </span>
                      <span className="font-headline text-headline-sm text-on-surface">
                        100% Verified Match Log
                      </span>
                      <span className="font-body text-body-sm text-on-surface-muted">
                        Tracks recognition outcomes without storing images.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          <section id="features" className="flex flex-col gap-gutter-md lg:gap-gutter-lg scroll-mt-24">
            <div data-scroll-heading className="flex flex-col gap-gutter-xs max-w-2xl">
              <span className="font-mono text-mono-sm uppercase tracking-wider text-primary">
                Core Capabilities
              </span>
              <h2 className="font-headline text-headline-md lg:text-editorial-lg text-on-surface text-balance">
                Everything in one quiet companion
              </h2>
              <p className="font-body text-body-md text-on-surface-muted text-pretty">
                Purpose-built tools that support daily confidence without overwhelming menus.
              </p>
            </div>

            <div data-scroll-group className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md lg:gap-gutter-lg items-stretch">
              <div
                data-scroll-item
                className="md:col-span-2 bg-surface-elevated rounded-2xl border border-outline-variant p-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-md sanctuary-shadow card-interactive"
              >
                <div className="flex items-start gap-gutter-md">
                  <div className="w-12 h-12 rounded-xl bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                    <AppIcon name="photo_camera" className="text-[24px]" />
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <h3 className="font-headline text-headline-md text-on-surface">
                      Who is this? — Deterministic Face Verification
                    </h3>
                    <p className="font-body text-body-md text-on-surface-muted text-pretty">
                      Instant face check backed by offline family cards. Only strict verified
                      matches show a loved one&apos;s name—never guessed by AI.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {["MATCH", "UNKNOWN", "UNCERTAIN", "NO_FACE", "POOR_QUALITY"].map((st) => (
                    <span
                      key={st}
                      className={`px-3 py-1 rounded-full font-mono text-[12px] border ${
                        st === "MATCH"
                          ? "bg-tertiary-container border-tertiary text-primary font-semibold"
                          : "bg-surface border-outline-variant text-on-surface-muted"
                      }`}
                    >
                      {st}
                    </span>
                  ))}
                </div>
              </div>

              <div
                data-scroll-item
                className="bg-primary text-on-primary rounded-2xl p-gutter-lg lg:p-gutter-xl flex flex-col justify-between gap-gutter-md sanctuary-shadow card-interactive glow-teal"
              >
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-xl bg-surface-elevated/15 text-on-primary flex items-center justify-center shrink-0">
                    <AppIcon name="navigation" className="text-[24px] arrow-float" />
                  </div>
                  <span className="px-3 py-1 rounded-full bg-white/15 font-mono text-[11px] uppercase tracking-wider">
                    Live GPS
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-md text-on-primary">Walk Home GPS</h3>
                  <p className="font-body text-body-md text-on-primary/90 text-pretty">
                    Live turning compass arrows and an embedded route map auto-advance with every
                    step—zero extra buttons to tap.
                  </p>
                </div>
              </div>

              <div
                data-scroll-item
                className="bg-surface-elevated rounded-2xl border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md sanctuary-shadow card-interactive"
              >
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-xl bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                    <AppIcon name="graphic_eq" className="text-[24px]" />
                  </div>
                  <div className="h-6 flex items-center gap-1" aria-hidden="true">
                    <span className="wave-bar w-1 h-3 rounded-full bg-primary" style={{ animationDelay: "0s" }} />
                    <span className="wave-bar w-1 h-5 rounded-full bg-primary" style={{ animationDelay: "0.18s" }} />
                    <span className="wave-bar w-1 h-6 rounded-full bg-primary" style={{ animationDelay: "0.08s" }} />
                    <span className="wave-bar w-1 h-4 rounded-full bg-primary" style={{ animationDelay: "0.26s" }} />
                  </div>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Familiar Voices &amp; Drop-In
                  </h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Play saved family greetings anytime, or send soothing recorded voice drop-ins
                    straight to the tablet.
                  </p>
                </div>
              </div>

              <div
                data-scroll-item
                className="bg-surface-elevated rounded-2xl border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md sanctuary-shadow card-interactive"
              >
                <div className="w-12 h-12 rounded-xl bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
                  <AppIcon name="notifications_active" className="text-[24px]" />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Calm Daily Routines
                  </h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Gentle meal &amp; hydration prompts with a 2-step &ldquo;I need help&rdquo;
                    safety call button.
                  </p>
                </div>
              </div>

              <div
                data-scroll-item
                className="bg-surface-elevated rounded-2xl border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md sanctuary-shadow card-interactive"
              >
                <div className="w-12 h-12 rounded-xl bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                  <AppIcon name="mic" className="text-[24px]" />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Bilingual Voice Assistant
                  </h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Ask &ldquo;When is Rahul coming over?&rdquo; or &ldquo;Take me home&rdquo; in
                    English or Hindi.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section
            id="how-it-works"
            data-scroll-group
            data-steps-track
            className="relative bg-surface-elevated rounded-2xl border border-outline-variant p-gutter-lg lg:p-gutter-xl sanctuary-shadow flex flex-col gap-gutter-md lg:gap-gutter-lg scroll-mt-24"
          >
            <h2 data-scroll-heading className="font-headline text-headline-md lg:text-editorial-md text-on-surface">
              How MemoCare works
            </h2>

            <div className="relative grid grid-cols-1 md:grid-cols-3 gap-gutter-md lg:gap-gutter-lg">
              <div
                aria-hidden="true"
                className="hidden md:block absolute top-4 left-12 right-12 h-0.5 bg-outline-variant/60 overflow-hidden"
              >
                <div
                  data-steps-line
                  className="h-full w-full origin-left bg-gradient-to-r from-primary via-secondary to-primary scale-x-0"
                />
              </div>

              <div data-scroll-item className="relative z-10 flex items-start gap-gutter-md">
                <span
                  data-step-badge
                  className="w-8 h-8 rounded-full bg-primary text-on-primary font-label text-label-md flex items-center justify-center shrink-0 shadow-xs"
                >
                  1
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg text-on-surface">
                    Family sets up the circle
                  </span>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Add trusted people, record short voice notes, set daily routines, and pin the
                    home address.
                  </p>
                </div>
              </div>

              <div data-scroll-item className="relative z-10 flex items-start gap-gutter-md">
                <span
                  data-step-badge
                  className="w-8 h-8 rounded-full bg-primary text-on-primary font-label text-label-md flex items-center justify-center shrink-0 shadow-xs"
                >
                  2
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg text-on-surface">
                    Pair one calm screen
                  </span>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Patient Mode stays locked and uncluttered—no confusing settings, no accidental
                    sign-outs.
                  </p>
                </div>
              </div>

              <div data-scroll-item className="relative z-10 flex items-start gap-gutter-md">
                <span
                  data-step-badge
                  className="w-8 h-8 rounded-full bg-primary text-on-primary font-label text-label-md flex items-center justify-center shrink-0 shadow-xs"
                >
                  3
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-lg text-on-surface">
                    Stay reassured together
                  </span>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Caregivers see calm updates when reminders are seen or help is tapped, from
                    anywhere.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-gutter-md lg:gap-gutter-lg">
            <h2 data-scroll-heading className="font-headline text-headline-md lg:text-editorial-md text-on-surface">
              Built for two people
            </h2>

            <div data-scroll-split className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md lg:gap-gutter-lg items-stretch">
              <Link
                data-scroll-left
                href={hasPatientSession ? "/patient" : "/login?mode=patient"}
                className="bg-tertiary-container rounded-2xl p-gutter-lg lg:p-gutter-xl sanctuary-shadow flex flex-col justify-between gap-gutter-md card-interactive border border-tertiary/40"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-primary">For your loved one</span>
                  <h3 className="font-headline text-headline-sm lg:text-editorial-md text-on-tertiary-container">
                    Patient Mode
                  </h3>
                  <p className="font-body text-body-md text-on-tertiary-container text-pretty">
                    Large buttons, familiar faces, warm voices, and simple arrow guidance
                    home—available in English and Hindi.
                  </p>
                </div>
                <div className="pt-gutter-sm border-t border-primary/15 flex items-center justify-between gap-gutter-sm">
                  <span className="inline-flex items-center gap-gutter-xs font-label text-label-md text-primary">
                    <span>{hasPatientSession ? "Open Patient Mode" : "Pair Patient Device"}</span>
                    <AppIcon name="arrow_forward" className="text-[18px]" />
                  </span>
                  <AppIcon name="face" className="text-[22px] text-primary" />
                </div>
              </Link>

              <Link
                data-scroll-right
                href={hasCaregiverSession ? "/caregiver" : "/login?mode=caregiver"}
                className="bg-surface-elevated rounded-2xl border border-outline-variant p-gutter-lg lg:p-gutter-xl sanctuary-shadow flex flex-col justify-between gap-gutter-md card-interactive"
              >
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-on-surface-muted">
                    For family caregivers
                  </span>
                  <h3 className="font-headline text-headline-sm lg:text-editorial-md text-on-surface">
                    Caregiver Portal
                  </h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Manage trusted people, record voice greetings, schedule reminders, and review
                    gentle activity logs.
                  </p>
                </div>
                <div className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between gap-gutter-sm">
                  <span className="inline-flex items-center gap-gutter-xs font-label text-label-md text-primary">
                    <span>{hasCaregiverSession ? "Open Caregiver Portal" : "Caregiver Sign-In"}</span>
                    <AppIcon name="arrow_forward" className="text-[18px]" />
                  </span>
                  <AppIcon name="shield_lock" className="text-[22px] text-primary" />
                </div>
              </Link>
            </div>
          </section>

          <section
            data-scroll-group
            className="bg-surface-elevated rounded-2xl border border-outline-variant divide-y md:divide-y-0 md:divide-x divide-outline-variant overflow-hidden grid grid-cols-1 md:grid-cols-3 sanctuary-shadow"
          >
            <Link
              data-scroll-item
              href="/how-to-use"
              className="min-h-[56px] px-gutter-lg flex items-center justify-between gap-gutter-sm hover:bg-surface-cream transition-colors"
            >
              <span className="font-body text-body-md text-on-surface">
                Read the step-by-step guide
              </span>
              <AppIcon name="chevron_right" className="text-[20px] text-on-surface-muted shrink-0" />
            </Link>
            <Link
              data-scroll-item
              href="/patient"
              className="min-h-[56px] px-gutter-lg flex items-center justify-between gap-gutter-sm hover:bg-surface-cream transition-colors"
            >
              <span className="font-body text-body-md text-on-surface">Preview Patient Mode</span>
              <AppIcon name="chevron_right" className="text-[20px] text-on-surface-muted shrink-0" />
            </Link>
            <Link
              data-scroll-item
              href="/onboarding"
              className="min-h-[56px] px-gutter-lg flex items-center justify-between gap-gutter-sm hover:bg-surface-cream transition-colors"
            >
              <span className="font-body text-body-md text-primary font-medium">
                Set up your family circle
              </span>
              <AppIcon name="chevron_right" className="text-[20px] text-primary shrink-0" />
            </Link>
          </section>
        </main>
      </div>

      <SanctuaryFooter />

      <button
        data-back-to-top
        type="button"
        aria-label="Scroll back to top"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        className="fixed bottom-6 right-6 z-40 min-h-[44px] px-4 rounded-full bg-primary text-on-primary border border-white/15 shadow-lg inline-flex items-center gap-1.5 font-label text-label-sm opacity-0 invisible hover:opacity-95 transition-opacity"
      >
        <AppIcon name="arrow_upward" className="text-[18px]" />
        <span className="hidden sm:inline">Top</span>
      </button>
    </div>
  );
}
