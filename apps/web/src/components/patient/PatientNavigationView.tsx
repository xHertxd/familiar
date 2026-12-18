"use client";

import { AppIcon } from "@/components/AppIcon";
import { SafePlaceMap, type MapPin } from "@/components/maps/SafePlaceMap";
import type { SupportedLanguage } from "@/lib/i18n";
import { getPatientCopy } from "@/lib/i18n";
import type { SafePlace } from "@/lib/types";
import { useEffect, useMemo, useRef, useState } from "react";

type Props = {
  safePlaces: SafePlace[];
  isOnline: boolean;
  lang: SupportedLanguage;
  fontScale: "normal" | "large" | "xlarge";
  initialDest?: SafePlace | null;
  primaryContactName?: string | null;
  onSpeak: (text: string) => void;
  onNeedHelp: () => void;
  onBack: () => void;
};

type GpsPoint = { lat: number; lng: number; accuracy?: number };

type RouteStep = {
  instruction: string;
  distanceMeters: number;
  turnAngle: number;
  directionBucket: "left" | "straight" | "right";
};

type OsrmResponse = {
  routes?: Array<{
    distance: number;
    duration: number;
    geometry?: { coordinates: Array<[number, number]> };
    legs?: Array<{
      steps?: Array<{
        distance: number;
        name?: string;
        maneuver?: { type?: string; modifier?: string };
      }>;
    }>;
  }>;
};

