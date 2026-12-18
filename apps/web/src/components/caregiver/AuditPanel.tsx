"use client";

import { AppIcon } from "@/components/AppIcon";
import type { AuditEventRow } from "@/lib/types";

type Props = {
  events: AuditEventRow[];
  telemetry: {
    total_attempts: number;
    by_state: Record<string, number>;
    avg_latency_ms: number;
  } | null;
  homePlaceLabel?: string | null;
  patientName?: string;
  onOpenSafePlaces?: () => void;
};

const IMPORTANT_ACTIONS = new Set([
  "webauthn_registered",
  "caregiver_invited",
  "caregiver_revoked",
  "patient_session_created",
  "patient_session_revoked",
  "face_enrolled",
  "face_enrolment_revoked",
  "deactivated",
  "dropin_sent",
  "reassurance_updated",
  "created",
]);

const STATE_META: Record<string, { label: string; cardCls: string; textCls: string }> = {
  MATCH: {
    label: "Verified Match",
    cardCls: "bg-tertiary-container border border-tertiary",
    textCls: "text-on-tertiary-container",
  },
  UNCERTAIN: {
    label: "Uncertain",
    cardCls: "bg-secondary-container border border-secondary/40",
    textCls: "text-on-secondary-container",
  },
  UNKNOWN: {
    label: "Unknown Face",
    cardCls: "bg-surface border border-outline-variant",
    textCls: "text-on-surface",
  },
  NO_FACE: {
    label: "No Face Seen",
    cardCls: "bg-surface border border-outline-variant",
    textCls: "text-on-surface-muted",
  },
  POOR_QUALITY: {
    label: "Poor Lighting",
    cardCls: "bg-urgent-container/70 border border-urgent/30",
    textCls: "text-on-urgent-container",
  },
};

function describeImportantEvent(ev: AuditEventRow): {
  title: string;
  category: string;
  badgeCls: string;
  detail: string;
} {
  const s = (ev.change_summary || {}) as Record<string, unknown>;
  const str = (key: string) => (typeof s[key] === "string" ? String(s[key]) : "");

  switch (ev.action) {
    case "webauthn_registered":
      return {
        title: "Passkey registered",
        category: "Security",
        badgeCls: "bg-tertiary-container text-on-tertiary-container",
        detail: str("device_name") ? `Device: ${str("device_name")}` : "Caregiver passkey enabled",
      };
    case "caregiver_invited":
      return {
        title: "Co-caregiver invited",
        category: "Access",
        badgeCls: "bg-tertiary-container text-on-tertiary-container",
        detail: str("email") || "Authorized new family caregiver",
      };
    case "caregiver_revoked":
      return {
        title: "Co-caregiver access revoked",
        category: "Security",
        badgeCls: "bg-urgent-container text-on-urgent-container",
        detail: "Caregiver membership removed",
      };
    case "patient_session_created":
      return {
        title: "Patient device paired",
        category: "Device",
        badgeCls: "bg-tertiary-container text-on-tertiary-container",
        detail: str("device_label") || "Locked Patient Mode active",
      };
    case "patient_session_revoked":
      return {
        title: "Patient device unpaired",
        category: "Security",
        badgeCls: "bg-urgent-container text-on-urgent-container",
        detail: "Session terminated remotely",
      };
    case "face_enrolled":
      return {
        title: "Face recognition photos enrolled",
        category: "Face AI",
        badgeCls: "bg-tertiary-container text-on-tertiary-container",
        detail:
          typeof s.enrolled_count === "number"
            ? `${s.enrolled_count} sample photo${s.enrolled_count === 1 ? "" : "s"} saved`
            : "Trusted person face model updated",
      };
    case "face_enrolment_revoked":
      return {
        title: "Face photo removed",
        category: "Face AI",
        badgeCls: "bg-secondary-container text-on-secondary-container",
        detail: "Removed enrolled face sample",
      };
    case "deactivated":
      return {
        title: "Person profile deactivated",
        category: "Face AI",
        badgeCls: "bg-secondary-container text-on-secondary-container",
        detail: str("display_name") || "Removed from live recognition",
      };
    case "dropin_sent":
      return {
        title: "Voice Drop-In broadcast",
        category: "Voice",
        badgeCls: "bg-primary/10 text-primary",
        detail: [str("title"), str("sender_name") ? `From ${str("sender_name")}` : ""]
          .filter(Boolean)
          .join(" · "),
      };
    case "reassurance_updated":
      return {
        title: "Calm reassurance note updated",
        category: "Voice",
        badgeCls: "bg-tertiary-container text-on-tertiary-container",
        detail: str("title") || "1-tap calming message pinned",
      };
    case "created": {
      if (ev.resource_type === "person_profile") {
        return {
          title: "Added trusted person",
          category: "Family",
          badgeCls: "bg-tertiary-container text-on-tertiary-container",
          detail: str("display_name") || "New family profile created",
        };
      }
      if (ev.resource_type === "reminder") {
        return {
          title: "Created routine reminder",
          category: "Routine",
          badgeCls: "bg-secondary-container text-on-secondary-container",
          detail: [str("title"), str("time_of_day")].filter(Boolean).join(" · "),
        };
      }
      if (ev.resource_type === "trusted_contact") {
        return {
          title: "Added help contact",
          category: "Safety",
          badgeCls: "bg-secondary-container text-on-secondary-container",
          detail: str("name") || "Emergency contact saved",
        };
      }
      if (ev.resource_type === "memory_moment") {
        return {
          title: "Saved Memory Moment",
          category: "Stories",
          badgeCls: "bg-tertiary-container text-on-tertiary-container",
          detail: str("title") || "New family life story",
        };
      }
      return {
        title: "Created patient profile",
        category: "Setup",
        badgeCls: "bg-tertiary-container text-on-tertiary-container",
        detail: str("display_name") || "Workspace initialized",
      };
    }
    default:
      return {
        title: ev.action.replace(/_/g, " "),
        category: ev.resource_type.replace(/_/g, " "),
        badgeCls: "bg-surface text-on-surface-muted",
        detail: "",
      };
  }
}

