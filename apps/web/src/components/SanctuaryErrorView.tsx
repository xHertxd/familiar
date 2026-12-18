"use client";

import { AppIcon } from "@/components/AppIcon";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ERROR_CATALOG, formatFriendlyError } from "@/lib/errors";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  variant: "404" | "error";
  error?: unknown;
  onReset?: () => void;
};

export function SanctuaryErrorView({ variant, error, onReset }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const [showDetails, setShowDetails] = useState(false);
  const [copied, setCopied] = useState(false);

  const info =
    variant === "404"
      ? {
          status: 404,
          code: "ERR_ROUTE_NOT_FOUND_404",
          title: ERROR_CATALOG.ERR_ROUTE_NOT_FOUND_404.title,
          message: `The requested page "${pathname || "/"}" could not be found.`,
          patientMessage: ERROR_CATALOG.ERR_ROUTE_NOT_FOUND_404.patientMessage,
          caregiverHint: ERROR_CATALOG.ERR_ROUTE_NOT_FOUND_404.caregiverHint,
          requestId: undefined,
          path: pathname || "/",
          details: undefined,
        }
      : formatFriendlyError(error, "ERR_INTERNAL_500");

  const statusLabel = info.status > 0 ? String(info.status) : "OFFLINE";

  const copyDiagnostics = async () => {
    const report = JSON.stringify(
      {
        app: "MemoCare",
        status: info.status,
        code: info.code,
        path: info.path || pathname || "/",
        request_id: info.requestId || "client-local",
        message: info.message,
        timestamp: new Date().toISOString(),
      },
      null,
      2
    );
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <main className="relative flex-1 min-h-screen overflow-hidden bg-surface text-on-surface flex flex-col items-center justify-center px-4 py-10 sm:px-8">
      {/* Ambient Sanctuary Halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_22%_18%,rgba(169,189,170,0.34),transparent_44%),radial-gradient(circle_at_80%_78%,rgba(23,76,69,0.12),transparent_48%),radial-gradient(circle_at_50%_50%,rgba(217,198,165,0.22),transparent_65%)]"
      />

      {/* Editorial Status Watermark */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
      >
        <span className="font-headline text-[34vw] sm:text-[240px] leading-none font-bold tracking-tight text-primary/[0.045]">
          {statusLabel}
        </span>
      </div>

      <section className="relative z-10 max-w-xl w-full bg-surface-elevated/95 backdrop-blur-sm border border-outline rounded-2xl p-6 sm:p-10 sanctuary-shadow flex flex-col gap-6">
        {/* Brand Row & Live Status Pill */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/" className="inline-flex items-center gap-2.5 group">
            <Image
              src="/logo.png"
              alt="MemoCare"
              width={36}
              height={36}
              className="w-9 h-9 rounded-lg object-cover border border-outline-variant shadow-sm"
            />
            <span className="font-headline text-headline-sm text-primary group-hover:opacity-80 transition-opacity">
              MemoCare
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-tertiary-container text-on-tertiary-container border border-tertiary/40 font-mono text-mono-sm">
              <span
                className={`w-2 h-2 rounded-full ${
                  variant === "404" ? "bg-secondary" : "bg-urgent"
                }`}
              />
              <span>{info.code}</span>
            </span>
            <ThemeToggle compact />
          </div>
        </div>

        {/* Visual Emblem & Main Headline */}
        <div className="flex flex-col items-center text-center gap-4 pt-1">
          <div className="relative w-24 h-24 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-lg">
            <div className="absolute inset-1.5 rounded-full border-2 border-dashed border-on-primary/35 compass-revolve" />
            <AppIcon
              name={variant === "404" ? "navigation" : "shield_lock"}
              className="text-[40px] text-on-primary arrow-float"
            />
          </div>

          <div className="flex flex-col gap-2">
            <p className="font-mono text-mono-sm uppercase tracking-wider text-on-surface-muted">
              {variant === "404" ? "Error 404 · Page Outside Sanctuary" : `Exception ${statusLabel}`}
            </p>
            <h1 className="font-headline text-headline-lg text-on-surface">
              {info.title}
            </h1>
            <p className="font-body text-body-lg text-on-surface-muted max-w-md mx-auto">
              {info.patientMessage}
            </p>
          </div>
        </div>

        {/* Gentle Primary Escapes */}
        <div className="flex flex-col gap-3">
          {variant === "error" && onReset ? (
            <button
              type="button"
              onClick={onReset}
              className="w-full min-h-[56px] px-6 rounded-full bg-primary text-on-primary font-headline text-headline-sm flex items-center justify-center gap-2.5 shadow-md hover:opacity-95 transition-opacity"
            >
              <AppIcon name="navigation" className="text-[20px]" />
              <span>Try Again Safely</span>
            </button>
          ) : (
            <Link
              href="/patient"
              className="w-full min-h-[56px] px-6 rounded-full bg-primary text-on-primary font-headline text-headline-sm flex items-center justify-center gap-2.5 shadow-md hover:opacity-95 transition-opacity"
            >
              <AppIcon name="home" className="text-[22px]" />
              <span>Take Me Home (Patient Sanctuary)</span>
            </Link>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {variant === "error" && (
              <Link
                href="/patient"
                className="min-h-[46px] px-4 rounded-full bg-tertiary-container text-on-tertiary-container border border-tertiary/50 font-label text-label-md flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
              >
                <AppIcon name="home" className="text-[18px]" />
                <span>Patient Home</span>
              </Link>
            )}

            <Link
              href="/caregiver"
              className="min-h-[46px] px-4 rounded-full bg-surface border border-outline text-on-surface font-label text-label-md flex items-center justify-center gap-2 hover:border-primary transition-colors"
            >
              <AppIcon name="dashboard" className="text-[18px] text-primary" />
              <span>Caregiver Portal</span>
            </Link>

            <button
              type="button"
              onClick={() => router.back()}
              className="min-h-[46px] px-4 rounded-full bg-surface border border-outline text-on-surface font-label text-label-md flex items-center justify-center gap-2 hover:border-primary transition-colors"
            >
              <AppIcon name="arrow_back" className="text-[18px] text-primary" />
              <span>Go Back</span>
            </button>

            {variant === "404" && (
              <Link
                href="/login"
                className="min-h-[46px] px-4 rounded-full bg-surface border border-outline text-on-surface font-label text-label-md flex items-center justify-center gap-2 hover:border-primary transition-colors"
              >
                <AppIcon name="lock" className="text-[18px] text-primary" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>

        {/* Unobtrusive Caregiver / Developer Exception & Error Code Inspector */}
        <div className="border-t border-outline-variant pt-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowDetails((v) => !v)}
              aria-expanded={showDetails}
              className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface-muted hover:text-primary transition-colors"
            >
              <AppIcon name="tune" className="text-[16px]" />
              <span>{showDetails ? "Hide Error Code Details" : "View Error Code & Details"}</span>
            </button>

            <button
              type="button"
              onClick={() => void copyDiagnostics()}
              className="inline-flex items-center gap-1.5 font-mono text-mono-sm text-primary hover:underline"
            >
              <span>{copied ? "Copied report!" : "Copy diagnostic ID"}</span>
            </button>
          </div>

          {showDetails && (
            <div className="bg-surface rounded-xl border border-outline-variant p-4 flex flex-col gap-2 font-mono text-[12px] text-on-surface">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <span className="text-on-surface-muted">CODE: </span>
                  <span className="font-semibold text-primary">{info.code}</span>
                </div>
                <div>
                  <span className="text-on-surface-muted">STATUS: </span>
                  <span>{statusLabel}</span>
                </div>
                <div className="truncate">
                  <span className="text-on-surface-muted">PATH: </span>
                  <span>{info.path || pathname || "/"}</span>
                </div>
                {info.requestId && (
                  <div className="truncate">
                    <span className="text-on-surface-muted">REF ID: </span>
                    <span>{info.requestId}</span>
                  </div>
                )}
              </div>
              <p className="text-on-surface-muted break-words pt-1 border-t border-outline-variant/60">
                <strong className="text-on-surface">Message:</strong> {info.message}
              </p>
              <p className="font-body text-body-sm text-on-surface-muted">
                <strong className="text-on-surface">Caregiver Note:</strong> {info.caregiverHint}
              </p>
            </div>
          )}
        </div>
      </section>
    </main>
  );
}
