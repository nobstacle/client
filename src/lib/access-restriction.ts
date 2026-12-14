export const ACCESS_RESTRICTED_EVENT = "nobstacle:access-restricted";

export interface AccessRestrictedPayload {
  message?: string;
  requireGps?: boolean;
  detectedIp?: string;
}

export interface ClientGeoCoords {
  lat: number;
  lng: number;
  updatedAt: number;
}

const GPS_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
let cachedCoords: ClientGeoCoords | null = null;

export function getCachedClientCoords(): { lat: number; lng: number } | null {
  if (!cachedCoords) return null;
  if (Date.now() - cachedCoords.updatedAt > GPS_CACHE_TTL_MS) {
    cachedCoords = null;
    return null;
  }
  return { lat: cachedCoords.lat, lng: cachedCoords.lng };
}

export function setCachedClientCoords(lat: number, lng: number): void {
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    cachedCoords = { lat, lng, updatedAt: Date.now() };
  }
}

export function requestBrowserGeoCoords(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("Geolocation is not supported by this browser"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setCachedClientCoords(coords.lat, coords.lng);
        resolve(coords);
      },
      (err) => {
        reject(new Error(err?.message || "Location permission was denied"));
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

export function getGeoHeadersIfAvailable(): Record<string, string> {
  const coords = getCachedClientCoords();
  if (!coords) return {};
  return {
    "x-client-lat": String(coords.lat),
    "x-client-lng": String(coords.lng),
  };
}

export function notifyAccessRestricted(payload: AccessRestrictedPayload): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<AccessRestrictedPayload>(ACCESS_RESTRICTED_EVENT, {
      detail: payload,
    }),
  );
}
