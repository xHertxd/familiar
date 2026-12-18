"use client";

import { AppIcon } from "@/components/AppIcon";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { SafePlaceMap, type MapPin } from "@/components/maps/SafePlaceMap";
import type { SupportedLanguage } from "@/lib/i18n";
import { getPatientCopy } from "@/lib/i18n";
import type { SafePlace } from "@/lib/types";

type Props = {
  safePlaces: SafePlace[];
  isOnline: boolean;
  lang: SupportedLanguage;
  fontScale: "normal" | "large" | "xlarge";
  initialDest?: SafePlace | null;
  onSpeak: (text: string) => void;
  onNeedHelp: () => void;
};

type GpsPoint = { lat: number; lng: number; accuracy?: number };

type RouteStep = {
  instruction: string;
  distanceMeters: number;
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

type NominatimHit = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
};

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function formatStep(step: {
  distance: number;
  name?: string;
  maneuver?: { type?: string; modifier?: string };
}): RouteStep {
  const type = step.maneuver?.type || "continue";
  const mod = step.maneuver?.modifier ? step.maneuver.modifier.replace(/_/g, " ") : "";
  const road = step.name && step.name.trim() ? ` onto ${step.name.trim()}` : "";

  let text = "";
  if (type === "depart") {
    text = `Start walking ${mod ? `${mod} ` : ""}${road}`.trim();
  } else if (type === "arrive") {
    text = "You have arrived at your destination.";
  } else if (type === "turn") {
    text = `Turn ${mod}${road}`.trim();
  } else {
    text = `${type.charAt(0).toUpperCase()}${type.slice(1)} ${mod}${road}`.trim();
  }
  return {
    instruction: text,
    distanceMeters: Math.round(step.distance || 0),
  };
}

