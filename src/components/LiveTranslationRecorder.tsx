"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  uploadControllerUploadLiveTranslationFile,
  useCompanyControllerGetCompany,
} from "../lib/client/api";
import { useSocketContext } from "../context/SocketContextProvider";
import { useMessageStore } from "../lib/zustand/store/messageStore";
import { useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { MicIcon } from "./icons/MicIcon";
import { Spinner } from "./Spinner";
import { message as antMessage } from "antd";
import { translatedAudioPlayer } from "../utils/audioPlayer";
import {
  acquireMicrophoneStream,
  getSharedAnalyserAudioContext,
  isIOSOrIPadOS,
  releaseMicrophoneStream,
  setMicrophoneCaptureActive,
  shouldCacheMicStream,
  shouldUseSafeAudioPipeline,
  suspendSharedAnalyserAudioContext,
} from "../utils/microphoneManager";

type LiveTranslationRecorderProps = {
  mode?: "client" | "header";
  activeLangCode?: string;
  station?: number;
  onTranscription?: (text: string) => void;
};

// Voice Activity Detection (VAD) tuning constants
const SPEECH_RMS_THRESHOLD = 0.022; // RMS amplitude threshold for active voice
const SPEECH_MIN_ACTIVE_MS = 200; // Minimum voiced duration to count as real speech
const SILENCE_TIMEOUT_MS = 5000; // Auto-stop recording if user stops speaking for 5s (or stays silent for 5s)
const EMBEDDED_MAX_RECORDING_MS = 20000; // Safety auto-stop cap in embedded WebViews (e.g. Neorcha)

const LiveTranslationRecorder: React.FC<LiveTranslationRecorderProps> = ({
  mode = "header",
  activeLangCode,
  station,
  onTranscription,
}) => {
  const [recording, setRecording] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [inFlightCount, setInFlightCount] = useState(0);

  const recordingRef = useRef(false);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mimeTypeRef = useRef<string>("");
  const mediaSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const fallbackMaxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // VAD & Silence tracking refs
  const recordingStartTimeRef = useRef<number>(0);
  const lastSpeechTimeRef = useRef<number>(0);
  const accumulatedVoicedMsRef = useRef<number>(0);
  const hasSpeechRef = useRef<boolean>(false);
  const shouldSendAudioRef = useRef<boolean>(true);
  const lastFrameTimeRef = useRef<number>(0);

  const { emitSendMessage, socketConnected } = useSocketContext();
  const { data: sessionData } = useSession();
  const params = useSearchParams();
  const { data: companyData } = useCompanyControllerGetCompany();
  const [isInitialized, setIsInitialized] = useState(false);
  const captureGuardActiveRef = useRef(false);

  const setCaptureGuard = useCallback((active: boolean) => {
    if (captureGuardActiveRef.current === active) return;
    captureGuardActiveRef.current = active;
    setMicrophoneCaptureActive(active);
  }, []);

  const getTargetStation = useCallback((): number => {
    if (station !== undefined && station !== null) {
      const parsed = Number(station);
      if (Number.isFinite(parsed) && parsed >= 1) return Math.floor(parsed);
    }
    const fromParams = Number(params?.get("station") ?? 1);
    return Number.isFinite(fromParams) && fromParams >= 1 ? Math.floor(fromParams) : 1;
  }, [station, params]);

  useEffect(() => {
    const hasSupport =
      typeof window !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";

    setIsInitialized(hasSupport);
  }, []);

  function getSupportedMimeTypes() {
    // On iOS/iPadOS Safari & WKWebView, prefer audio/mp4 (native MediaRecorder format)
    const possibleTypes = isIOSOrIPadOS()
      ? [
          "audio/mp4",
          "audio/webm;codecs=opus",
          "audio/webm",
          "audio/ogg;codecs=opus",
          "audio/wav",
          "",
        ]
      : [
          "audio/webm;codecs=opus",
          "audio/ogg;codecs=opus",
          "audio/webm",
          "audio/ogg",
          "audio/mp4",
          "audio/wav",
          "audio/mp3",
          "",
        ];

    return possibleTypes.filter((type) => {
      if (type === "") return true;
      try {
        return typeof MediaRecorder.isTypeSupported === "function"
          ? MediaRecorder.isTypeSupported(type)
          : false;
      } catch {
        return false;
      }
    });
  }

  const cleanupMonitoring = useCallback(() => {
    if (fallbackMaxTimerRef.current) {
      clearTimeout(fallbackMaxTimerRef.current);
      fallbackMaxTimerRef.current = null;
    }

    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    if (mediaSourceRef.current) {
      try {
        mediaSourceRef.current.disconnect();
      } catch {}
      mediaSourceRef.current = null;
    }

    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {}
      analyserRef.current = null;
    }

    suspendSharedAnalyserAudioContext();
    setAudioLevel(0);
  }, []);

  const releaseActiveStream = useCallback((hardStop = false) => {
    if (stopFallbackTimerRef.current) {
      clearTimeout(stopFallbackTimerRef.current);
      stopFallbackTimerRef.current = null;
    }

    if (streamRef.current) {
      const activeStream = streamRef.current;
      streamRef.current = null;
      releaseMicrophoneStream(activeStream, { hardStop });
    }

    translatedAudioPlayer.setMicCapturing(false);
    setCaptureGuard(false);
  }, [setCaptureGuard]);

  const getActiveLangCode = useCallback((): string => {
    const store = useMessageStore.getState();
    const targetStation = getTargetStation();
    const stationLang =
      store.receivedLangCodeByStation[targetStation] || store.receivedLangCode;
    const fromParams = params?.get("lang");
    const fromLocal =
      typeof window !== "undefined"
        ? localStorage.getItem(`lang-code-station-${targetStation}`) ||
          localStorage.getItem("lang-code")
        : null;

    if (mode === "header") {
      // In header mode (Admin speaking), target language is the Client's active station language
      if (activeLangCode) return activeLangCode;
      return fromParams || stationLang || fromLocal || companyData?.defaultLangCode || "en";
    }

    // In client mode (Guest speaking), prioritize live store/prop so mid-chat language changes take effect immediately
    if (activeLangCode) return activeLangCode;
    return stationLang || fromParams || fromLocal || companyData?.defaultLangCode || "en";
  }, [mode, activeLangCode, getTargetStation, params, companyData]);

  const sendAudioForLiveTranslationRef = useRef<(audioBlob: Blob) => Promise<void>>(async () => {});

  const buildAudioUploadFile = (blob: Blob): Blob => {
    try {
      if (typeof File !== "undefined") {
        const mime = (blob.type || "").toLowerCase();
        const ext = mime.includes("mp4") || mime.includes("m4a")
          ? "mp4"
          : mime.includes("ogg")
            ? "ogg"
            : mime.includes("wav")
              ? "wav"
              : mime.includes("mpeg") || mime.includes("mp3")
                ? "mp3"
                : "webm";
        return new File([blob], `live-translation.${ext}`, {
          type: blob.type || (ext === "mp4" ? "audio/mp4" : "audio/webm"),
        });
      }
    } catch {}
    return blob;
  };

  const sendAudioForLiveTranslation = async (audioBlob: Blob) => {
    const langCode = getActiveLangCode();
    const adminLangCode = companyData?.defaultLangCode || "en";
    if (audioBlob.size < 200) return;

    setInFlightCount((c) => c + 1);
    try {
      const uploadPayload = buildAudioUploadFile(audioBlob);
      const accessToken = sessionData?.user?.backendTokens?.at;
      const res = await uploadControllerUploadLiveTranslationFile(
        { file: uploadPayload, langCode },
        {
          params: { mode, adminLangCode },
          ...(accessToken
            ? { headers: { Authorization: `Bearer ${accessToken}` } }
            : {}),
        },
      );

      const transcript = res?.transcription?.trim();

      if (transcript) {
        if (onTranscription) {
          onTranscription(transcript);
        }
        if (!socketConnected) {
          antMessage.error("Not connected. Please try again.");
          return;
        }

        const targetStation = getTargetStation();
        const latestLangCode = getActiveLangCode();

        emitSendMessage({
          message: transcript,
          station: targetStation,
          refType: "ChatMessage",
          langCode: latestLangCode,
          adminLangCode,
          isLiveTranslation: true,
          senderMode: mode,
          adminMessage: res.adminMessage,
          clientMessage: res.clientMessage,
          // Avoid sending duplicate base64 audioUrl alongside adminAudioUrl/clientAudioUrl
          // so Socket.IO frames stay small and well under maxHttpBufferSize.
          audioUrl:
            res.adminAudioUrl || res.clientAudioUrl ? undefined : res.audioUrl,
          adminAudioUrl: res.adminAudioUrl,
          clientAudioUrl: res.clientAudioUrl,
        });
      }
    } catch (error: any) {
      console.error("[LiveTranslationMic] Live translation error:", error);
      if (error?.response?.status === 401) {
        antMessage.error("Session expired. Please refresh the page.");
      } else {
        antMessage.error("Translation request failed. Please try again.");
      }
    } finally {
      setInFlightCount((c) => Math.max(0, c - 1));
    }
  };

  sendAudioForLiveTranslationRef.current = sendAudioForLiveTranslation;

  const stopRecording = useCallback(
    (commitAudio = true, reason: string = "user_stopped") => {
      const hasActiveRecorder = Boolean(mediaRecorderRef.current);
      if (!recordingRef.current && !hasActiveRecorder && !streamRef.current) return;

      recordingRef.current = false;
      setRecording(false);
      shouldSendAudioRef.current = commitAudio;

      if (reason === "silence_timeout") {
        antMessage.info("Finished speaking (5s silence)", 2);
      } else if (reason === "no_speech_timeout") {
        antMessage.info("No speech detected (5s silence)", 2);
      }

      // Stop timers and WebAudio monitoring first, WITHOUT stopping MediaStream tracks
      // synchronously before MediaRecorder.onstop fires (stopping tracks before onstop
      // can crash WebKit/WKWebView while finalizing the audio container).
      cleanupMonitoring();

      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;

      if (recorder && recorder.state !== "inactive") {
        const shouldHardStop = reason === "mic_error" || !shouldCacheMicStream();
        // Safety fallback in case a WebView never fires onstop
        stopFallbackTimerRef.current = setTimeout(() => {
          releaseActiveStream(shouldHardStop);
        }, 1500);

        try {
          recorder.stop();
        } catch (e) {
          console.warn("[LiveTranslationMic] Error stopping recorder:", e);
          releaseActiveStream(shouldHardStop);
        }
      } else {
        releaseActiveStream(reason === "mic_error" || !shouldCacheMicStream());
      }
    },
    [cleanupMonitoring, releaseActiveStream],
  );

  const monitorAudioAndVad = (stream: MediaStream, safeMode: boolean) => {
    // On /client, iOS/iPadOS, and embedded WebViews (e.g., Neorcha WKWebView),
    // simultaneously attaching the live microphone MediaStream to both MediaRecorder
    // and WebAudio createMediaStreamSource can crash WebKit's media/WebContent process
    // and kill the session. Use safe click-to-talk with a max duration cap instead.
    if (safeMode) {
      hasSpeechRef.current = true;
      fallbackMaxTimerRef.current = setTimeout(() => {
        if (recordingRef.current) stopRecording(true, "max_duration");
      }, EMBEDDED_MAX_RECORDING_MS);
      return;
    }

    try {
      const audioContext = getSharedAnalyserAudioContext(mode);
      if (!audioContext) {
        hasSpeechRef.current = true;
        fallbackMaxTimerRef.current = setTimeout(() => {
          if (recordingRef.current) stopRecording(true, "max_duration");
        }, 30000);
        return;
      }

      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.3;
      analyserRef.current = analyser;

      const source = audioContext.createMediaStreamSource(stream);
      mediaSourceRef.current = source;
      source.connect(analyser);

      // Use getByteTimeDomainData (universally supported across all Safari/WebKit versions)
      const byteData = new Uint8Array(analyser.fftSize);
      lastFrameTimeRef.current = performance.now();

      const updateLoop = () => {
        if (!analyserRef.current || !recordingRef.current) return;

        const now = performance.now();
        const dt = Math.min(100, Math.max(0, now - lastFrameTimeRef.current));
        lastFrameTimeRef.current = now;

        // Acoustic Echo Suppression:
        // If translated audio is actively playing through the device speakers,
        // suppress mic input so it doesn't transcribe speaker output in a loop
        if (translatedAudioPlayer.getIsPlaying()) {
          setAudioLevel(0);
          animationFrameRef.current = requestAnimationFrame(updateLoop);
          return;
        }

        analyserRef.current.getByteTimeDomainData(byteData);
        let sumSquares = 0;
        for (let i = 0; i < byteData.length; i++) {
          const sample = (byteData[i] - 128) / 128;
          sumSquares += sample * sample;
        }
        const rms = Math.sqrt(sumSquares / byteData.length);
        const normalizedLevel = Math.min(100, Math.round((rms / 0.18) * 100));
        setAudioLevel(normalizedLevel);

        const isVoicedFrame = rms >= SPEECH_RMS_THRESHOLD;

        if (isVoicedFrame) {
          accumulatedVoicedMsRef.current += dt;
          lastSpeechTimeRef.current = now;

          if (
            !hasSpeechRef.current &&
            accumulatedVoicedMsRef.current >= SPEECH_MIN_ACTIVE_MS
          ) {
            hasSpeechRef.current = true;
          }
        }

        // 5-Second Silence Rule:
        // 1. If user spoke and then remained silent for 5s -> auto-stop and send translation
        if (hasSpeechRef.current) {
          const silenceMs = now - lastSpeechTimeRef.current;
          if (silenceMs >= SILENCE_TIMEOUT_MS) {
            stopRecording(true, "silence_timeout");
            return;
          }
        } else {
          // 2. If user initiated recording but did not speak at all for 5s -> auto-stop without sending empty audio
          const durationSinceStart = now - recordingStartTimeRef.current;
          if (durationSinceStart >= SILENCE_TIMEOUT_MS) {
            stopRecording(false, "no_speech_timeout");
            return;
          }
        }

        animationFrameRef.current = requestAnimationFrame(updateLoop);
      };

      updateLoop();
    } catch (error) {
      console.warn("[LiveTranslationMic] Audio monitoring failed:", error);
      hasSpeechRef.current = true;
      fallbackMaxTimerRef.current = setTimeout(() => {
        if (recordingRef.current) stopRecording(true, "max_duration");
      }, EMBEDDED_MAX_RECORDING_MS);
    }
  };

  const createSafeMediaRecorder = (
    stream: MediaStream,
    chosenMime: string,
  ): MediaRecorder => {
    if (!chosenMime) {
      return new MediaRecorder(stream);
    }
    try {
      return new MediaRecorder(stream, { mimeType: chosenMime });
    } catch {
      return new MediaRecorder(stream);
    }
  };

  const startRecording = async () => {
    if (recordingRef.current || startingRef.current) return;
    startingRef.current = true;
    setCaptureGuard(true);

    try {
      if (!isInitialized) {
        setCaptureGuard(false);
        antMessage.error(
          "Your browser does not support microphone access. Please use Chrome, Firefox, or Safari.",
        );
        return;
      }

      const safeMode = shouldUseSafeAudioPipeline(mode);
      const ios = isIOSOrIPadOS();
      const hardStopOnFinish = !shouldCacheMicStream();

      // Stop any active TTS synchronously BEFORE requesting the mic so user-gesture
      // activation is preserved and embedded WebViews (like Neorcha) never experience
      // a playback/capture AVAudioSession conflict.
      translatedAudioPlayer.prepareForMicCapture();

      const stream = await acquireMicrophoneStream({ safeMode });

      // If the component unmounted while waiting for getUserMedia, release immediately
      if (!mountedRef.current) {
        releaseMicrophoneStream(stream, { hardStop: true });
        translatedAudioPlayer.setMicCapturing(false);
        setCaptureGuard(false);
        return;
      }

      const supportedMimeTypes = getSupportedMimeTypes();
      const chosenMime = supportedMimeTypes[0] || "";
      mimeTypeRef.current = chosenMime;

      const initAndStartRecorder = (
        targetStream: MediaStream,
        preferredMime: string,
      ): MediaRecorder => {
        const rec = createSafeMediaRecorder(targetStream, preferredMime);
        const chunks: Blob[] = [];

        rec.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            chunks.push(event.data);
          }
        };

        rec.onstop = () => {
          const actualMimeType =
            rec.mimeType || preferredMime || (ios ? "audio/mp4" : "audio/webm");
          const audioBlob = new Blob(chunks, { type: actualMimeType });

          // Release/mute stream ONLY after MediaRecorder has finalized its output buffer
          releaseActiveStream(hardStopOnFinish);

          // Unlock audio playback only on non-safe-mode desktop browsers after capture finishes;
          // on /client, iOS/iPadOS, and embedded WebViews, never trigger silent playback bounce
          // so AVAudioSession stays completely stable.
          if (!safeMode) {
            try {
              translatedAudioPlayer.unlockAudio();
            } catch {}
          }

          if (
            shouldSendAudioRef.current &&
            (hasSpeechRef.current || audioBlob.size > 800)
          ) {
            // Always invoke via ref so mid-chat language changes take effect immediately
            void sendAudioForLiveTranslationRef.current(audioBlob);
          }
        };

        rec.onerror = (event: any) => {
          console.error("[LiveTranslationMic] MediaRecorder error:", event?.error);
          stopRecording(false, "mic_error");
        };

        // On iOS/iPadOS Safari & WKWebView, omit timeslice to avoid MP4 moov/mdat
        // muxer corruption. On Chromium/Android/Electron WebViews, flush every 500ms
        // to keep memory pressure low.
        if (ios) {
          rec.start();
        } else {
          rec.start(500);
        }
        return rec;
      };

      const now = performance.now();
      recordingStartTimeRef.current = now;
      lastSpeechTimeRef.current = now;
      accumulatedVoicedMsRef.current = 0;
      hasSpeechRef.current = false;
      shouldSendAudioRef.current = true;

      let recorder: MediaRecorder;
      try {
        recorder = initAndStartRecorder(stream, chosenMime);
      } catch {
        // Retry with browser default codec on the SAME stream synchronously
        // (never call getUserMedia a second time after a setTimeout, which loses
        // user-gesture activation and can trigger a second WebView permission prompt).
        recorder = initAndStartRecorder(stream, "");
      }

      streamRef.current = stream;
      recordingRef.current = true;
      setRecording(true);
      mediaRecorderRef.current = recorder;

      monitorAudioAndVad(stream, safeMode);
    } catch (error: any) {
      console.error("[LiveTranslationMic] Error accessing microphone:", error);
      translatedAudioPlayer.setMicCapturing(false);
      setCaptureGuard(false);
      stopRecording(false, "mic_error");

      if (
        error?.name === "NotAllowedError" ||
        error?.name === "PermissionDeniedError"
      ) {
        antMessage.error(
          "Microphone permission denied. Please allow access in your browser settings.",
        );
      } else if (
        error?.name === "NotFoundError" ||
        error?.name === "DevicesNotFoundError"
      ) {
        antMessage.error("No microphone found. Please connect one.");
      } else {
        antMessage.error("Microphone access failed. Please check settings.");
      }
    } finally {
      startingRef.current = false;
    }
  };

  const handleToggleRecording = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (recordingRef.current) {
      // User clicked while recording -> finish speaking and translate immediately
      stopRecording(true, "user_clicked");
    } else {
      // User clicked to speak -> start recording
      void startRecording();
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    const handleVisibilityOrHide = () => {
      if (document.visibilityState !== "hidden") return;
      // Ignore brief visibility flickers caused by native OS/Neorcha mic permission
      // sheets or audio status banners during the first 2.5 seconds of capture.
      if (startingRef.current) return;
      if (
        recordingRef.current &&
        performance.now() - recordingStartTimeRef.current > 2500
      ) {
        stopRecording(false, "page_hidden");
      }
    };
    const handlePageHide = () => {
      if (recordingRef.current) {
        stopRecording(false, "page_hidden");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrHide);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      mountedRef.current = false;
      document.removeEventListener("visibilitychange", handleVisibilityOrHide);
      window.removeEventListener("pagehide", handlePageHide);
      stopRecording(false, "unmount");
      setCaptureGuard(false);
    };
  }, [stopRecording, setCaptureGuard]);

  const isTranslating = inFlightCount > 0;
  const isDisabled = !isInitialized || (!socketConnected && mode === "client");

  return (
    <button
      data-mic-button="true"
      className={`border-1 relative flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-md border-black px-3 py-2 text-center text-white transition-all ${
        isDisabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
      }`}
      style={{
        backgroundColor: recording
          ? "rgb(185, 28, 28)"
          : isTranslating
            ? "rgb(153, 27, 27)"
            : "rgb(220, 38, 38)",
      }}
      type="button"
      onClick={handleToggleRecording}
      disabled={isDisabled}
      title={
        !isInitialized
          ? "Microphone not supported in this browser"
          : !socketConnected && mode === "client"
            ? "Waiting for connection..."
            : recording
              ? "Recording... Speak now. (Click again or pause for 5s to finish)"
              : isTranslating
                ? "Translating speech..."
                : "Live Translation (Click and speak. Auto-stops after 5s silence)"
      }
    >
      {!recording && isTranslating ? (
        <Spinner color="fill-white" />
      ) : (
        <>
          <div className="relative">
            <div
              className={
                recording ? "animate-breath text-yellow-200" : "text-white"
              }
            >
              <MicIcon fill="currentColor" />
            </div>
            {recording && (
              <div className="absolute -right-1 -top-1 flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75"></span>
                <span className="relative inline-flex h-3 w-3 rounded-full bg-yellow-300"></span>
              </div>
            )}
          </div>
          {recording && (
            <div className="absolute -bottom-1 left-0 right-0 h-1 overflow-hidden rounded-full bg-red-950">
              <div
                className="h-full bg-yellow-300 transition-all duration-150 ease-out"
                style={{ width: `${audioLevel}%` }}
              />
            </div>
          )}
        </>
      )}
    </button>
  );
};

export default LiveTranslationRecorder;
