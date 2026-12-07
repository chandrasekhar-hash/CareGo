import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ExternalLink, MapPin } from "lucide-react";
import {
  buildGoogleDirectionsUrl,
  isMapsAuthFailureActive,
  loadGoogleMapsApi,
  subscribeMapsAuthFailure,
} from "../lib/googleMapsLoader";

export interface MapHospitalPoint {
  id: string;
  placeId?: string | null;
  name: string;
  city: string;
  state: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  hospitalType: string | null;
  rating: number | null;
  ratingSource: string;
  reviewCount?: number | null;
  openNow?: boolean | null;
  googleMapsUri?: string | null;
}

export const buildDirectionsUrl = buildGoogleDirectionsUrl;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function createPinIcon(maps: any, selected: boolean) {
  const fill = selected ? "#F7941E" : "#087F7D";
  const scale = selected ? 1.25 : 1.0;
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40">
      <path d="M16 1C8.27 1 2 7.27 2 15c0 10.5 14 23 14 23s14-12.5 14-23C30 7.27 23.73 1 16 1z"
            fill="${fill}" stroke="#ffffff" stroke-width="2.5"/>
      <circle cx="16" cy="15" r="5" fill="#ffffff"/>
    </svg>
  `.trim();

  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new maps.Size(28 * scale, 35 * scale),
    anchor: new maps.Point(14 * scale, 35 * scale),
  };
}

function createClusterIcon(maps: any, count: number) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="42" height="42" viewBox="0 0 42 42">
      <circle cx="21" cy="21" r="18" fill="#075F5E" stroke="#ffffff" stroke-width="3"/>
      <text x="21" y="25" text-anchor="middle" font-family="Inter, sans-serif" font-size="13" font-weight="700" fill="#ffffff">${count}</text>
    </svg>
  `.trim();
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
    scaledSize: new maps.Size(38, 38),
    anchor: new maps.Point(19, 19),
  };
}

interface MarkerClusterGroup {
  lat: number;
  lng: number;
  items: Array<MapHospitalPoint & { latitude: number; longitude: number }>;
}

function buildSpatialClusters(
  points: Array<MapHospitalPoint & { latitude: number; longitude: number }>,
  zoom: number,
): MarkerClusterGroup[] {
  // Cluster only when dense (> 12 points) and zoomed out
  if (points.length <= 12 || zoom >= 13) {
    return points.map((p) => ({ lat: p.latitude, lng: p.longitude, items: [p] }));
  }
  const cellDeg = zoom <= 6 ? 0.8 : zoom <= 9 ? 0.18 : 0.04;
  const buckets = new Map<string, Array<MapHospitalPoint & { latitude: number; longitude: number }>>();
  for (const p of points) {
    const gx = Math.round(p.latitude / cellDeg);
    const gy = Math.round(p.longitude / cellDeg);
    const key = `${gx}:${gy}`;
    const list = buckets.get(key) || [];
    list.push(p);
    buckets.set(key, list);
  }
  return [...buckets.values()].map((items) => ({
    lat: items.reduce((s, x) => s + x.latitude, 0) / items.length,
    lng: items.reduce((s, x) => s + x.longitude, 0) / items.length,
    items,
  }));
}