export function PatientNavigationView({
  safePlaces,
  isOnline,
  lang,
  fontScale,
  initialDest,
  onSpeak,
  onNeedHelp,
}: Props) {
  const copy = getPatientCopy(lang);
  const bodyScaleCls =
    fontScale === "xlarge"
      ? "text-body-lg"
      : fontScale === "normal"
      ? "text-body-sm"
      : "text-body-md";

  const homePlace = useMemo(
    () => safePlaces.find((p) => p.is_home) || safePlaces[0] || null,
    [safePlaces]
  );

  const [customDest, setCustomDest] = useState<SafePlace | null>(null);
  const [selectedId, setSelectedId] = useState<string>(initialDest?.id || homePlace?.id || "");
  const [searchText, setSearchText] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<string | null>(null);

  const [gps, setGps] = useState<GpsPoint | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [routeCoords, setRouteCoords] = useState<Array<[number, number]>>([]);
  const [routeSteps, setRouteSteps] = useState<RouteStep[]>([]);
  const [routeSummary, setRouteSummary] = useState<{ distanceM: number; durationMin: number } | null>(
    null
  );

  const activeDest = useMemo(() => {
    if (customDest && selectedId === customDest.id) return customDest;
    return safePlaces.find((p) => p.id === selectedId) || initialDest || homePlace || null;
  }, [customDest, selectedId, safePlaces, initialDest, homePlace]);

  // Live browser GPS watch
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      queueMicrotask(() => setGpsError("GPS location is unavailable on this browser."));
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
          err.message || "Allow location permission so we can show directions from where you are."
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Fetch walking route from OSRM whenever GPS and active destination are available
  useEffect(() => {
    if (!gps || !activeDest || !isOnline) return;
    let cancelled = false;
    async function loadRoute() {
      if (!gps || !activeDest) return;
      try {
        const res = await fetch(
          `https://router.project-osrm.org/route/v1/foot/${gps.lng},${gps.lat};${activeDest.lng},${activeDest.lat}?overview=full&geometries=geojson&steps=true`
        );
        if (!res.ok) return;
        const data = (await res.json()) as OsrmResponse;
        const route = data.routes?.[0];
        if (!route || cancelled) return;
        const coords: Array<[number, number]> = (route.geometry?.coordinates || []).map(
          ([lon, la]) => [la, lon]
        );
        setRouteCoords(coords);
        setRouteSummary({
          distanceM: Math.round(route.distance),
          durationMin: Math.max(1, Math.round(route.duration / 60)),
        });
        const rawSteps = route.legs?.[0]?.steps || [];
        setRouteSteps(rawSteps.map(formatStep));
      } catch {
        // Keep map pin fallback seamlessly if route API fails
      }
    }
    void loadRoute();
    return () => {
      cancelled = true;
    };
  }, [gps, activeDest, isOnline]);

  async function handleSearchDestination(e: FormEvent) {
    e.preventDefault();
    const q = searchText.trim();
    if (!q || !isOnline) return;
    setSearching(true);
    setSearchErr(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`
      );
      if (!res.ok) throw new Error("Could not search maps right now.");
      const hits = (await res.json()) as NominatimHit[];
      if (hits.length === 0) {
        setSearchErr("No matching place found. Try adding a city or landmark name.");
        return;
      }
      const hit = hits[0];
      const place: SafePlace = {
        id: `search-${hit.place_id}`,
        label: hit.display_name.split(",")[0] || q,
        category: "custom",
        address: hit.display_name,
        lat: Number(hit.lat),
        lng: Number(hit.lon),
      };
      setCustomDest(place);
      setSelectedId(place.id);
      setSearchText("");
    } catch (err) {
      setSearchErr(err instanceof Error ? err.message : "Place search failed.");
    } finally {
      setSearching(false);
    }
  }

  const pins = useMemo<MapPin[]>(() => {
    const out: MapPin[] = [];
    if (gps) {
      out.push({
        lat: gps.lat,
        lng: gps.lng,
        label: lang === "hi" ? "आप यहाँ हैं" : "You are here",
        variant: "patient",
      });
    }
    if (activeDest) {
      out.push({
        lat: activeDest.lat,
        lng: activeDest.lng,
        label: activeDest.label,
        variant: activeDest.is_home ? "home" : "destination",
      });
    }
    return out;
  }, [gps, activeDest, lang]);

  const externalMapsUrl = activeDest
    ? `https://www.google.com/maps/dir/?api=1${
        gps ? `&origin=${gps.lat},${gps.lng}` : ""
      }&destination=${activeDest.lat},${activeDest.lng}&travelmode=walking`
    : null;

  return (
    <section className="flex flex-col gap-gutter-md">
      {/* Quick Home & Safe Places Selector */}
      <div className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
          <div className="flex items-center gap-gutter-xs">
            <AppIcon name="home" className="text-[22px] text-primary" />
            <h2 className="font-headline text-headline-md text-on-surface">
              {copy.safePlacesTitle}
            </h2>
          </div>
          {gps ? (
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 bg-tertiary-container rounded-full font-label text-label-sm text-on-tertiary-container">
              <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
              <span>GPS Active</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 bg-secondary-container rounded-full font-label text-label-sm text-on-secondary-container">
              {copy.locatingGpsText}
            </span>
          )}
        </div>

        {safePlaces.length === 0 ? (
          <p className={`font-body ${bodyScaleCls} text-on-surface-muted bg-surface rounded-md p-gutter-md`}>
            {copy.noSafePlacesYet}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            {safePlaces.map((place) => {
              const selected = activeDest?.id === place.id;
              return (
                <button
                  key={place.id}
                  type="button"
                  onClick={() => setSelectedId(place.id)}
                  className={`min-h-[68px] p-gutter-md rounded-xl border text-left flex items-center justify-between gap-gutter-sm transition-colors ${
                    selected
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface text-on-surface border-outline-variant hover:border-primary"
                  }`}
                >
                  <div className="flex items-center gap-gutter-sm min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                        selected ? "bg-surface-elevated/15" : "bg-tertiary-container text-primary"
                      }`}
                    >
                      <AppIcon name={place.is_home ? "home" : "location_on"} className="text-[20px]" />
                    </div>
                    <div className="flex flex-col min-w-0">
                      <span className="font-headline text-headline-sm truncate">{place.label}</span>
                      <span
                        className={`font-body text-body-sm truncate ${
                          selected ? "text-on-primary/85" : "text-on-surface-muted"
                        }`}
                      >
                        {place.address}
                      </span>
                    </div>
                  </div>
                  <AppIcon name="navigation" className="text-[18px] shrink-0" />
                </button>
              );
            })}
          </div>
        )}

        {/* Anywhere Search Input */}
        <form onSubmit={handleSearchDestination} className="flex gap-gutter-xs pt-gutter-xs">
          <input
            type="text"
            disabled={!isOnline || searching}
            placeholder={copy.anywhereSearchPlaceholder}
            aria-label={copy.anywhereSearchPlaceholder}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="flex-1 min-w-0 min-h-[48px] px-gutter-md bg-surface border border-outline-variant rounded-full font-body text-body-md disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!isOnline || searching || !searchText.trim()}
            className="min-h-[48px] px-gutter-lg bg-charcoal text-on-charcoal rounded-full font-label text-label-md inline-flex items-center gap-gutter-xs shrink-0 disabled:opacity-50"
          >
            <AppIcon name="search" className="text-[18px]" />
            <span>{searching ? "..." : copy.anywhereSearchBtn}</span>
          </button>
        </form>
        {searchErr && (
          <p className="font-body text-body-sm text-on-urgent-container bg-urgent-container rounded-sm p-gutter-sm">
            {searchErr}
          </p>
        )}
      </div>

      {gpsError && (
        <div className="bg-secondary-container rounded-md p-gutter-md flex items-center justify-between gap-gutter-sm flex-wrap">
          <p className="font-body text-body-sm text-on-secondary-container">{gpsError}</p>
          <button
            type="button"
            onClick={() => {
              navigator.geolocation?.getCurrentPosition(
                (pos) => {
                  setGps({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                  setGpsError(null);
                },
                (err) => setGpsError(err.message)
              );
            }}
            className="min-h-[40px] px-gutter-md bg-surface-elevated rounded-full font-label text-label-sm text-on-surface"
          >
            Retry GPS
          </button>
        </div>
      )}

      {/* Interactive Live GPS Route Map + Turn-by-Turn Actions */}
      {activeDest && (
        <div className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md sm:p-gutter-lg sanctuary-shadow flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-sm text-primary">
                {activeDest.is_home ? "Taking you Home" : "Destination"}
              </span>
              <h3 className="font-headline text-headline-md text-on-surface truncate">
                {activeDest.label}
              </h3>
              <p className="font-body text-body-sm text-on-surface-muted truncate">
                {activeDest.address}
              </p>
            </div>
            {routeSummary && (
              <div className="px-gutter-md py-gutter-xs bg-tertiary-container rounded-full font-label text-label-md text-on-tertiary-container tabular-nums shrink-0">
                {formatDistance(routeSummary.distanceM)} · ~{routeSummary.durationMin} min walk
              </div>
            )}
          </div>

          <SafePlaceMap
            center={gps ? [gps.lat, gps.lng] : [activeDest.lat, activeDest.lng]}
            pins={pins}
            routeCoords={routeCoords}
            heightClassName="h-72 sm:h-80"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            {externalMapsUrl && (
              <a
                href={externalMapsUrl}
                target="_blank"
                rel="noreferrer"
                className="min-h-[54px] px-gutter-lg bg-primary text-on-primary rounded-full font-label text-label-lg flex items-center justify-center gap-gutter-xs hover:opacity-95"
              >
                <AppIcon name="navigation" className="text-[20px]" />
                <span>{copy.openMapsBtn}</span>
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                const stepsSummary =
                  routeSteps.length > 0
                    ? routeSteps
                        .slice(0, 3)
                        .map((s, i) => `Step ${i + 1}: ${s.instruction}`)
                        .join(". ")
                    : `Head toward ${activeDest.label} at ${activeDest.address}.`;
                const distLine = routeSummary
                  ? `It is ${formatDistance(routeSummary.distanceM)} away, about ${routeSummary.durationMin} minutes walking. `
                  : "";
                onSpeak(`${distLine}${stepsSummary}`);
              }}
              className="min-h-[54px] px-gutter-lg bg-tertiary-container text-on-tertiary-container rounded-full font-label text-label-md flex items-center justify-center gap-gutter-xs"
            >
              <AppIcon name="volume_up" className="text-[20px]" />
              <span>{copy.readAloudBtn}</span>
            </button>
          </div>

          {routeSteps.length > 0 && (
            <div className="bg-surface rounded-md border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
              <h4 className="font-headline text-headline-sm text-on-surface">
                {copy.walkingRouteTitle}
              </h4>
              <ol className="space-y-2 list-decimal pl-5">
                {routeSteps.slice(0, 8).map((step, i) => (
                  <li key={i} className={`font-body ${bodyScaleCls} text-on-surface`}>
                    <span>{step.instruction}</span>
                    {step.distanceMeters > 0 && (
                      <span className="ml-2 font-mono text-mono-sm text-on-surface-muted">
                        ({formatDistance(step.distanceMeters)})
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}

          <button
            type="button"
            onClick={onNeedHelp}
            className="w-full min-h-[48px] px-gutter-lg bg-secondary-container border border-secondary rounded-full font-label text-label-md text-on-secondary-container flex items-center justify-center gap-gutter-xs"
          >
            <AppIcon name="call" className="text-[18px]" />
            <span>I&apos;m still unsure — Call Primary Caregiver</span>
          </button>
        </div>
      )}
    </section>
  );
}
