"use client";

import { AppIcon } from "@/components/AppIcon";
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
    () =>
      typeof window !== "undefined" && "Notification" in window
        ? Notification.permission
        : "unsupported",
    "unsupported"
  );
  const [notifPermOverride, setNotifPermOverride] = useState<
    NotificationPermission | "unsupported" | null
  >(null);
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
          new Notification(`MemoCare Reminder (${occ.time_of_day})`, {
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
    fontScale === "xlarge"
      ? "text-headline-md"
      : fontScale === "normal"
      ? "text-body-lg font-semibold"
      : "text-headline-sm";
  const bodySize =
    fontScale === "xlarge"
      ? "text-body-lg"
      : fontScale === "normal"
      ? "text-body-sm"
      : "text-body-md";

  return (
    <aside className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md sm:p-gutter-lg sanctuary-shadow flex flex-col gap-gutter-md">
      {/* Header matching Stitch Gentle Day Timeline */}
      <div className="flex flex-col gap-gutter-xs border-b border-outline-variant pb-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
          <h2 className="font-headline text-editorial-md text-on-surface">
            {copy.todayRemindersTitle}
          </h2>
          <div className="flex items-center gap-gutter-xs">
            {notifPermission === "default" && (
              <button
                type="button"
                onClick={() => void requestBrowserNotifications()}
                className="inline-flex items-center gap-gutter-xs min-h-[36px] px-gutter-sm bg-tertiary-container rounded-full font-label text-label-sm text-on-tertiary-container"
              >
                <AppIcon name="notifications_active" className="text-[16px]" />
                <span>{lang === "hi" ? "अलर्ट चालू करें" : "Enable Alerts"}</span>
              </button>
            )}
            {notifPermission === "granted" && (
              <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs bg-tertiary-container rounded-full font-label text-label-sm text-primary">
                <AppIcon name="notifications_active" className="text-[14px]" />
                <span>{lang === "hi" ? "अलर्ट चालू" : "Alerts On"}</span>
              </span>
            )}
            <span className="px-gutter-sm py-gutter-xs rounded-full bg-surface-cream border border-outline font-mono text-mono-sm text-on-surface-muted tabular-nums">
              {reminders.length}
            </span>
          </div>
        </div>
        <p className="font-body text-body-sm text-on-surface-muted">{copy.todayRemindersSub}</p>
      </div>

      {reminders.length === 0 ? (
        <p className="rounded-sm bg-surface p-gutter-md font-body text-body-md text-on-surface-muted">
          {copy.remindersEmpty}
        </p>
      ) : (
        <ul className="flex flex-col gap-gutter-md border-l-2 border-outline-variant pl-gutter-md ml-gutter-sm">
          {reminders.map((occ) => {
            const key = `${occ.reminder_id}:${occ.scheduled_for}`;
            const isDone =
              occ.status === "acknowledged" ||
              occ.status === "dismissed" ||
              occ.status === "cancelled";
            const snoozeExp = snoozedUntil[key] || 0;
            const isSnoozed = !isDone && snoozeExp > nowMs;
            const isUrgent = !isDone && !isSnoozed && occ.is_due;

            const cardCls = isUrgent
              ? "bg-urgent-container border-2 border-urgent due-pulse"
              : isSnoozed
              ? "bg-secondary-container border border-secondary/50"
              : isDone
              ? "bg-tertiary-container/60 border border-tertiary"
              : "bg-surface-cream border border-outline";

            const snoozeTimeStr = isSnoozed
              ? new Date(snoozeExp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : "";

            return (
              <li key={key} className="relative flex flex-col gap-gutter-xs">
                {/* Timeline Status Dot */}
                <span
                  aria-hidden="true"
                  className={`absolute -left-[27px] top-1.5 w-5 h-5 rounded-full flex items-center justify-center ${
                    isUrgent
                      ? "bg-urgent text-on-urgent"
                      : isSnoozed
                      ? "bg-secondary text-on-secondary"
                      : isDone
                      ? "bg-tertiary text-on-tertiary"
                      : "bg-outline border-2 border-surface-elevated"
                  }`}
                >
                  {isUrgent ? (
                    <AppIcon name="notifications_active" className="text-[12px]" />
                  ) : isDone ? (
                    <AppIcon name="check_circle" className="text-[12px]" />
                  ) : isSnoozed ? (
                    <AppIcon name="snooze" className="text-[12px]" />
                  ) : null}
                </span>

                <div className={`rounded-xl p-gutter-md flex flex-col gap-gutter-sm ${cardCls}`}>
                {/* Status + Monospace Time Row */}
                <div className="flex items-center justify-between gap-gutter-sm">
                  {isUrgent ? (
                    <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-on-urgent-container">
                      <span
                        className="w-2.5 h-2.5 rounded-full bg-urgent animate-pulse"
                        aria-hidden="true"
                      />
                      <span>{copy.urgentBadge}</span>
                    </span>
                  ) : isSnoozed ? (
                    <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-on-secondary-container">
                      <AppIcon name="snooze" className="text-[16px]" />
                      <span>{copy.snoozedBadge(snoozeTimeStr)}</span>
                    </span>
                  ) : isDone ? (
                    <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-on-tertiary-container">
                      <AppIcon name="check_circle" className="text-[18px] text-primary" />
                      <span>{copy.completedBadge}</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-on-surface-muted">
                      <AppIcon name="schedule" className="text-[16px]" />
                      <span>{copy.dueSoonBadge}</span>
                    </span>
                  )}

                  <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
                    {occ.time_of_day}
                  </span>
                </div>

                {/* Portrait + Reminder Content */}
                <div className="flex items-start gap-gutter-sm">
                  {occ.person_avatar_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={occ.person_avatar_url}
                      alt={occ.person_name || "Caregiver"}
                      className="w-11 h-11 rounded-full object-cover border border-outline shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    {occ.person_name && (
                      <p className="font-label text-label-sm text-primary">
                        {lang === "hi" ? `${occ.person_name} की तरफ़ से:` : `From ${occ.person_name}:`}
                      </p>
                    )}
                    <h3 className={`font-headline text-on-surface ${titleSize}`}>{occ.title}</h3>
                    {occ.instruction && (
                      <p className={`mt-1 font-body text-on-surface ${bodySize}`}>
                        {occ.instruction}
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                {!isDone ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs pt-gutter-xs">
                    <button
                      type="button"
                      onClick={() => onAction(occ, "acknowledged")}
                      className="min-h-[44px] px-3 bg-primary text-on-primary rounded-sm font-label text-label-md leading-snug"
                    >
                      {copy.gotItBtn}
                    </button>
                    {occ.is_due && !isSnoozed ? (
                      <button
                        type="button"
                        onClick={() => handleSnooze(occ)}
                        className="min-h-[44px] px-3 bg-surface-elevated rounded-sm font-label text-label-md text-on-surface border border-outline-variant leading-snug"
                      >
                        {copy.snoozeBtn}
                      </button>
                    ) : (
                      onSpeak && (
                        <button
                          type="button"
                          onClick={() =>
                            onSpeak(`${occ.time_of_day}. ${occ.title}. ${occ.instruction || ""}`)
                          }
                          className="min-h-[44px] px-3 bg-surface-elevated rounded-sm font-label text-label-sm text-on-surface border border-outline-variant inline-flex items-center justify-center gap-gutter-xs leading-snug"
                        >
                          <AppIcon name="volume_up" className="text-[16px]" />
                          <span>{copy.readAloudBtn}</span>
                        </button>
                      )
                    )}
                    {occ.is_due && !isSnoozed && onSpeak && (
                      <button
                        type="button"
                        onClick={() =>
                          onSpeak(`${occ.time_of_day}. ${occ.title}. ${occ.instruction || ""}`)
                        }
                        className="min-h-[40px] bg-surface-elevated rounded-sm font-label text-label-sm text-on-surface border border-outline-variant inline-flex items-center justify-center gap-gutter-xs"
                      >
                        <AppIcon name="volume_up" className="text-[16px]" />
                        <span>{copy.readAloudBtn}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onAction(occ, "dismissed")}
                      className="min-h-[40px] bg-surface-elevated rounded-sm font-label text-label-sm text-on-surface-muted border border-outline-variant"
                    >
                      {copy.dismissBtn}
                    </button>
                  </div>
                ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="font-body text-body-sm text-on-surface-muted bg-surface rounded-sm p-gutter-sm">
        {copy.medicationDisclaimer}
      </p>
    </aside>
  );
}
