"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { AppIcon } from "@/components/AppIcon";

const LETTERS = ["M", "E", "M", "O", "C", "A", "R", "E"];

export function SanctuaryFooter() {
  const footerRef = useRef<HTMLElement | null>(null);
  const signRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = footerRef.current;
    if (!root) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-footer-meta]",
        { y: 22, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.65,
          stagger: 0.08,
          ease: "power2.out",
          scrollTrigger: {
            trigger: root,
            start: "top 86%",
            once: true,
          },
        }
      );

      gsap.fromTo(
        "[data-footer-letter]",
        { yPercent: 110, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.85,
          stagger: 0.045,
          ease: "power4.out",
          scrollTrigger: {
            trigger: "[data-footer-stage]",
            start: "top 90%",
            once: true,
          },
        }
      );

      if (signRef.current) {
        const swingTl = gsap.timeline({
          scrollTrigger: {
            trigger: "[data-footer-stage]",
            start: "top 86%",
            once: true,
          },
        });

        swingTl
          .fromTo(
            signRef.current,
            { y: -26, opacity: 0, rotation: -14 },
            { y: 0, opacity: 1, rotation: 6, duration: 0.75, ease: "power2.out" }
          )
          .to(signRef.current, { rotation: -4.5, duration: 0.55, ease: "sine.inOut" })
          .to(signRef.current, { rotation: 2.2, duration: 0.5, ease: "sine.inOut" })
          .to(signRef.current, {
            rotation: -2.5,
            duration: 0.45,
            ease: "sine.inOut",
            onComplete: () => {
              if (!signRef.current) return;
              gsap.to(signRef.current, {
                rotation: -1.1,
                duration: 2.8,
                ease: "sine.inOut",
                repeat: -1,
                yoyo: true,
              });
            },
          });
      }
    }, root);

    return () => ctx.revert();
  }, []);

  function nudgeSign() {
    if (!signRef.current) return;
    gsap.killTweensOf(signRef.current);
    const tl = gsap.timeline({
      onComplete: () => {
        if (!signRef.current) return;
        gsap.to(signRef.current, {
          rotation: -1.1,
          duration: 2.8,
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
        });
      },
    });
    tl.to(signRef.current, { rotation: 9, duration: 0.25, ease: "power2.out" })
      .to(signRef.current, { rotation: -7, duration: 0.35, ease: "sine.inOut" })
      .to(signRef.current, { rotation: 4, duration: 0.35, ease: "sine.inOut" })
      .to(signRef.current, { rotation: -2.5, duration: 0.35, ease: "sine.inOut" });
  }

  return (
    <footer
      ref={footerRef}
      className="relative mt-auto overflow-hidden bg-[#0E2B26] text-[#F7F5EF] border-t border-white/10"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/4 w-[38rem] h-[22rem] rounded-full bg-[#1F6A5E]/35 blur-[110px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-1/5 w-[34rem] h-[20rem] rounded-full bg-[#C58D50]/22 blur-[120px]"
      />

      <div className="relative z-10 max-w-6xl mx-auto px-6 lg:px-8 pt-14 pb-10 grid grid-cols-1 md:grid-cols-12 gap-10 border-b border-white/10">
        <div data-footer-meta className="md:col-span-5 flex flex-col gap-4">
          <Link href="/" className="inline-flex items-center gap-3 self-start">
            <Image
              src="/logo.png"
              alt="MemoCare logo"
              width={44}
              height={44}
              className="w-11 h-11 rounded-full object-cover border border-white/20 shrink-0"
            />
            <div className="flex flex-col">
              <span className="font-headline text-headline-md text-[#FAF8F3] tracking-tight">
                MemoCare
              </span>
              <span className="font-label text-label-sm text-[#A9BDAA]">
                Alzheimer&apos;s &amp; Family Companion
              </span>
            </div>
          </Link>
          <p className="font-body text-body-md text-[#EBF2EB]/80 max-w-md text-pretty">
            One calm, glare-free space for familiar faces, warm family voices, gentle daily
            routines, and live walk-home navigation.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/8 border border-white/15 font-label text-label-sm text-[#EBF2EB]">
              <AppIcon name="verified_user" className="text-[16px] text-[#C58D50]" />
              <span>Zero biometric image retention</span>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#4C9F38]/20 border border-[#4C9F38]/45 font-label text-label-sm text-[#EBF2EB]">
              <span className="w-5 h-5 rounded-sm bg-[#4C9F38] text-white font-headline font-bold text-[12px] inline-flex items-center justify-center shrink-0">
                3
              </span>
              <span>Inspired by UN SDG Goal 3 · Good Health &amp; Well-Being</span>
            </div>
          </div>
        </div>

        <div
          data-footer-meta
          className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-8 text-sm"
        >
          <div className="flex flex-col gap-3">
            <span className="font-label text-label-sm uppercase tracking-wider text-[#C58D50]">
              Product
            </span>
            <Link
              href="/#why-memocare"
              className="font-body text-body-md text-[#FAF8F3]/80 hover:text-white transition-colors"
            >
              Why MemoCare
            </Link>
            <Link
              href="/#features"
              className="font-body text-body-md text-[#FAF8F3]/80 hover:text-white transition-colors"
            >
              Features
            </Link>
            <Link
              href="/#how-it-works"
              className="font-body text-body-md text-[#FAF8F3]/80 hover:text-white transition-colors"
            >
              How It Works
            </Link>
          </div>

          <div className="flex flex-col gap-3">
            <span className="font-label text-label-sm uppercase tracking-wider text-[#C58D50]">
              Access
            </span>
            <Link
              href="/patient"
              className="font-body text-body-md text-[#FAF8F3]/80 hover:text-white transition-colors"
            >
              Patient Sanctuary
            </Link>
            <Link
              href="/login?mode=caregiver"
              className="font-body text-body-md text-[#FAF8F3]/80 hover:text-white transition-colors"
            >
              Caregiver Portal
            </Link>
            <Link
              href="/onboarding"
              className="font-body text-body-md text-[#FAF8F3]/80 hover:text-white transition-colors"
            >
              Family Onboarding
            </Link>
          </div>

          <div className="flex flex-col gap-3 col-span-2 sm:col-span-1">
            <span className="font-label text-label-sm uppercase tracking-wider text-[#C58D50]">
              Guidance &amp; Legal
            </span>
            <Link
              href="/how-to-use"
              className="font-body text-body-md text-[#FAF8F3]/80 hover:text-white transition-colors"
            >
              Step-by-Step Guide
            </Link>
            <Link
              href="/privacy"
              className="font-body text-body-md text-[#FAF8F3]/80 hover:text-white transition-colors"
            >
              Privacy Policy
            </Link>
            <Link
              href="/terms"
              className="font-body text-body-md text-[#FAF8F3]/80 hover:text-white transition-colors"
            >
              Terms of Use
            </Link>
          </div>
        </div>
      </div>

      <div
        data-footer-stage
        className="relative z-10 max-w-7xl mx-auto px-3 sm:px-6 pt-10 pb-8 md:pt-14 md:pb-12 flex flex-col items-center"
      >
        <div className="relative w-full flex flex-col items-center justify-center">
          <div
            aria-label="MemoCare"
            className="w-full flex items-baseline justify-center select-none overflow-hidden py-2"
          >
            {LETTERS.map((letter, idx) => (
              <span
                key={idx}
                data-footer-letter
                className="inline-block font-headline font-bold text-[clamp(3.3rem,14.6vw,13.25rem)] leading-[0.84] tracking-[-0.05em] bg-gradient-to-b from-[#FAF8F3] via-[#EBF2EB] to-[#A9BDAA]/35 bg-clip-text text-transparent drop-shadow-[0_12px_36px_rgba(0,0,0,0.35)]"
              >
                {letter}
              </span>
            ))}
          </div>

          <div className="relative -mt-4 sm:-mt-8 md:-mt-12 sm:self-end sm:mr-[7%] md:mr-[9%] z-20 flex flex-col items-center">
            <div className="flex items-center justify-between w-40 sm:w-48 px-3 relative z-10">
              <span className="w-3 h-3 rounded-full bg-[#C58D50] ring-2 ring-[#FAF8F3]/40 shadow-md" />
              <span className="w-3 h-3 rounded-full bg-[#C58D50] ring-2 ring-[#FAF8F3]/40 shadow-md" />
            </div>

            <div
              ref={signRef}
              style={{ transformOrigin: "50% 0px" }}
              className="flex flex-col items-center -mt-1.5"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 200 38"
                className="w-40 sm:w-48 h-8 overflow-visible pointer-events-none"
              >
                <line
                  x1="18"
                  y1="2"
                  x2="34"
                  y2="36"
                  stroke="#D9C6A5"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
                <line
                  x1="182"
                  y1="2"
                  x2="166"
                  y2="36"
                  stroke="#D9C6A5"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </svg>

              <button
                type="button"
                onClick={nudgeSign}
                title="Tap to swing sign"
                className="-mt-2 relative bg-[#FAF8F3] text-[#174C45] border-2 border-[#C58D50] rounded-xl px-5 py-3.5 sm:px-7 sm:py-4 shadow-[0_24px_48px_rgba(0,0,0,0.48)] cursor-pointer text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C58D50]"
              >
                <span className="absolute top-2 left-2.5 w-2 h-2 rounded-full bg-[#C58D50]" />
                <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-[#C58D50]" />
                <span className="block font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#9A6830] mb-1">
                  Crafted with care
                </span>
                <span className="block font-headline font-bold text-sm sm:text-base md:text-lg text-[#174C45] whitespace-nowrap">
                  made by Hemang Luthra and Atharv Garg
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-6 lg:px-8 py-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left">
        <p className="font-body text-body-sm text-[#EBF2EB]/65">
          Private to your family circle. Not a diagnostic or emergency service.
        </p>
        <p className="font-mono text-[12px] text-[#A9BDAA]/80">
          MemoCare · Inspired by SDG Goal 3 (Good Health &amp; Well-Being)
        </p>
      </div>
    </footer>
  );
}
