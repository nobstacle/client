import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  useCompanyControllerGetCompany,
  useUploadControllerUploadSpeechToTextFile,
} from "../lib/client/api";
import { useSocketContext } from "../context/SocketContextProvider";
import { useSearchParams } from "next/navigation";
import { MicIcon } from "./icons/MicIcon";
import { Button } from "./Button";
import { message as antMessage } from "antd";
import { useMessageStore } from "../lib/zustand/store/messageStore";
import { resolveActiveStation } from "../utils/station";
import { translatedAudioPlayer } from "../utils/audioPlayer";
import {
  acquireMicrophoneStream,
  getSharedAnalyserAudioContext,
  isIOSOrIPadOS,
  releaseMicrophoneStream,
  setMicrophoneCaptureActive,
  shouldUseSafeAudioPipeline,
  suspendSharedAnalyserAudioContext,
} from "../utils/microphoneManager";

type AudioRecorderProps = {
  mode?: "client" | "header";
  activeLangCode?: string;
  station?: number;
  onTranscription?: (text: string) => void;
};

const AudioRecorder: React.FC<AudioRecorderProps> = ({
  mode = "header",
  activeLangCode,
  station,
  onTranscription,
}) => {
  const [recording, setRecording] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [canStop, setCanStop] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const startingRef = useRef(false);
  const mountedRef = useRef(true);
  const captureGuardActiveRef = useRef(false);
  const setCaptureGuard = useCallback((active: boolean) => {
    if (captureGuardActiveRef.current === active) return;
    captureGuardActiveRef.current = active;
    setMicrophoneCaptureActive(active);
  }, []);
  const streamRef = useRef<MediaStream | null>(null);
  const audioChunks = useRef<Blob[]>([]);
  const mediaSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const recordingStartTimeRef = useRef<number>(0);
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const MIN_RECORDING_DURATION_MS = 600; // Minimum 0.6 seconds for natural short phrases
  const speechToTextFileMutation = useUploadControllerUploadSpeechToTextFile({
    request: {
      params: {
        mode,
      },
    },
  });
  const { emitSendMessage, socketConnected } = useSocketContext();
  const params = useSearchParams();
  const { data: companyData } = useCompanyControllerGetCompany();
  const [isInitialized, setIsInitialized] = useState(false);

  // Check browser support on mount
  useEffect(() => {
    const hasSupport =
      typeof window !== "undefined" &&
      navigator.mediaDevices &&
      navigator.mediaDevices.getUserMedia &&
      typeof MediaRecorder !== "undefined";

    setIsInitialized(hasSupport);
    
    if (!hasSupport) {
      console.warn("Browser does not support required audio APIs");
    }
  }, []);

  function getSupportedMimeTypes() {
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
          "", // Browser's default codec
        ];

    const supported = possibleTypes.filter((type) => {
      if (type === "") return true; // Default codec is always supported as fallback
      try {
        return MediaRecorder.isTypeSupported(type);
      } catch {
        return false;
      }
    });

    return supported;
  }

  const cleanupStream = (hardStop = false) => {
    if (streamRef.current) {
      const activeStream = streamRef.current;
      streamRef.current = null;
      releaseMicrophoneStream(activeStream, { hardStop });
    }
    
    // Clean up audio monitoring without closing the shared AudioContext
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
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
    translatedAudioPlayer.setMicCapturing(false);
    setCaptureGuard(false);
    setAudioLevel(0);
    setCountdown(0);
  };

  const monitorAudioLevel = (stream: MediaStream, safeMode: boolean) => {
    if (safeMode) return;
    try {
      const audioContext = getSharedAnalyserAudioContext(mode);
      if (!audioContext) return;
      
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 512;
      analyserRef.current = analyser;
      
      const source = audioContext.createMediaStreamSource(stream);
      mediaSourceRef.current = source;
      source.connect(analyser);
      
      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      
      const updateLevel = () => {
        if (!analyserRef.current) return;
        
        analyserRef.current.getByteFrequencyData(dataArray);
        
        // Calculate average audio level (0-100)
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const average = sum / dataArray.length;
        const normalizedLevel = Math.min(100, (average / 128) * 100);
        
        setAudioLevel(normalizedLevel);
        animationFrameRef.current = requestAnimationFrame(updateLevel);
      };
      
      updateLevel();
    } catch (error) {
      console.warn('[Mic] Audio monitoring failed:', error);
    }
  };

  const getTargetStation = useCallback((): number => {
    if (station !== undefined && station !== null) {
      const parsed = Number(station);
      if (Number.isFinite(parsed) && parsed >= 1) return Math.floor(parsed);
    }
    return resolveActiveStation({ searchParams: params });
  }, [station, params]);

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
      return activeLangCode || fromParams || stationLang || fromLocal || companyData?.defaultLangCode || "en";
    }
    return activeLangCode || stationLang || fromParams || fromLocal || companyData?.defaultLangCode || "en";
  }, [activeLangCode, mode, getTargetStation, params, companyData?.defaultLangCode]);

  const sendAudioToBackendRef = useRef<(audioBlob: Blob) => Promise<void>>(async () => {});

  const startRecording = async () => {
    if (recording || startingRef.current) return;
    startingRef.current = true;
    setCaptureGuard(true);

    try {
      if (!isInitialized) {
        setCaptureGuard(false);
        antMessage.error(
          "Your browser does not support microphone access. Please use Chrome, Firefox, or Safari."
        );
        return;
      }

      audioChunks.current = [];
      console.log("[Mic] Requesting microphone access...");

      const safeMode = shouldUseSafeAudioPipeline(mode);
      const ios = isIOSOrIPadOS();
      translatedAudioPlayer.prepareForMicCapture();
      const stream = await acquireMicrophoneStream({ safeMode });

      if (!mountedRef.current) {
        releaseMicrophoneStream(stream, { hardStop: true });
        translatedAudioPlayer.setMicCapturing(false);
        setCaptureGuard(false);
        return;
      }

      const supportedMimeTypes = getSupportedMimeTypes();
      const mimeType = supportedMimeTypes[0] || "";

      console.log("[Mic] Supported MIME types:", supportedMimeTypes);
      console.log("[Mic] Using MIME type:", mimeType);

      const initAndStartRecorder = (
        targetStream: MediaStream,
        preferredMime: string,
      ): MediaRecorder => {
        let rec: MediaRecorder;
        if (!preferredMime) {
          rec = new MediaRecorder(targetStream);
        } else {
          try {
            rec = new MediaRecorder(targetStream, { mimeType: preferredMime });
          } catch {
            rec = new MediaRecorder(targetStream);
          }
        }

        rec.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            audioChunks.current.push(event.data);
          }
        };

        rec.onstop = async () => {
          try {
            const actualMimeType =
              rec.mimeType || preferredMime || (ios ? "audio/mp4" : "audio/webm");
            const audioBlob = new Blob(audioChunks.current, {
              type: actualMimeType,
            });
            audioChunks.current = [];

            cleanupStream();

            if (audioBlob.size === 0) {
              antMessage.warning("No audio recorded. Please try again.");
              return;
            }

            console.log("[Mic] Audio recorded, size:", audioBlob.size, "MIME:", actualMimeType);
            // Always invoke via ref so mid-chat language changes are reflected immediately
            await sendAudioToBackendRef.current(audioBlob);
          } catch (error) {
            console.error("[Mic] Error in onstop:", error);
            cleanupStream();
          }
        };

        rec.onerror = (event) => {
          console.error("[Mic] MediaRecorder error:", event.error);
          antMessage.error(`Recording failed: ${event.error}`);
          setRecording(false);
          setCanStop(false);
          cleanupStream();
        };

        if (ios) {
          rec.start();
        } else {
          rec.start(500);
        }
        return rec;
      };

      let recorder: MediaRecorder;
      try {
        recorder = initAndStartRecorder(stream, mimeType);
      } catch {
        recorder = initAndStartRecorder(stream, "");
      }

      mediaRecorderRef.current = recorder;
      streamRef.current = stream;

      // Start audio level monitoring (skipped in safe mode / embedded WebViews for stability)
      monitorAudioLevel(stream, safeMode);

      setRecording(true);
      setCanStop(true);
      recordingStartTimeRef.current = Date.now();
      
      console.log("[Mic] Recording started - speak clearly");
    } catch (error: any) {
      console.error("[Mic] Error accessing microphone:", error);
      cleanupStream(true);

      if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
        antMessage.error(
          "Microphone permission denied. Please allow access in your browser settings."
        );
      } else if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") {
        antMessage.error("No microphone found. Please connect one.");
      } else if (error.name === "NotReadableError" || error.name === "SecurityError") {
        antMessage.error("Could not access microphone. Check browser settings.");
      } else {
        antMessage.error("Microphone access failed. Try a different browser.");
      }
    } finally {
      startingRef.current = false;
    }
  };

  const stopRecording = () => {
    const elapsed = Date.now() - recordingStartTimeRef.current;
    
    if (elapsed < MIN_RECORDING_DURATION_MS) {
      const remaining = ((MIN_RECORDING_DURATION_MS - elapsed) / 1000).toFixed(1);
      antMessage.info(`Please speak for at least ${remaining}s`);
      return;
    }
    
    if (mediaRecorderRef.current && recording) {
      const rec = mediaRecorderRef.current;
      try {
        if (!shouldUseSafeAudioPipeline(mode) && rec.state === "recording") {
          rec.requestData();
        }
      } catch (e) {
        console.warn("[Mic] requestData error:", e);
      }
      try {
        if (rec.state !== "inactive") {
          rec.stop();
        }
      } catch (e) {
        console.warn("[Mic] stop error:", e);
        cleanupStream(true);
      }
      setRecording(false);
      setCanStop(false);
      console.log("[Mic] Recording stopped after", elapsed, "ms, audio level:", audioLevel);
    }
  };

  const sendAudioToBackend = async (audioBlob: Blob) => {
    const clientLangCode = getActiveLangCode();
    const adminLangCode = companyData?.defaultLangCode || "en";
    // In header mode (Admin speaking), give STT the admin's spoken language hint while sending clientLangCode as the translation target
    const sttHintLangCode = mode === "header" ? adminLangCode : clientLangCode;

    console.log(
      "[Mic] Sending audio to backend. Size:",
      audioBlob.size,
      "Type:",
      audioBlob.type,
      "STT Hint:",
      sttHintLangCode,
      "Client Lang:",
      clientLangCode
    );

    if (audioBlob.size === 0) {
      console.warn("[Mic] Audio blob is empty");
      antMessage.warning("No audio was recorded. Please try again.");
      return;
    }

    try {
      speechToTextFileMutation.mutate(
        { data: { file: audioBlob, langCode: sttHintLangCode } },
        {
          onSuccess: (res) => {
            console.log("[Mic] Transcription received:", res.transcription);
            if (res?.transcription && res.transcription.trim()) {
              if (onTranscription) {
                onTranscription(res.transcription);
              }
              // Re-read latest client language right before emitting so mid-request language switches apply too
              const latestClientLang = getActiveLangCode();
              sendMessage(res.transcription, latestClientLang, adminLangCode);
            } else {
              antMessage.warning("No speech detected. Please try again.");
            }
          },
          onError: (error: any) => {
            console.error("[Mic] Speech-to-text error details:", {
              message: error?.message,
              status: error?.response?.status,
              statusText: error?.response?.statusText,
              data: error?.response?.data,
            });

            if (error?.response?.status === 401) {
              antMessage.error("Session expired. Please refresh the page.");
            } else if (error?.response?.status === 400) {
              antMessage.error("Invalid audio format. Please try again.");
            } else if (error?.response?.status >= 500) {
              antMessage.error("Server error. Please try again later.");
            } else {
              antMessage.error("Failed to process audio. Please try again.");
            }
          },
        }
      );
    } catch (error) {
      console.error("[Mic] Error in sendAudioToBackend:", error);
      antMessage.error("Failed to send audio. Please try again.");
    }
  };

  sendAudioToBackendRef.current = sendAudioToBackend;

  const sendMessage = (
    message: string,
    langCode = getActiveLangCode(),
    adminLangCode = companyData?.defaultLangCode || "en",
  ) => {
    if (!message.trim()) {
      // Empty transcript after trim — STT returned whitespace-only string
      antMessage.warning("No speech detected. Please speak clearly and try again.");
      return;
    }

    if (!socketConnected) {
      antMessage.error("Not connected. Please try again.");
      return;
    }

    console.log("[Mic] Sending message via socket:", message);

    const targetStation = getTargetStation();

    emitSendMessage({
      message: message,
      station: targetStation,
      refType: "ChatMessage",
      langCode,
      adminLangCode,
      senderMode: mode,
    });
  };

  useEffect(() => {
    mountedRef.current = true;
    const stopActiveOnHide = () => {
      const rec = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (rec && rec.state !== "inactive") {
        try {
          rec.onstop = null;
          rec.onerror = null;
          rec.ondataavailable = null;
          rec.stop();
        } catch {}
      }
      setRecording(false);
      setCanStop(false);
      cleanupStream(true);
    };
    const handleVisibility = () => {
      if (document.visibilityState !== "hidden") return;
      if (startingRef.current) return;
      if (
        mediaRecorderRef.current &&
        Date.now() - recordingStartTimeRef.current > 2500
      ) {
        stopActiveOnHide();
      }
    };
    const handlePageHide = () => {
      if (mediaRecorderRef.current || streamRef.current) {
        stopActiveOnHide();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      mountedRef.current = false;
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", handlePageHide);
      stopActiveOnHide();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!isInitialized) {
    return (
      <Button
        className="border-1 relative flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-md border-black px-3 py-2 text-center text-white opacity-50 cursor-not-allowed"
        type="button"
        disabled
        title="Microphone not supported in this browser"
      >
        <AnimatedMicIcon loading={false} />
      </Button>
    );
  }

  return (
    <Button
      data-mic-button="true"
      className="border-1 relative flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-md border-black px-3 py-2 text-center text-white"
      type="button"
      onClick={recording ? stopRecording : startRecording}
      isLoading={speechToTextFileMutation.status === "pending"}
      disabled={!socketConnected && mode === "client"}
      title={
        !socketConnected && mode === "client"
          ? "Waiting for connection..."
          : recording
          ? canStop
            ? "Click to stop recording"
            : `Speak clearly... (${countdown}s)`
          : "Click to start recording"
      }
    >
      <div className="relative">
        <AnimatedMicIcon loading={recording} />
        {recording && (
          <div className="absolute -top-1 -right-1 flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75"></span>
            <span className="relative inline-flex h-3 w-3 rounded-full bg-red-500"></span>
          </div>
        )}
      </div>
      {recording && (
        <div className="absolute -bottom-1 left-0 right-0 h-1 bg-gray-600 rounded-full overflow-hidden">
          <div 
            className="h-full bg-green-400 transition-all duration-150 ease-out"
            style={{ width: `${audioLevel}%` }}
          />
        </div>
      )}
    </Button>
  );
};

const AnimatedMicIcon: React.FC<{ loading: boolean }> = ({ loading }) => {
  const clx = loading ? "animate-breath text-green-400" : "text-white";

  return (
    <div className={clx}>
      <MicIcon fill={"currentColor"} />
    </div>
  );
};

export default AudioRecorder;
