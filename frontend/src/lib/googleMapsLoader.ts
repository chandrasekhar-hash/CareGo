export type GoogleMapsLoadErrorCode =
  | "missing_api_key"
  | "auth_or_billing_error"
  | "network_error";

export class GoogleMapsLoadError extends Error {
  readonly code: GoogleMapsLoadErrorCode;

  constructor(code: GoogleMapsLoadErrorCode, message: string) {
    super(message);
    this.name = "GoogleMapsLoadError";
    this.code = code;
  }
}

declare global {
  interface Window {
    google?: {
      maps?: any;
    };
    gm_authFailure?: () => void;
    __caregoGoogleMapsCallback?: () => void;
    __caregoMapsAuthFailed?: boolean;
  }
}

let loadPromise: Promise<any> | null = null;
let cachedMapsNamespace: any = null;
const authListeners = new Set<() => void>();

export function getBrowserGoogleMapsApiKey(): string {
  const key = String(import.meta.env.VITE_GOOGLE_MAPS_API_KEY || "").trim();
  if (!key || /^your_.*here$/i.test(key)) return "";
  return key;
}

export function hasBrowserGoogleMapsApiKey(): boolean {
  return getBrowserGoogleMapsApiKey().length > 0;
}

export function subscribeMapsAuthFailure(listener: () => void): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

export function isMapsAuthFailureActive(): boolean {
  return Boolean(typeof window !== "undefined" && window.__caregoMapsAuthFailed);
}

function triggerAuthFailure() {
  if (typeof window === "undefined") return;
  window.__caregoMapsAuthFailed = true;
  for (const fn of authListeners) {
    try {
      fn();
    } catch {
      // ignore subscriber failure
    }
  }
}

export function loadGoogleMapsApi(): Promise<any> {
  if (typeof window === "undefined") {
    return Promise.reject(
      new GoogleMapsLoadError("network_error", "Browser environment required for Google Maps."),
    );
  }

  if (window.__caregoMapsAuthFailed) {
    return Promise.reject(
      new GoogleMapsLoadError(
        "auth_or_billing_error",
        "Google Maps authentication or billing check failed for the browser API key.",
      ),
    );
  }

  if (cachedMapsNamespace?.Map) {
    return Promise.resolve(cachedMapsNamespace);
  }

  if (window.google?.maps?.Map) {
    cachedMapsNamespace = window.google.maps;
    return Promise.resolve(cachedMapsNamespace);
  }

  const apiKey = getBrowserGoogleMapsApiKey();
  if (!apiKey) {
    return Promise.reject(
      new GoogleMapsLoadError(
        "missing_api_key",
        "Browser Google Maps API key (VITE_GOOGLE_MAPS_API_KEY) is not configured.",
      ),
    );
  }

  if (loadPromise) {
    return loadPromise;
  }

  // Install global auth failure hook before loading Google Maps script
  const prevAuthFailure = window.gm_authFailure;
  window.gm_authFailure = () => {
    triggerAuthFailure();
    if (typeof prevAuthFailure === "function") {
      try {
        prevAuthFailure();
      } catch {
        // ignore
      }
    }
  };

  loadPromise = new Promise((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-carego-google-maps="true"]',
    );
    if (existingScript && window.google?.maps?.Map) {
      cachedMapsNamespace = window.google.maps;
      resolve(window.google.maps);
      return;
    }

    const script = existingScript || document.createElement("script");
    script.setAttribute("data-carego-google-maps", "true");
    script.async = true;
    script.defer = true;

    const timeoutId = window.setTimeout(() => {
      loadPromise = null;
      reject(
        new GoogleMapsLoadError(
          "network_error",
          "Timed out while loading Google Maps JavaScript API.",
        ),
      );
    }, 15000);

    window.__caregoGoogleMapsCallback = () => {
      window.clearTimeout(timeoutId);
      if (window.__caregoMapsAuthFailed) {
        loadPromise = null;
        reject(
          new GoogleMapsLoadError(
            "auth_or_billing_error",
            "Google Maps JavaScript API rejected the browser key or requires billing.",
          ),
        );
        return;
      }
      if (window.google?.maps?.Map) {
        cachedMapsNamespace = window.google.maps;
        resolve(window.google.maps);
      } else {
        loadPromise = null;
        reject(
          new GoogleMapsLoadError(
            "network_error",
            "Google Maps script initialized without Map constructor.",
          ),
        );
      }
    };

    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey,
    )}&v=weekly&loading=async&callback=__caregoGoogleMapsCallback`;

    script.addEventListener("error", () => {
      window.clearTimeout(timeoutId);
      loadPromise = null;
      reject(
        new GoogleMapsLoadError(
          "network_error",
          "Failed to download Google Maps JavaScript API.",
        ),
      );
    });

    if (!existingScript) {
      document.head.appendChild(script);
    }
  });

  return loadPromise;
}

export function buildGoogleDirectionsUrl(h: {
  name: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  placeId?: string | null;
}): string {
  const cleanPlaceId = h.placeId && !h.placeId.startsWith("nhp:") && !h.placeId.startsWith("wib:") && !h.placeId.startsWith("hosp-")
    ? h.placeId.replace(/^gplace_/, "")
    : null;

  if (h.latitude !== null && h.longitude !== null) {
    const base = `https://www.google.com/maps/dir/?api=1&destination=${h.latitude},${h.longitude}`;
    return cleanPlaceId ? `${base}&destination_place_id=${encodeURIComponent(cleanPlaceId)}` : base;
  }

  const query = encodeURIComponent(`${h.name}, ${h.city}, India`);
  return cleanPlaceId
    ? `https://www.google.com/maps/search/?api=1&query=${query}&query_place_id=${encodeURIComponent(cleanPlaceId)}`
    : `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function buildGooglePlaceUrl(h: {
  name: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  placeId?: string | null;
  googleMapsUri?: string | null;
}): string {
  if (h.googleMapsUri && /^https?:\/\//i.test(h.googleMapsUri)) {
    return h.googleMapsUri;
  }
  const cleanPlaceId = h.placeId && !h.placeId.startsWith("nhp:") && !h.placeId.startsWith("wib:") && !h.placeId.startsWith("hosp-")
    ? h.placeId.replace(/^gplace_/, "")
    : null;
  const query = encodeURIComponent(
    h.latitude !== null && h.longitude !== null
      ? `${h.latitude},${h.longitude}`
      : `${h.name}, ${h.city}, India`,
  );
  return cleanPlaceId
    ? `https://www.google.com/maps/search/?api=1&query=${query}&query_place_id=${encodeURIComponent(cleanPlaceId)}`
    : `https://www.google.com/maps/search/?api=1&query=${query}`;
}
