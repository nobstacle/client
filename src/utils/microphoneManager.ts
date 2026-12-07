"use client";

/**
 * Shared microphone stream & AudioContext lifecycle manager.
 *
 * Solves two platform-specific issues on iPadOS & embedded WebViews (e.g. Neorcha):
 * 1. Standalone iPadOS Safari / PWA / iOS browsers re-prompt for microphone permission
 *    when all tracks of a MediaStream are stopped (`track.stop()`) and `getUserMedia()`
 *    is called again (e.g. after switching languages or between utterances). Caching the
 *    live stream on globalThis and muting (`track.enabled = false`) between recordings
 *    avoids repeat permission prompts.
 * 2. Embedded iOS WKWebView apps (like Neorcha) are sensitive to complex getUserMedia
 *    constraints, concurrent WebAudio AudioContext + MediaRecorder capture, and holding
 *    open mic tracks across idle periods. In embedded WebViews we use plain `{ audio: true }`,
 *    hard-stop tracks once MediaRecorder finishes (`onstop`), and never allocate WebAudio
 *    AudioContexts concurrently with microphone capture.
 */

const GLOBAL_STREAM_KEY = "__nobstacleCachedMicStream";
const GLOBAL_ACTIVE_STREAM_KEY = "__nobstacleActiveMicStream";
const GLOBAL_ANALYSER_CTX_KEY = "__nobstacleSharedAnalyserCtx";

let cachedStream: MediaStream | null = null;
let activeStreamRef: MediaStream | null = null;
let sharedAnalyserAudioCtx: AudioContext | null = null;
let pendingAcquirePromise: Promise<MediaStream> | null = null;
let pageHideAttached = false;
let micCaptureActiveCount = 0;

export function setMicrophoneCaptureActive(active: boolean): void {
  if (active) {
    micCaptureActiveCount += 1;
  } else {
    micCaptureActiveCount = Math.max(0, micCaptureActiveCount - 1);
  }
}

export function isMicrophoneCaptureActive(): boolean {
  return micCaptureActiveCount > 0 || Boolean(pendingAcquirePromise) || Boolean(getGlobalActiveStream());
}

function getGlobalCachedStream(): MediaStream | null {
  if (cachedStream) return cachedStream;
  if (typeof globalThis !== "undefined") {
    const existing = (globalThis as any)[GLOBAL_STREAM_KEY] as MediaStream | null | undefined;
    if (existing) {
      cachedStream = existing;
      return existing;
    }
  }
  return null;
}

function setGlobalCachedStream(stream: MediaStream | null): void {
  cachedStream = stream;
  if (typeof globalThis !== "undefined") {
    (globalThis as any)[GLOBAL_STREAM_KEY] = stream;
  }
}

function getGlobalActiveStream(): MediaStream | null {
  if (activeStreamRef) return activeStreamRef;
  if (typeof globalThis !== "undefined") {
    const existing = (globalThis as any)[GLOBAL_ACTIVE_STREAM_KEY] as MediaStream | null | undefined;
    if (existing) {
      activeStreamRef = existing;
      return existing;
    }
  }
  return null;
}

function setGlobalActiveStream(stream: MediaStream | null): void {
  activeStreamRef = stream;
  if (typeof globalThis !== "undefined") {
    (globalThis as any)[GLOBAL_ACTIVE_STREAM_KEY] = stream;
  }
}

function hardStopStreamTracks(stream: MediaStream | null): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.onended = null;
      track.stop();
    } catch {}
  });
}

export function isClientRoute(): boolean {
  if (typeof window === "undefined") return false;
  const pathname = window.location?.pathname || "";
  return pathname === "/client" || pathname.startsWith("/client/");
}

export function isIOSOrIPadOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  // iPadOS 13+ in desktop mode reports Macintosh with touch points
  return /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
}

export function isStandalonePWA(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }
  if ((navigator as any).standalone === true) return true;
  try {
    if (window.matchMedia?.("(display-mode: standalone)")?.matches) return true;
  } catch {}
  return false;
}