function haversineMeters(a: GpsPoint, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function computeBearingDeg(from: GpsPoint, to: { lat: number; lng: number }): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function modifierToTurn(modifier?: string): {
  angle: number;
  bucket: "left" | "straight" | "right";
} {
  switch (modifier) {
    case "sharp left":
      return { angle: -125, bucket: "left" };
    case "left":
      return { angle: -90, bucket: "left" };
    case "slight left":
      return { angle: -40, bucket: "left" };
    case "uturn":
      return { angle: 180, bucket: "left" };
    case "slight right":
      return { angle: 40, bucket: "right" };
    case "right":
      return { angle: 90, bucket: "right" };
    case "sharp right":
      return { angle: 125, bucket: "right" };
    default:
      return { angle: 0, bucket: "straight" };
  }
}

function formatStep(
  step: {
    distance: number;
    name?: string;
    maneuver?: { type?: string; modifier?: string };
  },
  lang: SupportedLanguage
): RouteStep {
  const type = step.maneuver?.type || "continue";
  const rawModifier = step.maneuver?.modifier || "";
  const mod = rawModifier.replace(/_/g, " ");
  const road = step.name && step.name.trim() ? step.name.trim() : "";
  const { angle, bucket } = modifierToTurn(rawModifier);

  let text = "";
  if (lang === "hi") {
    if (type === "arrive") {
      text = "आप अपने सुरक्षित स्थान पर पहुँच गए हैं।";
    } else if (bucket === "left") {
      text = road ? `${road} पर बाएँ मुड़ें` : "बाएँ मुड़ें";
    } else if (bucket === "right") {
      text = road ? `${road} पर दाएँ मुड़ें` : "दाएँ मुड़ें";
    } else {
      text = road ? `${road} पर सीधे चलते रहें` : "सीधे चलते रहें";
    }
  } else if (type === "depart") {
    text = `Start walking${mod ? ` ${mod}` : ""}${road ? ` onto ${road}` : ""}`.trim();
  } else if (type === "arrive") {
    text = "You have arrived safely.";
  } else if (type === "turn") {
    text = `Turn ${mod || "ahead"}${road ? ` onto ${road}` : ""}`.trim();
  } else {
    const verb = type.charAt(0).toUpperCase() + type.slice(1);
    text = `${verb}${mod ? ` ${mod}` : ""}${road ? ` onto ${road}` : ""}`.trim();
  }

  return {
    instruction: text,
    distanceMeters: Math.round(step.distance || 0),
    turnAngle: angle,
    directionBucket: bucket,
  };
}

export function PatientNavigationView({
  safePlaces,
  isOnline,
  lang,
  fontScale,
  initialDest,
  primaryContactName,
  onSpeak,
  onNeedHelp,
  onBack,
}: Props) {
  const copy = getPatientCopy(lang);
  const titleScaleCls =
    fontScale === "xlarge"
      ? "text-[34px] sm:text-[42px]"
      : fontScale === "normal"
      ? "text-[26px] sm:text-[32px]"
      : "text-[30px] sm:text-[36px]";

  const homePlace = useMemo(
    () => safePlaces.find((p) => p.is_home) || safePlaces[0] || null,
    [safePlaces]
  );

  const [selectedId, setSelectedId] = useState<string>(initialDest?.id || homePlace?.id || "");
  const [gps, setGps] = useState<GpsPoint | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null);
  const [routeCoords, setRouteCoords] = useState<Array<[number, number]>>([]);
  const [routeSteps, setRouteSteps] = useState<RouteStep[]>([]);
  const [routeSummary, setRouteSummary] = useState<{ distanceM: number; durationMin: number } | null>(
    null
  );
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [previewTurn, setPreviewTurn] = useState<"left" | "straight" | "right" | null>(null);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const lastSpokenRef = useRef<string>("");

  const activeDest = useMemo(() => {
    if (safePlaces.length === 1) return safePlaces[0];
    return safePlaces.find((p) => p.id === selectedId) || initialDest || homePlace || null;
  }, [selectedId, safePlaces, initialDest, homePlace]);

  // Live GPS watch inside the app
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      queueMicrotask(() =>
        setGpsError(
          lang === "hi"
            ? "इस ब्राउज़र में GPS उपलब्ध नहीं है।"
            : "GPS location is unavailable on this browser."
        )
      );
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGps({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setGpsError(null);
      },
      (err) => {
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? lang === "hi"
              ? "लोकेशन की अनुमति नहीं मिली। कृपया ब्राउज़र में लोकेशन चालू करें।"
              : "Location permission denied. Enable location access to track live walking direction."
            : lang === "hi"
            ? "GPS सिग्नल खोजा जा रहा है..."
            : "Searching for GPS signal..."
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [lang]);

  // Optional compass orientation on mobile phones
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOrientation = (ev: DeviceOrientationEvent) => {
      const webkitHeading = (ev as DeviceOrientationEvent & { webkitCompassHeading?: number })
        .webkitCompassHeading;
      if (typeof webkitHeading === "number" && !Number.isNaN(webkitHeading)) {
        setDeviceHeading(webkitHeading);
      } else if (typeof ev.alpha === "number" && !Number.isNaN(ev.alpha)) {
        setDeviceHeading((360 - ev.alpha) % 360);
      }
    };
    window.addEventListener("deviceorientation", onOrientation, true);
    return () => window.removeEventListener("deviceorientation", onOrientation, true);
  }, []);

  // Fetch OSRM walking route & turn-by-turn steps (100% in-app, no external redirects)
  useEffect(() => {
    if (!isOnline || !gps || !activeDest) return;
    let cancelled = false;

    async function run() {
      if (!gps || !activeDest) return;
      try {
        const url = `https://router.project-osrm.org/route/v1/foot/${gps.lng},${gps.lat};${activeDest.lng},${activeDest.lat}?overview=full&geometries=geojson&steps=true`;
        const res = await fetch(url);
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as OsrmResponse;
        if (cancelled) return;
        const route = data.routes?.[0];
        if (!route) return;

        const coords =
          route.geometry?.coordinates?.map(([lng, lat]) => [lat, lng] as [number, number]) || [];
        setRouteCoords(coords);
        setRouteSummary({
          distanceM: Math.round(route.distance),
          durationMin: Math.max(1, Math.round(route.duration / 60)),
        });

        const steps =
          route.legs?.[0]?.steps?.map((s) => formatStep(s, lang)).slice(0, 12) || [];
        setRouteSteps(steps);
        setActiveStepIdx(0);
        setPreviewTurn(null);
      } catch {
        // Offline/fallback: Haversine + live compass remains functional
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [isOnline, gps, activeDest, lang]);

  const directDistanceM = useMemo(() => {
    if (routeSummary) return routeSummary.distanceM;
    if (gps && activeDest) return Math.round(haversineMeters(gps, activeDest));
    return null;
  }, [routeSummary, gps, activeDest]);

  const currentStep = routeSteps[activeStepIdx] || null;

  const selectDirectionBucket = (bucket: "left" | "straight" | "right") => {
    setPreviewTurn(bucket);
    if (routeSteps.length > 0) {
      const matchIdx = routeSteps.findIndex((s) => s.directionBucket === bucket);
      if (matchIdx >= 0) {
        setActiveStepIdx(matchIdx);
      }
    }
  };

  // Smooth turning compass angle (degrees)
  const dialAngle = useMemo(() => {
    if (previewTurn === "left") return -42;
    if (previewTurn === "right") return 45;
    if (previewTurn === "straight") return 0;

    if (currentStep && activeStepIdx > 0) {
      return currentStep.turnAngle;
    }
    if (gps && activeDest && deviceHeading !== null) {
      const bearing = computeBearingDeg(gps, activeDest);
      return ((bearing - deviceHeading + 540) % 360) - 180;
    }
    if (currentStep) {
      return currentStep.turnAngle;
    }
    if (gps && activeDest) {
      const bearing = computeBearingDeg(gps, activeDest);
      return ((bearing + 180) % 360) - 180;
    }
    return 0;
  }, [previewTurn, currentStep, activeStepIdx, gps, activeDest, deviceHeading]);

  const activeBucket: "left" | "straight" | "right" = useMemo(() => {
    if (previewTurn) return previewTurn;
    if (currentStep) return currentStep.directionBucket;
    if (dialAngle <= -25) return "left";
    if (dialAngle >= 25) return "right";
    return "straight";
  }, [previewTurn, currentStep, dialAngle]);

  const primaryInstruction = useMemo(() => {
    if (previewTurn === "left") {
      return lang === "hi"
        ? `बाएँ मुड़ें · ${activeDest?.label || "घर"} की ओर`
        : `Turn left toward ${activeDest?.label || "Home"}`;
    }
    if (previewTurn === "right") {
      return lang === "hi"
        ? `दाएँ मुड़ें · ${activeDest?.label || "घर"} की ओर`
        : `Turn right toward ${activeDest?.label || "Home"}`;
    }
    if (previewTurn === "straight") {
      return lang === "hi"
        ? `${activeDest?.label || "घर"} की ओर सीधे चलते रहें`
        : `Keep walking straight toward ${activeDest?.label || "Home"}`;
    }
    if (currentStep) {
      return currentStep.instruction;
    }
    if (activeDest) {
      return lang === "hi"
        ? `${activeDest.label} की दिशा में चलते रहें`
        : `Walk toward ${activeDest.label}`;
    }
    return "";
  }, [previewTurn, currentStep, activeDest, lang]);

  const secondaryHint = useMemo(() => {
    if (currentStep && currentStep.distanceMeters > 0) {
      return lang === "hi"
        ? `लगभग ${formatDistance(currentStep.distanceMeters)} आगे`
        : `Follow for ${formatDistance(currentStep.distanceMeters)}`;
    }
    if (gps && activeDest) {
      return activeDest.address
        ? activeDest.address
        : lang === "hi"
        ? `सीधी दूरी ${formatDistance(haversineMeters(gps, activeDest))}`
        : `${formatDistance(haversineMeters(gps, activeDest))} away`;
    }
    return gpsError || copy.locatingGpsText;
  }, [currentStep, gps, activeDest, gpsError, copy.locatingGpsText, lang]);

  // Speak active instruction automatically when destination or step changes (unless muted)
  useEffect(() => {
    if (voiceMuted || !primaryInstruction) return;
    const key = `${activeDest?.id || ""}:${activeStepIdx}:${previewTurn || ""}:${primaryInstruction}`;
    if (lastSpokenRef.current === key) return;
    lastSpokenRef.current = key;
    onSpeak(primaryInstruction);
  }, [voiceMuted, primaryInstruction, activeDest?.id, activeStepIdx, previewTurn, onSpeak]);

  const mapPins = useMemo<MapPin[]>(() => {
    const pins: MapPin[] = [];
    if (activeDest) {
      pins.push({
        lat: activeDest.lat,
        lng: activeDest.lng,
        label: activeDest.label,
        variant: activeDest.is_home ? "home" : "destination",
      });
    }
    if (gps) {
      pins.push({
        lat: gps.lat,
        lng: gps.lng,
        label: lang === "hi" ? "आप यहाँ हैं" : "You are here",
        variant: "patient",
      });
    }
    return pins;
  }, [activeDest, gps, lang]);

  const mapCenter: [number, number] = gps
    ? [gps.lat, gps.lng]
    : activeDest
    ? [activeDest.lat, activeDest.lng]
    : [28.6139, 77.209];

  const callerLabel = primaryContactName
    ? lang === "hi"
      ? `${primaryContactName} को कॉल करें`
      : `Call ${primaryContactName}`
    : copy.needHelp;

  if (safePlaces.length === 0) {
    return (
      <div className="fixed inset-0 z-40 bg-primary text-on-primary flex flex-col justify-between p-6 sm:p-10">
        <div className="max-w-3xl w-full mx-auto flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 min-h-[48px] px-5 bg-surface-elevated/15 hover:bg-surface-elevated/25 rounded-full font-label text-label-md text-on-primary transition-colors"
          >
            <AppIcon name="arrow_back" className="text-[20px]" />
            <span>{lang === "hi" ? "वापस" : "Back"}</span>
          </button>
        </div>

        <div className="max-w-xl w-full mx-auto text-center flex flex-col items-center gap-5">
          <div className="w-24 h-24 rounded-full bg-surface-elevated/15 flex items-center justify-center">
            <AppIcon name="home" className="text-[48px] text-on-primary" />
          </div>
          <h2 className="font-headline text-headline-lg text-on-primary">
            {copy.safePlacesTitle}
          </h2>
          <p className="font-body text-body-lg text-on-primary/90">{copy.noSafePlacesYet}</p>
        </div>

        <div className="max-w-3xl w-full mx-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onNeedHelp}
            className="min-h-[60px] rounded-full bg-secondary-container text-on-secondary-container font-headline text-headline-sm flex items-center justify-center gap-2 shadow-lg"
          >
            <AppIcon name="call" className="text-[22px]" />
            <span>{callerLabel}</span>
          </button>
          <button
            type="button"
            onClick={onBack}
            className="min-h-[60px] rounded-full bg-surface-elevated text-primary font-headline text-headline-sm flex items-center justify-center gap-2 shadow-lg"
          >
            <AppIcon name="check_circle" className="text-[22px]" />
            <span>{lang === "hi" ? "वापस" : "Back"}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 bg-primary text-on-primary overflow-y-auto">
      <div className="max-w-5xl w-full mx-auto min-h-full flex flex-col justify-between px-4 sm:px-8 py-5 sm:py-8 gap-6">
        {/* Top Row: Back + Distance/Destination Pill + Voice Toggle */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 min-h-[48px] px-4 sm:px-5 bg-surface-elevated/15 hover:bg-surface-elevated/25 rounded-full font-label text-label-md text-on-primary transition-colors shrink-0"
          >
            <AppIcon name="arrow_back" className="text-[20px]" />
            <span>{lang === "hi" ? "वापस" : "Back"}</span>
          </button>

          {activeDest && (
            <div className="flex items-center gap-2.5 bg-surface-elevated/15 border border-on-primary/20 px-4 py-2 rounded-full">
              <AppIcon name="navigation" className="text-[18px] text-on-primary shrink-0" />
              <span className="font-headline text-[16px] sm:text-[18px] text-on-primary tabular-nums">
                {directDistanceM !== null
                  ? lang === "hi"
                    ? `${activeDest.label} · ${formatDistance(directDistanceM)}`
                    : `${formatDistance(directDistanceM)} to ${activeDest.label}`
                  : activeDest.label}
              </span>
              {routeSummary && (
                <span className="hidden sm:inline font-label text-label-sm text-on-primary/80">
                  · ~{routeSummary.durationMin} min
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setVoiceMuted((m) => !m)}
            aria-pressed={!voiceMuted}
            className="inline-flex items-center gap-2 min-h-[48px] px-4 sm:px-5 bg-surface-elevated/15 hover:bg-surface-elevated/25 rounded-full font-label text-label-md text-on-primary transition-colors shrink-0"
          >
            <AppIcon
              name={voiceMuted ? "volume_off" : "volume_up"}
              className="text-[20px]"
            />
            <span>
              {voiceMuted
                ? lang === "hi"
                  ? "आवाज़ बंद"
                  : "Muted"
                : lang === "hi"
                ? "आवाज़ चालू"
                : "Voice On"}
            </span>
          </button>
        </header>

        {/* Destination Picker Chips (only shown when Caregiver added 2+ Safe Places) */}
        {safePlaces.length > 1 && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {safePlaces.map((place) => {
              const selected = activeDest?.id === place.id;
              return (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(place.id);
                    setPreviewTurn(null);
                  }}
                  className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full font-label text-label-md transition-colors ${
                    selected
                      ? "bg-surface-elevated text-primary shadow-md"
                      : "bg-surface-elevated/15 text-on-primary hover:bg-surface-elevated/25"
                  }`}
                >
                  <AppIcon name={place.is_home ? "home" : "location_on"} className="text-[18px]" />
                  <span>{place.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Center Hero: Revolving Compass Dial + Floating Turn Arrow + Large Instruction */}
        <main className="flex-1 flex flex-col items-center justify-center text-center gap-6 py-2">
          {!showMap ? (
            <>
              <div className="w-60 h-60 md:w-72 md:h-72 rounded-full bg-surface-elevated/15 border border-on-primary/25 flex items-center justify-center relative shadow-2xl">
                {/* Rotating Directional Dial & Top Bearing Arc */}
                <div
                  className="absolute inset-0 rounded-full border-4 border-transparent border-t-on-primary compass-revolve flex items-center justify-center"
                  style={{ transform: `rotate(${dialAngle}deg)` }}
                >
                  <AppIcon
                    name="arrow_upward"
                    className="text-[136px] md:text-[168px] text-on-primary arrow-float leading-none"
                  />
                </div>
              </div>

              <div className="max-w-2xl flex flex-col items-center gap-2">
                <h1 className={`font-headline ${titleScaleCls} leading-tight text-on-primary`}>
                  {primaryInstruction}
                </h1>
                <p className="font-body text-body-lg text-on-primary/85">{secondaryHint}</p>
              </div>
            </>
          ) : (
            <div className="w-full max-w-3xl bg-surface-elevated text-on-surface rounded-2xl p-3 sm:p-4 shadow-2xl border border-on-primary/25 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <span className="font-headline text-headline-sm text-on-surface">
                  {primaryInstruction}
                </span>
                {routeSummary && (
                  <span className="font-label text-label-sm text-primary bg-tertiary-container px-3 py-1 rounded-full">
                    {formatDistance(routeSummary.distanceM)} · ~{routeSummary.durationMin} min
                  </span>
                )}
              </div>
              {isOnline ? (
                <SafePlaceMap
                  center={mapCenter}
                  zoom={16}
                  pins={mapPins}
                  routeCoords={routeCoords}
                  heightClassName="h-64 sm:h-80"
                />
              ) : (
                <p className="font-body text-body-md text-on-surface-muted py-12">
                  {lang === "hi" ? "ऑफ़लाइन" : "Offline"} — {secondaryHint}
                </p>
              )}
            </div>
          )}

          {/* Toggle between Turning Compass & In-App Route Map + Replay Voice */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowMap((s) => !s)}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 bg-surface-elevated/15 hover:bg-surface-elevated/25 border border-on-primary/25 rounded-full font-label text-label-md text-on-primary transition-colors"
            >
              <AppIcon name={showMap ? "navigation" : "map"} className="text-[18px]" />
              <span>
                {showMap
                  ? lang === "hi"
                    ? "दिशा तीर दिखाएँ"
                    : "Show Turn Compass"
                  : lang === "hi"
                  ? "ऐप के अंदर नक्शा देखें"
                  : "Show In-App Route Map"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (primaryInstruction) onSpeak(primaryInstruction);
              }}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 bg-surface-elevated/15 hover:bg-surface-elevated/25 border border-on-primary/25 rounded-full font-label text-label-md text-on-primary transition-colors"
            >
              <AppIcon name="volume_up" className="text-[18px]" />
              <span>{lang === "hi" ? "दोबारा सुनें" : "Repeat Voice"}</span>
            </button>
          </div>
        </main>

        {/* Bottom Controls: Step / Direction Controls + Call Caregiver + I'm Home */}
        <footer className="flex flex-col gap-3 max-w-3xl w-full mx-auto">
          {routeSteps.length > 1 ? (
            <div className="flex items-center justify-between gap-2 bg-surface-elevated/15 p-1.5 rounded-full border border-on-primary/20">
              <button
                type="button"
                disabled={activeStepIdx === 0}
                onClick={() => {
                  setPreviewTurn(null);
                  setActiveStepIdx((i) => Math.max(0, i - 1));
                }}
                className="min-h-[44px] px-4 rounded-full font-label text-label-md text-on-primary/90 hover:bg-surface-elevated/15 disabled:opacity-40 inline-flex items-center gap-1"
              >
                <AppIcon name="arrow_back" className="text-[18px]" />
                <span>{lang === "hi" ? "पिछला" : "Prev"}</span>
              </button>

              <span className="font-label text-label-md text-on-primary tabular-nums">
                {lang === "hi"
                  ? `कदम ${activeStepIdx + 1} / ${routeSteps.length}`
                  : `Step ${activeStepIdx + 1} of ${routeSteps.length}`}
              </span>

              <button
                type="button"
                disabled={activeStepIdx >= routeSteps.length - 1}
                onClick={() => {
                  setPreviewTurn(null);
                  setActiveStepIdx((i) => Math.min(routeSteps.length - 1, i + 1));
                }}
                className="min-h-[44px] px-4 rounded-full bg-surface-elevated text-primary font-label text-label-md disabled:opacity-40 inline-flex items-center gap-1 shadow-sm"
              >
                <span>{lang === "hi" ? "अगला" : "Next"}</span>
                <AppIcon name="arrow_forward" className="text-[18px]" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 bg-surface-elevated/15 p-1.5 rounded-full border border-on-primary/20">
              {(["left", "straight", "right"] as const).map((dir) => {
                const isActive = activeBucket === dir;
                const label =
                  lang === "hi"
                    ? dir === "left"
                      ? "बाएँ"
                      : dir === "right"
                      ? "दाएँ"
                      : "सीधे"
                    : dir === "left"
                    ? "Left"
                    : dir === "right"
                    ? "Right"
                    : "Straight";
                return (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => selectDirectionBucket(dir)}
                    className={`min-h-[44px] rounded-full font-label text-label-md transition-colors ${
                      isActive
                        ? "bg-surface-elevated text-primary shadow-sm"
                        : "text-on-primary/90 hover:bg-surface-elevated/15"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onNeedHelp}
              className="min-h-[60px] rounded-full bg-secondary-container text-on-secondary-container font-headline text-headline-sm flex items-center justify-center gap-2.5 shadow-lg hover:opacity-95 transition-opacity px-5"
            >
              <AppIcon name="call" className="text-[22px]" />
              <span>{callerLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!voiceMuted) {
                  onSpeak(
                    lang === "hi"
                      ? "बहुत बढ़िया, आप सुरक्षित घर पहुँच गए हैं।"
                      : "Glad you arrived safely. Taking you back home."
                  );
                }
                onBack();
              }}
              className="min-h-[60px] rounded-full bg-surface-elevated text-primary font-headline text-headline-sm flex items-center justify-center gap-2.5 shadow-lg hover:opacity-95 transition-opacity px-5"
            >
              <AppIcon name="home" className="text-[22px]" />
              <span>{lang === "hi" ? "मैं घर आ गया" : "I'm Home"}</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
