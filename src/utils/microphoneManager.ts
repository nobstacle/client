"use client";

/**
 * Shared microphone stream & AudioContext lifecycle manager.
 *
 * Solves two platform-specific issues on iPadOS & embedded WebViews (e.g. Neorcha):
 * 1. Standalone iPadOS Safari re-prompts for microphone permission when all tracks
 *    of a MediaStream are stopped (`track.stop()`) and `getUserMedia()` is called again
 *    (e.g. after switching languages or between utterances). Caching the live stream and
 *    muting (`track.enabled = false`) between recordings avoids repeat permission prompts.
 * 2. Embedded iOS WKWebView apps (like Neorcha) are sensitive to complex getUserMedia
 *    constraints, rapid AudioContext creation/close churn, and holding open mic tracks
 *    across idle periods. In embedded WebViews we use plain `{ audio: true }`, hard-stop
 *    tracks once MediaRecorder finishes (`onstop`), and avoid concurrent WebAudio capture.
 */

let cachedStream: MediaStream | null = null;
let sharedAnalyserAudioCtx: AudioContext | null = null;
let pageHideAttached = false;

export function isIOSOrIPadOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  // iPadOS 13+ in desktop mode reports Macintosh with touch points
  return /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
}

export function isEmbeddedWebView(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return false;
  }

  try {
    if (window.self !== window.top) return true;
  } catch {
    return true;
  }

  const ua = navigator.userAgent || "";
  if (/Neorcha|\bwv\b|WebView/i.test(ua)) return true;

  const hasWebkitHandlers = Boolean((window as any).webkit?.messageHandlers);
  if (hasWebkitHandlers) return true;

  // iOS WKWebView omits "Safari/" from UA (unlike standalone Mobile Safari)
  if (isIOSOrIPadOS() && !/Safari/i.test(ua)) {
    return true;
  }

  return false;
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
  if (!cachedStream) return;
  const stream = cachedStream;
  cachedStream = null;

  stream.getTracks().forEach((track) => {
    try {
      track.onended = null;
      track.stop();
    } catch {}
  });
}

export async function acquireMicrophoneStream(options?: {
  forceFresh?: boolean;
}): Promise<MediaStream> {
  attachPageHideCleanup();

  const embedded = isEmbeddedWebView();

  if (!options?.forceFresh && !embedded && hasLiveAudioTrack(cachedStream)) {
    cachedStream.getAudioTracks().forEach((track) => {
      if (track.readyState === "live") {
        track.enabled = true;
      }
    });
    return cachedStream;
  }

  if (options?.forceFresh) {
    stopCachedMicrophoneStream();
  }

  let stream: MediaStream;
  if (embedded) {
    // Embedded WebViews (e.g., Neorcha) work most reliably with plain { audio: true }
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

  if (!embedded) {
    cachedStream = stream;
    stream.getAudioTracks().forEach((track) => {
      track.onended = () => {
        if (cachedStream === stream) {
          cachedStream = null;
        }
      };
    });
  }

  return stream;
}

export function releaseMicrophoneStream(
  stream: MediaStream | null,
  options?: { hardStop?: boolean },
): void {
  if (!stream) return;

  const shouldHardStop = Boolean(options?.hardStop) || isEmbeddedWebView();

  if (shouldHardStop) {
    if (cachedStream === stream) {
      cachedStream = null;
    }
    stream.getTracks().forEach((track) => {
      try {
        track.onended = null;
        track.stop();
      } catch {}
    });
    return;
  }

  // Keep the track alive & muted so standalone iPadOS Safari does not re-prompt
  // for microphone permission on subsequent turns or after changing languages.
  stream.getAudioTracks().forEach((track) => {
    try {
      if (track.readyState === "live") {
        track.enabled = false;
      }
    } catch {}
  });
}

export function getSharedAnalyserAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedAnalyserAudioCtx || sharedAnalyserAudioCtx.state === "closed") {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      sharedAnalyserAudioCtx = new AudioCtx();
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
