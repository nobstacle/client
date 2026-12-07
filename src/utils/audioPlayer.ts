"use client";

import { shouldUseSafeAudioPipeline } from "./microphoneManager";

export interface PlayTranslatedAudioOptions {
  messageId?: string | number;
  audioUrl?: string;
  fallbackText?: string;
  langCode?: string;
}

type PlaybackListener = (playingMessageId: string | number | null) => void;
type BlockedListener = (hasBlockedAudio: boolean) => void;

// 1-sample silent WAV data URL used to warm up HTMLAudioElement on user interaction
const SILENT_WAV_DATA_URL =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

class TranslatedAudioPlayer {
  private queue: PlayTranslatedAudioOptions[] = [];
  private isPlaying = false;
  private currentAudio: HTMLAudioElement | null = null;
  private sharedAudio: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private currentBufferSource: AudioBufferSourceNode | null = null;
  private currentMessageId: string | number | null = null;
  private listeners = new Set<PlaybackListener>();
  private blockedListeners = new Set<BlockedListener>();
  private audioUnlocked = false;
  private unlockInFlight = false;
  private micCapturing = false;
  private pendingBlockedItem: PlayTranslatedAudioOptions | null = null;
  private globalListenersAttached = false;

  constructor() {
    if (typeof window !== "undefined") {
      this.attachGlobalUnlockListeners();
    }
  }