export function HospitalMap({
  hospitals,
  height = 460,
  selectedHospitalId = null,
  focusedHospitalId = null,
  cityCenter = null,
  onHighlightHospital,
  onSelectHospital,
}: {
  hospitals: MapHospitalPoint[];
  height?: number;
  selectedHospitalId?: string | null;
  focusedHospitalId?: string | null;
  cityCenter?: { lat: number; lng: number } | null;
  onHighlightHospital?: (id: string) => void;
  onSelectHospital?: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const infoWindowRef = useRef<any>(null);
  const markersRef = useRef<Map<string, any>>(new Map());
  const clusterMarkersRef = useRef<any[]>([]);
  const [mapsApi, setMapsApi] = useState<any>(null);
  const [mapError, setMapError] = useState<string | null>(
    isMapsAuthFailureActive()
      ? "Google Maps interactive view is unavailable because the API key or billing check failed."
      : null,
  );
  const [zoomLevel, setZoomLevel] = useState<number>(11);

  const geocoded = useMemo(
    () =>
      hospitals.filter(
        (h): h is MapHospitalPoint & { latitude: number; longitude: number } =>
          typeof h.latitude === "number" &&
          Number.isFinite(h.latitude) &&
          typeof h.longitude === "number" &&
          Number.isFinite(h.longitude),
      ),
    [hospitals],
  );

  // Load Google Maps JavaScript API once
  useEffect(() => {
    let cancelled = false;

    const unsubscribe = subscribeMapsAuthFailure(() => {
      if (!cancelled) {
        setMapError(
          "Google Maps rejected the browser key or requires billing/referrer authorization. Showing coordinate fallback below.",
        );
      }
    });

    loadGoogleMapsApi()
      .then((maps) => {
        if (!cancelled) {
          setMapsApi(maps);
          setMapError(null);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setMapError(
            err.message || "Google Maps could not be initialized. Use the fallback links below.",
          );
        }
      });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // Initialize Map instance
  useEffect(() => {
    if (!mapsApi || !containerRef.current || mapRef.current) return;

    const defaultCenter = cityCenter || { lat: 21.1458, lng: 79.0882 };
    const map = new mapsApi.Map(containerRef.current, {
      center: defaultCenter,
      zoom: cityCenter ? 11 : 5,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
      zoomControl: true,
      clickableIcons: false,
      gestureHandling: "cooperative",
    });

    const infoWindow = new mapsApi.InfoWindow({ maxWidth: 300 });
    mapRef.current = map;
    infoWindowRef.current = infoWindow;

    const zoomListener = map.addListener("zoom_changed", () => {
      const nextZoom = map.getZoom();
      if (typeof nextZoom === "number") {
        setZoomLevel(nextZoom);
      }
    });

    return () => {
      if (zoomListener && typeof zoomListener.remove === "function") {
        zoomListener.remove();
      }
      infoWindow.close();
      mapRef.current = null;
      infoWindowRef.current = null;
    };
  }, [mapsApi]);

  function openHospitalInfoWindow(h: MapHospitalPoint & { latitude: number; longitude: number }, marker: any) {
    const infoWindow = infoWindowRef.current;
    const map = mapRef.current;
    if (!infoWindow || !map) return;

    const directionsUrl = buildGoogleDirectionsUrl(h);
    const addrText = escapeHtml(h.address || `${h.city}${h.state ? `, ${h.state}` : ""}`);
    const ratingHtml =
      h.rating !== null
        ? `<div style="margin:5px 0;font-size:12px;color:#075F5E;font-weight:600;">★ ${h.rating.toFixed(1)}${h.reviewCount ? ` (${h.reviewCount.toLocaleString()} reviews)` : ""} · ${escapeHtml(h.ratingSource)}</div>`
        : `<div style="margin:5px 0;font-size:12px;color:#5a7482;">Rating: Not available</div>`;
    const openBadge =
      typeof h.openNow === "boolean"
        ? `<span style="display:inline-block;margin-bottom:6px;padding:2px 8px;border-radius:99px;font-size:11px;font-weight:600;background:${h.openNow ? "#e8f7f1" : "#f4f6f7"};color:${h.openNow ? "#0d6e4c" : "#5a7482"};">${h.openNow ? "Open now" : "Closed now"}</span>`
        : "";

    const contentDiv = document.createElement("div");
    contentDiv.style.minWidth = "220px";
    contentDiv.style.maxWidth = "270px";
    contentDiv.style.fontFamily = "Inter, system-ui, sans-serif";
    contentDiv.innerHTML = `
      <strong style="display:block;font-size:14px;color:#112d3a;margin-bottom:4px;line-height:1.3;">${escapeHtml(h.name)}</strong>
      ${openBadge}
      <div style="font-size:12px;color:#4f6875;line-height:1.45;">${addrText}</div>
      ${ratingHtml}
      <div style="display:flex;gap:12px;margin-top:8px;font-size:12px;font-weight:600;">
        <a href="${directionsUrl}" target="_blank" rel="noopener noreferrer" style="color:#087F7D;text-decoration:underline;">Directions ↗</a>
        ${onSelectHospital ? `<button type="button" data-hospital-id="${escapeHtml(h.id)}" style="border:0;background:none;padding:0;color:#d9780a;font-weight:700;cursor:pointer;text-decoration:underline;">View Details →</button>` : ""}
      </div>
    `;

    const detailsBtn = contentDiv.querySelector("button[data-hospital-id]");
    if (detailsBtn && onSelectHospital) {
      detailsBtn.addEventListener("click", () => onSelectHospital(h.id));
    }

    infoWindow.setContent(contentDiv);
    infoWindow.open({ map, anchor: marker });
  }

  // Render markers and fit bounds when geocoded list changes
  useEffect(() => {
    const map = mapRef.current;
    if (!mapsApi || !map) return;

    // Clear previous markers
    for (const marker of markersRef.current.values()) {
      marker.setMap(null);
    }
    markersRef.current.clear();
    for (const cMarker of clusterMarkersRef.current) {
      cMarker.setMap(null);
    }
    clusterMarkersRef.current = [];
    infoWindowRef.current?.close();

    if (geocoded.length === 0) {
      if (cityCenter) {
        map.setCenter(cityCenter);
        map.setZoom(11);
      } else {
        map.setCenter({ lat: 21.1458, lng: 79.0882 });
        map.setZoom(5);
      }
      return;
    }

    const clusters = buildSpatialClusters(geocoded, zoomLevel);
    const bounds = new mapsApi.LatLngBounds();

    for (const h of geocoded) {
      bounds.extend({ lat: h.latitude, lng: h.longitude });
    }

    for (const group of clusters) {
      if (group.items.length === 1 || group.items.some((i) => i.id === selectedHospitalId)) {
        for (const h of group.items) {
          const isSelected = h.id === selectedHospitalId;
          const marker = new mapsApi.Marker({
            position: { lat: h.latitude, lng: h.longitude },
            map,
            title: h.name,
            icon: createPinIcon(mapsApi, isSelected),
            zIndex: isSelected ? 999 : 10,
          });
          marker.addListener("click", () => {
            onHighlightHospital?.(h.id);
            openHospitalInfoWindow(h, marker);
          });
          markersRef.current.set(h.id, marker);
        }
      } else {
        const cMarker = new mapsApi.Marker({
          position: { lat: group.lat, lng: group.lng },
          map,
          title: `${group.items.length} hospitals in this area`,
          icon: createClusterIcon(mapsApi, group.items.length),
          zIndex: 50,
        });
        cMarker.addListener("click", () => {
          const groupBounds = new mapsApi.LatLngBounds();
          for (const item of group.items) {
            groupBounds.extend({ lat: item.latitude, lng: item.longitude });
          }
          map.fitBounds(groupBounds, 40);
        });
        clusterMarkersRef.current.push(cMarker);
      }
    }

    if (!focusedHospitalId) {
      if (geocoded.length === 1) {
        map.setCenter({ lat: geocoded[0].latitude, lng: geocoded[0].longitude });
        map.setZoom(14);
      } else {
        map.fitBounds(bounds, 48);
      }
    }
  }, [mapsApi, geocoded, zoomLevel]);

  // Update selected marker highlight without resetting map zoom
  useEffect(() => {
    if (!mapsApi || markersRef.current.size === 0) return;
    for (const [id, marker] of markersRef.current.entries()) {
      const isSelected = id === selectedHospitalId;
      marker.setIcon(createPinIcon(mapsApi, isSelected));
      marker.setZIndex(isSelected ? 999 : 10);
    }
  }, [mapsApi, selectedHospitalId]);

  // Focus specific hospital when user clicks "View on Map" in list
  useEffect(() => {
    if (!mapsApi || !mapRef.current || !focusedHospitalId) return;
    const target = geocoded.find((h) => h.id === focusedHospitalId);
    const marker = markersRef.current.get(focusedHospitalId);
    if (!target) return;

    mapRef.current.panTo({ lat: target.latitude, lng: target.longitude });
    if ((mapRef.current.getZoom() || 0) < 13) {
      mapRef.current.setZoom(14);
    }
    if (marker) {
      openHospitalInfoWindow(target, marker);
    }
  }, [mapsApi, focusedHospitalId, geocoded]);

  return (
    <div className="hospital-map-shell">
      <div className="hospital-map-status">
        <span>
          Map markers: <b>{geocoded.length}</b> of <b>{hospitals.length}</b> listed hospitals
          pinned
        </span>
        <span>Powered by Google Maps</span>
      </div>

      {mapError ? (
        <div
          className="hospital-map-fallback"
          style={{ minHeight: `${Math.min(height, 360)}px` }}
          role="region"
          aria-label="Map fallback view"
        >
          <div className="map-fallback-header">
            <AlertTriangle size={20} color="#d9780a" />
            <div>
              <strong>Interactive Google Map temporarily unavailable</strong>
              <p>{mapError}</p>
            </div>
          </div>

          {geocoded.length > 0 && (
            <div className="map-fallback-links">
              <small>Open hospital coordinates directly in Google Maps:</small>
              <ul>
                {geocoded.slice(0, 6).map((h) => (
                  <li key={h.id}>
                    <span>
                      <MapPin size={13} /> {h.name} ({h.city})
                    </span>
                    <a
                      href={buildGoogleDirectionsUrl(h)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Open in Google Maps <ExternalLink size={12} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <div
          ref={containerRef}
          className="hospital-map-canvas"
          style={{ height: `${height}px` }}
          aria-label="Interactive Google Map of hospital locations"
        />
      )}
    </div>
  );
}
