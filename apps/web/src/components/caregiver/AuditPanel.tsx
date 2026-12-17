"use client";

import type { AuditEventRow } from "@/lib/types";

type Props = {
  events: AuditEventRow[];
  telemetry: {
    total_attempts: number;
    by_state: Record<string, number>;
    avg_latency_ms: number;
  } | null;
};

export function AuditPanel({ events, telemetry }: Props) {
  const stateEntries = telemetry ? Object.entries(telemetry.by_state) : [];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[0.85fr_1.15fr] gap-gutter-lg items-start">
      {/* Recognition Telemetry Summary (Stitch mobile_basic_audit_telemetry) */}
      <section className="flex flex-col gap-gutter-xs">
        <span className="px-gutter-sm font-label text-label-sm text-on-surface-muted">
          Recognition Telemetry (Privacy-Safe)
        </span>
        {telemetry ? (
          <div className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md grid grid-cols-2 gap-gutter-sm">
            <div className="p-gutter-sm bg-surface rounded-sm">
              <div className="font-headline text-headline-sm tabular-nums text-on-surface">
                {telemetry.total_attempts}
              </div>
              <div className="font-body text-body-sm text-on-surface-muted">Total scans</div>
            </div>
            <div className="p-gutter-sm bg-surface rounded-sm">
              <div className="font-headline text-headline-sm tabular-nums text-on-surface">
                {telemetry.avg_latency_ms} ms
              </div>
              <div className="font-body text-body-sm text-on-surface-muted">Avg latency</div>
            </div>
            {stateEntries.map(([state, count]) => (
              <div
                key={state}
                className={`p-gutter-sm rounded-sm ${
                  state === "MATCH" ? "bg-tertiary-container" : "bg-secondary-container"
                }`}
              >
                <div
                  className={`font-headline text-headline-sm tabular-nums ${
                    state === "MATCH" ? "text-on-tertiary-container" : "text-on-secondary-container"
                  }`}
                >
                  {count}
                </div>
                <div
                  className={`font-label text-label-sm ${
                    state === "MATCH" ? "text-on-tertiary-container" : "text-on-secondary-container"
                  }`}
                >
                  {state}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md font-body text-body-sm text-on-surface-muted">
            No telemetry recorded yet.
          </p>
        )}
      </section>

      {/* Chronological Caregiver Audit Log */}
      <section className="flex flex-col gap-gutter-xs">
        <span className="px-gutter-sm font-label text-label-sm text-on-surface-muted">
          Caregiver Audit Log ({events.length})
        </span>
        {events.length === 0 ? (
          <p className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md font-body text-body-sm text-on-surface-muted">
            No audit events recorded yet.
          </p>
        ) : (
          <div className="bg-surface-elevated rounded-md border border-outline-variant divide-y divide-outline-variant overflow-hidden">
            {events.map((ev) => (
              <article key={ev.id} className="p-gutter-md flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-sm text-primary">{ev.action}</span>
                  <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                    {new Date(ev.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface">{ev.resource_type}</p>
                {Object.keys(ev.change_summary || {}).length > 0 && (
                  <p className="font-mono text-mono-sm text-on-surface-muted break-all">
                    {JSON.stringify(ev.change_summary)}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