export function isEmbeddedWebView(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  // 1. Rendered inside an iframe (e.g., Neorcha container or desk wrapper)
  try {
    if (window.self !== window.top) return true;
  } catch {
    return true;
  }

  const ua = navigator.userAgent || "";
  const referrer = typeof document !== "undefined" ? document.referrer || "" : "";

  // 2. Explicit embedded WebView / Neorcha / Cordova / Capacitor / Electron / CEF / WebView2 identifiers
  if (
    /Neorcha|\bwv\b|WebView|Electron|Cordova|Capacitor/i.test(ua) ||
    /neorcha/i.test(referrer) ||
    Boolean((window as any).neorcha) ||
    Boolean((window as any).Neorcha) ||
    Boolean((window as any).Capacitor) ||
    Boolean((window as any).cordova) ||
    Boolean((window as any).Android) ||
    Boolean((window as any).AndroidInterface) ||
    Boolean((window as any).chrome?.webview) ||
    Boolean((window as any).cefSharp) ||
    Boolean((window as any).ReactNativeWebView)
  ) {
    return true;
  }

  // 3. Known standalone iOS browsers (Chrome, Firefox, Edge, Opera) use WKWebView internally
  //    and expose webkit.messageHandlers, so do NOT misclassify them as embedded host apps.
  const isStandaloneIOSBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  if (isStandaloneIOSBrowser) {
    return false;
  }

  // 4. Custom host-app bridge injected by native iOS WKWebView wrappers (e.g. Neorcha).
  //    Checked BEFORE standalone/PWA checks because fullscreen kiosk WebViews often match
  //    (display-mode: fullscreen) or (display-mode: standalone).
  const hasWebkitHandlers = Boolean((window as any).webkit?.messageHandlers);
  if (hasWebkitHandlers) {
    return true;
  }

  // 5. True iOS Home Screen Safari web clips set navigator.standalone === true
  if ((navigator as any).standalone === true) {
    return false;
  }

  // 6. Standalone Mobile Safari includes both "Safari/" and "Version/" in its UA.
  //    iOS WKWebViews omit "Safari/" by default, and wrappers that spoof "Safari/604.1"
  //    typically omit "Version/".
  if (isIOSOrIPadOS() && (!/Safari\//i.test(ua) || !/Version\//i.test(ua))) {
    return true;
  }

  return false;
}

/**
 * Returns true when WebAudio AudioContext (for TTS playback or concurrent
 * AnalyserNode VAD alongside MediaRecorder) must be strictly avoided.
 *
 * Host wrappers like Neorcha can spoof standard Safari/Chrome User-Agents,
 * run top-level (not in an iframe), or run fullscreen, making UA-only detection
 * fallible. On /client, iOS/iPadOS, and embedded WebViews, using plain
 * `{ audio: true }` + native MediaRecorder + HTMLAudioElement eliminates
 * WebKit AVAudioSession / GPUProcess crashes completely.
 */
export function shouldUseSafeAudioPipeline(mode?: "client" | "header"): boolean {
  if (isEmbeddedWebView()) return true;
  if (mode === "client" || isClientRoute()) return true;
  if (isIOSOrIPadOS()) return true;
  return false;
}

/**
 * Only cache & mute a live microphone MediaStream across turns when running in
 * a verified iOS/iPadOS Home Screen Safari PWA (`navigator.standalone === true`),
 * where Safari otherwise re-prompts on every `getUserMedia()` call.
 *
 * In embedded WebViews (e.g. Neorcha — even if it spoofs a Safari/Chrome UA),
 * iframes, and desktop/Android browsers, ALWAYS hard-stop tracks once MediaRecorder
 * finalizes so native audio sessions / hardware capture locks are cleanly released.
 */
export function shouldCacheMicStream(): boolean {
  if (typeof navigator === "undefined") return false;
  if (isEmbeddedWebView()) return false;
  return isIOSOrIPadOS() && (navigator as any).standalone === true;
}

function hasLiveAudioTrack(stream: MediaStream | null): stream is MediaStream {
  if (!stream) return false;
  const tracks = stream.getAudioTracks();
  return tracks.length > 0 && tracks.some((t) => t.readyState === "live");
}

function attachPageHideCleanup() {
  if (typeof window === "undefined" || pageHideAttached) return;
  pageHideAttached = true;

  const cleanup = () => {
    stopCachedMicrophoneStream();
  };

  window.addEventListener("pagehide", cleanup);
  window.addEventListener("beforeunload", cleanup);
}

export function stopCachedMicrophoneStream(): void {
  const cached = getGlobalCachedStream();
  const active = getGlobalActiveStream();
  setGlobalCachedStream(null);
  setGlobalActiveStream(null);

  hardStopStreamTracks(cached);
  if (active && active !== cached) {
    hardStopStreamTracks(active);
  }
}

export async function acquireMicrophoneStream(options?: {
  forceFresh?: boolean;
  safeMode?: boolean;
}): Promise<MediaStream> {
  attachPageHideCleanup();

  const canCache = shouldCacheMicStream();
  const safeMode = Boolean(options?.safeMode) || shouldUseSafeAudioPipeline();
  const existing = getGlobalCachedStream();

  if (!options?.forceFresh && canCache && hasLiveAudioTrack(existing)) {
    existing.getAudioTracks().forEach((track) => {
      if (track.readyState === "live") {
        track.enabled = true;
      }
    });
    setGlobalActiveStream(existing);
    return existing;
  }

  if (options?.forceFresh) {
    stopCachedMicrophoneStream();
  } else if (!canCache) {
    // Ensure no orphaned uncached capture stream is still live before starting a new one
    const active = getGlobalActiveStream();
    if (active && active !== existing) {
      setGlobalActiveStream(null);
      hardStopStreamTracks(active);
    }
  }

  // Deduplicate concurrent getUserMedia calls (e.g. rapid double-tap on kiosk iPad)
  if (pendingAcquirePromise) {
    return pendingAcquirePromise;
  }

  pendingAcquirePromise = (async () => {
    let stream: MediaStream;
    if (safeMode) {
      // Embedded WebViews (e.g., Neorcha) & iOS/client displays work most reliably with plain { audio: true }
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } else {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (constraintErr: any) {
        if (
          constraintErr?.name === "NotAllowedError" ||
          constraintErr?.name === "PermissionDeniedError"
        ) {
          throw constraintErr;
        }
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
    }

    setGlobalActiveStream(stream);

    if (canCache) {
      setGlobalCachedStream(stream);
      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          if (getGlobalCachedStream() === stream) {
            setGlobalCachedStream(null);
          }
          if (getGlobalActiveStream() === stream) {
            setGlobalActiveStream(null);
          }
        };
      });
    } else {
      stream.getAudioTracks().forEach((track) => {
        track.onended = () => {
          if (getGlobalActiveStream() === stream) {
            setGlobalActiveStream(null);
          }
        };
      });
    }

    return stream;
  })();

  try {
    return await pendingAcquirePromise;
  } finally {
    pendingAcquirePromise = null;
  }
}

