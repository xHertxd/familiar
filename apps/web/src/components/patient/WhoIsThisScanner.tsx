"use client";

import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";
import type { PatientPerson } from "@/lib/types";

type RecognitionResult = {
  state: "MATCH" | "UNKNOWN" | "UNCERTAIN" | "NO_FACE" | "POOR_QUALITY";
  message: string;
  person: PatientPerson | null;
};

type Props = {
  isOnline: boolean;
  onSpeak: (text: string) => void;
  onPlayRecording: (recId: string, title: string, url: string | null) => void;
};

export function WhoIsThisScanner({ isOnline, onSpeak, onPlayRecording }: Props) {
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
      setCameraError("Camera access was denied or unavailable. You can also upload a photo below.");
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraReady(false);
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
      if (res.state === "MATCH" && res.person) {
        const intro = res.person.introduction || "";
        onSpeak(`${res.message} ${intro}`.trim());
      } else {
        onSpeak(res.message);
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
    <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Who is this?</h2>
          <p className="text-sm text-slate-600">
            Captures one single photo only when you tap. Never records continuously and never
            guesses.
          </p>
        </div>
        {cameraReady && (
          <button
            type="button"
            onClick={stopCamera}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
          >
            Turn Off Camera
          </button>
        )}
      </div>

      {!isOnline && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          Face scan requires internet. Browse your saved Trusted People below instead.
        </p>
      )}

      {cameraError && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{cameraError}</p>
      )}

      <div className="space-y-3">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`w-full max-h-72 rounded-xl bg-slate-900 object-cover ${
            cameraReady ? "block" : "hidden"
          }`}
        />

        <div className="flex flex-wrap items-center gap-3">
          {!cameraReady ? (
            <button
              type="button"
              disabled={!isOnline}
              onClick={startCamera}
              className="rounded-xl bg-teal-600 px-5 py-3 text-base font-bold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              Open Camera
            </button>
          ) : (
            <button
              type="button"
              disabled={!isOnline || scanning}
              onClick={captureSingleFrame}
              className="rounded-xl bg-teal-600 px-6 py-3 text-base font-bold text-white hover:bg-teal-700 disabled:opacity-50"
            >
              {scanning ? "Checking..." : "Tap to Check Who This Is"}
            </button>
          )}

          <label className="cursor-pointer rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100">
            Or Choose Photo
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

      {result && (
        <div
          className={`rounded-2xl border-2 p-5 space-y-2 ${
            result.state === "MATCH"
              ? "border-emerald-500 bg-emerald-50"
              : "border-slate-300 bg-slate-50"
          }`}
        >
          <span className="inline-block rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-700">
            {result.state}
          </span>
          <h3 className="text-2xl font-bold text-slate-900">{result.message}</h3>
          {result.person?.introduction && (
            <p className="text-lg text-slate-800">{result.person.introduction}</p>
          )}
          {result.person?.conversation_prompt && (
            <p className="text-base text-teal-900">{result.person.conversation_prompt}</p>
          )}
          {result.person && result.person.recordings.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {result.person.recordings.map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => onPlayRecording(rec.id, rec.title, rec.playback_url)}
                  className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-bold text-white hover:bg-teal-700"
                >
                  Play Recorded Message: {rec.title}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
