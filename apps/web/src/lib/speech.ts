"use client";

let activeUtterance: SpeechSynthesisUtterance | null = null;
let audioUnlocked = false;
let pendingSpeakTimer: number | null = null;
let speechFallbackTimer: number | null = null;

function pickVoice(lang: "en" | "hi"): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  if (lang === "hi") {
    return (
      voices.find((v) => v.lang.toLowerCase().startsWith("hi")) ||
      voices.find((v) => v.lang.toLowerCase().includes("in")) ||
      voices[0]
    );
  }

  return (
    voices.find((v) => v.lang.toLowerCase() === "en-in") ||
    voices.find((v) => v.lang.toLowerCase() === "en-us") ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ||
    voices[0]
  );
}

export function unlockMobileAudio(): void {
  if (typeof window === "undefined") return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => undefined);
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(0);
      osc.stop(ctx.currentTime + 0.02);
      setTimeout(() => {
        void ctx.close().catch(() => undefined);
      }, 80);
    }
  } catch {
  }

  if ("speechSynthesis" in window && !audioUnlocked) {
    try {
      window.speechSynthesis.getVoices();
      const prime = new SpeechSynthesisUtterance(" ");
      prime.volume = 0;
      prime.rate = 10;
      prime.onend = () => {
        audioUnlocked = true;
      };
      prime.onerror = () => {
        audioUnlocked = true;
      };
      activeUtterance = prime;
      window.speechSynthesis.speak(prime);
      audioUnlocked = true;
    } catch {
    }
  }
}

export function stopMobileSpeech(): void {
  if (pendingSpeakTimer !== null) {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  if (speechFallbackTimer !== null) {
    window.clearTimeout(speechFallbackTimer);
    speechFallbackTimer = null;
  }
  activeUtterance = null;
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
    }
  }
}

export function speakSafely(
  text: string,
  options: {
    lang: "en" | "hi";
    rate: number;
    onStart?: () => void;
    onEnd?: () => void;
    onBlocked?: () => void;
  }
): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) {
    options.onEnd?.();
    return;
  }

  const synth = window.speechSynthesis;
  const wasBusy = synth.speaking || synth.pending;

  if (pendingSpeakTimer !== null) {
    window.clearTimeout(pendingSpeakTimer);
    pendingSpeakTimer = null;
  }
  if (speechFallbackTimer !== null) {
    window.clearTimeout(speechFallbackTimer);
    speechFallbackTimer = null;
  }

  if (wasBusy) {
    try {
      synth.cancel();
    } catch {
    }
  }

  const runSpeak = () => {
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = options.rate;
    utter.volume = 1;
    utter.pitch = 1;
    utter.lang = options.lang === "hi" ? "hi-IN" : "en-US";
    const matchedVoice = pickVoice(options.lang);
    if (matchedVoice) {
      utter.voice = matchedVoice;
    }

    let started = false;
    activeUtterance = utter;

    utter.onstart = () => {
      started = true;
      if (speechFallbackTimer !== null) {
        window.clearTimeout(speechFallbackTimer);
        speechFallbackTimer = null;
      }
      options.onStart?.();
    };
    utter.onend = () => {
      if (speechFallbackTimer !== null) {
        window.clearTimeout(speechFallbackTimer);
        speechFallbackTimer = null;
      }
      if (activeUtterance === utter) activeUtterance = null;
      options.onEnd?.();
    };
    utter.onerror = (ev) => {
      if (speechFallbackTimer !== null) {
        window.clearTimeout(speechFallbackTimer);
        speechFallbackTimer = null;
      }
      if (activeUtterance === utter) activeUtterance = null;
      if (ev.error === "not-allowed" || ev.error === "audio-busy") {
        options.onBlocked?.();
      } else {
        options.onEnd?.();
      }
    };

    try {
      if (synth.paused) {
        synth.resume();
      }
      synth.speak(utter);
      if (synth.paused) {
        synth.resume();
      }
    } catch {
      options.onBlocked?.();
      return;
    }

    speechFallbackTimer = window.setTimeout(() => {
      if (!started && !synth.speaking) {
        options.onBlocked?.();
      }
    }, 950);
  };

  if (wasBusy) {
    pendingSpeakTimer = window.setTimeout(runSpeak, 65);
  } else {
    runSpeak();
  }
}
