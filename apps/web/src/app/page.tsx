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

type StageTab = "patient" | "voice" | "caregiver";

const HERO_WORD = ["M", "E", "M", "O", "C", "A", "R", "E"];
const HOVER_PALETTE = [
  "#174C45",
  "#247A6C",
  "#C58D50",
  "#4C9F38",
  "#B84A39",
  "#247A6C",
  "#C58D50",
  "#174C45",
];

export default function HomePage() {
  const router = useRouter();
  const hasPatientSession = useClientSnapshot(() => Boolean(getPatientToken()), false);
  const hasCaregiverSession = useClientSnapshot(() => Boolean(getCaregiverToken()), false);
  const [restoredMode, setRestoredMode] = useState<"patient" | "caregiver" | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [stageTab, setStageTab] = useState<StageTab>("patient");
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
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
        y: 130,
        x: 40,
        ease: "none",
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: "bottom bottom",
          scrub: 1,
        },
      });

      gsap.to("[data-ambient-orb-2]", {
        y: -100,
        x: -40,
        ease: "none",
        scrollTrigger: {
          trigger: root,
          start: "top top",
          end: "bottom bottom",
          scrub: 1,
        },
      });

      gsap.fromTo(
        "[data-hero-char]",
        { yPercent: 118, scaleY: 1.18, opacity: 0, transformOrigin: "bottom center" },
        {
          yPercent: 0,
          scaleY: 1,
          opacity: 1,
          duration: 0.8,
          stagger: 0.045,
          ease: "power4.out",
        }
      );

      gsap.to("[data-hero-wave]", {
        color: "#C58D50",
        textShadow: "0 0 26px rgba(197,141,80,0.4)",
        duration: 0.42,
        stagger: { each: 0.08, yoyo: true, repeat: 1 },
        repeat: -1,
        repeatDelay: 3.4,
        delay: 1.4,
        ease: "sine.inOut",
      });

      gsap.fromTo(
        "[data-hero-wordmark]",
        { letterSpacing: "-0.045em", scale: 1 },
        {
          letterSpacing: "0.075em",
          scale: 0.92,
          opacity: 0.55,
          ease: "none",
          scrollTrigger: {
            trigger: "[data-hero-wordmark]",
            start: "top 16%",
            end: "+=440",
            scrub: 0.35,
          },
        }
      );

      gsap.to("[data-hero-char]", {
        color: (index: number) => (index % 2 === 0 ? "#C58D50" : "#288072"),
        y: (index: number) => (index % 2 === 0 ? -8 : 6),
        ease: "none",
        stagger: 0.06,
        scrollTrigger: {
          trigger: "[data-hero-wordmark]",
          start: "top 16%",
          end: "+=440",
          scrub: 0.35,
        },
      });

      gsap.fromTo(
        "[data-hero-underline]",
        { scaleX: 0.16 },
        {
          scaleX: 1,
          ease: "none",
          scrollTrigger: {
            trigger: "[data-hero-wordmark]",
            start: "top 16%",
            end: "+=440",
            scrub: 0.35,
          },
        }
      );

      gsap.fromTo(
        "[data-hero-stagger]",
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7, delay: 0.15, stagger: 0.08, ease: "power3.out" }
      );

      gsap.fromTo(
        "[data-hero-center]",
        { y: 36, scale: 0.94, opacity: 0 },
        { y: 0, scale: 1, opacity: 1, duration: 0.85, delay: 0.28, ease: "power3.out" }
      );

      gsap.fromTo(
        "[data-hero-wing-left]",
        { x: -32, y: 24, opacity: 0 },
        { x: 0, y: 0, opacity: 1, duration: 0.8, delay: 0.45, ease: "back.out(1.3)" }
      );

      gsap.fromTo(
        "[data-hero-wing-right]",
        { x: 32, y: 24, opacity: 0 },
        { x: 0, y: 0, opacity: 1, duration: 0.8, delay: 0.55, ease: "back.out(1.3)" }
      );

      gsap.to("[data-hero-center]", {
        scale: 0.95,
        y: -26,
        ease: "none",
        scrollTrigger: {
          trigger: "[data-hero-stage]",
          start: "top 18%",
          end: "bottom top",
          scrub: 0.6,
        },
      });

      gsap.to("[data-hero-wing-left]", {
        x: -24,
        y: -48,
        ease: "none",
        scrollTrigger: {
          trigger: "[data-hero-stage]",
          start: "top 18%",
          end: "bottom top",
          scrub: 0.6,
        },
      });

      gsap.to("[data-hero-wing-right]", {
        x: 24,
        y: -60,
        ease: "none",
        scrollTrigger: {
          trigger: "[data-hero-stage]",
          start: "top 18%",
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
            start: "380 top",
            toggleActions: "play none none reverse",
          },
        }
      );

      gsap.utils.toArray<HTMLElement>("[data-scroll-heading]").forEach((el) => {
        gsap.fromTo(
          el,
          { y: 36, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.7,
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
          { y: 42, scale: 0.95, opacity: 0 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.65,
            stagger: 0.1,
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
        className="pointer-events-none absolute -top-12 left-[12%] w-[42rem] h-[42rem] rounded-full bg-primary/14 blur-[130px]"
      />
      <div
        data-ambient-orb-2
        aria-hidden="true"
        className="pointer-events-none absolute top-44 right-[8%] w-[34rem] h-[34rem] rounded-full bg-secondary/16 blur-[130px]"
      />

      <div className="relative z-10 w-full max-w-md md:max-w-3xl lg:max-w-6xl mx-auto px-gutter-lg lg:px-gutter-xl pt-4 pb-16 lg:pb-24 flex flex-col gap-16 lg:gap-28">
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
              Philosophy
            </a>
            <a
              href="#features"
              className="min-h-[40px] inline-flex items-center font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors whitespace-nowrap"
            >
              Experience
            </a>
            <a
              href="#how-it-works"
              className="min-h-[40px] inline-flex items-center font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors whitespace-nowrap"
            >
              Flow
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
              <span>Philosophy</span>
              <AppIcon name="chevron_right" className="text-[18px] text-on-surface-muted" />
            </a>
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[48px] px-gutter-md flex items-center justify-between font-body text-body-md text-on-surface hover:bg-surface-cream"
            >
              <span>Experience</span>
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

        <main className="flex flex-col gap-20 lg:gap-32">
          <section className="flex flex-col items-center text-center gap-7 lg:gap-9 pt-2 lg:pt-6">
            <div
              data-hero-stagger
              className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-surface-elevated border border-outline-variant shadow-xs"
            >
              <span className="w-2 h-2 rounded-full bg-[#4C9F38] animate-pulse" aria-hidden="true" />
              <span className="font-mono text-[12px] tracking-wide text-on-surface-muted">
                ALZHEIMER&apos;S MEMORY SANCTUARY · EN &amp; हिन्दी · SDG GOAL 3
              </span>
            </div>

            <div className="flex flex-col items-center gap-3 w-full">
              <h1
                aria-label="MEMOCARE"
                data-hero-wordmark
                onMouseLeave={() => setHoveredIdx(null)}
                className="font-hero-black font-black text-[clamp(3.2rem,13.2vw,10.25rem)] leading-[0.88] tracking-[-0.045em] text-primary select-none flex items-center justify-center overflow-visible py-2 cursor-default"
              >
                {HERO_WORD.map((ch, idx) => {
                  const dist = hoveredIdx === null ? 99 : Math.abs(idx - hoveredIdx);
                  const activeColor =
                    dist === 0
                      ? HOVER_PALETTE[idx]
                      : dist === 1
                      ? "#C58D50"
                      : dist === 2
                      ? "#2B7A6D"
                      : undefined;
                  const lift =
                    dist === 0
                      ? "translateY(-8px) scale(1.07)"
                      : dist === 1
                      ? "translateY(-4px) scale(1.03)"
                      : undefined;
                  return (
                    <span key={idx} data-hero-char className="inline-block overflow-hidden py-1">
                      <span
                        data-hero-wave
                        onMouseEnter={() => setHoveredIdx(idx)}
                        style={{
                          color: activeColor,
                          transform: lift,
                          textShadow:
                            dist === 0
                              ? `0 12px 32px ${HOVER_PALETTE[idx]}55`
                              : dist === 1
                              ? "0 6px 20px rgba(197,141,80,0.35)"
                              : undefined,
                        }}
                        className="inline-block transition-all duration-300 ease-out"
                      >
                        {ch}
                      </span>
                    </span>
                  );
                })}
              </h1>
              <div
                aria-hidden="true"
                className="w-52 sm:w-80 h-1.5 rounded-full bg-outline-variant/60 overflow-hidden"
              >
                <div
                  data-hero-underline
                  className="h-full w-full origin-center bg-gradient-to-r from-primary via-secondary to-primary"
                />
              </div>
            </div>

            <p
              data-hero-stagger
              className="font-body text-body-lg lg:text-headline-sm font-normal text-on-surface-muted max-w-2xl text-pretty"
            >
              Calm memory, familiar voices, and safe navigation for the people you love—on one
              glare-free screen.
            </p>

            <div
              data-hero-stagger
              className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto"
            >
              <Link
                href="/onboarding"
                className="min-h-[56px] px-8 bg-primary text-on-primary rounded-full font-label text-label-lg inline-flex items-center justify-center gap-2.5 hover:opacity-95 glow-teal transition-opacity shadow-lg"
              >
                <span>Create Family Sanctuary</span>
                <AppIcon name="arrow_forward" className="text-[20px]" />
              </Link>
              <Link
                href="/patient"
                className="min-h-[56px] px-7 bg-surface-elevated border border-outline text-on-surface rounded-full font-label text-label-md inline-flex items-center justify-center gap-2 hover:bg-surface-cream transition-colors"
              >
                <AppIcon name="visibility" className="text-[18px] text-primary" />
                <span>Preview Patient Mode</span>
              </Link>
            </div>

            <div data-hero-stage className="relative w-full max-w-5xl mx-auto mt-4 lg:mt-6">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-x-6 -top-8 -bottom-6 rounded-3xl bg-[radial-gradient(circle_at_50%_40%,rgba(23,76,69,0.22),transparent_68%)] blur-2xl"
              />

              <div
                data-hero-center
                className="relative z-10 rounded-3xl bg-[#0E2B26] text-[#FAF8F3] border border-white/15 p-3 sm:p-5 shadow-[0_32px_90px_rgba(14,43,38,0.28)]"
              >
                <div className="flex items-center justify-between gap-3 px-2 pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#4C9F38]" />
                    <span className="font-mono text-[11px] sm:text-[12px] text-[#EBF2EB]/85">
                      Friday · 05:15 PM · Safe at Home
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-white/10 font-mono text-[11px] text-[#D9C6A5]">
                      Patient Mode Locked
                    </span>
                  </div>
                </div>

                <div className="relative mt-3 rounded-2xl overflow-hidden">
                  <Image
                    src="/welcome-hero.png"
                    alt="Warm family sanctuary showing recognition and comfort"
                    width={1024}
                    height={1024}
                    priority
                    className="w-full h-64 sm:h-80 lg:h-[420px] object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0E2B26]/85 via-[#0E2B26]/15 to-transparent"
                  />

                  <div className="absolute bottom-4 left-4 right-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-left">
                    <div className="bg-[#0E2B26]/85 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-3 max-w-md">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[#C58D50] block">
                        Voice Reassurance · Recorded by Meera
                      </span>
                      <p className="font-headline text-label-lg sm:text-headline-sm text-[#FAF8F3]">
                        &ldquo;Good evening Papa, Rahul is coming over for tea at 5:30.&rdquo;
                      </p>
                    </div>
                    <div className="hidden sm:flex items-center gap-1.5 bg-[#FAF8F3] text-[#174C45] rounded-full px-4 py-2.5 shadow-lg shrink-0">
                      <div className="h-4 flex items-center gap-1" aria-hidden="true">
                        <span className="wave-bar w-1 h-2.5 rounded-full bg-primary" style={{ animationDelay: "0s" }} />
                        <span className="wave-bar w-1 h-4 rounded-full bg-primary" style={{ animationDelay: "0.15s" }} />
                        <span className="wave-bar w-1 h-3 rounded-full bg-primary" style={{ animationDelay: "0.3s" }} />
                      </div>
                      <span className="font-label text-label-sm">Playing calmly</span>
                    </div>
                  </div>
                </div>
              </div>

              <div
                data-hero-wing-left
                className="hidden md:flex absolute top-14 -left-6 z-20 bg-surface-elevated/95 backdrop-blur-md border border-outline-variant rounded-2xl p-4 shadow-2xl flex-col gap-2.5 w-64 text-left"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-tertiary-container text-primary font-mono text-[11px] font-semibold">
                    MATCH · 99.2%
                  </span>
                  <AppIcon name="face" className="text-[18px] text-primary" />
                </div>
                <div>
                  <span className="font-headline text-headline-sm text-on-surface block">
                    This is Rahul
                  </span>
                  <span className="font-body text-body-sm text-on-surface-muted">
                    Your son · Visits every evening
                  </span>
                </div>
                <span className="font-mono text-[11px] text-on-surface-muted pt-1.5 border-t border-outline-variant">
                  Camera probe discarded instantly
                </span>
              </div>

              <div
                data-hero-wing-right
                className="hidden md:flex absolute bottom-12 -right-6 z-20 bg-primary text-on-primary border border-white/15 rounded-2xl p-4 shadow-2xl flex-col gap-2 w-60 text-left glow-teal"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-on-primary/80">
                    Walk Home Compass
                  </span>
                  <span className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
                    <AppIcon name="arrow_upward" className="text-[18px] arrow-float" />
                  </span>
                </div>
                <span className="font-headline text-headline-sm text-on-primary">
                  Go Straight · 120 m
                </span>
                <span className="font-body text-body-sm text-on-primary/80">
                  Advances automatically as you walk
                </span>
              </div>
            </div>
          </section>

          <section
            id="why-memocare"
            className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start scroll-mt-24 pt-4"
          >
            <div data-scroll-heading className="lg:col-span-5 flex flex-col gap-4 lg:sticky lg:top-28">
              <h2 className="font-headline font-bold text-headline-lg lg:text-editorial-display text-on-surface leading-[1.08] text-balance">
                Never quiz someone you love. Just reassure them.
              </h2>
              <p className="font-body text-body-lg text-on-surface-muted text-pretty">
                Clinical apps fail older adults with tiny fonts, login walls, and stressful memory
                questions. MemoCare removes every point of friction.
              </p>
            </div>

            <div
              data-scroll-group
              className="lg:col-span-7 bg-surface-elevated border border-outline-variant rounded-2xl divide-y divide-outline-variant overflow-hidden sanctuary-shadow"
            >
              <article data-scroll-item className="p-6 sm:p-8 flex items-start gap-5">
                <span className="font-mono text-headline-sm text-secondary shrink-0">01</span>
                <div className="flex flex-col gap-1.5">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Deterministic identity — never guessed by an LLM
                  </h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Face checks return strictly MATCH, UNKNOWN, UNCERTAIN, NO_FACE, or POOR_QUALITY.
                    A name only ever appears on a verified match.
                  </p>
                </div>
              </article>

              <article data-scroll-item className="p-6 sm:p-8 flex items-start gap-5">
                <span className="font-mono text-headline-sm text-secondary shrink-0">02</span>
                <div className="flex flex-col gap-1.5">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Hard 403 boundary between Caregiver &amp; Patient Mode
                  </h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Switching to Patient Mode wipes caregiver JWTs cleanly, strips all caregiver
                    private notes server-side, and protects unlock behind a PIN or Passkey.
                  </p>
                </div>
              </article>

              <article data-scroll-item className="p-6 sm:p-8 flex items-start gap-5">
                <span className="font-mono text-headline-sm text-secondary shrink-0">03</span>
                <div className="flex flex-col gap-1.5">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Zero raw biometric retention &amp; offline resilience
                  </h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Camera frames and voice command audio vanish immediately after inference, while
                    sanitized family cards and greeting clips keep working offline.
                  </p>
                </div>
              </article>
            </div>
          </section>

          <section
            id="features"
            data-scroll-group
            className="rounded-3xl bg-[#0F2A26] text-[#FAF8F3] border border-white/10 p-6 sm:p-10 lg:p-12 shadow-2xl flex flex-col gap-8 scroll-mt-24 relative overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 right-0 w-[30rem] h-[30rem] rounded-full bg-[#C58D50]/18 blur-[120px]"
            />

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div data-scroll-heading className="flex flex-col gap-2 max-w-xl">
                <h2 className="font-headline font-bold text-headline-lg lg:text-editorial-lg text-[#FAF8F3] text-balance">
                  Explore every surface inside MemoCare
                </h2>
              </div>

              <div
                role="tablist"
                aria-label="Explore surfaces"
                className="inline-grid grid-cols-3 p-1 bg-white/8 border border-white/15 rounded-full self-start"
              >
                {(
                  [
                    { id: "patient", label: "Sanctuary" },
                    { id: "voice", label: "Voices & GPS" },
                    { id: "caregiver", label: "Caregiver" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={stageTab === tab.id}
                    onClick={() => setStageTab(tab.id)}
                    className={`min-h-[40px] px-4 rounded-full font-label text-label-sm transition-colors ${
                      stageTab === tab.id
                        ? "bg-[#FAF8F3] text-[#174C45]"
                        : "text-[#EBF2EB]/75 hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {stageTab === "patient" && (
              <div
                data-scroll-item
                className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch"
              >
                <div className="md:col-span-2 rounded-2xl bg-white/6 border border-white/12 p-6 flex flex-col justify-between gap-6">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex flex-col gap-1.5">
                      <span className="font-mono text-[12px] text-[#A9BDAA]">
                        Patient Home Sanctuary
                      </span>
                      <h3 className="font-headline text-headline-md text-white">
                        Big, calm cards designed for tremor-friendly tapping
                      </h3>
                      <p className="font-body text-body-md text-[#EBF2EB]/80 max-w-lg">
                        Oversized 48px+ targets for Who is this?, Familiar Voices, Memory Moments,
                        and Take Me Home—with instant bilingual readout.
                      </p>
                    </div>
                    <div className="w-12 h-12 rounded-xl bg-[#FAF8F3]/12 flex items-center justify-center shrink-0">
                      <AppIcon name="photo_camera" className="text-[24px] text-[#C58D50]" />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {["MATCH", "UNKNOWN", "UNCERTAIN", "NO_FACE", "POOR_QUALITY"].map((state) => (
                      <span
                        key={state}
                        className={`px-3 py-1 rounded-full font-mono text-[11px] border ${
                          state === "MATCH"
                            ? "bg-[#4C9F38]/25 border-[#4C9F38] text-white"
                            : "bg-white/6 border-white/15 text-[#EBF2EB]/75"
                        }`}
                      >
                        {state}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FAF8F3] text-[#292F2D] p-6 flex flex-col justify-between gap-4">
                  <div>
                    <span className="font-mono text-[11px] text-[#9A6830] uppercase tracking-wider block">
                      Routine Transparency
                    </span>
                    <h4 className="font-headline text-headline-sm text-[#174C45] mt-1">
                      Seen ≠ Medicine Taken
                    </h4>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#EBF2EB] border border-[#A9BDAA] flex items-center justify-between">
                    <span className="font-label text-label-md text-[#174C45]">Evening Water</span>
                    <span className="px-3 py-1 rounded-full bg-[#174C45] text-white font-label text-label-sm">
                      Got it
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-[#57605E]">
                    Logs exact timestamp without falsely asserting medication consumption.
                  </p>
                </div>
              </div>
            )}

            {stageTab === "voice" && (
              <div
                data-scroll-item
                className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch"
              >
                <div className="rounded-2xl bg-white/6 border border-white/12 p-6 flex flex-col justify-between gap-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[12px] text-[#C58D50]">
                      Live Voice Drop-In &amp; Assistant
                    </span>
                    <div className="h-5 flex items-center gap-1" aria-hidden="true">
                      <span className="wave-bar w-1 h-3 rounded-full bg-[#FAF8F3]" style={{ animationDelay: "0s" }} />
                      <span className="wave-bar w-1 h-5 rounded-full bg-[#C58D50]" style={{ animationDelay: "0.15s" }} />
                      <span className="wave-bar w-1 h-4 rounded-full bg-[#FAF8F3]" style={{ animationDelay: "0.28s" }} />
                      <span className="wave-bar w-1 h-5 rounded-full bg-[#C58D50]" style={{ animationDelay: "0.12s" }} />
                    </div>
                  </div>
                  <h3 className="font-headline text-headline-md text-white">
                    &ldquo;When is Rahul coming over today?&rdquo;
                  </h3>
                  <p className="font-body text-body-md text-[#EBF2EB]/80">
                    Speech queries route strictly through caregiver-approved context, alongside instant
                    SSE-delivered family voice drop-ins.
                  </p>
                </div>

                <div className="rounded-2xl bg-white/6 border border-white/12 p-6 flex flex-col justify-between gap-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[12px] text-[#A9BDAA]">
                      In-App Turn-by-Turn GPS
                    </span>
                    <AppIcon name="navigation" className="text-[22px] text-[#C58D50] arrow-float" />
                  </div>
                  <h3 className="font-headline text-headline-md text-white">
                    Revolving compass + embedded mini route map
                  </h3>
                  <p className="font-body text-body-md text-[#EBF2EB]/80">
                    Never redirects away to external apps. Directions speak aloud and advance
                    automatically every step toward Home.
                  </p>
                </div>
              </div>
            )}

            {stageTab === "caregiver" && (
              <div
                data-scroll-item
                className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch"
              >
                <div className="rounded-2xl bg-white/6 border border-white/12 p-6 flex flex-col gap-2">
                  <AppIcon name="group" className="text-[24px] text-[#C58D50]" />
                  <h3 className="font-headline text-headline-sm text-white">Family Circle</h3>
                  <p className="font-body text-body-sm text-[#EBF2EB]/80">
                    Live Patient Card preview as you add trusted people and enroll webcam faces.
                  </p>
                </div>
                <div className="rounded-2xl bg-white/6 border border-white/12 p-6 flex flex-col gap-2">
                  <AppIcon name="passkey" className="text-[24px] text-[#C58D50]" />
                  <h3 className="font-headline text-headline-sm text-white">PIN + Passkeys</h3>
                  <p className="font-body text-body-sm text-[#EBF2EB]/80">
                    One-tap biometric WebAuthn Passkey prompt right after saving your caregiver PIN.
                  </p>
                </div>
                <div className="rounded-2xl bg-white/6 border border-white/12 p-6 flex flex-col gap-2">
                  <AppIcon name="monitoring" className="text-[24px] text-[#C58D50]" />
                  <h3 className="font-headline text-headline-sm text-white">Calm Audit Log</h3>
                  <p className="font-body text-body-sm text-[#EBF2EB]/80">
                    Fixed full-height caregiver sidebar with real-time scan accuracy &amp; safe-place
                    status.
                  </p>
                </div>
              </div>
            )}
          </section>

          <section
            id="how-it-works"
            data-scroll-group
            data-steps-track
            className="relative bg-surface-elevated rounded-2xl border border-outline-variant p-gutter-lg lg:p-gutter-xl sanctuary-shadow flex flex-col gap-gutter-md lg:gap-gutter-lg scroll-mt-24"
          >
            <div data-scroll-heading className="flex flex-col gap-1">
              <h2 className="font-headline text-headline-md lg:text-editorial-md text-on-surface">
                Three calm steps to set up your sanctuary
              </h2>
            </div>

            <div className="relative grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
              <div
                aria-hidden="true"
                className="hidden md:block absolute top-[18px] left-5 right-[33%] h-0.5 bg-outline-variant/60 overflow-hidden"
              >
                <div
                  data-steps-line
                  className="h-full w-full origin-left bg-gradient-to-r from-primary via-secondary to-primary scale-x-0"
                />
              </div>

              <div data-scroll-item className="relative z-10 flex flex-col gap-3">
                <span
                  data-step-badge
                  className="w-9 h-9 rounded-full bg-primary text-on-primary font-label text-label-md flex items-center justify-center shrink-0 ring-4 ring-surface-elevated shadow-xs"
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

              <div data-scroll-item className="relative z-10 flex flex-col gap-3">
                <span
                  data-step-badge
                  className="w-9 h-9 rounded-full bg-primary text-on-primary font-label text-label-md flex items-center justify-center shrink-0 ring-4 ring-surface-elevated shadow-xs"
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

              <div data-scroll-item className="relative z-10 flex flex-col gap-3">
                <span
                  data-step-badge
                  className="w-9 h-9 rounded-full bg-primary text-on-primary font-label text-label-md flex items-center justify-center shrink-0 ring-4 ring-surface-elevated shadow-xs"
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
