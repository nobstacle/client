import axios from "axios";

export const ACCESS_RESTRICTED_EVENT = "nobstacle:access-restricted";
export const GEO_COORDS_UPDATED_EVENT = "nobstacle:geo-coords-updated";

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
let globalInterceptorsInstalled = false;

function readCoordsFromStore(storage: Storage | undefined): ClientGeoCoords | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(GPS_STORAGE_KEY);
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
    storage.removeItem(GPS_STORAGE_KEY);
  } catch {
    // Ignore storage access errors (e.g., restricted WebView / private mode)
  }
  return null;
}

function readCoordsFromStorage(): ClientGeoCoords | null {
  if (typeof window === "undefined") return null;
  // Prefer localStorage so coordinates persist across tabs/popups (e.g. /header-only),
  // with sessionStorage fallback for restricted environments.
  return (
    readCoordsFromStore(window.localStorage) ||
    readCoordsFromStore(window.sessionStorage)
  );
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
    const serialized = JSON.stringify(entry);
    try {
      window.localStorage.setItem(GPS_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage errors
    }
    try {
      window.sessionStorage.setItem(GPS_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(
      new CustomEvent<{ lat: number; lng: number }>(GEO_COORDS_UPDATED_EVENT, {
        detail: { lat, lng },
      }),
    );
  }
}

export function clearCachedClientCoords(): void {
  cachedCoords = null;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(GPS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    try {
      window.sessionStorage.removeItem(GPS_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

function getCurrentPositionPromise(
  options: PositionOptions,
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

export async function requestBrowserGeoCoords(): Promise<{
  lat: number;
  lng: number;
}> {
  if (typeof window === "undefined" || !("geolocation" in navigator)) {
    throw new Error("Geolocation is not supported by this browser");
  }

  try {
    const pos = await getCurrentPositionPromise({
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
    const coords = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
    };
    setCachedClientCoords(coords.lat, coords.lng);
    return coords;
  } catch (err: any) {
    // If user explicitly denied permission (code 1), fail immediately without retrying.
    if (err?.code === 1) {
      throw new Error(
        err?.message ||
          "Location permission was denied. Please allow location access in your browser site settings.",
      );
    }

    // On desktop PCs behind corporate Wi-Fi/proxies (e.g. Zscaler), high-accuracy GPS can
    // time out or return POSITION_UNAVAILABLE; retry with standard Wi-Fi/network accuracy.
    try {
      const fallbackPos = await getCurrentPositionPromise({
        enableHighAccuracy: false,
        timeout: 15000,
        maximumAge: 300000,
      });
      const coords = {
        lat: fallbackPos.coords.latitude,
        lng: fallbackPos.coords.longitude,
      };
      setCachedClientCoords(coords.lat, coords.lng);
      return coords;
    } catch (fallbackErr: any) {
      throw new Error(
        fallbackErr?.message ||
          err?.message ||
          "Could not determine your location from the browser.",
      );
    }
  }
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

function getBackendBaseOrigins(): string[] {
  const candidates = [
    process.env.NEXT_PUBLIC_BACKEND_URL,
    process.env.NEXT_PUBLIC_API_URL,
  ];
  const bases: string[] = [];
  for (const raw of candidates) {
    const trimmed = (raw || "").trim().replace(/\/+$/, "");
    if (!trimmed) continue;
    bases.push(trimmed);
    try {
      const parsed = new URL(trimmed);
      if (!bases.includes(parsed.origin)) {
        bases.push(parsed.origin);
      }
    } catch {
      // Ignore relative/invalid URLs
    }
  }
  return bases;
}

function isBackendRequestUrl(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  const bases = getBackendBaseOrigins();
  return bases.some((base) => trimmed.startsWith(base));
}

/**
 * Ensures ALL direct `axios` and `window.fetch` calls targeting our backend API
 * automatically forward cached GPS geofence headers (`x-client-lat`, `x-client-lng`)
 * and surface `403 ACCESS_RESTRICTED` modals cleanly — even on legacy pages that do
 * not go through `nobstacleBackendApiInstance`.
 */
export function installGlobalAccessRestrictionInterceptors(): void {
  if (typeof window === "undefined" || globalInterceptorsInstalled) return;
  globalInterceptorsInstalled = true;

  // 1. Default axios instance interceptor (covers pages using `import axios from "axios"`)
  axios.interceptors.request.use((config) => {
    const fullUrl = config.baseURL
      ? `${String(config.baseURL).replace(/\/+$/, "")}/${String(config.url || "").replace(/^\/+/, "")}`
      : String(config.url || "");

    if (isBackendRequestUrl(fullUrl)) {
      const geoHeaders = getGeoHeadersIfAvailable();
      if (geoHeaders["x-client-lat"] && geoHeaders["x-client-lng"]) {
        if (config.headers && typeof (config.headers as any).set === "function") {
          if (!(config.headers as any).has?.("x-client-lat")) {
            (config.headers as any).set("x-client-lat", geoHeaders["x-client-lat"]);
          }
          if (!(config.headers as any).has?.("x-client-lng")) {
            (config.headers as any).set("x-client-lng", geoHeaders["x-client-lng"]);
          }
        } else {
          config.headers = {
            ...geoHeaders,
            ...(config.headers as any),
          };
        }
      }
    }
    return config;
  });

  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      if (
        error?.response?.status === 403 &&
        error?.response?.data?.code === "ACCESS_RESTRICTED"
      ) {
        notifyAccessRestricted({
          message: error.response.data.message,
          requireGps: Boolean(error.response.data.requireGps),
          detectedIp: error.response.data.detectedIp,
        });
      }
      return Promise.reject(error);
    },
  );

  // 2. Native window.fetch wrapper strictly scoped to our backend API origin
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const targetUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input?.url || "";

    if (!isBackendRequestUrl(targetUrl)) {
      return nativeFetch(input, init);
    }

    let nextInput = input;
    let nextInit = init;

    const geoHeaders = getGeoHeadersIfAvailable();
    if (geoHeaders["x-client-lat"] && geoHeaders["x-client-lng"]) {
      const mergedHeaders = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined),
      );
      if (!mergedHeaders.has("x-client-lat")) {
        mergedHeaders.set("x-client-lat", geoHeaders["x-client-lat"]);
      }
      if (!mergedHeaders.has("x-client-lng")) {
        mergedHeaders.set("x-client-lng", geoHeaders["x-client-lng"]);
      }
      nextInit = { ...init, headers: mergedHeaders };
    }

    const response = await nativeFetch(nextInput, nextInit);

    if (response.status === 403) {
      try {
        const cloned = response.clone();
        const data = await cloned.json();
        if (data?.code === "ACCESS_RESTRICTED") {
          notifyAccessRestricted({
            message: data.message,
            requireGps: Boolean(data.requireGps),
            detectedIp: data.detectedIp,
          });
        }
      } catch {
        // Ignore non-JSON 403 bodies
      }
    }

    return response;
  };
}
