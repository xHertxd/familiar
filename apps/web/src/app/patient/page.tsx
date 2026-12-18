"use client";

import { AppIcon } from "@/components/AppIcon";
import { LoadingSplash } from "@/components/LoadingSplash";
import { ThemeToggle } from "@/components/ThemeToggle";
import gsap from "gsap";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { PatientNavigationView } from "@/components/patient/PatientNavigationView";
import { RemindersSidebar } from "@/components/patient/RemindersSidebar";
import { WhoIsThisScanner } from "@/components/patient/WhoIsThisScanner";
import {
  API_BASE_URL,
  apiFetch,
  ensureCrossDomainSession,
  ensureFreshCaregiverToken,
  getCaregiverToken,
  getPairedPatientId,
  getPatientToken,
  setCaregiverSession,
  setPairedPatientId,
} from "@/lib/api";
import { useClientSnapshot, useIsOnline } from "@/lib/clientHooks";
import { getPatientCopy } from "@/lib/i18n";
import {
  getReminderOutbox,
  loadCachedAudioUrl,
  loadPatientSnapshot,
  precacheRecordingAudio,
  queueReminderOutbox,
  removeOutboxItem,
  savePatientSnapshot,
} from "@/lib/offline";
import type {
  CarePreferences,
  MemoryMoment,
  PatientPerson,
  PatientReminderOccurrence,
  RecordingItem,
  TrustedContact,
  VoiceCommandResponse,
  VoiceDropIn,
} from "@/lib/types";
import { getPasskeyAssertion, isWebAuthnSupported } from "@/lib/webauthn";

type PatientProfileResponse = {
  patient: {
    id: string;
    display_name: string;
    preferred_language: string;
    care_preferences?: CarePreferences;
  };
  primary_contact: TrustedContact | null;
  mode: string;
};

type PatientSection = "home" | "people" | "voices" | "moments" | "places";

