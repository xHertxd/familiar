"use client";

import gsap from "gsap";
import { useEffect, useRef } from "react";

type Props = {
  tagline?: string;
  statusText?: string;
};

const BRAND_LETTERS = ["M", "e", "m", "o", "C", "a", "r", "e"];

export function LoadingSplash({
  tagline = "Your warm family memory companion",
  statusText = "Preparing your family circle",
}: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      // Prepare stroke lengths cleanly for calibrated path drawing
      const mStroke = root.querySelector<SVGPathElement>(".mc-m-stroke");
      const arcOuter = root.querySelector<SVGCircleElement>(".mc-arc-outer");
      const arcInner = root.querySelector<SVGCircleElement>(".mc-arc-inner");

      if (mStroke) {
        const len = mStroke.getTotalLength();
        gsap.set(mStroke, { strokeDasharray: len, strokeDashoffset: len });
      }
      if (arcOuter) {
        const len = arcOuter.getTotalLength();
        gsap.set(arcOuter, { strokeDasharray: `${len * 0.28} ${len * 0.72}`, strokeDashoffset: len });
      }
      if (arcInner) {
        const len = arcInner.getTotalLength();
        gsap.set(arcInner, { strokeDasharray: `${len * 0.42} ${len * 0.58}`, strokeDashoffset: -len });
      }

      // Master tactile entrance & living loop
      const intro = gsap.timeline();

      intro
        .fromTo(
          ".mc-crest-shell",
          { scale: 0.88, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.6, ease: "power3.out" }
        )
        .to(
          ".mc-m-stroke",
          { strokeDashoffset: 0, duration: 1.05, ease: "power2.inOut" },
          "-=0.35"
        )
        .fromTo(
          ".mc-m-fill",
          { opacity: 0, scale: 0.96, transformOrigin: "center" },
          { opacity: 1, scale: 1, duration: 0.55, ease: "power2.out" },
          "-=0.35"
        )
        .fromTo(
          ".mc-sun",
          { y: -18, scale: 0.3, opacity: 0, transformOrigin: "center" },
          { y: 0, scale: 1, opacity: 1, duration: 0.65, ease: "back.out(2.1)" },
          "-=0.45"
        )
        .fromTo(
          ".mc-letter",
          { y: 20, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.55, stagger: 0.04, ease: "power3.out" },
          "-=0.5"
        )
        .fromTo(
          ".mc-sub",
          { y: 10, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.45, ease: "power2.out" },
          "-=0.25"
        );

      // Continuous astrolabe ring rotation (precision calibrated, non-generic)
      gsap.to(".mc-arc-outer", {
        rotation: 360,
        transformOrigin: "center",
        duration: 14,
        repeat: -1,
        ease: "none",
      });
      gsap.to(".mc-arc-inner", {
        rotation: -360,
        transformOrigin: "center",
        duration: 9.5,
        repeat: -1,
        ease: "none",
      });

      // Harmonic sonar memory pulses radiating outward cleanly
      gsap.fromTo(
        ".mc-ripple-1",
        { scale: 0.78, opacity: 0.55, transformOrigin: "center" },
        { scale: 1.48, opacity: 0, duration: 2.6, repeat: -1, ease: "power1.out" }
      );
      gsap.fromTo(
        ".mc-ripple-2",
        { scale: 0.78, opacity: 0.42, transformOrigin: "center" },
        { scale: 1.48, opacity: 0, duration: 2.6, delay: 1.3, repeat: -1, ease: "power1.out" }
      );

      // Soft warm hearth glow pulse under the amber sun & crest
      gsap.to(".mc-hearth-glow", {
        scale: 1.14,
        opacity: 0.9,
        duration: 2.1,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      // Minimal cadence meter pillars (architectural equalizer, NOT linear bar)
      gsap.fromTo(
        ".mc-cadence-bar",
        { scaleY: 0.35, opacity: 0.45, transformOrigin: "bottom center" },
        {
          scaleY: 1,
          opacity: 1,
          duration: 0.55,
          stagger: { each: 0.1, from: "center", repeat: -1, yoyo: true },
          ease: "sine.inOut",
        }
      );
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={rootRef}
      className="relative min-h-screen overflow-hidden bg-surface text-on-surface flex flex-col items-center justify-between px-6 py-8 sm:py-10 text-center"
    >
      {/* Subtle Architectural Sanctuary Ambient Glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(23,76,69,0.14),transparent_52%),radial-gradient(circle_at_50%_36%,rgba(197,141,80,0.16),transparent_36%)]"
      />

      <div className="h-6 sm:h-8 relative z-10" aria-hidden="true" />

      <main className="relative z-10 flex flex-col items-center gap-7 sm:gap-9 max-w-md w-full">
        {/* Bespoke Animated M-Heart Architectural Crest */}
        <div className="mc-crest-shell relative w-52 h-52 sm:w-64 sm:h-64 flex items-center justify-center">
          {/* Warm Hearth Glow Layer */}
          <div
            className="mc-hearth-glow absolute inset-6 rounded-full bg-[radial-gradient(circle,rgba(197,141,80,0.28)_0%,rgba(23,76,69,0.18)_48%,transparent_72%)] blur-xl"
            aria-hidden="true"
          />

          <svg
            viewBox="0 0 240 240"
            className="w-full h-full overflow-visible"
            role="img"
            aria-label="MemoCare crest animation"
          >
            <defs>
              <linearGradient id="mcTealGrad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--mc-primary)" />
                <stop offset="100%" stopColor="#267A6D" />
              </linearGradient>
              <radialGradient id="mcAmberGrad" cx="45%" cy="40%" r="60%">
                <stop offset="0%" stopColor="#E6B274" />
                <stop offset="100%" stopColor="var(--mc-secondary)" />
              </radialGradient>
            </defs>

            {/* Expanding Memory Ripples */}
            <circle
              cx="120"
              cy="120"
              r="82"
              fill="none"
              stroke="var(--mc-tertiary)"
              strokeWidth="1.25"
              className="mc-ripple-1"
            />
            <circle
              cx="120"
              cy="120"
              r="82"
              fill="none"
              stroke="var(--mc-secondary)"
              strokeWidth="1"
              className="mc-ripple-2"
            />

            {/* Precision Astrolabe Arcs */}
            <circle
              cx="120"
              cy="120"
              r="102"
              fill="none"
              stroke="var(--mc-outline)"
              strokeWidth="1.5"
              strokeLinecap="round"
              className="mc-arc-outer opacity-75"
            />
            <circle
              cx="120"
              cy="120"
              r="88"
              fill="none"
              stroke="var(--mc-secondary)"
              strokeWidth="1.75"
              strokeLinecap="round"
              className="mc-arc-inner opacity-80"
            />

            {/* Elevated Disc Container */}
            <circle
              cx="120"
              cy="120"
              r="72"
              fill="var(--mc-surface-elevated)"
              stroke="var(--mc-outline-variant)"
              strokeWidth="1.5"
            />

            {/* Amber Sun Sphere */}
            <circle cx="120" cy="79" r="10.5" fill="url(#mcAmberGrad)" className="mc-sun" />

            {/* MemoCare Iconic M + Heart Silhouette (Outline draw -> Smooth Fill) */}
            <path
              d="M 81 148 V 99 C 81 90 92 86 99 93 L 120 113 L 141 93 C 148 86 159 90 159 99 V 148 C 159 156 146 156 146 148 V 126 L 120 152 L 94 126 V 148 C 94 156 81 156 81 148 Z"
              fill="url(#mcTealGrad)"
              className="mc-m-fill"
            />
            <path
              d="M 81 148 V 99 C 81 90 92 86 99 93 L 120 113 L 141 93 C 148 86 159 90 159 99 V 148 C 159 156 146 156 146 148 V 126 L 120 152 L 94 126 V 148 C 94 156 81 156 81 148 Z"
              fill="none"
              stroke="var(--mc-primary)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="mc-m-stroke"
            />
          </svg>
        </div>

        {/* Staggered Wordmark Reveal */}
        <div className="flex flex-col items-center gap-2">
          <h1
            aria-label="MemoCare"
            className="font-headline text-editorial-display text-primary flex items-center justify-center tracking-tight"
          >
            {BRAND_LETTERS.map((ch, idx) => (
              <span key={idx} className="mc-letter inline-block">
                {ch}
              </span>
            ))}
          </h1>
          <p className="mc-sub font-body text-body-md sm:text-body-lg text-on-surface-muted text-pretty">
            {tagline}
          </p>
        </div>

        {/* Tactile Stepped Pillar Cadence + Status */}
        <div className="mc-sub flex flex-col items-center gap-3 pt-1">
          <div className="flex items-end justify-center gap-1.5 h-6" aria-hidden="true">
            <span className="mc-cadence-bar w-1.5 h-4 rounded-full bg-tertiary" />
            <span className="mc-cadence-bar w-1.5 h-6 rounded-full bg-primary" />
            <span className="mc-cadence-bar w-1.5 h-5 rounded-full bg-secondary" />
            <span className="mc-cadence-bar w-1.5 h-6 rounded-full bg-primary" />
            <span className="mc-cadence-bar w-1.5 h-4 rounded-full bg-tertiary" />
          </div>
          <span className="font-mono text-mono-sm text-on-surface-muted tracking-wide">
            {statusText}
          </span>
        </div>
      </main>

      <footer className="relative z-10 flex flex-col items-center gap-1">
        <p className="font-body text-body-sm text-on-surface-muted">
          Private to your family circle · Not a diagnostic or emergency service
        </p>
      </footer>
    </div>
  );
}
