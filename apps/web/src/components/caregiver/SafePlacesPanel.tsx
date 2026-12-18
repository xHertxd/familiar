"use client";

import { AppIcon } from "@/components/AppIcon";
import { FormEvent, useMemo, useState } from "react";
import { SafePlaceMap, type MapPin } from "@/components/maps/SafePlaceMap";
import { apiFetch } from "@/lib/api";
import type { SafePlace } from "@/lib/types";

type Props = {
  patientId: string;
  safePlaces: SafePlace[];
  onRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
};

type NominatimHit = {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
};

function makePlaceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `place-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

export function SafePlacesPanel({
  patientId,
  safePlaces,
  onRefresh,
  onError,
  onNotice,
}: Props) {
  const [label, setLabel] = useState("Home");
  const [category, setCategory] = useState<"home" | "safe_place" | "custom">("home");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState<number>(28.6139);
  const [lng, setLng] = useState<number>(77.209);
  const [isHome, setIsHome] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<NominatimHit[]>([]);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  const mapPins = useMemo<MapPin[]>(() => {
    const existing: MapPin[] = safePlaces.map((p) => ({
      lat: p.lat,
      lng: p.lng,
      label: p.is_home ? `Home · ${p.label}` : p.label,
      variant: p.is_home ? "home" : "destination",
    }));
    existing.push({
      lat,
      lng,
      label: label.trim() ? `Selected · ${label.trim()}` : "Selected Pin",
      variant: "patient",
    });
    return existing;
  }, [safePlaces, lat, lng, label]);

  async function savePlaces(nextPlaces: SafePlace[], notice: string) {
    setSaving(true);
    onError("");
    try {
      await apiFetch(`/caregiver/patients/${patientId}`, {
        method: "PATCH",
        authMode: "caregiver",
        body: JSON.stringify({
          care_preferences: {
            safe_places: nextPlaces,
          },
        }),
      });
      await onRefresh();
      onNotice(notice);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Could not save safe place.");
    } finally {
      setSaving(false);
    }
  }

  function handleUseCurrentGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      onError("GPS geolocation is not supported in this browser.");
      return;
    }
    setLocating(true);
    onError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        if (!address.trim()) {
          setAddress(`${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
        }
        setLocating(false);
        onNotice("Pinned your current GPS location on the map.");
      },
      (err) => {
        setLocating(false);
        onError(err.message || "Unable to read GPS location. Allow location permission.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleAddressSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    onError("");
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`
      );
      if (!res.ok) throw new Error("Address search unavailable right now.");
      const hits = (await res.json()) as NominatimHit[];
      setSearchResults(hits);
      if (hits.length === 0) {
        onNotice("No matching place found. Try a broader address or tap directly on the map.");
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Address search failed.");
    } finally {
      setSearching(false);
    }
  }

  async function handleAddSafePlace(e: FormEvent) {
    e.preventDefault();
    if (!label.trim()) return;
    const newPlace: SafePlace = {
      id: makePlaceId(),
      label: label.trim(),
      category,
      address: address.trim() || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      lat,
      lng,
      is_home: isHome,
    };
    const next = isHome
      ? [...safePlaces.map((p) => ({ ...p, is_home: false })), newPlace]
      : [...safePlaces, newPlace];
    await savePlaces(next, `Saved "${newPlace.label}" for GPS navigation.`);
    setLabel("");
    setAddress("");
    setCategory("safe_place");
    setIsHome(false);
  }

  async function handleSetPrimaryHome(id: string) {
    const next = safePlaces.map((p) => ({ ...p, is_home: p.id === id }));
    await savePlaces(next, "Updated primary Home location.");
  }

  async function handleDeletePlace(id: string) {
    const next = safePlaces.filter((p) => p.id !== id);
    await savePlaces(next, "Removed safe place.");
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[0.95fr_1.05fr] gap-gutter-lg items-start">
      {/* Left: Add / Pin Safe Place Form */}
      <section className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md sm:p-gutter-lg sanctuary-shadow flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h2 className="font-headline text-headline-sm text-on-surface">
            Mark Home &amp; Safe Places (GPS)
          </h2>
          <p className="font-body text-body-sm text-on-surface-muted">
            Search any place, capture your current GPS location, or tap anywhere on the map so your
            loved one can always navigate safely back.
          </p>
        </div>

        {/* Address Search Bar */}
        <form onSubmit={handleAddressSearch} className="flex gap-gutter-xs">
          <input
            type="text"
            placeholder="Search address or landmark..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="flex-1 min-w-0 min-h-[44px] px-gutter-md bg-surface border border-outline-variant rounded-full font-body text-body-sm"
          />
          <button
            type="submit"
            disabled={searching}
            className="min-h-[44px] px-gutter-md bg-charcoal text-on-charcoal rounded-full font-label text-label-sm inline-flex items-center gap-gutter-xs shrink-0 disabled:opacity-50"
          >
            <AppIcon name="search" className="text-[16px]" />
            <span>{searching ? "Finding..." : "Search"}</span>
          </button>
        </form>

        {searchResults.length > 0 && (
          <div className="bg-surface rounded-md border border-outline-variant divide-y divide-outline-variant max-h-48 overflow-y-auto">
            {searchResults.map((hit) => (
              <button
                key={hit.place_id}
                type="button"
                onClick={() => {
                  const parsedLat = Number(hit.lat);
                  const parsedLng = Number(hit.lon);
                  setLat(Number(parsedLat.toFixed(6)));
                  setLng(Number(parsedLng.toFixed(6)));
                  setAddress(hit.display_name);
                  if (!label.trim()) {
                    setLabel(hit.display_name.split(",")[0] || "Safe Place");
                  }
                  setSearchResults([]);
                }}
                className="w-full p-gutter-sm text-left font-body text-body-sm text-on-surface hover:bg-tertiary-container/40"
              >
                {hit.display_name}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          disabled={locating}
          onClick={handleUseCurrentGps}
          className="w-full min-h-[44px] px-gutter-md bg-tertiary-container text-on-tertiary-container rounded-full font-label text-label-md inline-flex items-center justify-center gap-gutter-xs disabled:opacity-50"
        >
          <AppIcon name="my_location" className="text-[18px] text-primary" />
          <span>{locating ? "Reading GPS..." : "Use My Current GPS Location"}</span>
        </button>

        <form onSubmit={handleAddSafePlace} className="flex flex-col gap-gutter-sm border-t border-outline-variant pt-gutter-md">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-xs">
            {(
              [
                { id: "home", text: "Home", homeFlag: true },
                { id: "safe_place", text: "Safe Place", homeFlag: false },
                { id: "custom", text: "Custom", homeFlag: false },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setCategory(opt.id);
                  setIsHome(opt.homeFlag);
                  if (opt.id === "home" && !label.trim()) setLabel("Home");
                }}
                className={`min-h-[40px] rounded-full font-label text-label-sm border transition-colors ${
                  category === opt.id
                    ? "bg-primary text-on-primary border-primary"
                    : "bg-surface text-on-surface border-outline-variant"
                }`}
              >
                {opt.text}
              </button>
            ))}
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface">Place Name *</span>
            <input
              type="text"
              required
              placeholder="e.g., Home, Daughter's House, Park"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="min-h-[44px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
            />
          </label>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface">Address / Landmark</span>
            <input
              type="text"
              placeholder="Street address or landmark note"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="min-h-[44px] px-gutter-md bg-surface border border-outline-variant rounded-sm font-body text-body-md"
            />
          </label>

          <div className="grid grid-cols-2 gap-gutter-xs">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-muted">Latitude</span>
              <input
                type="number"
                step="0.000001"
                value={lat}
                onChange={(e) => setLat(Number(e.target.value))}
                className="min-h-[40px] px-gutter-sm bg-surface border border-outline-variant rounded-sm font-mono text-mono-sm"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-on-surface-muted">Longitude</span>
              <input
                type="number"
                step="0.000001"
                value={lng}
                onChange={(e) => setLng(Number(e.target.value))}
                className="min-h-[40px] px-gutter-sm bg-surface border border-outline-variant rounded-sm font-mono text-mono-sm"
              />
            </label>
          </div>

          <label className="flex items-center gap-gutter-sm pt-gutter-xs cursor-pointer">
            <input
              type="checkbox"
              checked={isHome}
              onChange={(e) => setIsHome(e.target.checked)}
              className="w-5 h-5 accent-primary"
            />
            <span className="font-body text-body-sm text-on-surface">
              Mark as Primary &ldquo;Take Me Home&rdquo; destination
            </span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[48px] bg-primary text-on-primary rounded-full font-label text-label-md disabled:opacity-50"
          >
            {saving ? "Saving..." : "+ Save Safe Place"}
          </button>
        </form>
      </section>

      {/* Right: Interactive Map Picker + Saved Safe Places */}
      <div className="flex flex-col gap-gutter-md">
        <div className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface">
              Tap map to drop pin
            </span>
            <span className="font-mono text-mono-sm text-on-surface-muted tabular-nums">
              {lat.toFixed(4)}, {lng.toFixed(4)}
            </span>
          </div>
          <SafePlaceMap
            center={[lat, lng]}
            pins={mapPins}
            onPickLocation={(newLat, newLng) => {
              setLat(newLat);
              setLng(newLng);
            }}
            heightClassName="h-72 sm:h-80"
          />
        </div>

        <section className="bg-surface-elevated rounded-xl border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
          <h3 className="font-headline text-headline-sm text-on-surface">
            Saved Safe Places ({safePlaces.length})
          </h3>
          {safePlaces.length === 0 ? (
            <p className="font-body text-body-sm text-on-surface-muted">
              No safe places marked yet. Add Home on the left so Patient Mode can guide your loved
              one back if lost.
            </p>
          ) : (
            <div className="divide-y divide-outline-variant">
              {safePlaces.map((place) => (
                <article
                  key={place.id}
                  className="py-gutter-sm first:pt-0 last:pb-0 flex flex-col gap-gutter-xs"
                >
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div className="flex flex-col min-w-0">
                      <div className="flex items-center gap-gutter-xs flex-wrap">
                        {place.is_home && (
                          <span className="px-gutter-sm py-0.5 bg-primary text-on-primary rounded-full font-label text-label-sm">
                            Primary Home
                          </span>
                        )}
                        <span className="font-headline text-label-md text-on-surface">
                          {place.label}
                        </span>
                      </div>
                      <span className="font-body text-body-sm text-on-surface-muted break-words">
                        {place.address}
                      </span>
                    </div>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[34px] px-gutter-sm bg-surface border border-outline-variant rounded-full font-label text-label-sm text-primary inline-flex items-center shrink-0"
                    >
                      Open Maps
                    </a>
                  </div>

                  <div className="flex items-center gap-gutter-xs">
                    {!place.is_home && (
                      <button
                        type="button"
                        onClick={() => void handleSetPrimaryHome(place.id)}
                        className="min-h-[34px] px-gutter-sm bg-tertiary-container rounded-sm font-label text-label-sm text-on-tertiary-container"
                      >
                        Set as Home
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeletePlace(place.id)}
                      className="min-h-[34px] px-gutter-sm bg-urgent-container rounded-sm font-label text-label-sm text-on-urgent-container"
                    >
                      Remove
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
