"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { RemindersSidebar } from "@/components/patient/RemindersSidebar";
import { WhoIsThisScanner } from "@/components/patient/WhoIsThisScanner";
import {
  API_BASE_URL,
  apiFetch,
  getCaregiverToken,
  getPairedPatientId,
  getPatientToken,
  setCaregiverSession,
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

type PatientSection = "home" | "people" | "voices" | "moments";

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
  const [people, setPeople] = useState<PatientPerson[]>([]);
  const [recordings, setRecordings] = useState<RecordingItem[]>([]);
  const [reassuranceRec, setReassuranceRec] = useState<RecordingItem | null>(null);
  const [moments, setMoments] = useState<MemoryMoment[]>([]);
  const [reminders, setReminders] = useState<PatientReminderOccurrence[]>([]);
  const [activeDropIn, setActiveDropIn] = useState<VoiceDropIn | null>(null);
  const [clockNow, setClockNow] = useState<Date>(() => new Date());

  // Caregiver PIN + Biometric unlock modal
  const [showUnlock, setShowUnlock] = useState(false);
  const [pin, setPin] = useState("");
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

  // Voice assistant
  const [voiceInput, setVoiceInput] = useState("");
  const [voiceReply, setVoiceReply] = useState<string | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<BlobPart[]>([]);

  // Help confirmation modal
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
    fontScale === "xlarge" ? "text-4xl" : fontScale === "normal" ? "text-2xl" : "text-3xl";
  const bodyScaleCls =
    fontScale === "xlarge" ? "text-xl" : fontScale === "normal" ? "text-sm" : "text-base";

  const speakText = useCallback(
    (text: string) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = ttsRate;
      utter.lang = lang === "hi" ? "hi-IN" : "en-US";
      utter.onstart = () => setIsSpeaking(true);
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utter);
    },
    [lang, ttsRate]
  );

  function stopSpeaking() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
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
    }
  }, [flushOfflineOutbox]);

  useEffect(() => {
    if (!getPatientToken()) {
      router.replace("/login?mode=patient");
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const qSec = params.get("section") as PatientSection | null;
    if (qSec && ["home", "people", "voices", "moments"].includes(qSec)) {
      queueMicrotask(() => setSection(qSec));
    }

    const clockTimer = window.setInterval(() => setClockNow(new Date()), 60_000);

    const onOnline = () => {
      void refreshPatientData();
    };
    window.addEventListener("online", onOnline);
    queueMicrotask(() => {
      void refreshPatientData();
    });

    // Live SSE stream for instant remote caregiver reminders & voice drop-ins
    const streamController = new AbortController();
    let reconnectTimer: number | null = null;

    async function connectPatientStream() {
      const token = getPatientToken() || getCaregiverToken();
      if (!token || streamController.signal.aborted) return;
      const pairedId = getPairedPatientId();
      const qs = !getPatientToken() && pairedId ? `?patient_id=${encodeURIComponent(pairedId)}` : "";
      try {
        const res = await fetch(`${API_BASE_URL}/patient/stream${qs}`, {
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

    void connectPatientStream();

    // 15s polling safety net in addition to instant SSE push
    const pollId = setInterval(() => {
      if (typeof navigator === "undefined" || navigator.onLine) {
        void refreshPatientData();
      }
    }, 15000);

    return () => {
      streamController.abort();
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      clearInterval(pollId);
      window.clearInterval(clockTimer);
      window.removeEventListener("online", onOnline);
      stopSpeaking();
    };
  }, [router, refreshPatientData]);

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

  async function handleBiometricUnlock() {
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
      setUnlockError(err instanceof Error ? err.message : "Biometric unlock failed.");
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
      setHelpStatusMsg("Confirmed. Tap the phone button below to call.");
    } catch {
      setHelpConfirmedContact(profile?.primary_contact || null);
      setHelpStatusMsg("Offline — using saved contact details.");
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

  async function runVoiceCommand(formData: FormData) {
    setVoiceBusy(true);
    setVoiceReply(null);
    try {
      const res = await apiFetch<VoiceCommandResponse>("/patient/voice", {
        method: "POST",
        authMode: "patient",
        body: formData,
      });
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
    if (!voiceInput.trim()) return;
    const form = new FormData();
    form.append("text", voiceInput.trim());
    form.append("input_mode", "text");
    setVoiceInput("");
    await runVoiceCommand(form);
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

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-5 py-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="FAMILIAR logo" className="h-11 w-11 rounded-xl shadow-sm" />
          <div>
            <p className="text-sm font-semibold text-teal-700">
              FAMILIAR · {copy.modeTag} · {isOnline ? copy.syncLive : copy.syncOffline}
            </p>
            <h1 className={`${headingScaleCls} font-bold text-slate-900`}>
              {profile ? copy.greetingTitle(profile.patient.display_name) : "Hello"}
            </h1>
            <p className="text-sm font-medium text-slate-700">
              {getDayClockBanner(lang, clockNow)} · {copy.dayClockSafeNote}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isSpeaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              className="rounded-xl bg-rose-600 px-4 py-2 text-sm font-bold text-white shadow-sm hover:bg-rose-700"
            >
              {copy.stopAudioBtn}
            </button>
          )}
          <Link
            href="/how-to-use"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            How to Use
          </Link>
          <button
            type="button"
            onClick={() => setShowUnlock((v) => !v)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            {copy.caregiverUnlock}
          </button>
        </div>
      </header>

      {!isOnline && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
          Offline mode — saved people, voices, and reminders still work. Reminder confirmations will
          sync automatically when internet returns.
        </div>
      )}

      {showUnlock && (
        <form
          onSubmit={handleUnlock}
          className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm space-y-3"
        >
          <p className="text-sm font-semibold text-slate-800">{copy.unlockModalTitle}</p>
          <p className="text-xs text-slate-500">{copy.unlockModalBody}</p>
          <div className="flex flex-wrap gap-2">
            <input
              type="password"
              inputMode="numeric"
              pattern="\d{4,6}"
              required
              placeholder={copy.pinPlaceholder}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="w-36 rounded-lg border border-slate-300 px-3 py-2 text-base"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white"
            >
              {copy.unlockBtn}
            </button>
            {webauthnSupported && isOnline && (
              <button
                type="button"
                onClick={() => void handleBiometricUnlock()}
                className="rounded-lg border border-teal-300 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-900 hover:bg-teal-100"
              >
                {copy.usePasskeyBtn}
              </button>
            )}
            <button
              type="button"
              onClick={() => router.push("/login")}
              className="rounded-lg px-3 py-2 text-xs text-teal-700 hover:underline"
            >
              Use Password
            </button>
          </div>
          {unlockError && <p className="text-sm text-red-700">{unlockError}</p>}
        </form>
      )}

      {/* Main Content + Permanent Reminders Sidebar */}
      <div className="grid gap-6 lg:grid-cols-[1fr_360px] items-start">
        <div className="space-y-6">
          {/* Voice / Text Assistant */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!isOnline || voiceBusy}
                onClick={toggleMicCommand}
                className={`rounded-xl px-4 py-2.5 text-sm font-bold text-white transition disabled:opacity-50 ${
                  isListening ? "bg-rose-600" : "bg-teal-600 hover:bg-teal-700"
                }`}
              >
                {isListening
                  ? copy.listeningText
                  : voiceBusy
                  ? copy.transcribingText
                  : copy.holdOrTapMic}
              </button>
              <form onSubmit={handleTextVoiceSubmit} className="flex flex-1 gap-2 min-w-[200px]">
                <input
                  type="text"
                  placeholder={copy.askPlaceholder}
                  value={voiceInput}
                  onChange={(e) => setVoiceInput(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-base"
                />
                <button
                  type="submit"
                  disabled={!isOnline || voiceBusy}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {copy.askBtn}
                </button>
              </form>
            </div>

            <div className="flex flex-wrap gap-2">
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
                    void runVoiceCommand(f);
                  }}
                  className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {voiceReply && (
              <div className={`rounded-xl bg-teal-50 p-3 font-medium text-teal-950 ${bodyScaleCls}`}>
                {voiceReply}
              </div>
            )}
          </section>

          {/* Active audio bar */}
          {playingId && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-300 bg-white p-4 shadow-sm">
              <div>
                <p className="text-xs font-bold uppercase text-teal-700">Recorded voice message</p>
                <p className="font-semibold text-slate-900">{playingTitle}</p>
              </div>
              <div className="flex items-center gap-3">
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
                />
                {isPaused ? (
                  <button
                    type="button"
                    onClick={resumeRecordingAudio}
                    className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-bold text-white"
                  >
                    Resume
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={pauseRecordingAudio}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800"
                  >
                    Pause
                  </button>
                )}
                <button
                  type="button"
                  onClick={stopRecordingAudio}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white"
                >
                  Stop
                </button>
              </div>
            </div>
          )}

          {/* Navigation between Patient Home and detail views */}
          {section !== "home" && (
            <div>
              <button
                type="button"
                onClick={() => setSection("home")}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-100"
              >
                ← Back to Patient Home
              </button>
            </div>
          )}

          {section === "home" && (
            <section className="grid gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setSection("people")}
                className="rounded-2xl border-2 border-teal-600 bg-teal-600 p-6 text-left text-white shadow-sm hover:bg-teal-700 sm:col-span-2"
              >
                <h2 className="text-2xl font-bold">{copy.whoIsThisTab}</h2>
                <p className={`mt-2 text-teal-50 ${bodyScaleCls}`}>
                  {lang === "hi"
                    ? `कैमरे से चेहरा स्कैन करें या विश्वसनीय लोग देखें (${people.length})।`
                    : `Scan a face with the camera or browse Trusted People (${people.length} saved).`}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSection("voices")}
                className="rounded-2xl border-2 border-slate-200 bg-white p-6 text-left hover:border-teal-400"
              >
                <h2 className="text-2xl font-bold text-slate-900">{copy.familiarVoicesTab}</h2>
                <p className={`mt-2 text-slate-600 ${bodyScaleCls}`}>
                  {lang === "hi"
                    ? `परिवार के रिकॉर्ड किए संदेश सुनें (${recordings.length})।`
                    : `Listen to recorded messages from family (${recordings.length} saved).`}
                </p>
              </button>

              <button
                type="button"
                onClick={() => void openHelpFlow("button")}
                className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-6 text-left hover:bg-amber-100"
              >
                <h2 className="text-2xl font-bold text-amber-950">{copy.needHelp}</h2>
                <p className={`mt-2 text-amber-900 ${bodyScaleCls}`}>
                  {profile?.primary_contact
                    ? `${profile.primary_contact.name} (${profile.primary_contact.relationship})`
                    : copy.noContactSaved}
                </p>
              </button>

              {moments.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSection("moments")}
                  className="rounded-2xl border-2 border-slate-200 bg-white p-6 text-left hover:border-teal-400 sm:col-span-2"
                >
                  <h2 className="text-2xl font-bold text-slate-900">{copy.memoryMomentsTab}</h2>
                  <p className={`mt-1 text-slate-600 ${bodyScaleCls}`}>
                    {copy.memoryMomentsSub} ({moments.length})
                  </p>
                </button>
              )}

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
                  className="rounded-2xl border-2 border-emerald-300 bg-emerald-50 p-5 text-left hover:bg-emerald-100 sm:col-span-2"
                >
                  <p className="text-xs font-bold uppercase tracking-wide text-emerald-800">
                    {copy.reassuranceCardTitle} · Recorded voice message
                  </p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    ▶ {copy.reassurancePlayBtn}: {reassuranceRec.title}
                  </p>
                  {reassuranceRec.person_name && (
                    <p className="text-sm text-emerald-900">From {reassuranceRec.person_name}</p>
                  )}
                </button>
              )}
            </section>
          )}

          {section === "people" && (
            <div className="space-y-6">
              <WhoIsThisScanner
                isOnline={isOnline}
                lang={lang}
                autoReadMatch={autoReadMatch}
                onSpeak={speakText}
                onPlayRecording={playRecording}
              />
              <section className="space-y-4">
                <h2 className="text-2xl font-bold text-slate-900">{copy.trustedPeopleTab}</h2>
                {people.length === 0 ? (
                  <p className="rounded-2xl border border-slate-200 bg-white p-6 text-base text-slate-600">
                    {copy.noPeopleYet}
                  </p>
                ) : (
                  <div className="grid gap-4">
                    {people.map((p) => {
                      const summary = `This is ${p.display_name}, your ${p.relationship.toLowerCase()}. ${
                        p.introduction || ""
                      } ${p.conversation_prompt || ""}`;
                      return (
                        <div
                          key={p.id}
                          className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              {p.avatar_url ? (
                                <img
                                  src={p.avatar_url}
                                  alt={p.display_name}
                                  className="h-14 w-14 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-teal-100 text-lg font-bold text-teal-800">
                                  {p.display_name.slice(0, 2).toUpperCase()}
                                </div>
                              )}
                              <div>
                                <h3 className="text-2xl font-bold text-slate-900">
                                  {p.display_name}
                                </h3>
                                <p className="text-base font-medium text-teal-700">
                                  {p.relationship}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => speakText(summary)}
                              className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100"
                            >
                              {copy.readAloudBtn}
                            </button>
                          </div>
                          {p.introduction && (
                            <p className={`text-slate-800 ${fontScale === "xlarge" ? "text-xl" : "text-lg"}`}>
                              {p.introduction}
                            </p>
                          )}
                          {p.conversation_prompt && (
                            <p className={`text-slate-600 ${bodyScaleCls}`}>
                              {p.conversation_prompt}
                            </p>
                          )}
                          {p.recordings.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {p.recordings.map((rec) => (
                                <button
                                  key={rec.id}
                                  type="button"
                                  onClick={() =>
                                    void playRecording(rec.id, rec.title, rec.playback_url)
                                  }
                                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
                                >
                                  Play Recorded Message: {rec.title}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {section === "moments" && (
            <section className="space-y-4">
              <h2 className="text-2xl font-bold text-slate-900">{copy.memoryMomentsTab}</h2>
              {moments.length === 0 ? (
                <p className="rounded-2xl border border-slate-200 bg-white p-6 text-base text-slate-600">
                  {copy.noMomentsYet}
                </p>
              ) : (
                <div className="grid gap-4">
                  {moments.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3"
                    >
                      {m.photo_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.photo_url}
                          alt={m.title}
                          className="max-h-72 w-full rounded-xl object-cover border border-slate-100"
                        />
                      )}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-2xl font-bold text-slate-900">{m.title}</h3>
                          {m.person_name && (
                            <p className="text-sm font-medium text-teal-700">
                              {m.person_name}
                              {m.person_relationship ? ` (${m.person_relationship})` : ""}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => speakText(`${m.title}. ${m.story_text}`)}
                          className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100"
                        >
                          {copy.readAloudBtn}
                        </button>
                      </div>
                      <p className={`text-slate-800 ${bodyScaleCls}`}>{m.story_text}</p>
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
                          className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-700"
                        >
                          ▶ {copy.playMessageBtn}: {m.recording_title || "Recorded voice message"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {section === "voices" && (
            <section className="space-y-4">
              <h2 className="text-2xl font-bold text-slate-900">Familiar Voices</h2>
              {recordings.length === 0 ? (
                <p className="rounded-2xl border border-slate-200 bg-white p-6 text-base text-slate-600">
                  No family voice recordings are saved yet.
                </p>
              ) : (
                <div className="grid gap-4">
                  {recordings.map((rec) => {
                    const active = playingId === rec.id;
                    return (
                      <div
                        key={rec.id}
                        className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-4"
                      >
                        <div>
                          <span className="inline-block rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                            {rec.label || "Recorded voice message"}
                          </span>
                          <h3 className="mt-1 text-xl font-bold text-slate-900">{rec.title}</h3>
                          {rec.person_name && (
                            <p className="text-sm text-slate-600">
                              From {rec.person_name}
                              {rec.person_relationship ? ` (${rec.person_relationship})` : ""}
                            </p>
                          )}
                        </div>
                        {active ? (
                          <div className="flex flex-wrap gap-2">
                            {isPaused ? (
                              <button
                                type="button"
                                onClick={resumeRecordingAudio}
                                className="rounded-xl bg-teal-600 px-5 py-3 text-base font-bold text-white"
                              >
                                Resume
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={pauseRecordingAudio}
                                className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-base font-bold text-slate-800"
                              >
                                Pause
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={stopRecordingAudio}
                              className="rounded-xl bg-slate-900 px-5 py-3 text-base font-bold text-white"
                            >
                              Stop
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void playRecording(rec.id, rec.title, rec.playback_url)}
                            className="rounded-xl bg-teal-600 px-5 py-3 text-base font-bold text-white hover:bg-teal-700"
                          >
                            Play Message
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Permanent Urgency-Colored Reminders Sidebar */}
        <RemindersSidebar
          reminders={reminders}
          onAction={handleReminderAction}
          onSpeak={speakText}
          lang={lang}
          fontScale={fontScale}
        />
      </div>

      {/* Full-Screen Caregiver Voice Drop-In Overlay */}
      {activeDropIn && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-teal-950/95 p-6 text-center text-white">
          <div className="w-full max-w-lg space-y-6">
            <span className="inline-block rounded-full bg-teal-800 px-4 py-1 text-xs font-bold uppercase tracking-wider text-teal-100">
              {activeDropIn.label || copy.voiceDropInBadge}
            </span>
            <h2 className="text-4xl font-extrabold leading-tight">
              {copy.voiceMessageFrom(activeDropIn.sender_name)}
            </h2>
            <p className="text-lg text-teal-100">{activeDropIn.title}</p>

            <div className="pt-2 flex flex-col items-center gap-4">
              {playingId === activeDropIn.recording_id ? (
                <div className="flex flex-wrap justify-center gap-3">
                  {isPaused ? (
                    <button
                      type="button"
                      onClick={resumeRecordingAudio}
                      className="rounded-3xl bg-white px-10 py-5 text-2xl font-extrabold text-teal-950 shadow-xl hover:bg-teal-50"
                    >
                      Resume
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={pauseRecordingAudio}
                      className="rounded-3xl bg-teal-700 px-8 py-5 text-2xl font-extrabold text-white shadow-xl hover:bg-teal-600"
                    >
                      Pause
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDismissDropIn}
                    className="rounded-3xl bg-white px-8 py-5 text-2xl font-extrabold text-teal-950 shadow-xl"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    void playRecording(
                      activeDropIn.recording_id,
                      activeDropIn.title,
                      activeDropIn.playback_url
                    )
                  }
                  className="w-full max-w-xs rounded-3xl bg-white px-10 py-6 text-3xl font-extrabold text-teal-950 shadow-2xl transition hover:scale-[1.02] hover:bg-teal-50"
                >
                  ▶ {copy.playVoiceBtn}
                </button>
              )}

              <button
                type="button"
                onClick={handleDismissDropIn}
                className="pt-2 text-xs text-teal-200/80 underline hover:text-white"
              >
                {copy.ignoreBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Help Confirmation Modal */}
      {helpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <h2 className="text-2xl font-bold text-slate-900">{copy.helpModalTitle}</h2>
            <p className={`text-slate-700 ${bodyScaleCls}`}>
              {profile?.primary_contact
                ? `${copy.helpModalBody} (${profile.primary_contact.name} · ${profile.primary_contact.relationship})`
                : copy.noContactSaved}
            </p>
            <p className="text-xs text-slate-500">
              FAMILIAR is not an emergency service. For urgent medical emergencies, use local
              emergency services.
            </p>

            {helpStatusMsg && (
              <p className="rounded-lg bg-teal-50 p-3 text-sm font-medium text-teal-900">
                {helpStatusMsg}
              </p>
            )}

            {helpConfirmedContact ? (
              <div className="space-y-3">
                <a
                  href={`tel:${helpConfirmedContact.phone_number}`}
                  className="block w-full rounded-xl bg-teal-600 px-4 py-3 text-center text-lg font-bold text-white hover:bg-teal-700"
                >
                  {copy.callNowBtn} · {helpConfirmedContact.name}: {helpConfirmedContact.phone_number}
                </a>
                <button
                  type="button"
                  onClick={() => setHelpOpen(false)}
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-base font-semibold text-slate-700"
                >
                  Close
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-3">
                {profile?.primary_contact && (
                  <button
                    type="button"
                    onClick={confirmHelpFlow}
                    className="flex-1 rounded-xl bg-amber-600 px-4 py-3 text-base font-bold text-white hover:bg-amber-700"
                  >
                    {copy.confirmHelpBtn}
                  </button>
                )}
                <button
                  type="button"
                  onClick={cancelHelpFlow}
                  className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-base font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {copy.cancelBtn}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
