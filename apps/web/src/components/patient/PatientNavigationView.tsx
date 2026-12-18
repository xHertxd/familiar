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

type GpsPoint = {
  lat: number;
  lng: number;
  accuracy?: number;
  courseHeading?: number | null;
};

type RouteStep = {
  instruction: string;
  distanceMeters: number;
  turnAngle: number;
  location?: { lat: number; lng: number };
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
        maneuver?: {
          type?: string;
          modifier?: string;
          location?: [number, number];
        };
      }>;
    }>;
  }>;
};

function haversineMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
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

function computeBearingDeg(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): number {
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

function modifierToAngle(modifier?: string): number {
  switch (modifier) {
    case "sharp left":
      return -125;
    case "left":
      return -90;
    case "slight left":
      return -42;
    case "uturn":
      return 180;
    case "slight right":
      return 42;
    case "right":
      return 90;
    case "sharp right":
      return 125;
    default:
      return 0;
  }
}

function formatStep(
  step: {
    distance: number;
    name?: string;
    maneuver?: {
      type?: string;
      modifier?: string;
      location?: [number, number];
    };
  },
  lang: SupportedLanguage
): RouteStep {
  const type = step.maneuver?.type || "continue";
  const rawModifier = step.maneuver?.modifier || "";
  const mod = rawModifier.replace(/_/g, " ");
  const road = step.name && step.name.trim() ? step.name.trim() : "";
  const angle = modifierToAngle(rawModifier);
  const loc = step.maneuver?.location;

  let text = "";
  if (lang === "hi") {
    if (type === "arrive") {
      text = "आप अपने सुरक्षित स्थान पर पहुँच गए हैं।";
    } else if (angle < -20 && angle > -160) {
      text = road ? `${road} पर बाएँ मुड़ें` : "बाएँ मुड़ें";
    } else if (angle > 20 && angle < 160) {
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
    location: loc ? { lat: loc[1], lng: loc[0] } : undefined,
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
      ? "text-[32px] sm:text-[40px]"
      : fontScale === "normal"
      ? "text-[24px] sm:text-[30px]"
      : "text-[28px] sm:text-[34px]";

  const homePlace = useMemo(
    () => safePlaces.find((p) => p.is_home) || safePlaces[0] || null,
    [safePlaces]
  );

  const [selectedId, setSelectedId] = useState<string>(initialDest?.id || homePlace?.id || "");
  // Step 1: Map overview first; Step 2: Live turning directions once user taps "See Directions"
  const [viewMode, setViewMode] = useState<"map" | "directions">("map");

  const [gps, setGps] = useState<GpsPoint | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [movementHeading, setMovementHeading] = useState<number | null>(null);
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null);
  const [routeCoords, setRouteCoords] = useState<Array<[number, number]>>([]);
  const [routeSteps, setRouteSteps] = useState<RouteStep[]>([]);
  const [routeSummary, setRouteSummary] = useState<{ distanceM: number; durationMin: number } | null>(
    null
  );
  const [voiceMuted, setVoiceMuted] = useState(false);

  const prevGpsRef = useRef<GpsPoint | null>(null);
  const lastRoutedRef = useRef<{ destId: string; lat: number; lng: number } | null>(null);
  const lastSpokenRef = useRef<string>("");

  const activeDest = useMemo(() => {
    if (safePlaces.length === 1) return safePlaces[0];
    return safePlaces.find((p) => p.id === selectedId) || initialDest || homePlace || null;
  }, [selectedId, safePlaces, initialDest, homePlace]);

  // Live continuous GPS watch — computes movement heading automatically as user walks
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
        const next: GpsPoint = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          courseHeading:
            typeof pos.coords.heading === "number" && !Number.isNaN(pos.coords.heading)
              ? pos.coords.heading
              : null,
        };
        const prev = prevGpsRef.current;
        if (prev && haversineMeters(prev, next) >= 3) {
          setMovementHeading(computeBearingDeg(prev, next));
          prevGpsRef.current = next;
        } else if (!prev) {
          prevGpsRef.current = next;
        }
        setGps(next);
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
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 2000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [lang]);

  // Phone compass heading (prefers absolute orientation if available)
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
    window.addEventListener("deviceorientationabsolute", onOrientation, true);
    window.addEventListener("deviceorientation", onOrientation, true);
    return () => {
      window.removeEventListener("deviceorientationabsolute", onOrientation, true);
      window.removeEventListener("deviceorientation", onOrientation, true);
    };
  }, []);

  // Re-fetch live OSRM route whenever destination changes or user moves >= 12 m
  useEffect(() => {
    if (!isOnline || !gps || !activeDest) return;
    const prevRouted = lastRoutedRef.current;
    if (
      prevRouted &&
      prevRouted.destId === activeDest.id &&
      haversineMeters(gps, prevRouted) < 12
    ) {
      return;
    }

    let cancelled = false;
    const fetchLat = gps.lat;
    const fetchLng = gps.lng;
    const destId = activeDest.id;

    async function run() {
      if (!activeDest) return;
      try {
        const url = `https://router.project-osrm.org/route/v1/foot/${fetchLng},${fetchLat};${activeDest.lng},${activeDest.lat}?overview=full&geometries=geojson&steps=true`;
        const res = await fetch(url);
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as OsrmResponse;
        if (cancelled) return;
        const route = data.routes?.[0];
        if (!route) return;

        lastRoutedRef.current = { destId, lat: fetchLat, lng: fetchLng };
        const coords =
          route.geometry?.coordinates?.map(([lng, lat]) => [lat, lng] as [number, number]) || [];
        setRouteCoords(coords);
        setRouteSummary({
          distanceM: Math.round(route.distance),
          durationMin: Math.max(1, Math.round(route.duration / 60)),
        });

        const steps =
          route.legs?.[0]?.steps?.map((s) => formatStep(s, lang)).slice(0, 16) || [];
        setRouteSteps(steps);
      } catch {
        // Offline/fallback: live GPS bearing + Haversine distance remain active
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [isOnline, gps, activeDest, lang]);

  // Automatically pick the active upcoming maneuver based on live GPS position
  const activeStep = useMemo(() => {
    if (routeSteps.length === 0) return null;
    if (gps && activeDest && haversineMeters(gps, activeDest) <= 18) {
      return routeSteps[routeSteps.length - 1];
    }
    if (gps && routeSteps.length > 1) {
      // Find the next maneuver ahead (> 12m away, or second step if depart is immediate)
      for (let i = 1; i < routeSteps.length; i++) {
        const stepLoc = routeSteps[i].location;
        if (!stepLoc || haversineMeters(gps, stepLoc) > 12) {
          return routeSteps[i];
        }
      }
    }
    return routeSteps[0];
  }, [routeSteps, gps, activeDest]);

  const directDistanceM = useMemo(() => {
    if (gps && activeDest) {
      return Math.round(haversineMeters(gps, activeDest));
    }
    if (routeSummary) return routeSummary.distanceM;
    return null;
  }, [gps, activeDest, routeSummary]);

  const arrived = directDistanceM !== null && directDistanceM <= 18;

  // Target point for live arrow bearing: next turn point on route, or destination
  const nextWaypoint = useMemo(() => {
    if (activeStep?.location && !arrived) return activeStep.location;
    if (activeDest) return { lat: activeDest.lat, lng: activeDest.lng };
    return null;
  }, [activeStep, arrived, activeDest]);

  const liveHeading = deviceHeading ?? gps?.courseHeading ?? movementHeading;

  // Revolving compass angle updates continuously as user moves & turns
  const dialAngle = useMemo(() => {
    if (arrived) return 0;
    if (gps && nextWaypoint && liveHeading !== null) {
      const targetBearing = computeBearingDeg(gps, nextWaypoint);
      return ((targetBearing - liveHeading + 540) % 360) - 180;
    }
    if (activeStep) {
      return activeStep.turnAngle;
    }
    if (gps && nextWaypoint) {
      const targetBearing = computeBearingDeg(gps, nextWaypoint);
      return ((targetBearing + 180) % 360) - 180;
    }
    return 0;
  }, [arrived, gps, nextWaypoint, liveHeading, activeStep]);

  const primaryInstruction = useMemo(() => {
    if (arrived) {
      return lang === "hi"
        ? `आप ${activeDest?.label || "घर"} पहुँच गए हैं`
        : `You have arrived at ${activeDest?.label || "Home"}`;
    }
    if (activeStep) {
      return activeStep.instruction;
    }
    if (activeDest) {
      return lang === "hi"
        ? `${activeDest.label} की ओर चलते रहें`
        : `Walk toward ${activeDest.label}`;
    }
    return "";
  }, [arrived, activeStep, activeDest, lang]);

  const secondaryHint = useMemo(() => {
    if (arrived) {
      return lang === "hi" ? "आप सुरक्षित स्थान पर हैं।" : "You are at your safe place.";
    }
    if (gps && nextWaypoint) {
      const legMeters = Math.round(haversineMeters(gps, nextWaypoint));
      return lang === "hi"
        ? `इस दिशा में ${formatDistance(legMeters)}`
        : `${formatDistance(legMeters)} to next turn`;
    }
    if (activeStep && activeStep.distanceMeters > 0) {
      return lang === "hi"
        ? `लगभग ${formatDistance(activeStep.distanceMeters)}`
        : `For ${formatDistance(activeStep.distanceMeters)}`;
    }
    return gpsError || copy.locatingGpsText;
  }, [arrived, gps, nextWaypoint, activeStep, gpsError, copy.locatingGpsText, lang]);

  // Speak automatically whenever directions view is active and the current turn instruction changes
  useEffect(() => {
    if (viewMode !== "directions" || voiceMuted || !primaryInstruction) return;
    const key = `${activeDest?.id || ""}:${primaryInstruction}`;
    if (lastSpokenRef.current === key) return;
    lastSpokenRef.current = key;
    onSpeak(primaryInstruction);
  }, [viewMode, voiceMuted, primaryInstruction, activeDest?.id, onSpeak]);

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
      <div className="max-w-5xl w-full mx-auto min-h-full flex flex-col justify-between px-4 sm:px-8 py-5 sm:py-8 gap-5">
        {/* Top Row: Back + Live Distance Pill + Voice Toggle */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              if (viewMode === "directions") {
                setViewMode("map");
              } else {
                onBack();
              }
            }}
            className="inline-flex items-center gap-2 min-h-[48px] px-4 sm:px-5 bg-surface-elevated/15 hover:bg-surface-elevated/25 rounded-full font-label text-label-md text-on-primary transition-colors shrink-0"
          >
            <AppIcon name="arrow_back" className="text-[20px]" />
            <span>
              {viewMode === "directions"
                ? lang === "hi"
                  ? "नक्शा"
                  : "Map"
                : lang === "hi"
                ? "वापस"
                : "Back"}
            </span>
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
                    lastRoutedRef.current = null;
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

        {/* VIEW 1: IN-APP MAP OVERVIEW FIRST */}
        {viewMode === "map" ? (
          <main className="flex-1 flex flex-col items-center justify-center gap-4">
            <div className="w-full max-w-3xl bg-surface-elevated text-on-surface rounded-2xl p-4 sm:p-5 shadow-2xl border border-on-primary/20 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="font-headline text-headline-md text-on-surface">
                    {activeDest?.label || copy.safePlacesTitle}
                  </h1>
                  <p className="font-body text-body-sm text-on-surface-muted">
                    {activeDest?.address ||
                      (gps
                        ? lang === "hi"
                          ? "आपकी लाइव GPS लोकेशन मिल गई है"
                          : "Live GPS route ready inside MemoCare"
                        : gpsError || copy.locatingGpsText)}
                  </p>
                </div>
                {directDistanceM !== null && (
                  <span className="font-label text-label-md text-primary bg-tertiary-container px-4 py-1.5 rounded-full tabular-nums">
                    {formatDistance(directDistanceM)}
                    {routeSummary ? ` · ~${routeSummary.durationMin} min` : ""}
                  </span>
                )}
              </div>

              {isOnline ? (
                <SafePlaceMap
                  key={`overview-${activeDest?.id || "none"}`}
                  center={mapCenter}
                  zoom={16}
                  pins={mapPins}
                  routeCoords={routeCoords}
                  heightClassName="h-72 sm:h-96"
                />
              ) : (
                <div className="py-16 text-center bg-surface rounded-xl border border-outline-variant">
                  <p className="font-body text-body-md text-on-surface-muted">
                    {lang === "hi" ? "ऑफ़लाइन" : "Offline"} — {secondaryHint}
                  </p>
                </div>
              )}

              {/* Primary CTA to enter live auto-updating directions */}
              <button
                type="button"
                onClick={() => {
                  lastSpokenRef.current = "";
                  setViewMode("directions");
                }}
                className="w-full min-h-[64px] rounded-full bg-primary text-on-primary font-headline text-headline-md flex items-center justify-center gap-3 shadow-lg hover:opacity-95 transition-opacity"
              >
                <AppIcon name="navigation" className="text-[26px]" />
                <span>{lang === "hi" ? "रास्ता और दिशा देखें" : "See Directions"}</span>
              </button>
            </div>
          </main>
        ) : (
          /* VIEW 2: LIVE AUTO-UPDATING TURNING COMPASS + EMBEDDED MINI-MAP */
          <main className="flex-1 grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] items-center gap-6 py-2">
            {/* Left / Top: Revolving Compass & Live Walking Cue */}
            <div className="flex flex-col items-center justify-center text-center gap-5">
              <div className="w-52 h-52 sm:w-60 sm:h-60 md:w-72 md:h-72 rounded-full bg-surface-elevated/15 border border-on-primary/25 flex items-center justify-center relative shadow-2xl">
                {/* Rotating Directional Dial & Top Bearing Arc — revolves smoothly with live movement */}
                <div
                  className="absolute inset-0 rounded-full border-4 border-transparent border-t-on-primary compass-revolve flex items-center justify-center"
                  style={{ transform: `rotate(${dialAngle}deg)` }}
                >
                  <AppIcon
                    name={arrived ? "check_circle" : "arrow_upward"}
                    className="text-[124px] sm:text-[144px] md:text-[168px] text-on-primary arrow-float leading-none"
                  />
                </div>
              </div>

              <div className="max-w-xl flex flex-col items-center gap-2">
                <h1 className={`font-headline ${titleScaleCls} leading-tight text-on-primary text-balance break-words`}>
                  {primaryInstruction}
                </h1>
                <p className="font-body text-body-lg text-on-primary/85 text-pretty break-words">
                  {secondaryHint}
                </p>
                <span className="mt-1 inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-surface-elevated/15 font-label text-label-sm text-on-primary/90">
                  <span className="w-2 h-2 rounded-full bg-on-primary animate-pulse shrink-0" />
                  <span>
                    {lang === "hi"
                      ? "चलने के साथ दिशा अपने आप बदलेगी"
                      : "Live GPS · Auto-updating as you move"}
                  </span>
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (primaryInstruction) onSpeak(primaryInstruction);
                  }}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 bg-surface-elevated/15 hover:bg-surface-elevated/25 border border-on-primary/25 rounded-full font-label text-label-md text-on-primary transition-colors"
                >
                  <AppIcon name="volume_up" className="text-[18px]" />
                  <span>{lang === "hi" ? "दोबारा सुनें" : "Repeat Voice"}</span>
                </button>
              </div>
            </div>

            {/* Right / Bottom: Small Live Route Mini-Map Inside Navigation */}
            <div className="w-full max-w-md mx-auto bg-surface-elevated text-on-surface rounded-2xl p-3 shadow-2xl border border-on-primary/20 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-primary">
                  <AppIcon name="map" className="text-[16px]" />
                  <span>{activeDest?.label || (lang === "hi" ? "लाइव नक्शा" : "Live Route Map")}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setViewMode("map")}
                  className="px-3 py-1 rounded-full bg-tertiary-container text-on-tertiary-container font-label text-label-sm hover:opacity-90 transition-opacity"
                >
                  {lang === "hi" ? "बड़ा नक्शा" : "Full Map"}
                </button>
              </div>

              {isOnline ? (
                <SafePlaceMap
                  key={`mini-${activeDest?.id || "none"}`}
                  center={mapCenter}
                  zoom={16}
                  pins={mapPins}
                  routeCoords={routeCoords}
                  heightClassName="h-44 sm:h-52 lg:h-64"
                />
              ) : (
                <div className="h-40 flex items-center justify-center rounded-xl bg-surface border border-outline-variant px-4 text-center">
                  <p className="font-body text-body-sm text-on-surface-muted">
                    {lang === "hi" ? "ऑफ़लाइन" : "Offline"} — {secondaryHint}
                  </p>
                </div>
              )}
            </div>
          </main>
        )}

        {/* Bottom Safety Actions: Always visible */}
        <footer className="max-w-3xl w-full mx-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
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
        </footer>
      </div>
    </div>
  );
}