  private getOrCreateAudioContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.audioCtx || this.audioCtx.state === "closed") {
      const AudioCtx =
        window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        try {
          this.audioCtx = new AudioCtx();
        } catch {
          return null;
        }
      }
    }
    return this.audioCtx;
  }

  private getOrCreateSharedAudio(): HTMLAudioElement | null {
    if (typeof window === "undefined") return null;
    if (!this.sharedAudio) {
      try {
        this.sharedAudio = new Audio();
        this.sharedAudio.preload = "auto";
        (this.sharedAudio as any).playsInline = true;
      } catch {
        return null;
      }
    }
    return this.sharedAudio;
  }

  private attachGlobalUnlockListeners() {
    if (typeof window === "undefined" || this.globalListenersAttached) return;
    this.globalListenersAttached = true;

    const handleUserGesture = (event: Event) => {
      // Never trigger playback AudioContext / HTMLAudioElement.play() on microphone button taps
      // or while microphone capture is active — doing so in the same gesture causes an iOS
      // AVAudioSession Playback/PlayAndRecord conflict in embedded WebViews like Neorcha.
      if (this.micCapturing) return;
      const rawTarget = event?.target as Node | null;
      const targetEl =
        rawTarget instanceof Element ? rawTarget : rawTarget?.parentElement ?? null;
      if (targetEl && targetEl.closest('[data-mic-button="true"]')) {
        return;
      }

      // In safe mode (/client, iOS/iPadOS, Neorcha WebView), do nothing on taps unless
      // there is an actual blocked TTS item waiting to be played.
      if (shouldUseSafeAudioPipeline()) {
        if (this.pendingBlockedItem && !this.isPlaying) {
          const pending = this.pendingBlockedItem;
          this.setPendingBlockedItem(null);
          this.enqueue(pending);
        }
        return;
      }

      this.unlockAudio();
      if (this.pendingBlockedItem && !this.isPlaying) {
        const pending = this.pendingBlockedItem;
        this.setPendingBlockedItem(null);
        this.enqueue(pending);
      }
    };

    const events = ["pointerdown", "touchstart", "mousedown", "keydown", "click"];
    events.forEach((evt) => {
      window.addEventListener(evt, handleUserGesture, {
        capture: true,
        passive: true,
      });
    });
  }

  setMicCapturing(active: boolean) {
    const wasCapturing = this.micCapturing;
    this.micCapturing = active;
    // If translated TTS arrived while the user was speaking, play it only after mic capture ends
    if (wasCapturing && !active && this.queue.length > 0 && !this.isPlaying) {
      setTimeout(() => {
        if (!this.micCapturing && !this.isPlaying && this.queue.length > 0) {
          void this.playNext();
        }
      }, 120);
    }
  }

  prepareForMicCapture(): void {
    this.micCapturing = true;
    const safeMode = shouldUseSafeAudioPipeline();
    try {
      this.stopAll();
    } catch {}

    // Pause HTMLAudioElement cleanly without seeking on a revoked blob URL or triggering load()
    if (this.sharedAudio) {
      try {
        if (!this.sharedAudio.paused) {
          this.sharedAudio.pause();
        }
      } catch {}
    }

    if (this.audioCtx && this.audioCtx.state !== "closed") {
      try {
        if (safeMode) {
          const ctxToClose = this.audioCtx;
          this.audioCtx = null;
          ctxToClose.close().catch(() => {});
        } else if (this.audioCtx.state === "running") {
          this.audioCtx.suspend().catch(() => {});
        }
      } catch {}
    }
  }

  unlockAudio() {
    if (typeof window === "undefined" || this.micCapturing) return;
    this.attachGlobalUnlockListeners();

    // On /client, iOS/iPadOS, and embedded WebViews (e.g. Neorcha WKWebView), NEVER proactively
    // allocate a WebAudio AudioContext or play a silent WAV on random screen taps — doing so
    // locks iOS AVAudioSession into Playback mode and triggers crashes when mic capture starts.
    if (shouldUseSafeAudioPipeline()) {
      this.audioUnlocked = true;
      return;
    }

    // No-op if already unlocked and AudioContext is healthy (prevents unnecessary AVAudioSession churn)
    if (this.audioUnlocked && (!this.audioCtx || this.audioCtx.state === "running")) {
      return;
    }

    try {
      const ctx = this.getOrCreateAudioContext();
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }

      if (!this.audioUnlocked && !this.unlockInFlight) {
        // Play a tiny silent buffer through WebAudio
        if (ctx) {
          try {
            const buffer = ctx.createBuffer(1, 1, 22050);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(ctx.destination);
            source.start(0);
          } catch {}
        }

        // Warm up shared HTMLAudioElement
        const audio = this.getOrCreateSharedAudio();
        if (audio && !this.isPlaying) {
          this.unlockInFlight = true;
          audio.src = SILENT_WAV_DATA_URL;
          audio.volume = 0.01;
          const p = audio.play();
          if (p !== undefined) {
            p.then(() => {
              audio.pause();
              audio.currentTime = 0;
              audio.volume = 1;
              this.audioUnlocked = true;
              this.unlockInFlight = false;
            }).catch(() => {
              audio.volume = 1;
              this.unlockInFlight = false;
            });
          } else {
            this.unlockInFlight = false;
          }
        }
      }
    } catch {
      this.unlockInFlight = false;
      // Ignore audio unlock errors
    }
  }

  subscribe(listener: PlaybackListener): () => void {
    this.listeners.add(listener);
    listener(this.currentMessageId);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeBlocked(listener: BlockedListener): () => void {
    this.blockedListeners.add(listener);
    listener(this.pendingBlockedItem !== null);
    return () => {
      this.blockedListeners.delete(listener);
    };
  }

  private setPendingBlockedItem(item: PlayTranslatedAudioOptions | null) {
    this.pendingBlockedItem = item;
    const hasBlocked = item !== null;
    this.blockedListeners.forEach((cb) => {
      try {
        cb(hasBlocked);
      } catch {}
    });
  }

  replayBlockedItem() {
    this.unlockAudio();
    if (this.pendingBlockedItem && !this.isPlaying) {
      const pending = this.pendingBlockedItem;
      this.setPendingBlockedItem(null);
      this.enqueue(pending);
    }
  }

  getIsPlaying(): boolean {
    return this.isPlaying;
  }

  private setPlayingId(id: string | number | null) {
    this.currentMessageId = id;
    this.listeners.forEach((cb) => {
      try {
        cb(id);
      } catch {}
    });
  }

  enqueue(options: PlayTranslatedAudioOptions) {
    if (typeof window === "undefined") return;
    if (!options.audioUrl && !options.fallbackText?.trim()) return;

    this.attachGlobalUnlockListeners();
    this.queue.push(options);
    // Never start audio playback while the microphone is actively capturing
    if (!this.isPlaying && !this.micCapturing) {
      void this.playNext();
    }
  }

  playNow(options: PlayTranslatedAudioOptions) {
    if (typeof window === "undefined") return;
    this.unlockAudio();

    // If clicking the currently playing message, stop it
    if (
      options.messageId != null &&
      this.currentMessageId === options.messageId &&
      this.isPlaying
    ) {
      this.stopAll();
      return;
    }

    this.stopAll();
    this.enqueue(options);
  }

  stopAll() {
    this.queue = [];
    this.setPendingBlockedItem(null);
    if (this.currentBufferSource) {
      try {
        this.currentBufferSource.onended = null;
        this.currentBufferSource.stop();
        this.currentBufferSource.disconnect();
      } catch {}
      this.currentBufferSource = null;
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {}
      this.currentAudio = null;
    }
    // Never touch window.speechSynthesis in safe mode (/client, iOS/iPadOS, Neorcha WKWebView):
    // merely reading speechSynthesis.speaking lazily initializes AVSpeechSynthesizer and
    // contends with AVAudioSession right before microphone capture starts.
    if (
      !shouldUseSafeAudioPipeline() &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {}
    }
    this.isPlaying = false;
    this.setPlayingId(null);
  }

  private async playNext() {
    if (this.micCapturing) {
      this.isPlaying = false;
      this.setPlayingId(null);
      return;
    }
    if (this.queue.length === 0) {
      this.isPlaying = false;
      this.setPlayingId(null);
      return;
    }

    this.isPlaying = true;
    const nextItem = this.queue.shift()!;
    this.setPlayingId(nextItem.messageId ?? "__playing__");

    let playedSuccessfully = false;

    if (nextItem.audioUrl) {
      // 1. Try playing via persistent WebAudio AudioContext first (desktop non-client browsers)
      playedSuccessfully = await this.playViaWebAudio(nextItem.audioUrl);

      // 2. Fallback to HTMLAudioElement if WebAudio was skipped/suspended or couldn't decode
      if (!playedSuccessfully) {
        playedSuccessfully = await this.playViaHtmlAudio(nextItem.audioUrl);
      }
    }

    // 3. Fallback to browser SpeechSynthesis (skip on /client, iOS/iPadOS, and embedded WebViews
    //    because AVSpeechSynthesizer inside WKWebView hijacks AVAudioSession and conflicts with mic capture)
    if (!playedSuccessfully && nextItem.fallbackText?.trim() && !shouldUseSafeAudioPipeline()) {
      playedSuccessfully = await this.playViaSpeechSynthesis(
        nextItem.fallbackText.trim(),
        nextItem.langCode,
      );
    }

    // 4. If browser blocked all autoplay because zero user gestures have occurred on this tab yet,
    // save item so the very next tap/click anywhere on the screen plays it immediately.
    if (!playedSuccessfully) {
      this.setPendingBlockedItem(nextItem);
    }

    void this.playNext();
  }

  private dataUrlToArrayBuffer(audioUrl: string): ArrayBuffer | null {
    try {
      if (!audioUrl.startsWith("data:")) return null;
      const commaIdx = audioUrl.indexOf(",");
      if (commaIdx === -1) return null;
      const base64 = audioUrl.slice(commaIdx + 1);
      const binaryString = window.atob(base64);
      const len = binaryString.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }
      return bytes.buffer;
    } catch {
      return null;
    }
  }

  private async playViaWebAudio(audioUrl: string): Promise<boolean> {
    if (shouldUseSafeAudioPipeline()) return false;
    try {
      const ctx = this.getOrCreateAudioContext();
      if (!ctx) return false;

      if (ctx.state === "suspended" || (ctx.state as string) === "interrupted") {
        try {
          await Promise.race([
            ctx.resume(),
            new Promise((_, reject) => setTimeout(() => reject(new Error("resume timeout")), 800)),
          ]);
        } catch {
          // If still suspended after 800ms, fall through to HTMLAudioElement
        }
      }

      if (ctx.state !== "running") {
        return false;
      }

      let arrayBuffer = this.dataUrlToArrayBuffer(audioUrl);
      if (!arrayBuffer) {
        const res = await fetch(audioUrl);
        if (!res.ok) return false;
        arrayBuffer = await res.arrayBuffer();
      }

      const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));

      return await new Promise<boolean>((resolve) => {
        try {
          const source = ctx.createBufferSource();
          source.buffer = audioBuffer;

          const gainNode = ctx.createGain();
          gainNode.gain.value = 1.25;
          source.connect(gainNode);
          gainNode.connect(ctx.destination);

          this.currentBufferSource = source;

          source.onended = () => {
            if (this.currentBufferSource === source) {
              this.currentBufferSource = null;
            }
            resolve(true);
          };

          source.start(0);
        } catch {
          resolve(false);
        }
      });
    } catch {
      return false;
    }
  }

  private playViaHtmlAudio(audioUrl: string): Promise<boolean> {
    return new Promise((resolve) => {
      let settled = false;
      let objectUrl: string | null = null;
      let timeoutId: ReturnType<typeof setTimeout> | null = null;

      try {
        // In safe mode (/client, iOS/iPadOS, Neorcha WKWebView), use a fresh disposable
        // HTMLAudioElement so no stale AVPlayerItem or revoked blob URL is retained across
        // microphone captures.
        const useDisposable = shouldUseSafeAudioPipeline();
        const audio = useDisposable
          ? new Audio()
          : this.getOrCreateSharedAudio() || new Audio();
        audio.preload = "auto";
        (audio as any).playsInline = true;
        audio.volume = 1;

        // Convert base64 data URLs to Blob URLs for more reliable playback in embedded WebViews
        let srcToPlay = audioUrl;
        if (audioUrl.startsWith("data:")) {
          const ab = this.dataUrlToArrayBuffer(audioUrl);
          if (ab) {
            const mimeMatch = audioUrl.match(/^data:([^;]+);/);
            const blob = new Blob([ab], { type: mimeMatch?.[1] || "audio/mpeg" });
            objectUrl = URL.createObjectURL(blob);
            srcToPlay = objectUrl;
          }
        }

        audio.src = srcToPlay;
        this.currentAudio = audio;

        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          if (timeoutId) {
            clearTimeout(timeoutId);
            timeoutId = null;
          }
          audio.onended = null;
          audio.onerror = null;
          audio.onabort = null;
          if (this.currentAudio === audio) {
            this.currentAudio = null;
          }
          if (useDisposable) {
            try {
              audio.pause();
              audio.removeAttribute("src");
            } catch {}
          }
          if (objectUrl) {
            try {
              URL.revokeObjectURL(objectUrl);
            } catch {}
            objectUrl = null;
          }
          resolve(ok);
        };

        // Prevent permanent queue deadlock if WebView/tablet never fires onended
        timeoutId = setTimeout(() => {
          try {
            audio.pause();
          } catch {}
          finish(false);
        }, 25000);

        audio.onended = () => finish(true);
        audio.onerror = () => finish(false);
        audio.onabort = () => finish(false);

        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch((err) => {
            console.warn(
              "[TranslatedAudioPlayer] Audio.play() blocked or failed, trying fallback:",
              err?.message || err,
            );
            finish(false);
          });
        }
      } catch {
        if (timeoutId) clearTimeout(timeoutId);
        if (objectUrl) {
          try {
            URL.revokeObjectURL(objectUrl);
          } catch {}
        }
        resolve(false);
      }
    });
  }

  private playViaSpeechSynthesis(
    text: string,
    langCode?: string,
  ): Promise<boolean> {
    return new Promise((resolve) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        resolve(false);
        return;
      }

      try {
        // Only cancel if speechSynthesis is actively speaking/pending to avoid the Chromium silent-drop bug
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
        const utterance = new SpeechSynthesisUtterance(text);
        if (langCode) {
          utterance.lang = langCode;
          const voices = window.speechSynthesis.getVoices?.() || [];
          const baseLang = langCode.toLowerCase().split(/[-_]/)[0];
          const matchedVoice =
            voices.find((v) => v.lang.toLowerCase() === langCode.toLowerCase()) ||
            voices.find((v) => v.lang.toLowerCase().startsWith(baseLang));
          if (matchedVoice) {
            utterance.voice = matchedVoice;
          }
        }

        let settled = false;
        let started = false;

        const finish = (ok: boolean) => {
          if (settled) return;
          settled = true;
          clearTimeout(timeout);
          clearTimeout(startGuard);
          resolve(ok);
        };

        // Fail fast if browser blocks SpeechSynthesis silently without firing onerror
        const startGuard = setTimeout(() => {
          if (!started && !window.speechSynthesis.speaking && !window.speechSynthesis.pending) {
            finish(false);
          }
        }, 1500);

        const timeout = setTimeout(() => {
          finish(started);
        }, 30000);

        utterance.onstart = () => {
          started = true;
        };

        utterance.onend = () => {
          finish(true);
        };

        utterance.onerror = () => {
          finish(false);
        };

        window.speechSynthesis.speak(utterance);
      } catch {
        resolve(false);
      }
    });
  }
}

export const translatedAudioPlayer = new TranslatedAudioPlayer();