export function releaseMicrophoneStream(
  stream: MediaStream | null,
  options?: { hardStop?: boolean },
): void {
  if (!stream) return;

  const canCache = shouldCacheMicStream();
  const isLive = hasLiveAudioTrack(stream);
  // Hard-stop everywhere except verified standalone iOS/iPadOS Home Screen PWAs
  // (or when explicitly forced on error/retry or when tracks are already dead).
  const shouldHardStop = !canCache || Boolean(options?.hardStop) || !isLive;

  if (shouldHardStop) {
    if (getGlobalCachedStream() === stream) {
      setGlobalCachedStream(null);
    }
    if (getGlobalActiveStream() === stream) {
      setGlobalActiveStream(null);
    }
    hardStopStreamTracks(stream);
    return;
  }

  // Keep the track alive & muted so standalone iPadOS Safari/PWA does not re-prompt
  // for microphone permission on subsequent turns or after changing languages.
  stream.getAudioTracks().forEach((track) => {
    try {
      if (track.readyState === "live") {
        track.enabled = false;
      }
    } catch {}
  });
}

export function getSharedAnalyserAudioContext(mode?: "client" | "header"): AudioContext | null {
  if (typeof window === "undefined") return null;
  // Never allocate a WebAudio AudioContext on /client, iOS/iPadOS, or embedded WebViews (e.g. Neorcha)
  if (shouldUseSafeAudioPipeline(mode)) return null;

  if (!sharedAnalyserAudioCtx && typeof globalThis !== "undefined") {
    sharedAnalyserAudioCtx = (globalThis as any)[GLOBAL_ANALYSER_CTX_KEY] ?? null;
  }

  if (!sharedAnalyserAudioCtx || sharedAnalyserAudioCtx.state === "closed") {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      sharedAnalyserAudioCtx = new AudioCtx();
      if (typeof globalThis !== "undefined") {
        (globalThis as any)[GLOBAL_ANALYSER_CTX_KEY] = sharedAnalyserAudioCtx;
      }
    } catch {
      return null;
    }
  }

  if (
    sharedAnalyserAudioCtx.state === "suspended" ||
    (sharedAnalyserAudioCtx.state as string) === "interrupted"
  ) {
    sharedAnalyserAudioCtx.resume().catch(() => {});
  }

  return sharedAnalyserAudioCtx;
}

export function suspendSharedAnalyserAudioContext(): void {
  if (sharedAnalyserAudioCtx && sharedAnalyserAudioCtx.state === "running") {
    sharedAnalyserAudioCtx.suspend().catch(() => {});
  }
}
