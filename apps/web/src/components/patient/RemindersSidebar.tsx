"use client";

import { useEffect, useRef, useState } from "react";
import { useClientSnapshot } from "@/lib/clientHooks";
import { getPatientCopy } from "@/lib/i18n";
import type { PatientReminderOccurrence } from "@/lib/types";

type Props = {
  reminders: PatientReminderOccurrence[];
  onAction: (occ: PatientReminderOccurrence, eventType: "acknowledged" | "dismissed") => void;
  onSpeak?: (text: string) => void;
  lang?: "en" | "hi";
  fontScale?: "normal" | "large" | "xlarge";
};

function playGentleChime() {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.18);
      gain.gain.setValueAtTime(0.001, now + idx * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.18 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.18 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.18);
      osc.stop(now + idx * 0.18 + 0.48);
    });
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Ignore autoplay errors prior to user interaction
  }
}

export function RemindersSidebar({
  reminders,
  onAction,
  onSpeak,
  lang = "en",
  fontScale = "large",
}: Props) {
  const copy = getPatientCopy(lang);
  const [snoozedUntil, setSnoozedUntil] = useState<Record<string, number>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const chimePlayedRef = useRef<Set<string>>(new Set());
  const notifSentRef = useRef<Set<string>>(new Set());
  const initialNotifPerm = useClientSnapshot(
    () => (typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported"),
    "unsupported"
  );
  const [notifPermOverride, setNotifPermOverride] = useState<NotificationPermission | "unsupported" | null>(null);
  const notifPermission = notifPermOverride ?? initialNotifPerm;

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let shouldChime = false;
    const dueToNotify: PatientReminderOccurrence[] = [];
    for (const occ of reminders) {
      const key = `${occ.reminder_id}:${occ.scheduled_for}`;
      const done =
        occ.status === "acknowledged" ||
        occ.status === "dismissed" ||
        occ.status === "cancelled";
      const snoozeExp = snoozedUntil[key] || 0;
      if (!done && occ.is_due && snoozeExp <= nowMs && !chimePlayedRef.current.has(key)) {
        chimePlayedRef.current.add(key);
        shouldChime = true;
      }
      if (
        !done &&
        occ.is_due &&
        snoozeExp <= nowMs &&
        notifPermission === "granted" &&
        !notifSentRef.current.has(key)
      ) {
        notifSentRef.current.add(key);
        dueToNotify.push(occ);
      }
    }
    if (shouldChime) {
      playGentleChime();
    }
    if (dueToNotify.length > 0 && typeof window !== "undefined" && "Notification" in window) {
      for (const occ of dueToNotify) {
        try {
          new Notification(`FAMILIAR Reminder (${occ.time_of_day})`, {
            body: occ.instruction ? `${occ.title} — ${occ.instruction}` : occ.title,
            tag: `familiar-${occ.reminder_id}-${occ.scheduled_for}`,
          });
        } catch {
          // Ignore environments blocking Notification constructor
        }
      }
    }
  }, [reminders, snoozedUntil, nowMs, notifPermission]);

  async function requestBrowserNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    try {
      const res = await Notification.requestPermission();
      setNotifPermOverride(res);
    } catch {
      // ignore
    }
  }

  function handleSnooze(occ: PatientReminderOccurrence) {
    const key = `${occ.reminder_id}:${occ.scheduled_for}`;
    const until = Date.now() + 10 * 60 * 1000;
    setSnoozedUntil((prev) => ({ ...prev, [key]: until }));
    setNowMs(Date.now());
  }

  const titleSize =
    fontScale === "xlarge" ? "text-xl" : fontScale === "normal" ? "text-base" : "text-lg";
  const bodySize =
    fontScale === "xlarge" ? "text-base" : fontScale === "normal" ? "text-xs" : "text-sm";

  return (
    <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-6 space-y-4">
      <div className="border-b border-slate-100 pb-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">{copy.todayRemindersTitle}</h2>
          <div className="flex items-center gap-1.5">
            {notifPermission === "default" && (
              <button
                type="button"
                onClick={() => void requestBrowserNotifications()}
                className="rounded-full border border-teal-300 bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
              >
                {lang === "hi" ? "अलर्ट चालू करें" : "Enable Alerts"}
              </button>
            )}
            {notifPermission === "granted" && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                {lang === "hi" ? "अलर्ट चालू" : "Alerts On"}
              </span>
            )}
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
              {reminders.length}
            </span>
          </div>
        </div>
        <p className="text-xs text-slate-500">{copy.todayRemindersSub}</p>
      </div>

      {reminders.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">{copy.remindersEmpty}</p>
      ) : (
        <ul className="space-y-3">
          {reminders.map((occ) => {
            const key = `${occ.reminder_id}:${occ.scheduled_for}`;
            const isDone =
              occ.status === "acknowledged" ||
              occ.status === "dismissed" ||
              occ.status === "cancelled";
            const snoozeExp = snoozedUntil[key] || 0;
            const isSnoozed = !isDone && snoozeExp > nowMs;
            const isUrgent = !isDone && !isSnoozed && occ.is_due;

            const containerCls = isUrgent
              ? "animate-pulse border-2 border-red-500 bg-red-50 shadow-sm shadow-red-100"
              : isSnoozed
              ? "border-2 border-amber-300 bg-amber-50/70"
              : isDone
              ? "border border-emerald-200 bg-emerald-50/60 opacity-80"
              : "border border-amber-200 bg-amber-50/40";

            const snoozeTimeStr = isSnoozed
              ? new Date(snoozeExp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : "";

            return (
              <li key={key} className={`rounded-xl p-3.5 transition ${containerCls}`}>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                    {occ.time_of_day}
                  </span>
                  {isUrgent ? (
                    <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-bold text-white">
                      {copy.urgentBadge}
                    </span>
                  ) : isSnoozed ? (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-white">
                      {copy.snoozedBadge(snoozeTimeStr)}
                    </span>
                  ) : isDone ? (
                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-bold text-white">
                      {copy.completedBadge}
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                      {copy.dueSoonBadge}
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-start gap-2.5">
                  {occ.person_avatar_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={occ.person_avatar_url}
                      alt={occ.person_name || "Caregiver"}
                      className="h-10 w-10 rounded-full object-cover border border-slate-200 shrink-0"
                    />
                  )}
                  <div>
                    {occ.person_name && (
                      <p className="text-xs font-semibold text-teal-800">
                        {lang === "hi" ? `${occ.person_name} की तरफ़ से:` : `From ${occ.person_name}:`}
                      </p>
                    )}
                    <p className={`font-bold text-slate-900 ${titleSize}`}>{occ.title}</p>
                    {occ.instruction && (
                      <p className={`mt-1 text-slate-700 ${bodySize}`}>{occ.instruction}</p>
                    )}
                  </div>
                </div>

                {!isDone && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onAction(occ, "acknowledged")}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      {copy.gotItBtn}
                    </button>
                    {occ.is_due && !isSnoozed && (
                      <button
                        type="button"
                        onClick={() => handleSnooze(occ)}
                        className="rounded-lg border border-amber-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50"
                      >
                        {copy.snoozeBtn}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onAction(occ, "dismissed")}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {copy.dismissBtn}
                    </button>
                    {onSpeak && (
                      <button
                        type="button"
                        onClick={() =>
                          onSpeak(`${occ.time_of_day}. ${occ.title}. ${occ.instruction || ""}`)
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {copy.readAloudBtn}
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="rounded-lg bg-slate-50 p-2.5 text-[11px] leading-relaxed text-slate-500">
        {copy.medicationDisclaimer}
      </p>
    </aside>
  );
}
