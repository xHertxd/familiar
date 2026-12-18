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
        x: 35,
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
        x: -35,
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
        opacity: 0.78,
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
        className="pointer-events-none absolute top-12 left-[10%] w-[32rem] h-[32rem] rounded-full bg-primary/10 blur-[100px]"
      />
      <div
        data-ambient-orb-2
        aria-hidden="true"
        className="pointer-events-none absolute top-40 right-[8%] w-[28rem] h-[28rem] rounded-full bg-secondary/12 blur-[100px]"
      />
      <div className="relative z-10 w-full max-w-md md:max-w-3xl lg:max-w-6xl mx-auto px-gutter-lg lg:px-gutter-xl py-gutter-lg lg:py-gutter-xl flex flex-col gap-gutter-xl lg:gap-section">
        <header className="flex items-center justify-between gap-gutter-sm">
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
              className="min-h-[44px] inline-flex items-center font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors whitespace-nowrap"
            >
              Why MemoCare
            </a>
            <a
              href="#features"
              className="min-h-[44px] inline-flex items-center font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors whitespace-nowrap"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="min-h-[44px] inline-flex items-center font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors whitespace-nowrap"
            >
              How It Works
            </a>
            <Link
              href="/how-to-use"
              className="min-h-[44px] inline-flex items-center font-label text-label-md text-on-surface-muted hover:text-on-surface transition-colors whitespace-nowrap"
            >
              Guide
            </Link>
            <Link
              href="/login"
              className="min-h-[44px] px-gutter-md rounded-full bg-surface-elevated border border-outline-variant inline-flex items-center font-label text-label-md text-on-surface hover:bg-surface-cream transition-colors whitespace-nowrap"
            >
              Sign In
            </Link>
            <Link
              href="/onboarding"
              className="min-h-[44px] px-gutter-lg rounded-full bg-primary text-on-primary inline-flex items-center font-label text-label-md hover:opacity-95 glow-teal transition-opacity whitespace-nowrap"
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
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="min-h-[48px] px-gutter-md flex items-center justify-between font-body text-body-md text-on-surface hover:bg-surface-cream"
            >
              <span>Sign In</span>
              <AppIcon name="lock" className="text-[18px] text-on-surface-muted" />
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
            className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-gutter-lg lg:gap-gutter-xl items-center"
          >
            <div className="flex flex-col gap-gutter-md lg:gap-gutter-lg">
              <div
                data-hero-stagger
                className="inline-flex items-center gap-gutter-xs self-start px-gutter-md py-gutter-xs rounded-full bg-tertiary-container text-primary glow-amber"
              >
                <AppIcon name="shield_with_heart" className="text-[16px]" />
                <span className="font-label text-label-sm">
                  Alzheimer&apos;s &amp; Family Companion
                </span>
              </div>

              <h1
                data-hero-stagger
                className="font-headline text-editorial-display lg:text-[44px] lg:leading-[1.15] text-on-surface text-balance"
              >
                A calm memory companion for the people you love.
              </h1>

              <p
                data-hero-stagger
                className="font-body text-body-lg text-on-surface-muted text-pretty max-w-xl"
              >
                Help a loved one recognize family faces, hear familiar voices, follow daily
                routines, and find their way home—on one quiet, glare-free screen.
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
                  className="w-full h-52 sm:h-64 object-cover"
                />
              </div>

              <div
                data-hero-stagger
                className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-gutter-sm lg:pt-gutter-xs"
              >
                <a
                  href="#features"
                  className="w-full sm:w-auto min-h-[52px] px-gutter-xl bg-primary text-on-primary rounded-full font-label text-label-lg flex items-center justify-center gap-gutter-xs hover:opacity-95 glow-teal transition-opacity"
                >
                  <span>Explore what MemoCare does</span>
                  <AppIcon name="arrow_downward" className="text-[20px]" />
                </a>

                <div className="grid grid-cols-2 sm:flex items-center gap-gutter-sm">
                  <Link
                    href="/onboarding"
                    className="min-h-[48px] px-gutter-lg rounded-full bg-surface-elevated border border-outline text-on-surface font-label text-label-md flex items-center justify-center gap-gutter-xs hover:bg-surface-cream transition-colors"
                  >
                    <span>Get Started</span>
                    <AppIcon name="arrow_forward" className="text-[18px]" />
                  </Link>
                  <Link
                    href="/login"
                    className="sm:hidden min-h-[48px] px-gutter-lg rounded-full bg-surface-elevated border border-outline-variant text-on-surface font-label text-label-md flex items-center justify-center hover:bg-surface-cream transition-colors"
                  >
                    Sign In
                  </Link>
                </div>
              </div>
            </div>

            <div
              data-hero-stagger
              data-hero-frame
              className="hidden lg:block bg-surface-elevated rounded-2xl border border-outline-variant overflow-hidden glow-teal"
            >
              <Image
                src="/welcome-hero.png"
                alt="Warm family illustration showing calm recognition and support"
                width={1024}
                height={1024}
                priority
                className="w-full h-[380px] object-cover"
              />
            </div>
          </section>

          <section id="why-memocare" className="flex flex-col gap-gutter-md lg:gap-gutter-lg scroll-mt-6">
            <div data-scroll-heading className="flex flex-col gap-gutter-xs max-w-2xl">
              <h2 className="font-headline text-headline-md lg:text-editorial-lg text-on-surface text-balance">
                Designed for dignity, never clinical.
              </h2>
              <p className="font-body text-body-md text-on-surface-muted text-pretty">
                Every detail is built to reduce anxiety and keep your loved one feeling safe and
                respected.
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
                  Never asks &ldquo;Do you remember Rahul?&rdquo; Instead, it calmly reassures:
                  &ldquo;This is Rahul, your son.&rdquo;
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
                  Warm ivory surfaces, large readable type, and generous 48px+ touch targets built
                  for aging eyes and hands.
                </p>
              </div>

              <div data-scroll-item className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-lg flex flex-col gap-gutter-sm sanctuary-shadow card-interactive">
                <div className="w-11 h-11 rounded-full bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                  <AppIcon name="lock" className="text-[22px]" />
                </div>
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Private to your family circle
                </h3>
                <p className="font-body text-body-md text-on-surface-muted text-pretty">
                  Photos, voice recordings, and home locations stay strictly within your invited
                  family—works offline too.
                </p>
              </div>
            </div>
          </section>

          <section id="features" className="flex flex-col gap-gutter-md lg:gap-gutter-lg scroll-mt-6">
            <div data-scroll-heading className="flex flex-col gap-gutter-xs max-w-2xl">
              <h2 className="font-headline text-headline-md lg:text-editorial-lg text-on-surface text-balance">
                Everything in one quiet companion
              </h2>
              <p className="font-body text-body-md text-on-surface-muted text-pretty">
                Five focused tools that support daily independence without overwhelming menus.
              </p>
            </div>

            <div data-scroll-group className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md lg:gap-gutter-lg items-stretch">
              <div data-scroll-item className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-lg flex items-start gap-gutter-md sanctuary-shadow card-interactive">
                <div className="w-12 h-12 rounded-md bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                  <AppIcon name="photo_camera" className="text-[24px]" />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-sm text-on-surface">Who is this?</h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Instant face check and offline family cards that show a person&apos;s name,
                    relationship, and a warm note.
                  </p>
                </div>
              </div>

              <div data-scroll-item className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-lg flex items-start gap-gutter-md sanctuary-shadow card-interactive">
                <div className="w-12 h-12 rounded-md bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                  <AppIcon name="graphic_eq" className="text-[24px]" />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Familiar Voices &amp; Drop-In
                  </h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Play saved greetings from children and grandchildren, or receive soothing
                    recorded voice drop-ins.
                  </p>
                </div>
              </div>

              <div data-scroll-item className="bg-primary text-on-primary rounded-xl p-gutter-lg flex items-start gap-gutter-md sanctuary-shadow card-interactive glow-teal">
                <div className="w-12 h-12 rounded-md bg-surface-elevated/15 text-on-primary flex items-center justify-center shrink-0">
                  <AppIcon name="navigation" className="text-[24px]" />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-sm text-on-primary">Walk Home GPS</h3>
                  <p className="font-body text-body-md text-on-primary/90 text-pretty">
                    If your loved one feels lost outdoors, a full-screen green compass shows bold
                    Left, Straight, and Right arrows back home.
                  </p>
                </div>
              </div>

              <div data-scroll-item className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-lg flex items-start gap-gutter-md sanctuary-shadow card-interactive">
                <div className="w-12 h-12 rounded-md bg-secondary-container text-on-secondary-container flex items-center justify-center shrink-0">
                  <AppIcon name="notifications_active" className="text-[24px]" />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Calm Daily Routines
                  </h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Gentle reminders for meals, water, and medicine—plus a 2-step &ldquo;I need
                    help&rdquo; button that alerts family.
                  </p>
                </div>
              </div>

              <div data-scroll-item className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-lg flex items-start gap-gutter-md sanctuary-shadow card-interactive">
                <div className="w-12 h-12 rounded-md bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                  <AppIcon name="mic" className="text-[24px]" />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Voice Assistant
                  </h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    One tap to ask &ldquo;When is Rahul coming over?&rdquo; or &ldquo;What day is
                    it?&rdquo; with calm spoken and written answers.
                  </p>
                </div>
              </div>

              <div data-scroll-item className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-lg flex items-start gap-gutter-md sanctuary-shadow card-interactive">
                <div className="w-12 h-12 rounded-md bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                  <AppIcon name="laptop_mac" className="text-[24px]" />
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-sm text-on-surface">
                    Desktop Caregiver Portal
                  </h3>
                  <p className="font-body text-body-md text-on-surface-muted text-pretty">
                    Manage trusted people, record voice notes, set home GPS coordinates, and
                    monitor calm activity from your laptop.
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section
            id="how-it-works"
            data-scroll-group
            data-steps-track
            className="relative bg-surface-elevated rounded-xl border border-outline-variant p-gutter-lg lg:p-gutter-xl sanctuary-shadow flex flex-col gap-gutter-md lg:gap-gutter-lg scroll-mt-6"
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
                    Add trusted people, record short voice notes, set daily routines, and save the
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
                    Patient Mode stays focused and uncluttered—no confusing settings, no accidental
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
                className="bg-tertiary-container rounded-xl p-gutter-lg lg:p-gutter-xl sanctuary-shadow flex flex-col justify-between gap-gutter-md card-interactive border border-tertiary/40"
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
                className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-lg lg:p-gutter-xl sanctuary-shadow flex flex-col justify-between gap-gutter-md card-interactive"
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
            className="bg-surface-elevated rounded-xl border border-outline-variant divide-y md:divide-y-0 md:divide-x divide-outline-variant overflow-hidden grid grid-cols-1 md:grid-cols-3 sanctuary-shadow"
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
