"use client";

import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import { getPatientCopy } from "@/lib/i18n";
import type { PatientPerson } from "@/lib/types";

type RecognitionResult = {
  state: "MATCH" | "UNKNOWN" | "UNCERTAIN" | "NO_FACE" | "POOR_QUALITY";
  message: string;
  person: PatientPerson | null;
};

type Props = {
  isOnline: boolean;
  lang?: "en" | "hi";
  autoReadMatch?: boolean;
  onSpeak: (text: string) => void;
  onPlayRecording: (recId: string, title: string, url: string | null) => void;
};

export function WhoIsThisScanner({
  isOnline,
  lang = "en",
  autoReadMatch = true,
  onSpeak,
  onPlayRecording,
}: Props) {
  const copy = getPatientCopy(lang);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<RecognitionResult | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function startCamera() {
    setCameraError(null);
    setResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraReady(true);
    } catch {
      setCameraError(copy.cameraPermissionHint);
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraReady(false);
  }

  function buildMatchSpeech(res: RecognitionResult): string {
    if (res.state === "MATCH" && res.person) {
      const intro = res.person.introduction || "";
      return `${res.message} ${intro}`.trim();
    }
    return res.message;
  }

  async function sendSingleFrame(fileOrBlob: Blob) {
    setScanning(true);
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", fileOrBlob, "frame.jpg");
      const res = await apiFetch<RecognitionResult>("/patient/recognition", {
        method: "POST",
        authMode: "patient",
        body: form,
      });
      setResult(res);
      if (autoReadMatch || res.state !== "MATCH") {
        onSpeak(buildMatchSpeech(res));
      }
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : "Could not check photo.");
    } finally {
      setScanning(false);
    }
  }

  async function captureSingleFrame() {
    if (!videoRef.current) return;
    const video = videoRef.current;
    if (!video.videoWidth || !video.videoHeight) {
      setCameraError("Camera is still warming up—wait a second and tap again.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (blob) void sendSingleFrame(blob);
      },
      "image/jpeg",
      0.9
    );
  }

  return (
    <section className="bg-surface-elevated rounded-md border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <div>
          <h2 className="font-headline text-headline-md text-on-surface">{copy.scannerTitle}</h2>
          <p className="font-body text-body-sm text-on-surface-muted">{copy.scannerHint}</p>
        </div>
        {cameraReady && (
          <button
            type="button"
            onClick={stopCamera}
            className="min-h-[40px] px-gutter-md bg-surface rounded-sm font-label text-label-sm text-on-surface hover:bg-surface-cream"
          >
            {copy.stopCameraBtn}
          </button>
        )}
      </div>

      {!isOnline && (
        <div className="bg-secondary-container rounded-md p-gutter-md flex items-center justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-headline text-headline-sm text-on-secondary-container">
              {copy.whoIsThisTab}
            </span>
            <span className="font-body text-body-sm text-on-secondary-container">
              Face scan pauses offline. Browse your saved Trusted People below instead.
            </span>
          </div>
          <span
            className="material-symbols-outlined text-[24px] text-on-secondary-container shrink-0"
            aria-hidden="true"
          >
            videocam_off
          </span>
        </div>
      )}

      {cameraError && (
        <div className="bg-secondary-container rounded-sm p-gutter-md flex items-start gap-gutter-sm">
          <span
            className="material-symbols-outlined text-[20px] text-secondary shrink-0 mt-0.5"
            aria-hidden="true"
          >
            wb_twilight
          </span>
          <p className="font-body text-body-sm text-on-secondary-container">{cameraError}</p>
        </div>
      )}

      {/* Camera Box + Primary Actions (Stitch mobile_basic_who_is_this) */}
      <div className="flex flex-col gap-gutter-md">
        {!cameraReady ? (
          <div className="w-full h-52 sm:h-64 bg-surface rounded-md border border-outline-variant flex flex-col items-center justify-center gap-gutter-xs text-center px-gutter-md">
            <span className="material-symbols-outlined text-[36px] text-primary" aria-hidden="true">
              photo_camera
            </span>
            <span className="font-body text-body-md text-on-surface-muted">
              {lang === "hi" ? "कैमरे को चेहरे की ओर रखें" : "Point camera at a face"}
            </span>
          </div>
        ) : (
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full max-h-80 rounded-md bg-charcoal object-cover"
          />
        )}

        <div className="flex flex-col sm:flex-row gap-gutter-sm">
          {!cameraReady ? (
            <button
              type="button"
              disabled={!isOnline}
              onClick={startCamera}
              className="flex-1 min-h-[56px] px-gutter-lg bg-primary text-on-primary rounded-full font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                photo_camera
              </span>
              <span>{copy.startCameraBtn}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!isOnline || scanning}
              onClick={captureSingleFrame}
              className="flex-1 min-h-[56px] px-gutter-lg bg-primary text-on-primary rounded-full font-label text-label-lg inline-flex items-center justify-center gap-gutter-xs disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                face
              </span>
              <span>{scanning ? copy.scanningFaceBtn : copy.scanFaceBtn}</span>
            </button>
          )}

          <label className="sm:w-auto min-h-[56px] px-gutter-lg bg-surface border border-outline-variant rounded-full font-label text-label-md text-primary inline-flex items-center justify-center gap-gutter-xs cursor-pointer hover:bg-surface-cream">
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              photo_library
            </span>
            <span>{lang === "hi" ? "फ़ोटो चुनें" : "Choose Photo"}</span>
            <input
              type="file"
              accept="image/*"
              disabled={!isOnline || scanning}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void sendSingleFrame(file);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </div>

      {/* Recognition Result Card */}
      {result &&
        (result.state === "MATCH" ? (
          <article className="bg-tertiary-container rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-start justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-md">
                {result.person?.avatar_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={result.person.avatar_url}
                    alt={result.person.display_name}
                    className="w-16 h-16 rounded-full object-cover border-2 border-surface shrink-0"
                  />
                )}
                <div className="flex flex-col gap-gutter-xs">
                  <span className="inline-flex self-start px-gutter-sm py-gutter-xs rounded-sm bg-surface-elevated font-label text-label-sm text-primary">
                    {result.state}
                  </span>
                  <h3 className="font-headline text-headline-md text-on-tertiary-container">
                    {result.message}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSpeak(buildMatchSpeech(result))}
                className="min-h-[40px] px-gutter-md bg-surface-elevated rounded-sm font-label text-label-sm text-on-surface inline-flex items-center gap-gutter-xs shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  volume_up
                </span>
                <span>{copy.readAloudBtn}</span>
              </button>
            </div>

            {result.person?.introduction && (
              <p className="font-body text-body-md text-on-tertiary-container">
                {result.person.introduction}
              </p>
            )}
            {result.person?.conversation_prompt && (
              <p className="font-body text-body-sm text-on-tertiary-container bg-surface-elevated/70 rounded-sm p-gutter-sm">
                {result.person.conversation_prompt}
              </p>
            )}

            {result.person && result.person.recordings.length > 0 && (
              <div className="flex flex-col sm:flex-row flex-wrap gap-gutter-xs">
                {result.person.recordings.map((rec) => (
                  <button
                    key={rec.id}
                    type="button"
                    onClick={() => onPlayRecording(rec.id, rec.title, rec.playback_url)}
                    className="w-full sm:w-auto min-h-[48px] px-gutter-lg bg-primary text-on-primary rounded-full font-label text-label-md inline-flex items-center justify-center gap-gutter-xs"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      play_arrow
                    </span>
                    <span>
                      {copy.playMessageBtn}: {rec.title}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </article>
        ) : (
          <article className="bg-surface rounded-md border border-outline p-gutter-lg flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs">
                <span
                  className="material-symbols-outlined text-[20px] text-secondary"
                  aria-hidden="true"
                >
                  wb_twilight
                </span>
                <span className="font-label text-label-sm text-on-surface-muted">
                  {result.state}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSpeak(result.message)}
                className="min-h-[36px] px-gutter-sm bg-surface-elevated rounded-sm font-label text-label-sm text-on-surface inline-flex items-center gap-gutter-xs"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  volume_up
                </span>
                <span>{copy.readAloudBtn}</span>
              </button>
            </div>
            <h3 className="font-headline text-headline-sm text-on-surface">{result.message}</h3>
            <p className="font-body text-body-md text-on-surface-muted">
              {lang === "hi"
                ? "रोशनी में फिर कोशिश करें या नीचे परिवार के कार्ड देखें।"
                : "Try again in brighter light, choose a clearer photo, or ask your caregiver."}
            </p>
          </article>
        ))}
    </section>
  );
}
