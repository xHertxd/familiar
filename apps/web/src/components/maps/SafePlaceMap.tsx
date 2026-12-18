"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type LType from "leaflet";

export type MapPin = {
  lat: number;
  lng: number;
  label: string;
  variant: "patient" | "home" | "destination";
};

type Props = {
  center?: [number, number];
  zoom?: number;
  pins?: MapPin[];
  routeCoords?: Array<[number, number]>;
  onPickLocation?: (lat: number, lng: number) => void;
  heightClassName?: string;
};

export function SafePlaceMap({
  center = [28.6139, 77.209],
  zoom = 15,
  pins = [],
  routeCoords = [],
  onPickLocation,
  heightClassName = "h-72 sm:h-80",
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const layerGroupRef = useRef<LType.LayerGroup | null>(null);
  const leafletRef = useRef<typeof LType | null>(null);
  const onPickRef = useRef(onPickLocation);
  const initialViewRef = useRef({ center, zoom });

  useEffect(() => {
    onPickRef.current = onPickLocation;
  }, [onPickLocation]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;
      leafletRef.current = L;

      const map = L.map(containerRef.current, {
        center: initialViewRef.current.center,
        zoom: initialViewRef.current.zoom,
        zoomControl: true,
        attributionControl: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;

      map.on("click", (ev: LType.LeafletMouseEvent) => {
        if (onPickRef.current) {
          onPickRef.current(Number(ev.latlng.lat.toFixed(6)), Number(ev.latlng.lng.toFixed(6)));
        }
      });
    }
    void init();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!L || !map || !group) return;

    group.clearLayers();

    const boundsPoints: Array<[number, number]> = [];

    if (routeCoords.length > 1) {
      const poly = L.polyline(routeCoords, {
        color: "#174C45",
        weight: 6,
        opacity: 0.9,
      }).addTo(group);
      poly.getLatLngs().forEach((pt) => {
        const ll = pt as LType.LatLng;
        boundsPoints.push([ll.lat, ll.lng]);
      });
    }

    for (const pin of pins) {
      boundsPoints.push([pin.lat, pin.lng]);
      const bg =
        pin.variant === "patient"
          ? "#174C45"
          : pin.variant === "home"
          ? "#C58D50"
          : "#292F2D";
      const ring = pin.variant === "patient" ? "box-shadow:0 0 0 6px rgba(23,76,69,0.25);" : "";
      const icon = L.divIcon({
        className: "",
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        html: `<div style="width:24px;height:24px;border-radius:9999px;background:${bg};border:3px solid #FFFFFF;${ring}"></div>`,
      });
      const marker = L.marker([pin.lat, pin.lng], { icon }).addTo(group);
      marker.bindTooltip(pin.label, {
        permanent: true,
        direction: "top",
        offset: [0, -12],
      });
    }

    if (boundsPoints.length > 1) {
      map.fitBounds(boundsPoints, { padding: [36, 36], maxZoom: 16 });
    } else if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], zoom);
    } else {
      map.setView(center, zoom);
    }
  }, [pins, routeCoords, center, zoom]);

  return (
    <div
      className={`w-full ${heightClassName} rounded-xl overflow-hidden border border-outline-variant bg-surface relative z-0`}
    >
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
}
