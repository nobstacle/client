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

const GPS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const GPS_STORAGE_KEY = "nobstacle_geo_coords_v1";
let cachedCoords: ClientGeoCoords | null = null;

function readCoordsFromStorage(): ClientGeoCoords | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(GPS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ClientGeoCoords>;
    if (
      typeof parsed?.lat === "number" &&
      typeof parsed?.lng === "number" &&
      typeof parsed?.updatedAt === "number" &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lng) &&
      Date.now() - parsed.updatedAt <= GPS_CACHE_TTL_MS
    ) {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        updatedAt: parsed.updatedAt,
      };
    }
    window.sessionStorage.removeItem(GPS_STORAGE_KEY);
  } catch {
    // Ignore storage access errors (e.g., restricted WebView / private mode)
  }
  return null;
}

export function getCachedClientCoords(): { lat: number; lng: number } | null {
  if (cachedCoords && Date.now() - cachedCoords.updatedAt <= GPS_CACHE_TTL_MS) {
    return { lat: cachedCoords.lat, lng: cachedCoords.lng };
  }

  const fromStorage = readCoordsFromStorage();
  if (fromStorage) {
    cachedCoords = fromStorage;
    return { lat: fromStorage.lat, lng: fromStorage.lng };
  }

  cachedCoords = null;
  return null;
}

export function setCachedClientCoords(lat: number, lng: number): void {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
  const entry: ClientGeoCoords = { lat, lng, updatedAt: Date.now() };
  cachedCoords = entry;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(GPS_STORAGE_KEY, JSON.stringify(entry));
    } catch {
      // Ignore storage errors
    }
  }
}

export function clearCachedClientCoords(): void {
  cachedCoords = null;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(GPS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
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
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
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
