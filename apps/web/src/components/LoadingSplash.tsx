"use client";

import gsap from "gsap";
import { useEffect, useRef } from "react";

type Props = {
  tagline?: string;
  statusText?: string;
};

const BRAND_LETTERS = ["M", "e", "m", "o", "C", "a", "r", "e"];
const DIAL_TICKS = Array.from({ length: 12 }, (_, idx) => idx * 30);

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
      const mStroke = root.querySelector<SVGPathElement>(".mc-m-stroke");
      const ecgTrace = root.querySelector<SVGPathElement>(".mc-ecg-trace");
      const arcOuter = root.querySelector<SVGCircleElement>(".mc-arc-outer");
      const arcMid = root.querySelector<SVGCircleElement>(".mc-arc-mid");
      const arcInner = root.querySelector<SVGCircleElement>(".mc-arc-inner");

      if (mStroke) {
        const len = mStroke.getTotalLength();
        gsap.set(mStroke, { strokeDasharray: len, strokeDashoffset: len });
      }
      if (ecgTrace) {
        const len = ecgTrace.getTotalLength();
        gsap.set(ecgTrace, { strokeDasharray: `${len * 0.45} ${len}`, strokeDashoffset: len });
      }
      if (arcOuter) {
        const len = arcOuter.getTotalLength();
        gsap.set(arcOuter, {
          strokeDasharray: `${len * 0.22} ${len * 0.28} ${len * 0.14} ${len * 0.36}`,
        });
      }
      if (arcMid) {
        const len = arcMid.getTotalLength();
        gsap.set(arcMid, {
          strokeDasharray: `${len * 0.36} ${len * 0.64}`,
        });
      }
      if (arcInner) {
        const len = arcInner.getTotalLength();
        gsap.set(arcInner, {
          strokeDasharray: `${len * 0.48} ${len * 0.52}`,
        });
      }

      const intro = gsap.timeline();

      intro
        .fromTo(
          ".mc-crest-shell",
          { scale: 0.84, opacity: 0 },
          { scale: 1, opacity: 1, duration: 0.65, ease: "power3.out" }
        )
        .fromTo(
          ".mc-dial-tick",
          { opacity: 0, scaleY: 0.2, transformOrigin: "center" },
          { opacity: 0.7, scaleY: 1, duration: 0.35, stagger: 0.025, ease: "power2.out" },
          "-=0.45"
        )
        .to(
          ".mc-m-stroke",
          { strokeDashoffset: 0, duration: 1.05, ease: "power2.inOut" },
          "-=0.35"
        )
        .fromTo(
          ".mc-m-fill",
          { opacity: 0, scale: 0.94, transformOrigin: "center" },
          { opacity: 1, scale: 1, duration: 0.55, ease: "power2.out" },
          "-=0.35"
        )
        .fromTo(
          ".mc-sun",
          { y: -20, scale: 0.2, opacity: 0, transformOrigin: "center" },
          { y: 0, scale: 1, opacity: 1, duration: 0.65, ease: "back.out(2.2)" },
          "-=0.45"
        )
        .fromTo(
          ".mc-letter",
          { yPercent: 115, opacity: 0 },
          { yPercent: 0, opacity: 1, duration: 0.6, stagger: 0.04, ease: "power4.out" },
          "-=0.5"
        )
        .fromTo(
          ".mc-sub",
          { y: 12, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.45, ease: "power2.out" },
          "-=0.25"
        );

      gsap.to(".mc-arc-outer", {
        rotation: 360,
        transformOrigin: "center",
        duration: 18,
        repeat: -1,
        ease: "none",
      });
      gsap.to(".mc-arc-mid", {
        rotation: -360,
        transformOrigin: "center",
        duration: 11,
        repeat: -1,
        ease: "none",
      });
      gsap.to(".mc-arc-inner", {
        rotation: 360,
        transformOrigin: "center",
        duration: 7.5,
        repeat: -1,
        ease: "none",
      });
      gsap.to(".mc-orbit-node", {
        rotation: 360,
        transformOrigin: "130px 130px",
        duration: 6,
        repeat: -1,
        ease: "none",
      });

      gsap.fromTo(
        ".mc-ripple-1",
        { scale: 0.72, opacity: 0.6, transformOrigin: "center" },
        { scale: 1.52, opacity: 0, duration: 2.8, repeat: -1, ease: "power1.out" }
      );
      gsap.fromTo(
        ".mc-ripple-2",
        { scale: 0.72, opacity: 0.45, transformOrigin: "center" },
        { scale: 1.52, opacity: 0, duration: 2.8, delay: 1.4, repeat: -1, ease: "power1.out" }
      );

      gsap.to(".mc-crest-heartbeat", {
        scale: 1.055,
        transformOrigin: "center",
        duration: 0.24,
        repeat: -1,
        repeatDelay: 1.35,
        yoyo: true,
        ease: "power2.out",
      });

      gsap.to(".mc-hearth-glow", {
        scale: 1.18,
        opacity: 0.95,
        duration: 2.2,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      if (ecgTrace) {
        const len = ecgTrace.getTotalLength();
        gsap.fromTo(
          ecgTrace,
          { strokeDashoffset: len },
          { strokeDashoffset: -len, duration: 2.4, repeat: -1, ease: "none" }
        );
      }

      gsap.fromTo(
        ".mc-cadence-bar",
        { scaleY: 0.3, opacity: 0.4, transformOrigin: "bottom center" },
        {
          scaleY: 1,
          opacity: 1,
          duration: 0.55,
          stagger: { each: 0.09, from: "center", repeat: -1, yoyo: true },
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
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(23,76,69,0.16),transparent_54%),radial-gradient(circle_at_50%_36%,rgba(197,141,80,0.18),transparent_36%)]"
      />

      <div className="h-6 sm:h-8 relative z-10" aria-hidden="true" />

      <main className="relative z-10 flex flex-col items-center gap-7 sm:gap-9 max-w-md w-full">
        <div className="mc-crest-shell relative w-56 h-56 sm:w-68 sm:h-68 flex items-center justify-center">
          <div
            className="mc-hearth-glow absolute inset-5 rounded-full bg-[radial-gradient(circle,rgba(197,141,80,0.34)_0%,rgba(23,76,69,0.22)_50%,transparent_74%)] blur-2xl"
            aria-hidden="true"
          />

          <svg
            viewBox="0 0 260 260"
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

            <circle
              cx="130"
              cy="130"
              r="86"
              fill="none"
              stroke="var(--mc-tertiary)"
              strokeWidth="1.25"
              className="mc-ripple-1"
            />
            <circle
              cx="130"
              cy="130"
              r="86"
              fill="none"
              stroke="var(--mc-secondary)"
              strokeWidth="1"
              className="mc-ripple-2"
            />

            {DIAL_TICKS.map((deg) => (
              <line
                key={deg}
                x1="130"
                y1="14"
                x2="130"
                y2="22"
                stroke="var(--mc-outline)"
                strokeWidth="2"
                strokeLinecap="round"
                transform={`rotate(${deg} 130 130)`}
                className="mc-dial-tick"
              />
            ))}

            <circle
              cx="130"
              cy="130"
              r="112"
              fill="none"
              stroke="var(--mc-outline)"
              strokeWidth="1.5"
              strokeLinecap="round"
              className="mc-arc-outer opacity-75"
            />
            <circle
              cx="130"
              cy="130"
              r="98"
              fill="none"
              stroke="var(--mc-secondary)"
              strokeWidth="1.75"
              strokeLinecap="round"
              className="mc-arc-mid opacity-85"
            />
            <circle
              cx="130"
              cy="130"
              r="85"
              fill="none"
              stroke="var(--mc-primary)"
              strokeWidth="1.25"
              strokeLinecap="round"
              className="mc-arc-inner opacity-55"
            />

            <g className="mc-orbit-node">
              <circle cx="130" cy="32" r="4.5" fill="url(#mcAmberGrad)" />
              <circle cx="130" cy="32" r="8" fill="var(--mc-secondary)" opacity="0.24" />
            </g>

            <circle
              cx="130"
              cy="130"
              r="76"
              fill="var(--mc-surface-elevated)"
              stroke="var(--mc-outline-variant)"
              strokeWidth="1.75"
            />

            <path
              d="M 68 134 H 96 L 105 118 L 116 146 L 128 112 L 139 140 L 147 134 H 192"
              fill="none"
              stroke="var(--mc-secondary)"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.45"
              className="mc-ecg-trace"
            />

            <g className="mc-crest-heartbeat">
              <circle cx="130" cy="87" r="10.5" fill="url(#mcAmberGrad)" className="mc-sun" />
              <path
                d="M 91 158 V 109 C 91 100 102 96 109 103 L 130 123 L 151 103 C 158 96 169 100 169 109 V 158 C 169 166 156 166 156 158 V 136 L 130 162 L 104 136 V 158 C 104 166 91 166 91 158 Z"
                fill="url(#mcTealGrad)"
                className="mc-m-fill"
              />
              <path
                d="M 91 158 V 109 C 91 100 102 96 109 103 L 130 123 L 151 103 C 158 96 169 100 169 109 V 158 C 169 166 156 166 156 158 V 136 L 130 162 L 104 136 V 158 C 104 166 91 166 91 158 Z"
                fill="none"
                stroke="var(--mc-primary)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="mc-m-stroke"
              />
            </g>
          </svg>
        </div>

        <div className="flex flex-col items-center gap-2">
          <h1
            aria-label="MemoCare"
            className="font-headline text-editorial-display text-primary flex items-center justify-center tracking-tight overflow-hidden"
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

        <div className="mc-sub flex items-center gap-3 px-4 py-2 rounded-full bg-surface-elevated/90 border border-outline-variant sanctuary-shadow">
          <div className="h-4 flex items-end gap-1" aria-hidden="true">
            <span className="mc-cadence-bar w-1 h-2.5 rounded-full bg-primary" />
            <span className="mc-cadence-bar w-1 h-4 rounded-full bg-secondary" />
            <span className="mc-cadence-bar w-1 h-3 rounded-full bg-primary" />
            <span className="mc-cadence-bar w-1 h-4 rounded-full bg-secondary" />
            <span className="mc-cadence-bar w-1 h-2.5 rounded-full bg-primary" />
          </div>
          <span className="font-label text-label-sm text-on-surface-muted">{statusText}</span>
        </div>
      </main>

      <footer className="relative z-10 flex items-center justify-center gap-2 font-body text-body-sm text-on-surface-muted">
        <span className="w-2 h-2 rounded-full bg-primary/70" aria-hidden="true" />
        <span>Caregiver Sanctuary · Built for calm recognition</span>
      </footer>
    </div>
  );
}