function getDayClockBanner(lang: "en" | "hi", nowDate: Date): string {
  const hour = nowDate.getHours();
  if (lang === "hi") {
    const part =
      hour >= 5 && hour < 12
        ? "सुबह"
        : hour >= 12 && hour < 17
        ? "दोपहर"
        : hour >= 17 && hour < 21
        ? "शाम"
        : "रात";
    const dateStr = nowDate.toLocaleDateString("hi-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    return `${dateStr} · ${part}`;
  }
  const part =
    hour >= 5 && hour < 12
      ? "Morning"
      : hour >= 12 && hour < 17
      ? "Afternoon"
      : hour >= 17 && hour < 21
      ? "Evening"
      : "Night";
  const dateStr = nowDate.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  return `${dateStr} · ${part}`;
}

const DISMISSED_DROPIN_KEY = "familiar_dismissed_dropin_ids";

function makeUuid(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function isDropInDismissed(dropinId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(DISMISSED_DROPIN_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    return list.includes(dropinId);
  } catch {
    return false;
  }
}

function markDropInDismissed(dropinId: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(DISMISSED_DROPIN_KEY);
    const list = raw ? (JSON.parse(raw) as string[]) : [];
    if (!list.includes(dropinId)) {
      localStorage.setItem(DISMISSED_DROPIN_KEY, JSON.stringify([...list.slice(-30), dropinId]));
    }
  } catch {
    // ignore
  }
}

export default function PatientHomePage() {
  const router = useRouter();
  const [section, setSection] = useState<PatientSection>("home");
  const isOnline = useIsOnline();

  const [profile, setProfile] = useState<PatientProfileResponse | null>(null);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const sanctuaryRef = useRef<HTMLDivElement | null>(null);
  const [people, setPeople] = useState<PatientPerson[]>([]);
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [reassuranceRec, setReassuranceRec] = useState<RecordingItem | null>(null);
  const [moments, setMoments] = useState<MemoryMoment[]>([]);
  const [reminders, setReminders] = useState<PatientReminderOccurrence[]>([]);
  const [activeDropIn, setActiveDropIn] = useState<VoiceDropIn | null>(null);
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  const [dismissedNotifKeys, setDismissedNotifKeys] = useState<Record<string, boolean>>({});

  // Caregiver PIN + Passkey unlock modal
  const [showUnlock, setShowUnlock] = useState(false);
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const webauthnSupported = useClientSnapshot(() => isWebAuthnSupported(), false);

  // Audio playback
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playingTitle, setPlayingTitle] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [volume, setVolume] = useState(0.9);

  // Browser TTS
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingText, setSpeakingText] = useState("");

  // Voice assistant
  const [voiceInput, setVoiceInput] = useState("");
  const [voiceQuestion, setVoiceQuestion] = useState<string | null>(null);
  const [voiceReply, setVoiceReply] = useState<string | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);

  // Help confirmation 2-step modal
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpConfirmedContact, setHelpConfirmedContact] = useState<TrustedContact | null>(null);
  const [helpStatusMsg, setHelpStatusMsg] = useState<string | null>(null);

  const lang: "en" | "hi" = profile?.patient.preferred_language === "hi" ? "hi" : "en";
  const copy = getPatientCopy(lang);
  const prefs = profile?.patient.care_preferences || {};
  const fontScale: "normal" | "large" | "xlarge" =
    prefs.font_scale === "normal" || prefs.font_scale === "xlarge" ? prefs.font_scale : "large";
  const ttsRate = typeof prefs.tts_rate === "number" ? prefs.tts_rate : 0.92;
  const autoReadMatch = prefs.auto_read_match !== false;
  const headingScaleCls =
    fontScale === "xlarge"
      ? "text-display-lg"
      : fontScale === "normal"
      ? "text-headline-md"
      : "text-headline-lg";
  const bodyScaleCls =
    fontScale === "xlarge"
      ? "text-body-lg"
      : fontScale === "normal"
      ? "text-body-sm"
      : "text-body-md";

  const speakText = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = ttsRate;
      utter.lang = lang === "hi" ? "hi-IN" : "en-US";
      setSpeakingText(text);
      setIsSpeaking(true);
      utter.onstart = () => setIsSpeaking(true);
      utter.onend = () => {
        setIsSpeaking(false);
        setSpeakingText("");
      };
      utter.onerror = () => {
        setIsSpeaking(false);
        setSpeakingText("");
      };
      window.speechSynthesis.speak(utter);
    },
    [lang, ttsRate]
  );

  function stopSpeaking() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setSpeakingText("");
  }

  async function playRecording(recId: string, title: string, url: string | null) {
    stopSpeaking();
    const cachedUrl = await loadCachedAudioUrl(recId);
    const srcUrl =
      typeof navigator !== "undefined" && navigator.onLine && url ? url : cachedUrl || url;
    if (!srcUrl) return;

    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => {
        setPlayingId(null);
        setPlayingTitle(null);
        setIsPaused(false);
      };
    }
    audioRef.current.pause();
    audioRef.current.src = srcUrl;
    audioRef.current.volume = volume;
    try {
      await audioRef.current.play();
    } catch {
      if (cachedUrl && srcUrl !== cachedUrl) {
        audioRef.current.src = cachedUrl;
        await audioRef.current.play().catch(() => undefined);
      }
    }
    setPlayingId(recId);
    setPlayingTitle(title);
    setIsPaused(false);
  }

  function pauseRecordingAudio() {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPaused(true);
    }
  }

  function resumeRecordingAudio() {
    if (audioRef.current && audioRef.current.paused) {
      void audioRef.current.play();
      setIsPaused(false);
    }
  }

  function stopRecordingAudio() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlayingId(null);
    setPlayingTitle(null);
    setIsPaused(false);
  }

  const flushOfflineOutbox = useCallback(async () => {
    const outbox = await getReminderOutbox();
    for (const item of outbox) {
      try {
        await apiFetch(`/patient/reminders/${item.reminderId}/events`, {
          method: "POST",
          authMode: "patient",
          body: JSON.stringify({
            scheduled_for: item.scheduledFor,
            event_type: item.eventType,
            client_event_id: item.clientEventId,
          }),
        });
        await removeOutboxItem(item.clientEventId);
      } catch {
        break;
      }
    }
  }, []);

  const refreshPatientData = useCallback(async () => {
    const pairedId = getPairedPatientId();
    try {
      await flushOfflineOutbox();
      const [profRes, pplRes, recRes, remRes, momRes] = await Promise.all([
        apiFetch<PatientProfileResponse>("/patient/profile", { authMode: "patient" }),
        apiFetch<{ people: PatientPerson[] }>("/patient/people", { authMode: "patient" }),
        apiFetch<{
          recordings: RecordingItem[];
          reassurance_recording?: RecordingItem | null;
          latest_dropin?: VoiceDropIn | null;
        }>("/patient/recordings", { authMode: "patient" }),
        apiFetch<{ today: PatientReminderOccurrence[]; next_due: PatientReminderOccurrence | null }>(
          "/patient/reminders",
          { authMode: "patient" }
        ),
        apiFetch<{ moments: MemoryMoment[] }>("/patient/moments", { authMode: "patient" }).catch(
          () => ({ moments: [] })
        ),
      ]);
      setProfile(profRes);
      setPeople(pplRes.people);
      setRecordings(recRes.recordings);
      setReassuranceRec(recRes.reassurance_recording ?? null);
      setMoments(momRes.moments);
      setReminders(remRes.today);

      if (recRes.latest_dropin && !isDropInDismissed(recRes.latest_dropin.id)) {
        setActiveDropIn(recRes.latest_dropin);
      }

      await savePatientSnapshot({
        patientId: profRes.patient.id,
        patientName: profRes.patient.display_name,
        preferredLanguage: profRes.patient.preferred_language,
        primaryContact: profRes.primary_contact,
        people: pplRes.people,
        recordings: recRes.recordings,
        reassuranceRecording: recRes.reassurance_recording ?? null,
        moments: momRes.moments,
        reminders: remRes.today,
        nextDue: remRes.next_due,
        updatedAt: new Date().toISOString(),
      });
      void precacheRecordingAudio(recRes.recordings);
    } catch {
      if (pairedId) {
        const cached = await loadPatientSnapshot(pairedId);
        if (cached) {
          setProfile({
            patient: {
              id: cached.patientId,
              display_name: cached.patientName,
              preferred_language: cached.preferredLanguage,
            },
            primary_contact: cached.primaryContact,
            mode: "patient",
          });
          setPeople(cached.people);
          setRecordings(cached.recordings);
          setReassuranceRec(cached.reassuranceRecording ?? null);
          setMoments(cached.moments ?? []);
          setReminders(cached.reminders);
        }
      }
    } finally {
      setInitialLoaded(true);
    }
  }, [flushOfflineOutbox]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const qSec = params.get("section") as PatientSection | null;
    if (qSec && ["home", "people", "voices", "moments", "places"].includes(qSec)) {
      queueMicrotask(() => setSection(qSec));
    }

    const clockTimer = window.setInterval(() => setClockNow(new Date()), 60_000);
    const onOnline = () => {
      void refreshPatientData();
    };
    window.addEventListener("online", onOnline);

    const streamController = new AbortController();
    let reconnectTimer: number | null = null;

    async function connectPatientStream() {
      const token = getPatientToken() || (await ensureFreshCaregiverToken());
      if (!token || streamController.signal.aborted) return;
      const pairedId = getPairedPatientId();
      const qs = !getPatientToken() && pairedId ? `?patient_id=${encodeURIComponent(pairedId)}` : "";
      try {
        const res = await fetch(`${API_BASE_URL}/patient/stream${qs}`, {
          credentials: "include",
          headers: { Authorization: `Bearer ${token}` },
          signal: streamController.signal,
        });
        if (!res.ok || !res.body) {
          throw new Error("SSE stream unavailable");
        }
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (!streamController.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split("\n\n");
          buffer = frames.pop() || "";
          for (const frame of frames) {
            if (frame.includes("event: dropin") || frame.includes("event: sync")) {
              void refreshPatientData();
            }
          }
        }
      } catch {
        // Fallback polling continues seamlessly if SSE reconnects or is interrupted
      }
      if (!streamController.signal.aborted) {
        reconnectTimer = window.setTimeout(() => {
          void connectPatientStream();
        }, 5000);
      }
    }

    async function bootPatient() {
      if (!getPatientToken() && !getCaregiverToken()) {
        await ensureCrossDomainSession();
      }
      if (!active || streamController.signal.aborted) return;

      if (!getPatientToken() && !getCaregiverToken()) {
        router.replace("/login?mode=patient");
        return;
      }

      if (!getPatientToken() && getCaregiverToken() && !getPairedPatientId()) {
        try {
          const res = await apiFetch<{ patients: Array<{ id: string }> }>("/caregiver/patients", {
            authMode: "caregiver",
          });
          if (res.patients?.[0]?.id) {
            setPairedPatientId(res.patients[0].id);
          }
        } catch {
          // Fall through to refreshPatientData / offline snapshot
        }
      }

      if (!active || streamController.signal.aborted) return;
      void refreshPatientData();
      void connectPatientStream();
    }

    void bootPatient();

    const pollId = setInterval(() => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void refreshPatientData();
      }
    }, 15000);

    return () => {
      active = false;
      streamController.abort();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      clearInterval(pollId);
      window.clearInterval(clockTimer);
      window.removeEventListener("online", onOnline);
      stopSpeaking();
    };
  }, [router, refreshPatientData]);

  useEffect(() => {
    if (!initialLoaded && !profile) return;
    const root = sanctuaryRef.current;
    if (!root) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-gsap-card]",
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.45, stagger: 0.055, ease: "power2.out" }
      );
    }, root);
    return () => ctx.revert();
  }, [initialLoaded, profile, section]);

  async function handleUnlock(e: FormEvent) {
    e.preventDefault();
    const patientId = profile?.patient.id || getPairedPatientId();
    if (!patientId) return;
    setUnlockError(null);
    try {
      const res = await apiFetch<{ access_token: string; patient_id: string }>(
        "/auth/caregiver/unlock",
        {
          method: "POST",
          body: JSON.stringify({ patient_id: patientId, pin }),
        }
      );
      setCaregiverSession(res.access_token, res.patient_id);
      router.push("/caregiver");
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : "Incorrect PIN.");
    }
  }

  async function handlePasskeyUnlock() {
    const patientId = profile?.patient.id || getPairedPatientId();
    if (!patientId) return;
    setUnlockError(null);
    try {
      const optRes = await apiFetch<{ options: Record<string, unknown>; challenge_token: string }>(
        "/auth/webauthn/unlock/options",
        {
          method: "POST",
          body: JSON.stringify({ patient_id: patientId }),
        }
      );
      const credential = await getPasskeyAssertion(optRes.options);
      const res = await apiFetch<{ access_token: string; patient_id: string }>(
        "/auth/webauthn/unlock/verify",
        {
          method: "POST",
          body: JSON.stringify({
            patient_id: patientId,
            challenge_token: optRes.challenge_token,
            credential,
          }),
        }
      );
      setCaregiverSession(res.access_token, res.patient_id);
      router.push("/caregiver");
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : "Passkey unlock failed.");
    }
  }

  async function handleReminderAction(
    rem: PatientReminderOccurrence,
    eventType: "acknowledged" | "dismissed"
  ) {
    const clientEventId = makeUuid();
    setReminders((prev) =>
      prev.map((item) =>
        item.reminder_id === rem.reminder_id && item.scheduled_for === rem.scheduled_for
          ? { ...item, status: eventType, is_due: false }
          : item
      )
    );

    try {
      await apiFetch(`/patient/reminders/${rem.reminder_id}/events`, {
        method: "POST",
        authMode: "patient",
        body: JSON.stringify({
          scheduled_for: rem.scheduled_for,
          event_type: eventType,
          client_event_id: clientEventId,
        }),
      });
      await refreshPatientData();
    } catch {
      await queueReminderOutbox({
        clientEventId,
        reminderId: rem.reminder_id,
        scheduledFor: rem.scheduled_for,
        eventType,
        queuedAt: new Date().toISOString(),
      });
    }
  }

  async function openHelpFlow(trigger: "button" | "voice") {
    setHelpOpen(true);
    setHelpConfirmedContact(null);
    setHelpStatusMsg(null);
    try {
      await apiFetch("/patient/help-request", {
        method: "POST",
        authMode: "patient",
        body: JSON.stringify({
          trigger_source: trigger,
          status: "initiated",
          client_event_id: makeUuid(),
        }),
      });
    } catch {
      // Offline fallback still shows cached primary contact
    }
  }

  async function confirmHelpFlow() {
    try {
      const res = await apiFetch<{ primary_contact: TrustedContact | null }>(
        "/patient/help-request",
        {
          method: "POST",
          authMode: "patient",
          body: JSON.stringify({
            trigger_source: "button",
            status: "confirmed",
            client_event_id: makeUuid(),
          }),
        }
      );
      setHelpConfirmedContact(res.primary_contact || profile?.primary_contact || null);
      setHelpStatusMsg(null);
    } catch {
      setHelpConfirmedContact(profile?.primary_contact || null);
      setHelpStatusMsg("Offline — using saved family contact details.");
    }
  }

  async function cancelHelpFlow() {
    setHelpOpen(false);
    try {
      await apiFetch("/patient/help-request", {
        method: "POST",
        authMode: "patient",
        body: JSON.stringify({
          trigger_source: "button",
          status: "cancelled",
          client_event_id: makeUuid(),
        }),
      });
    } catch {
      // ignore
    }
  }

  async function runVoiceCommand(formData: FormData, spokenLabel?: string) {
    setVoiceBusy(true);
    setVoiceReply(null);
    if (spokenLabel) setVoiceQuestion(spokenLabel);
    try {
      const res = await apiFetch<VoiceCommandResponse>("/patient/voice", {
        method: "POST",
        authMode: "patient",
        body: formData,
      });
      if (!spokenLabel) {
        setVoiceQuestion(res.transcript || null);
      }
      setVoiceReply(res.speech_text);
      speakText(res.speech_text);

      if (res.intent === "PLAY_RECORDING" && res.action.playback_url) {
        void playRecording(
          res.action.recording_id || "voice",
          res.action.title || "Family message",
          res.action.playback_url
        );
        setSection("voices");
      } else if (res.intent === "IDENTIFY_PERSON") {
        setSection("people");
      } else if (res.intent === "NAVIGATE_HOME") {
        setSection("places");
      } else if (res.intent === "REQUEST_HELP") {
        await openHelpFlow("voice");
      }
    } catch (err) {
      setVoiceReply(
        err instanceof Error ? err.message : "Voice assistant needs an internet connection."
      );
    } finally {
      setVoiceBusy(false);
    }
  }

  async function handleTextVoiceSubmit(e: FormEvent) {
    e.preventDefault();
    const q = voiceInput.trim();
    if (!q) return;
    const form = new FormData();
    form.append("text", q);
    form.append("input_mode", "text");
    setVoiceInput("");
    await runVoiceCommand(form, q);
  }

  async function toggleMicCommand() {
    if (isListening) {
      voiceRecorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      voiceChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) voiceChunksRef.current.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setIsListening(false);
        const blob = new Blob(voiceChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const form = new FormData();
        form.append("audio", blob, "command.webm");
        form.append("input_mode", "voice");
        form.append("language", profile?.patient.preferred_language || "en");
        await runVoiceCommand(form);
      };
      recorder.start();
      voiceRecorderRef.current = recorder;
      setIsListening(true);
      setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 9000);
    } catch {
      setVoiceReply("Microphone unavailable. You can type or tap a quick question below.");
    }
  }

  function handleDismissDropIn() {
    if (activeDropIn) {
      markDropInDismissed(activeDropIn.id);
    }
    stopRecordingAudio();
    setActiveDropIn(null);
  }

  const urgentReminderForBanner = reminders.find((occ) => {
    const key = `${occ.reminder_id}:${occ.scheduled_for}`;
    const done =
      occ.status === "acknowledged" ||
      occ.status === "dismissed" ||
      occ.status === "cancelled";
    return !done && occ.is_due && !dismissedNotifKeys[key];
  });

  const activeDropInPerson = activeDropIn
    ? people.find((p) => p.display_name.toLowerCase() === activeDropIn.sender_name.toLowerCase())
    : null;

  if (!initialLoaded && !profile) {
    return <LoadingSplash statusText="Preparing your family circle" />;
  }

  return (
    <div ref={sanctuaryRef} className="min-h-screen bg-surface text-on-surface flex flex-col">
      {/* Top-Sliding Notification Banner (Stitch mobile_basic_notifications) */}
      {urgentReminderForBanner && (
        <div className="sticky top-0 z-40 w-full max-w-6xl mx-auto px-gutter-md sm:px-gutter-lg pt-gutter-sm banner-slide-down">
          <section
            role="alert"
            aria-live="polite"
            className="bg-surface-elevated rounded-md p-gutter-md shadow-lg border border-outline flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm"
          >
            <div className="flex items-start gap-gutter-sm">
              <AppIcon name="notifications_active" className="text-[22px] text-urgent mt-0.5 shrink-0" />
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-urgent">
                  {copy.urgentBadge} · {urgentReminderForBanner.time_of_day}
                </span>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  {urgentReminderForBanner.title}
                </h2>
                {urgentReminderForBanner.instruction && (
                  <p className="font-body text-body-sm text-on-surface-muted">
                    {urgentReminderForBanner.instruction}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-gutter-xs shrink-0">
              <button
                type="button"
                onClick={() => void handleReminderAction(urgentReminderForBanner, "acknowledged")}
                className="min-h-[44px] px-gutter-md bg-primary text-on-primary rounded-sm font-label text-label-md"
              >
                {copy.gotItBtn}
              </button>
              <button
                type="button"
                aria-label="Dismiss notification banner"
                onClick={() => {
                  const key = `${urgentReminderForBanner.reminder_id}:${urgentReminderForBanner.scheduled_for}`;
                  setDismissedNotifKeys((prev) => ({ ...prev, [key]: true }));
                }}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-sm bg-surface text-on-surface-muted hover:text-on-surface"
              >
                <AppIcon name="close" className="text-[20px]" />
              </button>
            </div>
          </section>
        </div>
      )}

      <main className="w-full max-w-md lg:max-w-7xl mx-auto px-gutter-lg py-gutter-lg lg:px-gutter-xl flex-1 flex flex-col gap-gutter-lg">
        {/* Top Bar (Stitch MobileBasicPatientHome on phones, PatientSanctuaryDesktop on lg+) */}
        <header className="flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.png"
                alt="MemoCare logo"
                className="hidden lg:block w-11 h-11 rounded-md object-cover shrink-0 border border-outline-variant"
              />
              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-gutter-sm flex-wrap">
                  <span className="font-headline text-label-md text-primary">MemoCare</span>
                  <span
                    className={`inline-flex items-center gap-gutter-xs font-label text-label-sm ${
                      isOnline
                        ? "text-on-surface-muted"
                        : "px-gutter-sm py-gutter-xs bg-secondary-container rounded-sm text-on-secondary-container"
                    }`}
                  >
                    {isOnline ? (
                      <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
                    ) : (
                      <AppIcon name="wifi_off" className="text-[15px]" />
                    )}
                    <span>{isOnline ? copy.syncLive : copy.syncOffline}</span>
                  </span>
                </div>
                <h1 className={`font-headline ${headingScaleCls} text-on-surface break-words leading-tight`}>
                  {profile ? copy.greetingTitle(profile.patient.display_name) : "Hello"}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-gutter-xs shrink-0">
              <ThemeToggle compact />
              <Link
                href="/how-to-use"
                className="hidden lg:inline-flex items-center min-h-[44px] px-gutter-md bg-surface-elevated border border-outline-variant rounded-full font-label text-label-sm text-on-surface-muted hover:text-on-surface whitespace-nowrap"
              >
                How to Use
              </Link>
              <button
                type="button"
                onClick={() => {
                  if (getCaregiverToken() && !getPatientToken()) {
                    router.push("/caregiver");
                    return;
                  }
                  setUnlockError(null);
                  setShowUnlock(true);
                }}
                className="inline-flex items-center gap-gutter-xs min-h-[44px] px-3 sm:px-gutter-md bg-surface-elevated lg:border lg:border-outline-variant rounded-full font-label text-label-sm text-on-surface hover:bg-surface-cream shadow-xs lg:shadow-none whitespace-nowrap"
              >
                <AppIcon name="lock" className="text-[16px]" />
                <span className="sm:hidden">{lang === "hi" ? "देखभाल" : "Caregiver"}</span>
                <span className="hidden sm:inline">{copy.caregiverUnlock}</span>
              </button>
            </div>
          </div>

          {/* Clinical Day Clock Orientation Pill */}
          <div
            data-gsap-card
            className="bg-surface-elevated border border-outline-variant rounded-md px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-xs glow-amber"
          >
            <span className="inline-flex items-center gap-gutter-xs font-label text-label-sm lg:text-label-md text-on-surface">
              <AppIcon name="today" className="text-[18px] text-primary" />
              <span>{getDayClockBanner(lang, clockNow)}</span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs bg-tertiary-container rounded-sm font-label text-label-sm text-on-tertiary-container">
              {copy.dayClockSafeNote}
            </span>
          </div>

          {/* Full-width Stop Audio button whenever TTS speech is active */}
          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              className="w-full min-h-[48px] bg-urgent text-on-urgent rounded-full font-label text-label-lg flex items-center justify-center gap-gutter-xs shadow-sm"
            >
              <AppIcon name="volume_off" className="text-[22px]" />
              <span>{copy.stopAudioBtn}</span>
            </button>
          )}
        </header>

        {/* Offline Safe-Mode Banner */}
        {!isOnline && (
          <section className="bg-secondary-container rounded-md p-gutter-md flex flex-col gap-gutter-xs">
            <div className="flex items-center gap-gutter-xs">
              <AppIcon name="cloud_off" className="text-[20px] text-on-secondary-container" />
              <h2 className="font-headline text-headline-sm text-on-secondary-container">
                {lang === "hi" ? "इंटरनेट अभी बंद है" : "Wi-Fi is currently off"}
              </h2>
            </div>
            <p className="font-body text-body-md text-on-secondary-container text-pretty">
              {lang === "hi"
                ? "आप अब भी सहेजे गए संदेश, यादगार कहानियाँ और रिमाइंडर देख सकते हैं। इंटरनेट लौटने पर कैमरा और वॉइस असिस्टेंट फिर शुरू होंगे।"
                : "You can still listen to saved voice notes, read Memory Moments, and confirm reminders. Camera and voice assistant pause until internet returns."}
            </p>
          </section>
        )}

        {/* Responsive Grid: MobileBasicPatientHome vertical flow on <lg (Cards -> Reminders -> Help -> Voice Dock), 2-Column Sanctuary on lg+ */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.95fr] gap-gutter-lg items-start">
          {/* Slot 1: Main Cards / Active Sub-View */}
          <div className="lg:col-start-1 flex flex-col gap-gutter-md">
            {/* Back button when inside a sub-section */}
            {section !== "home" && (
              <div className="flex items-center justify-between gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setSection("home")}
                  className="inline-flex items-center gap-gutter-xs min-h-[44px] font-label text-label-md text-primary"
                >
                  <AppIcon name="arrow_back" className="text-[20px]" />
                  <span>{lang === "hi" ? "होम पर वापस जाएं" : "Back to Home"}</span>
                </button>
                <span className="font-headline text-headline-sm text-on-surface">
                  {section === "people"
                    ? copy.whoIsThisTab
                    : section === "voices"
                    ? copy.familiarVoicesTab
                    : section === "places"
                    ? copy.takeMeHomeTab
                    : copy.memoryMomentsTab}
                </span>
              </div>
            )}

            {/* HOME BLOCKS (Stitch PatientModeDesktop + PatientSanctuaryDesktop) */}
            {section === "home" && (
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md surface-enter">
                {/* Block 1: Hero Deep Teal Sanctuary Card — Who is this? */}
                <button
                  data-gsap-card
                  type="button"
                  onClick={() => setSection("people")}
                  className="sm:col-span-2 bg-primary text-on-primary rounded-2xl p-gutter-lg sm:p-gutter-xl glow-teal flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md min-h-[120px] text-left hover:opacity-95 card-interactive"
                >
                  <div className="flex items-center gap-gutter-md min-w-0 sm:flex-1">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-surface-elevated/15 flex items-center justify-center shrink-0">
                      <AppIcon name="photo_camera" className="text-[32px] text-on-primary" />
                    </div>
                    <div className="flex flex-col gap-gutter-xs min-w-0 flex-1">
                      <h2 className="font-headline text-editorial-md text-on-primary">
                        {copy.whoIsThisTab}
                      </h2>
                      <p className={`font-body ${bodyScaleCls} text-on-primary opacity-90`}>
                        {lang === "hi"
                          ? "कैमरे से चेहरा पहचानें"
                          : "Check a face with camera"}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center justify-center gap-gutter-xs w-full sm:w-auto min-h-[44px] px-gutter-lg bg-surface text-primary rounded-full font-label text-label-md shrink-0">
                    <span>{lang === "hi" ? "कैमरा खोलें" : "Open Camera"}</span>
                    <AppIcon name="arrow_forward" className="text-[18px]" />
                  </span>
                </button>

                {/* 1-Tap Calm Reassurance Audio Card when configured */}
                {reassuranceRec && (
                  <button
                    type="button"
                    onClick={() =>
                      void playRecording(
                        reassuranceRec.id,
                        reassuranceRec.title,
                        reassuranceRec.playback_url
                      )
                    }
                    className="sm:col-span-2 bg-tertiary-container text-on-tertiary-container border border-tertiary rounded-xl p-gutter-lg flex items-center justify-between gap-gutter-md text-left hover:opacity-95 card-interactive"
                  >
                    <div className="flex flex-col gap-gutter-xs min-w-0">
                      <span className="font-label text-label-sm text-primary">
                        {copy.reassuranceCardTitle} · Recorded voice message
                      </span>
                      <h2 className="font-headline text-headline-md text-on-tertiary-container">
                        {copy.reassurancePlayBtn}: {reassuranceRec.title}
                      </h2>
                      {reassuranceRec.person_name && (
                        <p className="font-body text-body-sm text-on-tertiary-container">
                          From {reassuranceRec.person_name}
                        </p>
                      )}
                    </div>
                    <div className="w-12 h-12 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                      <AppIcon name="play_arrow" className="text-[28px]" />
                    </div>
                  </button>
                )}

                {/* Block 2: Familiar Voices */}
                <button
                  type="button"
                  onClick={() => setSection("voices")}
                  className="bg-surface-elevated border border-outline rounded-xl p-gutter-lg sanctuary-shadow flex flex-col justify-between gap-gutter-md min-h-[132px] text-left hover:border-primary card-interactive"
                >
                  <div className="flex items-start justify-between gap-gutter-sm w-full">
                    <div className="w-12 h-12 rounded-md bg-tertiary-container flex items-center justify-center shrink-0">
                      <AppIcon name="headphones" className="text-[26px] text-primary" />
                    </div>
                    <span className="px-gutter-sm py-gutter-xs bg-surface border border-outline rounded-full font-label text-label-sm text-on-surface-muted tabular-nums">
                      {recordings.length} {lang === "hi" ? "संदेश" : "saved"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <h2 className="font-headline text-headline-md text-on-surface">
                      {copy.familiarVoicesTab}
                    </h2>
                    <p className={`font-body ${bodyScaleCls} text-on-surface-muted`}>
                      {lang === "hi"
                        ? "परिवार के रिकॉर्ड किए संदेश सुनें"
                        : "Listen to recorded family messages"}
                    </p>
                  </div>
                </button>

                {/* Memory Moments Card */}
                <button
                  type="button"
                  onClick={() => setSection("moments")}
                  className="bg-surface-elevated border border-outline rounded-xl p-gutter-lg sanctuary-shadow flex flex-col justify-between gap-gutter-md min-h-[132px] text-left hover:border-primary card-interactive"
                >
                  <div className="flex items-start justify-between gap-gutter-sm w-full">
                    <div className="w-12 h-12 rounded-md bg-tertiary-container flex items-center justify-center shrink-0">
                      <AppIcon name="photo_library" className="text-[26px] text-primary" />
                    </div>
                    <span className="px-gutter-sm py-gutter-xs bg-surface border border-outline rounded-full font-label text-label-sm text-on-surface-muted tabular-nums">
                      {moments.length} {lang === "hi" ? "कहानियाँ" : "moments"}
                    </span>
                  </div>
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <h2 className="font-headline text-headline-md text-on-surface">
                      {copy.memoryMomentsTab}
                    </h2>
                    <p className={`font-body ${bodyScaleCls} text-on-surface-muted`}>
                      {lang === "hi"
                        ? "यादगार कहानियाँ और फ़ोटो"
                        : "Warm family stories & photos"}
                    </p>
                  </div>
                </button>

                {/* Take Me Home / Safe Places GPS Card — Soft Sage Sanctuary (DesktopPatientPreview.html) */}
                <button
                  type="button"
                  onClick={() => setSection("places")}
                  className="sm:col-span-2 bg-tertiary-container text-on-tertiary-container border border-tertiary rounded-xl p-gutter-lg sanctuary-shadow flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-md text-left hover:opacity-95 card-interactive"
                >
                  <div className="flex items-center gap-gutter-md min-w-0 sm:flex-1">
                    <div className="w-12 h-12 rounded-md bg-surface-elevated border border-tertiary flex items-center justify-center shrink-0">
                      <AppIcon name="navigation" className="text-[26px] text-primary" />
                    </div>
                    <div className="flex flex-col gap-gutter-xs min-w-0 flex-1">
                      <h2 className="font-headline text-headline-md text-on-tertiary-container">
                        {copy.takeMeHomeTab}
                      </h2>
                      <p className={`font-body ${bodyScaleCls} text-on-tertiary-container/85`}>
                        {copy.takeMeHomeSub}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-gutter-xs self-start sm:self-auto px-gutter-md py-gutter-xs bg-surface-elevated rounded-full font-label text-label-sm text-primary shrink-0">
                    <AppIcon name="map" className="text-[16px] text-primary" />
                    <span>
                      {(profile?.patient.care_preferences?.safe_places || []).length}{" "}
                      {lang === "hi" ? "स्थान" : "saved"}
                    </span>
                  </span>
                </button>

                {/* Block 4 (Desktop Home position): Muted Amber Card — I Need Help */}
                <button
                  type="button"
                  onClick={() => void openHelpFlow("button")}
                  className="hidden lg:flex sm:col-span-2 bg-secondary-container text-on-secondary-container border border-secondary rounded-xl p-gutter-lg sanctuary-shadow flex-wrap items-center justify-between gap-gutter-md min-h-[104px] text-left hover:opacity-95 card-interactive"
                >
                  <div className="flex items-center gap-gutter-md min-w-0">
                    <div className="w-12 h-12 rounded-md bg-surface-elevated border border-secondary flex items-center justify-center shrink-0">
                      <AppIcon name="call" className="text-[26px] text-on-secondary-container" />
                    </div>
                    <div className="flex flex-col gap-gutter-xs min-w-0">
                      <h2 className="font-headline text-headline-md text-on-secondary-container">
                        {copy.needHelp}
                      </h2>
                      <p className={`font-body ${bodyScaleCls} text-on-secondary-container`}>
                        {profile?.primary_contact
                          ? lang === "hi"
                            ? `${profile.primary_contact.name} (${profile.primary_contact.relationship}) को कॉल करें`
                            : `Call ${profile.primary_contact.name} · ${profile.primary_contact.relationship}`
                          : copy.noContactSaved}
                      </p>
                    </div>
                  </div>
                  <span className="px-gutter-md py-gutter-xs bg-surface-elevated border border-secondary rounded-full font-label text-label-sm text-on-secondary-container shrink-0">
                    {lang === "hi" ? "मुख्य संपर्क" : "Primary Contact"}
                  </span>
                </button>
              </section>
            )}

            {/* WHO IS THIS CAMERA SCANNER */}
            {section === "people" && (
              <WhoIsThisScanner
                isOnline={isOnline}
                lang={lang}
                autoReadMatch={autoReadMatch}
                onSpeak={speakText}
                onPlayRecording={playRecording}
              />
            )}

            {/* TAKE ME HOME / SAFE PLACES GPS NAVIGATION (In-App Revolving Compass) */}
            {section === "places" && (
              <PatientNavigationView
                safePlaces={profile?.patient.care_preferences?.safe_places || []}
                isOnline={isOnline}
                lang={lang}
                fontScale={fontScale}
                primaryContactName={profile?.primary_contact?.name}
                onSpeak={speakText}
                onNeedHelp={() => void openHelpFlow("button")}
                onBack={() => setSection("home")}
              />
            )}

            {/* MEMORY MOMENTS (DIGITAL LIFE STORIES) */}
            {section === "moments" && (
              <section className="flex flex-col gap-gutter-md">
                {moments.length === 0 ? (
                  <div className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-lg text-center">
                    <p className="font-body text-body-md text-on-surface-muted">
                      {copy.noMomentsYet}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                    {moments.map((m) => (
                      <article
                        key={m.id}
                        className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm"
                      >
                        <div className="flex flex-col gap-gutter-sm">
                          {m.photo_url && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={m.photo_url}
                              alt={m.title}
                              className="h-56 w-full rounded-sm object-cover border border-outline-variant"
                            />
                          )}
                          <div className="flex items-start justify-between gap-gutter-sm">
                            <div>
                              <h3 className="font-headline text-headline-md text-on-surface">
                                {m.title}
                              </h3>
                              {m.person_name && (
                                <span className="inline-flex mt-1 px-gutter-sm py-gutter-xs bg-tertiary-container rounded-sm font-label text-label-sm text-on-tertiary-container">
                                  {m.person_name}
                                  {m.person_relationship ? ` · ${m.person_relationship}` : ""}
                                </span>
                              )}
                            </div>
                          </div>
                          <p className={`font-body ${bodyScaleCls} text-on-surface text-pretty`}>
                            {m.story_text}
                          </p>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-gutter-xs pt-gutter-xs">
                          <button
                            type="button"
                            onClick={() => speakText(`${m.title}. ${m.story_text}`)}
                            className="flex-1 min-h-[44px] bg-surface border border-outline-variant rounded-sm font-label text-label-sm text-on-surface inline-flex items-center justify-center gap-gutter-xs"
                          >
                            <AppIcon name="volume_up" className="text-[18px]" />
                            <span>{copy.readAloudBtn}</span>
                          </button>
                          {m.recording_id && m.playback_url && (
                            <button
                              type="button"
                              onClick={() =>
                                void playRecording(
                                  m.recording_id!,
                                  m.recording_title || m.title,
                                  m.playback_url ?? null
                                )
                              }
                              className="flex-1 min-h-[44px] bg-primary text-on-primary rounded-sm font-label text-label-sm inline-flex items-center justify-center gap-gutter-xs"
                            >
                              <AppIcon name="play_arrow" className="text-[18px]" />
                              <span>{m.recording_title || copy.playMessageBtn}</span>
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* FAMILIAR VOICES (Stitch mobile_basic_familiar_voices) */}
            {section === "voices" && (
              <section className="flex flex-col gap-gutter-md">
                {recordings.length === 0 ? (
                  <p className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-lg font-body text-body-md text-on-surface-muted">
                    No family voice recordings are saved yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                    {recordings.map((rec) => {
                      const active = playingId === rec.id;
                      const linkedPerson = rec.person_name
                        ? people.find(
                            (p) => p.display_name.toLowerCase() === rec.person_name?.toLowerCase()
                          )
                        : null;
                      return (
                        <article
                          key={rec.id}
                          className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md flex flex-col justify-between gap-gutter-sm"
                        >
                          <div className="flex items-center gap-gutter-md">
                            {linkedPerson?.avatar_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={linkedPerson.avatar_url}
                                alt={linkedPerson.display_name}
                                className="w-14 h-14 rounded-full object-cover shrink-0 border border-outline-variant"
                              />
                            ) : (
                              <div className="w-14 h-14 rounded-full bg-tertiary-container text-primary flex items-center justify-center shrink-0">
                                <AppIcon name="headphones" className="text-[24px]" />
                              </div>
                            )}
                            <div className="flex flex-col gap-gutter-xs min-w-0">
                              <span className="font-label text-label-sm text-primary">
                                {rec.label || "Recorded voice message"}
                              </span>
                              <h3 className="font-headline text-headline-sm text-on-surface break-words leading-snug">
                                {rec.title}
                              </h3>
                              {rec.person_name && (
                                <span className="font-body text-body-sm text-on-surface-muted">
                                  {rec.person_name}
                                  {rec.person_relationship ? ` · ${rec.person_relationship}` : ""}
                                </span>
                              )}
                            </div>
                          </div>

                          {active ? (
                            <div className="grid grid-cols-2 gap-gutter-xs">
                              {isPaused ? (
                                <button
                                  type="button"
                                  onClick={resumeRecordingAudio}
                                  className="min-h-[48px] bg-primary text-on-primary rounded-full font-label text-label-md"
                                >
                                  Resume
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={pauseRecordingAudio}
                                  className="min-h-[48px] bg-surface border border-outline-variant rounded-full font-label text-label-md text-on-surface"
                                >
                                  Pause
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={stopRecordingAudio}
                                className="min-h-[48px] bg-urgent text-on-urgent rounded-full font-label text-label-md"
                              >
                                Stop
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void playRecording(rec.id, rec.title, rec.playback_url)
                              }
                              className="w-full min-h-[48px] bg-primary text-on-primary rounded-full font-label text-label-md flex items-center justify-center gap-gutter-xs"
                            >
                              <AppIcon name="play_arrow" className="text-[22px]" />
                              <span>Play Message</span>
                            </button>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            </div>

          {/* Slot 2: Permanent Reminders Timeline (Below Home Blocks on Mobile, Sticky Right Column on Desktop) */}
          <div className="lg:col-start-2 lg:row-span-2 flex flex-col gap-gutter-md lg:sticky lg:top-6">
            <RemindersSidebar
              reminders={reminders}
              onAction={handleReminderAction}
              onSpeak={speakText}
              lang={lang}
              fontScale={fontScale}
            />

            {/* Block 4 on Mobile Home (placed directly below Today's Reminders matching MobileBasicPatientHome.html) */}
            {section === "home" && (
              <button
                type="button"
                onClick={() => void openHelpFlow("button")}
                className="lg:hidden w-full text-left bg-secondary text-on-secondary rounded-md p-gutter-lg flex items-center justify-between gap-gutter-md min-h-[88px] hover:opacity-95 transition-opacity"
              >
                <div className="flex flex-col gap-gutter-xs min-w-0">
                  <h2 className="font-headline text-headline-md text-on-secondary">
                    {copy.needHelp}
                  </h2>
                  <p className={`font-body ${bodyScaleCls} text-on-secondary break-words`}>
                    {profile?.primary_contact
                      ? lang === "hi"
                        ? `${profile.primary_contact.name} (${profile.primary_contact.relationship}) को कॉल करें`
                        : `Call ${profile.primary_contact.name} (${profile.primary_contact.relationship})`
                      : copy.noContactSaved}
                  </p>
                </div>
                <AppIcon name="call" className="text-[30px] shrink-0" />
              </button>
            )}

            {section !== "home" && (
              <section
                aria-label={copy.needHelp}
                className="bg-secondary text-on-secondary rounded-2xl p-gutter-lg sanctuary-shadow flex flex-col gap-gutter-md"
              >
                <div className="flex items-center justify-between gap-gutter-md">
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <h2 className="font-headline text-editorial-md text-on-secondary">
                      {copy.needHelp}
                    </h2>
                    <p className="font-body text-body-md text-on-secondary break-words">
                      {profile?.primary_contact
                        ? `${profile.primary_contact.name} · ${profile.primary_contact.relationship}`
                        : copy.noContactSaved}
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-full bg-surface-elevated/80 flex items-center justify-center shrink-0">
                    <AppIcon name="call" className="text-[24px] text-on-secondary" />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void openHelpFlow("button")}
                  className="w-full min-h-[52px] px-gutter-lg bg-surface-elevated text-on-surface rounded-full font-label text-label-lg hover:bg-surface transition-colors"
                >
                  {profile?.primary_contact
                    ? `${copy.callNowBtn} · ${profile.primary_contact.name}`
                    : copy.needHelp}
                </button>
              </section>
            )}
          </div>

          {/* Slot 3: Audio Player & Voice Companion Dock (Bottom Sticky Dock on Mobile, Bottom Left on Desktop) */}
          <div className="lg:col-start-1 flex flex-col gap-gutter-md">
            {/* Active Audio Playback Bar (Stitch MobileBasicVoices.html) */}
            {playingId && (
              <div className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md shadow-sm flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <div
                      className={`w-11 h-11 rounded-full bg-tertiary-container text-primary flex items-center justify-center gap-0.5 px-2 shrink-0 ${
                        isPaused ? "wave-paused" : ""
                      }`}
                      aria-hidden="true"
                    >
                      {[
                        { cls: "h-3", delay: "0.00s" },
                        { cls: "h-5", delay: "0.14s" },
                        { cls: "h-6", delay: "0.28s" },
                        { cls: "h-4", delay: "0.10s" },
                        { cls: "h-3", delay: "0.22s" },
                      ].map((bar, idx) => (
                        <span
                          key={idx}
                          className={`wave-bar w-0.5 ${bar.cls} rounded-full bg-primary`}
                          style={{ animationDelay: bar.delay }}
                        />
                      ))}
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-label text-label-sm text-primary">Now playing</span>
                      <span className="font-headline text-headline-sm text-on-surface break-words line-clamp-1">
                        {playingTitle}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-gutter-xs shrink-0">
                    <input
                      type="range"
                      min="0.2"
                      max="1"
                      step="0.1"
                      value={volume}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setVolume(v);
                        if (audioRef.current) audioRef.current.volume = v;
                      }}
                      aria-label="Volume"
                      className="hidden sm:block w-24 accent-primary mr-2"
                    />
                    {isPaused ? (
                      <button
                        type="button"
                        onClick={resumeRecordingAudio}
                        aria-label="Resume audio"
                        className="w-11 h-11 rounded-full bg-primary text-on-primary inline-flex items-center justify-center"
                      >
                        <AppIcon name="play_arrow" className="text-[22px]" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={pauseRecordingAudio}
                        aria-label="Pause audio"
                        className="w-11 h-11 rounded-full bg-primary text-on-primary inline-flex items-center justify-center"
                      >
                        <AppIcon name="pause" className="text-[20px]" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={stopRecordingAudio}
                      aria-label="Stop audio"
                      className="w-11 h-11 rounded-full bg-urgent-container text-urgent inline-flex items-center justify-center"
                    >
                      <AppIcon name="stop" className="text-[20px]" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Voice Assistant Conversation + Bottom Dock (Stitch MobileBasicPatientHome + VoiceAssistant) */}
            <section className="flex flex-col gap-gutter-md">
              {voiceBusy && !isListening && (
                <div className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-lg flex flex-col items-center text-center gap-gutter-sm">
                  <div className="w-16 h-16 rounded-full bg-primary text-on-primary flex items-center justify-center animate-pulse">
                    <AppIcon name="graphic_eq" className="text-[32px]" />
                  </div>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {copy.transcribingText}
                  </h2>
                  <p className="font-body text-body-md text-on-surface-muted">
                    {lang === "hi"
                      ? "बस एक पल..."
                      : "Finding your answer..."}
                  </p>
                </div>
              )}

              {voiceReply && (
                <div className="flex flex-col gap-gutter-sm">
                  {voiceQuestion && (
                    <div className="self-end max-w-[85%] bg-surface-elevated border border-outline-variant rounded-md px-gutter-md py-gutter-sm">
                      <span className="block font-label text-label-sm text-on-surface-muted">
                        You asked
                      </span>
                      <p className="font-body text-body-md text-on-surface">
                        &ldquo;{voiceQuestion}&rdquo;
                      </p>
                    </div>
                  )}

                  <article className="bg-tertiary-container rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <div className="flex items-center gap-gutter-xs">
                        <AppIcon name="record_voice_over" className="text-[20px] text-primary" />
                        <span className="font-label text-label-md text-primary">MemoCare</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakText(voiceReply)}
                        className="min-h-[36px] px-gutter-sm bg-surface-elevated rounded-sm font-label text-label-sm text-on-surface inline-flex items-center gap-gutter-xs"
                      >
                        <AppIcon name="volume_up" className="text-[16px]" />
                        <span>Play Again</span>
                      </button>
                    </div>
                    <p
                      className={`font-headline ${
                        fontScale === "xlarge" ? "text-headline-md" : "text-headline-sm"
                      } text-on-tertiary-container text-pretty`}
                    >
                      {voiceReply}
                    </p>
                  </article>
                </div>
              )}

              {/* Docked Voice Controls */}
              <footer className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md sanctuary-shadow flex flex-col gap-gutter-sm sticky bottom-4 z-20">
                <button
                  type="button"
                  disabled={!isOnline || voiceBusy}
                  onClick={toggleMicCommand}
                  className={`w-full min-h-[52px] px-gutter-md rounded-full font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs disabled:opacity-50 transition-all ${
                    isListening
                      ? "bg-urgent text-on-urgent due-pulse"
                      : "bg-primary text-on-primary orb-breathe hover:opacity-95"
                  }`}
                >
                  <AppIcon name="mic" className="text-[22px]" />
                  <span>
                    {isListening
                      ? copy.listeningText
                      : voiceBusy
                      ? copy.transcribingText
                      : copy.holdOrTapMic}
                  </span>
                </button>

                <form onSubmit={handleTextVoiceSubmit} className="flex items-center gap-gutter-xs">
                  <input
                    type="text"
                    placeholder={copy.askPlaceholder}
                    aria-label={copy.askPlaceholder}
                    value={voiceInput}
                    onChange={(e) => setVoiceInput(e.target.value)}
                    className="flex-1 min-w-0 min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-full font-body text-body-md"
                  />
                  <button
                    type="submit"
                    disabled={!isOnline || voiceBusy}
                    className="min-h-[48px] px-gutter-lg bg-charcoal text-on-charcoal rounded-full font-label text-label-md shrink-0 disabled:opacity-50"
                  >
                    {copy.askBtn}
                  </button>
                </form>

                <div className="flex flex-wrap gap-gutter-xs">
                  {[
                    { label: copy.quickTapNext, prompt: copy.quickTapNextPrompt },
                    { label: copy.quickTapWho, prompt: copy.quickTapWhoPrompt },
                    { label: copy.quickTapHelp, prompt: copy.quickTapHelpPrompt },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      disabled={!isOnline || voiceBusy}
                      onClick={() => {
                        const f = new FormData();
                        f.append("text", chip.prompt);
                        f.append("input_mode", "quick_tap");
                        f.append("language", lang);
                        void runVoiceCommand(f, chip.label);
                      }}
                      className="min-h-[40px] py-1.5 px-gutter-md bg-surface rounded-full border border-outline-variant font-label text-label-sm text-on-surface text-left leading-snug hover:bg-tertiary-container disabled:opacity-50"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </footer>
            </section>
          </div>
        </div>

        {/* Full-Screen Listening / Speaking Overlay (hidden during in-app Walk Home compass navigation) */}
        {(isListening || (isSpeaking && !activeDropIn && section !== "places")) && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={isListening ? copy.listeningText : "Speaking"}
            className="fixed inset-0 z-50 bg-primary text-on-primary flex flex-col items-center justify-between px-gutter-lg py-gutter-xl text-center"
          >
            <span className="px-gutter-md py-gutter-xs bg-surface-elevated/15 rounded-full font-label text-label-md text-on-primary">
              {isListening
                ? lang === "hi"
                  ? "मैं सुन रहा हूँ"
                  : "Listening to you"
                : lang === "hi"
                ? "बोल रहा हूँ"
                : "Speaking to you"}
            </span>

            <div className="flex flex-col items-center gap-gutter-lg max-w-md w-full my-auto">
              {/* Live Voice Sound Wave */}
              <div
                className="h-28 flex items-center justify-center gap-gutter-sm px-gutter-md"
                aria-hidden="true"
              >
                {[
                  { cls: "h-8", delay: "0.00s" },
                  { cls: "h-14", delay: "0.12s" },
                  { cls: "h-20", delay: "0.24s" },
                  { cls: "h-16", delay: "0.36s" },
                  { cls: "h-24", delay: "0.18s" },
                  { cls: "h-28", delay: "0.06s" },
                  { cls: "h-24", delay: "0.28s" },
                  { cls: "h-16", delay: "0.42s" },
                  { cls: "h-20", delay: "0.16s" },
                  { cls: "h-14", delay: "0.32s" },
                  { cls: "h-8", delay: "0.08s" },
                ].map((bar, idx) => (
                  <span
                    key={idx}
                    className={`wave-bar w-1.5 ${bar.cls} rounded-full bg-surface`}
                    style={{ animationDelay: bar.delay }}
                  />
                ))}
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-display-lg-mobile lg:text-display-lg text-on-primary text-balance">
                  {isListening
                    ? lang === "hi"
                      ? `मैं सुन रहा हूँ, ${profile?.patient.display_name || "दोस्त"}`
                      : `I'm listening, ${profile?.patient.display_name || "Friend"}`
                    : lang === "hi"
                    ? `सुनिए, ${profile?.patient.display_name || "दोस्त"}`
                    : `Speaking to ${profile?.patient.display_name || "you"}`}
                </h2>
                <p className="font-body text-body-lg text-on-primary opacity-90 text-pretty max-h-40 overflow-y-auto">
                  {isListening
                    ? lang === "hi"
                      ? "आराम से बोलें। कोई जल्दी नहीं है।"
                      : "Speak naturally. Take your time."
                    : speakingText || "Reading aloud..."}
                </p>
              </div>

              <button
                type="button"
                onClick={isListening ? toggleMicCommand : stopSpeaking}
                aria-label={
                  isListening
                    ? lang === "hi"
                      ? "बोलना पूरा हुआ"
                      : "Finish speaking"
                    : copy.stopAudioBtn
                }
                className="w-28 h-28 rounded-full bg-surface text-primary flex items-center justify-center shadow-2xl hover:scale-[1.03] transition-transform"
              >
                <AppIcon name={isListening ? "mic" : "volume_off"} className="text-[52px]" />
              </button>
            </div>

            <button
              type="button"
              onClick={isListening ? toggleMicCommand : stopSpeaking}
              className="min-h-[48px] px-gutter-lg inline-flex items-center justify-center font-body text-body-md text-on-primary/80 underline"
            >
              {isListening
                ? lang === "hi"
                  ? "बोलना पूरा हुआ"
                  : "done speaking"
                : lang === "hi"
                ? "आवाज़ रोकें"
                : "stop speaking"}
            </button>
          </div>
        )}

        {/* Full-Screen Caregiver Voice Drop-In Overlay (Stitch mobile_basic_voice_drop_in) */}
        {activeDropIn && (
          <div className="fixed inset-0 z-50 bg-primary text-on-primary flex flex-col items-center justify-between px-gutter-lg py-gutter-xl text-center menu-reveal">
            <span className="px-gutter-md py-gutter-xs bg-surface-elevated/15 rounded-full font-label text-label-md text-on-primary">
              {activeDropIn.label || copy.voiceDropInBadge}
            </span>

            <div className="flex flex-col items-center gap-gutter-lg max-w-lg w-full my-auto">
              {activeDropInPerson?.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeDropInPerson.avatar_url}
                  alt={activeDropIn.sender_name}
                  className="w-28 h-28 rounded-full object-cover border-4 border-surface"
                />
              ) : (
                <div className="w-28 h-28 rounded-full bg-surface-elevated/15 border-4 border-surface flex items-center justify-center font-headline text-display-lg text-on-primary">
                  {activeDropIn.sender_name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="flex flex-col gap-gutter-xs w-full px-1">
                <h2 className="font-headline text-display-lg-mobile lg:text-display-lg text-on-primary text-balance break-words">
                  {copy.voiceMessageFrom(activeDropIn.sender_name)}
                </h2>
                <p className="font-body text-body-lg text-on-primary opacity-90 text-pretty break-words">
                  &ldquo;{activeDropIn.title}&rdquo;
                </p>
              </div>

              {playingId === activeDropIn.recording_id ? (
                <div className="flex flex-col items-center gap-gutter-md">
                  <div
                    className={`h-14 flex items-center justify-center gap-1.5 ${
                      isPaused ? "wave-paused" : ""
                    }`}
                    aria-hidden="true"
                  >
                    {[
                      { cls: "h-5", delay: "0.00s" },
                      { cls: "h-9", delay: "0.14s" },
                      { cls: "h-12", delay: "0.26s" },
                      { cls: "h-14", delay: "0.08s" },
                      { cls: "h-10", delay: "0.20s" },
                      { cls: "h-12", delay: "0.34s" },
                      { cls: "h-8", delay: "0.12s" },
                      { cls: "h-5", delay: "0.24s" },
                    ].map((bar, idx) => (
                      <span
                        key={idx}
                        className={`wave-bar w-1.5 ${bar.cls} rounded-full bg-surface`}
                        style={{ animationDelay: bar.delay }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    aria-label={isPaused ? "Resume voice message" : "Pause voice message"}
                    onClick={isPaused ? resumeRecordingAudio : pauseRecordingAudio}
                    className="w-28 h-28 rounded-full bg-surface text-primary flex items-center justify-center shadow-2xl hover:scale-[1.03] transition-transform"
                  >
                    <AppIcon name={isPaused ? "play_arrow" : "pause"} className="text-[52px]" />
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissDropIn}
                    className="min-h-[48px] px-gutter-xl rounded-full bg-surface-elevated/20 text-on-primary border border-on-primary/30 font-label text-label-md"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  aria-label={copy.playVoiceBtn}
                  onClick={() =>
                    void playRecording(
                      activeDropIn.recording_id,
                      activeDropIn.title,
                      activeDropIn.playback_url
                    )
                  }
                  className="w-28 h-28 rounded-full bg-surface text-primary flex items-center justify-center shadow-2xl hover:scale-[1.03] transition-transform"
                >
                  <AppIcon name="play_arrow" className="text-[56px]" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleDismissDropIn}
              className="min-h-[48px] px-gutter-lg inline-flex items-center justify-center font-body text-body-md text-on-primary/80 underline"
            >
              {copy.ignoreBtn}
            </button>
          </div>
        )}

        {/* Caregiver Unlock Modal (Stitch mobile_basic_caregiver_unlock) */}
        {showUnlock && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-charcoal/50 backdrop-blur-[2px] flex items-center justify-center p-gutter-md"
          >
            <div className="bg-surface-elevated rounded-md p-gutter-lg max-w-md w-full flex flex-col gap-gutter-md shadow-xl surface-enter">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setShowUnlock(false)}
                  className="inline-flex items-center gap-gutter-xs min-h-[40px] font-label text-label-md text-primary"
                >
                  <AppIcon name="arrow_back" className="text-[20px]" />
                  <span>Back</span>
                </button>
                <span className="font-label text-label-sm text-on-surface-muted">
                  Patient Mode Locked
                </span>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-md text-on-surface">
                  {copy.unlockModalTitle}
                </h2>
                <p className="font-body text-body-sm text-on-surface-muted">
                  {copy.unlockModalBody}
                </p>
              </div>

              <form onSubmit={handleUnlock} className="flex flex-col gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-sm text-on-surface-muted">
                    Caregiver PIN
                  </span>
                  <div className="relative flex items-center">
                    <input
                      type={showPin ? "text" : "password"}
                      inputMode="numeric"
                      pattern="\d{4,6}"
                      maxLength={6}
                      required
                      placeholder="••••"
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      className="w-full min-h-[52px] pl-gutter-md pr-12 bg-surface border border-outline-variant rounded-sm font-mono text-headline-md tracking-widest text-center"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((v) => !v)}
                      aria-label={showPin ? "Hide PIN" : "Show PIN"}
                      aria-pressed={showPin}
                      className="absolute right-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-sm text-on-surface-muted hover:text-on-surface"
                    >
                      <AppIcon
                        name={showPin ? "visibility_off" : "visibility"}
                        className="text-[20px]"
                      />
                    </button>
                  </div>
                </label>

                {unlockError && (
                  <p className="rounded-sm bg-urgent-container p-gutter-sm font-body text-body-sm text-on-urgent-container">
                    {unlockError}
                  </p>
                )}

                <button
                  type="submit"
                  className="w-full min-h-[52px] bg-primary text-on-primary rounded-full font-label text-label-lg"
                >
                  {copy.unlockBtn}
                </button>
              </form>

              {webauthnSupported && isOnline && (
                <button
                  type="button"
                  onClick={() => void handlePasskeyUnlock()}
                  className="w-full min-h-[48px] bg-surface border border-outline-variant rounded-sm font-label text-label-md text-on-surface flex items-center justify-center gap-gutter-xs"
                >
                  <AppIcon name="passkey" className="text-[20px]" />
                  <span>{copy.usePasskeyBtn}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => router.push("/login")}
                className="text-center font-label text-label-md text-primary py-gutter-xs hover:underline"
              >
                Use Password
              </button>
            </div>
          </div>
        )}

        {/* 2-Step I Need Help Modal (Stitch mobile_basic_i_need_help_2_step) */}
        {helpOpen && (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 bg-charcoal/50 backdrop-blur-[2px] flex items-center justify-center p-gutter-md"
          >
            <div className="bg-surface-elevated rounded-md p-gutter-lg max-w-md w-full flex flex-col gap-gutter-md shadow-xl surface-enter">
              {!helpConfirmedContact ? (
                <>
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-md bg-secondary-container flex items-center justify-center text-on-secondary-container">
                      <AppIcon name="call" className="text-[28px]" />
                    </div>
                    <span className="font-label text-label-sm text-on-surface-muted">
                      2-Step Safety Check · Step 1 of 2
                    </span>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-headline-lg text-on-surface">
                      {copy.helpModalTitle}
                    </h2>
                    <p className={`font-body ${bodyScaleCls} text-on-surface-muted text-pretty`}>
                      {profile?.primary_contact
                        ? `${copy.helpModalBody} (${profile.primary_contact.name} · ${profile.primary_contact.relationship})`
                        : copy.noContactSaved}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-muted">
                      This calls your family caregiver. Not an emergency 112 / 911 service.
                    </p>
                  </div>
                  <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
                    {profile?.primary_contact && (
                      <button
                        type="button"
                        onClick={confirmHelpFlow}
                        className="w-full min-h-[52px] bg-primary text-on-primary rounded-full font-label text-label-lg"
                      >
                        {copy.confirmHelpBtn}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={cancelHelpFlow}
                      className="w-full min-h-[48px] bg-surface rounded-sm font-label text-label-md text-on-surface"
                    >
                      {copy.cancelBtn}
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <div className="w-12 h-12 rounded-md bg-tertiary-container flex items-center justify-center text-primary">
                      <AppIcon name="phone_in_talk" className="text-[28px]" />
                    </div>
                    <span className="font-label text-label-sm text-primary">
                      Step 2 of 2 · Confirmed
                    </span>
                  </div>
                  <div className="flex flex-col gap-gutter-xs">
                    <h2 className="font-headline text-headline-lg text-on-surface">
                      Ready to call {helpConfirmedContact.name}
                    </h2>
                    <p className="font-body text-body-md text-on-surface-muted">
                      Tap the button below to dial directly.
                    </p>
                    <p className="font-mono text-mono-sm text-on-surface tabular-nums pt-gutter-xs">
                      {helpConfirmedContact.phone_number}
                    </p>
                  </div>
                  {helpStatusMsg && (
                    <p className="rounded-sm bg-secondary-container p-gutter-sm font-body text-body-sm text-on-secondary-container">
                      {helpStatusMsg}
                    </p>
                  )}
                  <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
                    <a
                      href={`tel:${helpConfirmedContact.phone_number}`}
                      className="w-full min-h-[56px] bg-primary text-on-primary rounded-full font-label text-label-lg flex items-center justify-center gap-gutter-xs"
                    >
                      <AppIcon name="call" className="text-[24px]" />
                      <span>
                        {copy.callNowBtn} · {helpConfirmedContact.name}
                      </span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setHelpOpen(false)}
                      className="w-full min-h-[48px] bg-surface rounded-sm font-label text-label-md text-on-surface"
                    >
                      Close
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
