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
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
        <h3 className="text-base font-semibold text-slate-900">Recognition Telemetry (Privacy-Safe)</h3>
        {telemetry ? (
          <div className="flex flex-wrap gap-3 text-xs">
            <span className="rounded-full bg-slate-100 px-3 py-1 font-medium">
              Total Scans: {telemetry.total_attempts}
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 font-medium">
              Avg Latency: {telemetry.avg_latency_ms} ms
            </span>
            {Object.entries(telemetry.by_state).map(([state, count]) => (
              <span key={state} className="rounded-full bg-teal-50 px-3 py-1 font-medium text-teal-800">
                {state}: {count}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500">No telemetry recorded yet.</p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h3 className="text-base font-semibold text-slate-900">
          Caregiver Audit Log ({events.length})
        </h3>
        {events.length === 0 ? (
          <p className="text-sm text-slate-500">No audit events recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {events.map((ev) => (
              <div key={ev.id} className="py-3 flex flex-wrap items-start justify-between gap-2 text-sm">
                <div>
                  <span className="font-semibold text-slate-900">
                    {ev.resource_type} • {ev.action}
                  </span>
                  {Object.keys(ev.change_summary || {}).length > 0 && (
                    <p className="mt-0.5 font-mono text-xs text-slate-500">
                      {JSON.stringify(ev.change_summary)}
                    </p>
                  )}
                </div>
                <span className="text-xs text-slate-500">
                  {new Date(ev.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