export function AuditPanel({
  events,
  telemetry,
  homePlaceLabel,
  patientName = "your loved one",
  onOpenSafePlaces,
}: Props) {
  const importantEvents = events.filter((ev) => IMPORTANT_ACTIONS.has(ev.action));
  const matchCount = telemetry?.by_state?.MATCH ?? 0;
  const totalScans = telemetry?.total_attempts ?? 0;
  const matchPct = totalScans > 0 ? Math.round((matchCount / totalScans) * 100) : 0;
  const orderedStates = ["MATCH", "UNCERTAIN", "UNKNOWN", "NO_FACE", "POOR_QUALITY"];

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* Desktop Audit & Walk Home GPS Banner (Stitch DesktopCaregiverAudit.html) */}
      <div className="hidden md:flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-on-surface">
              Activity Audit &amp; Walk Home GPS
            </h1>
            <p className="font-body text-body-md text-on-surface-muted">
              Calm telemetry log of face checks, voice plays, and home GPS guidance.
            </p>
          </div>
          {onOpenSafePlaces && (
            <button
              type="button"
              onClick={onOpenSafePlaces}
              className="min-h-[48px] px-gutter-lg rounded-full bg-primary text-on-primary inline-flex items-center gap-gutter-xs font-label text-label-md hover:opacity-95"
            >
              <AppIcon name="navigation" className="text-[20px]" />
              <span>Manage Safe Places</span>
            </button>
          )}
        </header>

        <section className="bg-tertiary-container rounded-xl p-gutter-xl flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-primary">
              Home GPS Anchor · {homePlaceLabel ? "Active" : "Not Set Yet"}
            </span>
            <h2 className="font-headline text-headline-md text-on-tertiary-container">
              {homePlaceLabel || "No Home Destination Saved"}
            </h2>
            <p className="font-body text-body-md text-on-tertiary-container">
              {homePlaceLabel
                ? `1-tap "Take Me Home" compass guidance is active for ${patientName}.`
                : `Add a Home or Safe Place coordinate so ${patientName} can walk back anytime.`}
            </p>
          </div>
          <span className="px-gutter-md py-gutter-xs rounded-full bg-surface-elevated font-mono text-mono-sm text-primary tabular-nums shrink-0">
            Privacy-Safe Log
          </span>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[0.9fr_1.1fr] gap-gutter-lg items-start">
      {/* Recognition Telemetry Summary */}
      <section className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md sm:p-gutter-lg sanctuary-shadow flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
          <div className="flex items-center gap-gutter-xs">
            <AppIcon name="monitoring" className="text-[20px] text-primary" />
            <h2 className="font-headline text-headline-sm text-on-surface">
              Recognition Telemetry
            </h2>
          </div>
          <span className="px-gutter-sm py-gutter-xs bg-tertiary-container rounded-full font-label text-label-sm text-on-tertiary-container">
            Privacy-Safe
          </span>
        </div>

        {telemetry && totalScans > 0 ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
              <div className="p-gutter-md bg-surface rounded-md border border-outline-variant">
                <div className="font-headline text-headline-md tabular-nums text-on-surface">
                  {totalScans}
                </div>
                <div className="font-body text-body-sm text-on-surface-muted">Total scans</div>
              </div>
              <div className="p-gutter-md bg-tertiary-container rounded-md border border-tertiary">
                <div className="font-headline text-headline-md tabular-nums text-on-tertiary-container">
                  {matchPct}%
                </div>
                <div className="font-body text-body-sm text-on-tertiary-container">Match rate</div>
              </div>
              <div className="p-gutter-md bg-surface rounded-md border border-outline-variant">
                <div className="font-headline text-headline-md tabular-nums text-on-surface">
                  {telemetry.avg_latency_ms} ms
                </div>
                <div className="font-body text-body-sm text-on-surface-muted">Avg speed</div>
              </div>
            </div>

            {/* Match Rate Bar */}
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between font-label text-label-sm text-on-surface-muted">
                <span>Face match accuracy</span>
                <span className="tabular-nums text-on-surface">
                  {matchCount} / {totalScans} verified
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-surface overflow-hidden border border-outline-variant">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${matchPct}%` }}
                />
              </div>
            </div>

            {/* Breakdown Pills */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-xs">
              {orderedStates
                .filter((st) => (telemetry.by_state[st] ?? 0) > 0 || st === "MATCH")
                .map((state) => {
                  const meta = STATE_META[state] ?? {
                    label: state,
                    cardCls: "bg-surface border border-outline-variant",
                    textCls: "text-on-surface",
                  };
                  const count = telemetry.by_state[state] ?? 0;
                  return (
                    <div key={state} className={`p-gutter-sm rounded-md ${meta.cardCls}`}>
                      <div className={`font-headline text-headline-sm tabular-nums ${meta.textCls}`}>
                        {count}
                      </div>
                      <div className={`font-label text-label-sm ${meta.textCls}`}>{meta.label}</div>
                    </div>
                  );
                })}
            </div>
          </>
        ) : (
          <div className="p-gutter-lg bg-surface rounded-md border border-dashed border-outline text-center flex flex-col gap-gutter-xs">
            <p className="font-headline text-headline-sm text-on-surface">No face scans yet</p>
            <p className="font-body text-body-sm text-on-surface-muted">
              Privacy-safe scan metrics appear here once &ldquo;Who is this?&rdquo; is used.
            </p>
          </div>
        )}
      </section>

      {/* Important Activity Logs Only */}
      <section className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md sm:p-gutter-lg sanctuary-shadow flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
          <div className="flex items-center gap-gutter-xs">
            <AppIcon name="verified_user" className="text-[20px] text-primary" />
            <h2 className="font-headline text-headline-sm text-on-surface">
              Important Activity Log
            </h2>
          </div>
          <span className="px-gutter-sm py-gutter-xs bg-surface border border-outline-variant rounded-full font-label text-label-sm text-on-surface-muted tabular-nums">
            {importantEvents.length} key event{importantEvents.length === 1 ? "" : "s"}
          </span>
        </div>

        {importantEvents.length === 0 ? (
          <div className="p-gutter-lg bg-surface rounded-md border border-dashed border-outline text-center flex flex-col gap-gutter-xs">
            <p className="font-headline text-headline-sm text-on-surface">No important events yet</p>
            <p className="font-body text-body-sm text-on-surface-muted">
              Key milestones like face enrolments, passkeys, device pairings, and drop-ins appear
              here.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-outline-variant">
            {importantEvents.map((ev) => {
              const info = describeImportantEvent(ev);
              return (
                <article
                  key={ev.id}
                  className="py-gutter-md first:pt-0 last:pb-0 flex items-start justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <span
                        className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${info.badgeCls}`}
                      >
                        {info.category}
                      </span>
                      <h3 className="font-headline text-label-md text-on-surface">{info.title}</h3>
                    </div>
                    {info.detail && (
                      <p className="font-body text-body-sm text-on-surface-muted break-words">
                        {info.detail}
                      </p>
                    )}
                  </div>
                  <time
                    dateTime={ev.created_at}
                    className="font-mono text-mono-sm text-on-surface-muted tabular-nums shrink-0"
                  >
                    {new Date(ev.created_at).toLocaleString([], {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </article>
              );
            })}
          </div>
        )}
      </section>
      </div>
    </div>
  );
}
