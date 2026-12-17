"use client";

import { useEffect, useState } from "react";
import type { PatientReminderOccurrence } from "@/lib/types";

type Props = {
  reminders: PatientReminderOccurrence[];
  onAction: (rem: PatientReminderOccurrence, eventType: "acknowledged" | "dismissed") => void;
  onSpeak: (text: string) => void;
};

function isMedicineReminder(r: PatientReminderOccurrence): boolean {
  return /\b(med|meds|medicine|pill|pills|tablet|tablets|capsule|dawai|insulin|dose|vitamin)\b/i.test(
    `${r.title} ${r.instruction || ""}`
  );
}

export function RemindersSidebar({ reminders, onAction, onSpeak }: Props) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(id);
  }, []);

  const pendingUrgentCount = reminders.filter((r) => {
    if (r.status === "acknowledged" || r.status === "dismissed") return false;
    const minsUntil = (Date.parse(r.scheduled_for) - nowMs) / 60000;
    return r.is_due || minsUntil <= 0 || (isMedicineReminder(r) && minsUntil <= 15);
  }).length;

  return (
    <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 h-fit lg:sticky lg:top-6">
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Today&apos;s Reminders</h2>
          <p className="text-xs text-slate-500">Always visible • sorted by schedule</p>
        </div>
        {pendingUrgentCount > 0 ? (
          <span className="animate-pulse rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white">
            {pendingUrgentCount} URGENT
          </span>
        ) : (
          <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            {reminders.length} today
          </span>
        )}
      </div>

      {reminders.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
          No reminders scheduled for today.
        </p>
      ) : (
        <div className="space-y-3">
          {reminders.map((r) => {
            const isDone = r.status === "acknowledged" || r.status === "dismissed";
            const isMedicine = isMedicineReminder(r);
            const minsUntil = (Date.parse(r.scheduled_for) - nowMs) / 60000;
            const isFlashingRed =
              !isDone && (r.is_due || minsUntil <= 0 || (isMedicine && minsUntil <= 15));
            const isSoonAmber = !isDone && !isFlashingRed && (minsUntil <= 60 || isMedicine);

            const cardClass = isDone
              ? "border border-emerald-300 bg-emerald-50"
              : isFlashingRed
              ? "animate-pulse border-2 border-red-600 bg-red-50 shadow-md"
              : isSoonAmber
              ? "border-2 border-amber-400 bg-amber-50"
              : "border border-sky-200 bg-sky-50/70";

            const badgeClass = isDone
              ? "bg-emerald-600 text-white"
              : isFlashingRed
              ? "bg-red-600 text-white"
              : isSoonAmber
              ? "bg-amber-500 text-white"
              : "bg-sky-600 text-white";

            const badgeText = isDone
              ? r.status === "acknowledged"
                ? "ACKNOWLEDGED"
                : "DISMISSED"
              : isFlashingRed
              ? isMedicine
                ? "URGENT • MEDICINE"
                : "DUE NOW"
              : isSoonAmber
              ? isMedicine
                ? "MEDICINE SOON"
                : "COMING SOON"
              : "UPCOMING";

            return (
              <div
                key={`${r.reminder_id}-${r.scheduled_for}`}
                className={`rounded-xl p-4 space-y-2 transition ${cardClass}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}>
                    {badgeText}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onSpeak(`${r.title} at ${r.time_of_day}. ${r.instruction || ""}`)
                    }
                    className="text-xs font-semibold text-slate-700 underline hover:text-slate-900"
                  >
                    Read Aloud
                  </button>
                </div>

                <h3 className="text-lg font-bold text-slate-900">
                  {r.time_of_day} — {r.title}
                </h3>

                {r.instruction && <p className="text-sm text-slate-700">{r.instruction}</p>}

                {!isDone && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onAction(r, "acknowledged")}
                      className={`flex-1 rounded-lg px-3 py-2 text-sm font-bold text-white ${
                        isFlashingRed
                          ? "bg-red-600 hover:bg-red-700"
                          : "bg-teal-600 hover:bg-teal-700"
                      }`}
                    >
                      Got it
                    </button>
                    <button
                      type="button"
                      onClick={() => onAction(r, "dismissed")}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <p className="border-t border-slate-100 pt-2 text-[11px] text-slate-500">
        Tapping &ldquo;Got it&rdquo; confirms this reminder was seen (it does not medically verify
        medication intake).
      </p>
    </aside>
  );
}
