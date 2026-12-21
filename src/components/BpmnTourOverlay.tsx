import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  List,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { BpmnTourStep } from "../types/studio";
import { exportTourScriptMarkdown } from "../lib/bpmnTour";

export type TtsEngineMode = "browser" | "gemini";

interface BpmnTourOverlayProps {
  open: boolean;
  projectName: string;
  initialSteps: BpmnTourStep[];
  onClose: () => void;
  onFocusStep: (step: BpmnTourStep) => void;
  onRedirectUi?: (route: string) => void;
}

type PlaybackPhase = "idle" | "loading_audio" | "speaking" | "pausing" | "finished";

function isIndonesianVoice(v: SpeechSynthesisVoice): boolean {
  const lang = (v.lang || "").toLowerCase().replace("_", "-");
  return lang === "id" || lang.startsWith("id-") || /indonesia/i.test(v.name || "");
}

function sortIndonesianFirst(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return [...voices].sort((a, b) => {
    const aId = isIndonesianVoice(a) ? 0 : 1;
    const bId = isIndonesianVoice(b) ? 0 : 1;
    if (aId !== bId) return aId - bId;
    const aGoogle = /google/i.test(a.name) ? 0 : 1;
    const bGoogle = /google/i.test(b.name) ? 0 : 1;
    if (aGoogle !== bGoogle) return aGoogle - bGoogle;
    return (a.name || "").localeCompare(b.name || "");
  });
}

function pickDefaultIndonesianVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | undefined {
  const sorted = sortIndonesianFirst(voices);
  return sorted.find((v) => isIndonesianVoice(v));
}

function splitNarrationChunks(text: string, maxLen = 170): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const sentences = clean.match(/[^.!?]+[.!?]*/g) || [clean];
  const chunks: string[] = [];
  let buf = "";
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if (!buf) {
      if (s.length <= maxLen) {
        buf = s;
      } else {
        // Split very long sentence on commas/spaces
        const parts = s.split(/(?<=,)\s+/);
        for (const p of parts) {
          if ((buf + " " + p).trim().length <= maxLen) {
            buf = (buf + " " + p).trim();
          } else {
            if (buf) chunks.push(buf);
            buf = p;
          }
        }
      }
    } else if ((buf + " " + s).length <= maxLen) {
      buf = `${buf} ${s}`;
    } else {
      chunks.push(buf);
      buf = s;
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

const SPEECH_ERROR_ID: Record<string, string> = {
  "not-allowed": "Browser/iframe memblokir izin suara otomatis. Klik tombol Tes Suara atau gunakan Gemini AI TTS (ID).",
  "audio-busy": "Perangkat audio sedang dipakai aplikasi lain.",
  "synthesis-unavailable": "Mesin suara Chrome tidak tersedia di perangkat ini.",
  "synthesis-failed": "Mesin suara Chrome gagal memutar kalimat.",
  "language-unavailable": "Paket suara Bahasa Indonesia (id-ID) tidak tersedia di Chrome ini.",
  "voice-unavailable": "Suara yang dipilih tidak tersedia di perangkat ini.",
  network: "Suara Google online membutuhkan koneksi internet.",
};

export function BpmnTourOverlay({
  open,
  projectName,
  initialSteps,
  onClose,
  onFocusStep,
  onRedirectUi,
}: BpmnTourOverlayProps) {
  const [steps, setSteps] = useState<BpmnTourStep[]>(initialSteps);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [phase, setPhase] = useState<PlaybackPhase>("idle");
  const [ttsMode, setTtsMode] = useState<TtsEngineMode>("gemini");
  const [geminiVoice, setGeminiVoice] = useState("Kore");
  const [speechRate, setSpeechRate] = useState(1.0);
  const [pauseSeconds, setPauseSeconds] = useState(2.5);
  const [muted, setMuted] = useState(false);
  const [countdownMs, setCountdownMs] = useState(0);
  const [showStepList, setShowStepList] = useState(false);
  const [generatingStory, setGeneratingStory] = useState(false);
  const [testingVoice, setTestingVoice] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>("");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const prefetchingRef = useRef<Set<string>>(new Set());
  const pauseTimerRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const fallbackReadTimerRef = useRef<number | null>(null);
  const speakDelayTimerRef = useRef<number | null>(null);
  const startWatchdogRef = useRef<number | null>(null);
  const keepAliveIntervalRef = useRef<number | null>(null);
  const runTokenRef = useRef(0);
  const userChoseVoiceRef = useRef(false);
  const skipNextAutoSpeakRef = useRef(false);

  const hasIndonesianBrowserVoice = useMemo(
    () => availableVoices.some((v) => isIndonesianVoice(v)),
    [availableVoices]
  );

  // Sync steps whenever overlay opens freshly
  useEffect(() => {
    if (open) {
      setSteps(initialSteps);
      setCurrentIndex(0);
      setIsPlaying(false);
      setPhase("idle");
      setErrorMsg(null);
      setStatusMessage(null);
      setCountdownMs(0);
      if (initialSteps[0]) {
        onFocusStep(initialSteps[0]);
      }
    } else {
      stopAllAudioAndTimers();
    }
    return () => {
      stopAllAudioAndTimers();
    };
  }, [open, initialSteps]);

  // Load free browser/Chrome voices and always prioritize Bahasa Indonesia (id-ID)
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      const sorted = sortIndonesianFirst(window.speechSynthesis.getVoices());
      setAvailableVoices(sorted);
      if (!userChoseVoiceRef.current) {
        const idVoice = pickDefaultIndonesianVoice(sorted);
        if (idVoice) {
          setSelectedVoiceUri(idVoice.voiceURI);
        }
      }
    };
    loadVoices();
    const prevHandler = window.speechSynthesis.onvoiceschanged;
    window.speechSynthesis.onvoiceschanged = loadVoices;
    const retryTimer = window.setTimeout(loadVoices, 600);
    return () => {
      window.clearTimeout(retryTimer);
      window.speechSynthesis.onvoiceschanged = prevHandler ?? null;
    };
  }, []);

  const activeStep = steps[currentIndex];
  const nextStep = steps[currentIndex + 1];

  const stopAllAudioAndTimers = () => {
    runTokenRef.current += 1;
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    if (fallbackReadTimerRef.current !== null) {
      window.clearTimeout(fallbackReadTimerRef.current);
      fallbackReadTimerRef.current = null;
    }
    if (speakDelayTimerRef.current !== null) {
      window.clearTimeout(speakDelayTimerRef.current);
      speakDelayTimerRef.current = null;
    }
    if (startWatchdogRef.current !== null) {
      window.clearTimeout(startWatchdogRef.current);
      startWatchdogRef.current = null;
    }
    if (keepAliveIntervalRef.current !== null) {
      window.clearInterval(keepAliveIntervalRef.current);
      keepAliveIntervalRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending || utterRef.current) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // ignore speech cancel errors
      }
    }
    utterRef.current = null;
    if (audioRef.current) {
      try {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // ignore audio errors
      }
      audioRef.current = null;
    }
    setCountdownMs(0);
  };

  // Focus diagram & highlight node whenever current step changes
  useEffect(() => {
    if (open && activeStep) {
      onFocusStep(activeStep);
    }
  }, [open, currentIndex, activeStep?.key]);

  const fetchGeminiTtsUrl = async (text: string, voice: string): Promise<string> => {
    const cacheKey = `id-ID:${voice}:${text}`;
    const existing = audioCacheRef.current.get(cacheKey);
    if (existing) return existing;

    const resp = await fetch("/api/ai/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        voice,
        language: "id-ID",
      }),
    });
    const data = (await resp.json()) as {
      data?: string;
      mimeType?: string;
      error?: string;
    };
    if (!resp.ok || !data.data) {
      throw new Error(data.error || "Audio TTS Bahasa Indonesia belum dapat dibuat.");
    }
    const wavUrl = `data:${data.mimeType || "audio/wav"};base64,${data.data}`;
    audioCacheRef.current.set(cacheKey, wavUrl);
    return wavUrl;
  };

  const prefetchNextGeminiAudio = (stepIdx: number) => {
    if (ttsMode !== "gemini" || muted) return;
    const target = steps[stepIdx + 1];
    if (!target) return;
    const cacheKey = `id-ID:${geminiVoice}:${target.narration}`;
    if (audioCacheRef.current.has(cacheKey) || prefetchingRef.current.has(cacheKey)) return;
    prefetchingRef.current.add(cacheKey);
    void fetchGeminiTtsUrl(target.narration, geminiVoice)
      .catch(() => {
        // silent prefetch failure
      })
      .finally(() => {
        prefetchingRef.current.delete(cacheKey);
      });
  };

  const beginPauseThenAdvance = (stepIdx: number, token: number) => {
    if (runTokenRef.current !== token) return;
    if (stepIdx >= steps.length - 1) {
      setPhase("finished");
      setIsPlaying(false);
      setCountdownMs(0);
      return;
    }
    const targetMs = Math.max(800, Math.round(pauseSeconds * 1000));
    setPhase("pausing");
    setCountdownMs(targetMs);
    const started = performance.now();

    countdownIntervalRef.current = window.setInterval(() => {
      if (runTokenRef.current !== token) return;
      const remaining = Math.max(0, targetMs - (performance.now() - started));
      setCountdownMs(remaining);
    }, 80);

    pauseTimerRef.current = window.setTimeout(() => {
      if (countdownIntervalRef.current !== null) {
        window.clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      if (runTokenRef.current !== token) return;
      setCountdownMs(0);
      setCurrentIndex(stepIdx + 1);
    }, targetMs);
  };

  const speakWithBrowserIndonesian = (
    text: string,
    token: number,
    onComplete: () => void,
    overrideVoiceUri?: string
  ) => {
    const hasSpeech = typeof window !== "undefined" && "speechSynthesis" in window;
    if (!hasSpeech) {
      setErrorMsg("Browser ini tidak mendukung Chrome TTS (Web Speech API).");
      setPhase("speaking");
      const readingMs = Math.min(4800, Math.max(1800, text.length * 40));
      fallbackReadTimerRef.current = window.setTimeout(onComplete, readingMs);
      return;
    }

    const chunks = splitNarrationChunks(text);
    if (chunks.length === 0) {
      onComplete();
      return;
    }

    const voiceUriToUse = overrideVoiceUri !== undefined ? overrideVoiceUri : selectedVoiceUri;
    let chunkIdx = 0;
    let retriedWithoutVoice = false;

    const clearWatchers = () => {
      if (startWatchdogRef.current !== null) {
        window.clearTimeout(startWatchdogRef.current);
        startWatchdogRef.current = null;
      }
      if (fallbackReadTimerRef.current !== null) {
        window.clearTimeout(fallbackReadTimerRef.current);
        fallbackReadTimerRef.current = null;
      }
      if (keepAliveIntervalRef.current !== null) {
        window.clearInterval(keepAliveIntervalRef.current);
        keepAliveIntervalRef.current = null;
      }
    };

    const finishAll = () => {
      clearWatchers();
      utterRef.current = null;
      if (runTokenRef.current !== token) return;
      onComplete();
    };

    // Keep Chrome speechSynthesis awake on longer paragraphs
    keepAliveIntervalRef.current = window.setInterval(() => {
      if (runTokenRef.current !== token) {
        if (keepAliveIntervalRef.current !== null) {
          window.clearInterval(keepAliveIntervalRef.current);
          keepAliveIntervalRef.current = null;
        }
        return;
      }
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {
        // ignore keep-alive errors
      }
    }, 6000);

    const speakChunk = (forceNoExplicitVoice: boolean) => {
      if (runTokenRef.current !== token) return;
      if (chunkIdx >= chunks.length) {
        finishAll();
        return;
      }
      const chunkText = chunks[chunkIdx];
      setPhase("speaking");
      try {
        window.speechSynthesis.resume();
      } catch {
        // ignore resume error
      }

      const liveVoices = sortIndonesianFirst(window.speechSynthesis.getVoices());
      const utter = new SpeechSynthesisUtterance(chunkText);
      utter.lang = "id-ID";
      utter.rate = Math.max(0.5, Math.min(2.0, speechRate));
      utter.pitch = 1.0;
      utter.volume = 1.0;

      let assignedVoice = false;
      if (!forceNoExplicitVoice) {
        const picked =
          (voiceUriToUse ? liveVoices.find((v) => v.voiceURI === voiceUriToUse) : undefined) ||
          pickDefaultIndonesianVoice(liveVoices);
        if (picked) {
          utter.voice = picked;
          utter.lang = picked.lang || "id-ID";
          assignedVoice = true;
        }
      }

      // Hold strong reference in ref so Chromium GC never kills the utterance silently
      utterRef.current = utter;

      let started = false;
      let chunkSettled = false;

      const clearChunkTimers = () => {
        if (startWatchdogRef.current !== null) {
          window.clearTimeout(startWatchdogRef.current);
          startWatchdogRef.current = null;
        }
        if (fallbackReadTimerRef.current !== null) {
          window.clearTimeout(fallbackReadTimerRef.current);
          fallbackReadTimerRef.current = null;
        }
      };

      const nextChunk = () => {
        if (chunkSettled || runTokenRef.current !== token) return;
        chunkSettled = true;
        clearChunkTimers();
        chunkIdx += 1;
        if (chunkIdx >= chunks.length) {
          finishAll();
        } else {
          speakChunk(forceNoExplicitVoice);
        }
      };

      utter.onstart = () => {
        started = true;
        if (startWatchdogRef.current !== null) {
          window.clearTimeout(startWatchdogRef.current);
          startWatchdogRef.current = null;
        }
      };

      utter.onend = () => {
        nextChunk();
      };

      utter.onerror = (ev) => {
        if (runTokenRef.current !== token) return;
        const code = ev.error || "unknown";
        if (code === "canceled" || code === "interrupted") return;

        // Remote/selected voice failed -> retry same chunk once with OS default id-ID
        if (
          assignedVoice &&
          !retriedWithoutVoice &&
          (code === "synthesis-failed" ||
            code === "network" ||
            code === "voice-unavailable" ||
            code === "language-unavailable")
        ) {
          retriedWithoutVoice = true;
          chunkSettled = true;
          clearChunkTimers();
          setStatusMessage(
            "Suara Chrome terpilih gagal diputar. Mencoba suara default Bahasa Indonesia (id-ID)..."
          );
          try {
            window.speechSynthesis.cancel();
          } catch {
            // ignore
          }
          speakDelayTimerRef.current = window.setTimeout(() => speakChunk(true), 60);
          return;
        }

        const friendly = SPEECH_ERROR_ID[code] || `Gagal memutar suara Chrome (${code}).`;
        setStatusMessage(null);
        setErrorMsg(friendly);
        clearWatchers();
        utterRef.current = null;
        if (
          code === "synthesis-failed" ||
          code === "synthesis-unavailable" ||
          code === "not-allowed" ||
          code === "language-unavailable"
        ) {
          setIsPlaying(false);
          setPhase("idle");
          setTestingVoice(false);
          return;
        }
        nextChunk();
      };

      try {
        window.speechSynthesis.speak(utter);
      } catch (err) {
        setErrorMsg(
          `Chrome TTS gagal dijalankan (${(err as Error)?.message || "unknown"}).`
        );
        finishAll();
        return;
      }

      // Watchdog: detect silent Chrome/iframe drop when neither onstart nor onerror fires
      if (chunkIdx === 0) {
        startWatchdogRef.current = window.setTimeout(() => {
          if (runTokenRef.current !== token || started || chunkSettled) return;
          if (!window.speechSynthesis.speaking) {
            if (assignedVoice && !retriedWithoutVoice) {
              retriedWithoutVoice = true;
              chunkSettled = true;
              clearChunkTimers();
              try {
                window.speechSynthesis.cancel();
              } catch {
                // ignore
              }
              speakDelayTimerRef.current = window.setTimeout(() => speakChunk(true), 60);
              return;
            }
            setStatusMessage(null);
            setErrorMsg(
              "Chrome tidak mengeluarkan suara di tab/perangkat ini (kemungkinan suara OS belum tersedia atau dibatasi iframe). Klik tombol Gemini AI TTS (ID) agar suara Bahasa Indonesia langsung terdengar."
            );
          }
        }, 2000);
      }

      // Safety fallback timer so auto-tour never gets stuck if onend is dropped
      const safetyMs = Math.max(
        4000,
        Math.round((chunkText.split(/\s+/).length * 580) / Math.max(0.6, speechRate))
      );
      fallbackReadTimerRef.current = window.setTimeout(nextChunk, safetyMs);
    };

    // Chromium silent-drop workaround ONLY when speechSynthesis was already active
    const wasActive = window.speechSynthesis.speaking || window.speechSynthesis.pending;
    if (wasActive) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      speakDelayTimerRef.current = window.setTimeout(() => speakChunk(false), 60);
    } else {
      // Call synchronously to preserve user click gesture activation!
      speakChunk(false);
    }
  };

  const speakCurrentStep = async (
    step: BpmnTourStep,
    stepIdx: number,
    overrideMode?: TtsEngineMode,
    overrideVoiceUri?: string
  ) => {
    const mode = overrideMode ?? ttsMode;
    stopAllAudioAndTimers();
    const token = runTokenRef.current;
    setErrorMsg(null);

    if (muted) {
      setPhase("speaking");
      const readingMs = Math.min(4500, Math.max(1500, step.narration.length * 38));
      fallbackReadTimerRef.current = window.setTimeout(() => {
        beginPauseThenAdvance(stepIdx, token);
      }, readingMs);
      return;
    }

    if (mode === "gemini") {
      setPhase("loading_audio");
      try {
        const wavUrl = await fetchGeminiTtsUrl(step.narration, geminiVoice);
        if (runTokenRef.current !== token) return;

        // Preload next slide audio in background while current slide speaks
        prefetchNextGeminiAudio(stepIdx);

        const audio = new Audio(wavUrl);
        audio.volume = 1.0;
        audio.playbackRate = speechRate;
        audioRef.current = audio;
        setPhase("speaking");
        audio.onended = () => beginPauseThenAdvance(stepIdx, token);
        audio.onerror = () => {
          setErrorMsg("Audio AI gagal diputar. Beralih sementara ke suara browser Bahasa Indonesia.");
          speakWithBrowserIndonesian(step.narration, token, () =>
            beginPauseThenAdvance(stepIdx, token)
          );
        };
        await audio.play();
        return;
      } catch (err) {
        if (runTokenRef.current !== token) return;
        const msg = (err as Error).message || "Audio TTS AI gagal dimuat.";
        setErrorMsg(`${msg} Menggunakan suara browser Bahasa Indonesia sebagai cadangan.`);
        speakWithBrowserIndonesian(step.narration, token, () =>
          beginPauseThenAdvance(stepIdx, token)
        );
        return;
      }
    }

    // Free Chrome / Browser Web Speech API TTS (Bahasa Indonesia default)
    const liveVoices =
      typeof window !== "undefined" && "speechSynthesis" in window
        ? window.speechSynthesis.getVoices()
        : [];
    if (liveVoices.length === 0) {
      setStatusMessage(
        "Chrome melaporkan 0 suara lokal terdeteksi. Jika tidak bunyi, gunakan Gemini AI TTS (ID)."
      );
    } else if (!liveVoices.some((v) => isIndonesianVoice(v))) {
      setStatusMessage(
        "Paket suara Chrome Bahasa Indonesia (id-ID) belum terpasang di perangkat ini. Mencoba fallback default id-ID."
      );
    } else {
      setStatusMessage(null);
    }
    speakWithBrowserIndonesian(
      step.narration,
      token,
      () => beginPauseThenAdvance(stepIdx, token),
      overrideVoiceUri
    );
  };

  useEffect(() => {
    if (!open || !isPlaying || !activeStep) return;
    if (skipNextAutoSpeakRef.current) {
      skipNextAutoSpeakRef.current = false;
      return;
    }
    void speakCurrentStep(activeStep, currentIndex);
  }, [open, isPlaying, currentIndex, ttsMode, geminiVoice]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      stopAllAudioAndTimers();
      setIsPlaying(false);
      setPhase("idle");
    } else {
      const targetIdx = phase === "finished" ? 0 : currentIndex;
      if (phase === "finished") {
        setCurrentIndex(0);
      }
      setErrorMsg(null);
      setStatusMessage(null);
      const targetStep = steps[targetIdx];
      // For Chrome TTS, start speaking synchronously inside click gesture to preserve activation
      if (ttsMode === "browser" && targetStep && !muted) {
        skipNextAutoSpeakRef.current = true;
        setIsPlaying(true);
        void speakCurrentStep(targetStep, targetIdx, "browser");
        return;
      }
      setIsPlaying(true);
    }
  };

  const handleTestVoice = async () => {
    if (muted) {
      setMuted(false);
    }
    stopAllAudioAndTimers();
    const token = runTokenRef.current;
    setTestingVoice(true);
    setErrorMsg(null);
    const sampleText = "Halo, suara narasi Rangka aktif dalam Bahasa Indonesia.";
    try {
      if (ttsMode === "gemini") {
        const wavUrl = await fetchGeminiTtsUrl(sampleText, geminiVoice);
        if (runTokenRef.current !== token) return;
        const audio = new Audio(wavUrl);
        audio.volume = 1.0;
        audio.playbackRate = speechRate;
        audioRef.current = audio;
        audio.onended = () => setTestingVoice(false);
        audio.onerror = () => {
          setTestingVoice(false);
          setErrorMsg("Gagal memutar audio tes Gemini AI TTS.");
        };
        await audio.play();
      } else {
        speakWithBrowserIndonesian(sampleText, token, () => setTestingVoice(false));
      }
    } catch (err) {
      setTestingVoice(false);
      setErrorMsg((err as Error).message || "Tes suara gagal.");
    }
  };

  const handlePrev = () => {
    stopAllAudioAndTimers();
    setCurrentIndex((prev) => Math.max(0, prev - 1));
    if (!isPlaying) setPhase("idle");
  };

  const handleNext = () => {
    stopAllAudioAndTimers();
    setCurrentIndex((prev) => Math.min(steps.length - 1, prev + 1));
    if (!isPlaying) setPhase("idle");
  };

  const handleJump = (idx: number) => {
    stopAllAudioAndTimers();
    setCurrentIndex(idx);
    setShowStepList(false);
    if (!isPlaying) setPhase("idle");
  };

  const handleGenerateAiStory = async () => {
    setGeneratingStory(true);
    setErrorMsg(null);
    setStatusMessage("Menyusun naskah cerita hulu–hilir dengan Gemini AI...");
    try {
      const resp = await fetch("/api/ai/tour-story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName,
          steps: steps.slice(0, 30),
        }),
      });
      const data = (await resp.json()) as {
        segments?: Array<{ key: string; narration: string; pauseMs?: number }>;
        error?: string;
      };
      if (!resp.ok || !Array.isArray(data.segments)) {
        throw new Error(data.error || "Gagal menyusun cerita AI.");
      }
      const map = new Map(data.segments.map((s) => [s.key, s]));
      setSteps((prev) =>
        prev.map((step) => {
          const seg = map.get(step.key);
          if (!seg) return step;
          return {
            ...step,
            narration: seg.narration || step.narration,
            pauseAfterMs: seg.pauseMs || step.pauseAfterMs,
          };
        })
      );
      setStatusMessage("Cerita presentasi AI berhasil diterapkan ke alur tour.");
      setTimeout(() => setStatusMessage(null), 3500);
    } catch (err) {
      setStatusMessage(null);
      setErrorMsg((err as Error).message);
    } finally {
      setGeneratingStory(false);
    }
  };

  const handleDownloadScript = () => {
    const md = exportTourScriptMarkdown(projectName, steps);
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `naskah-tour-${projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const pauseProgressPct = useMemo(() => {
    const total = Math.max(800, pauseSeconds * 1000);
    return Math.max(0, Math.min(100, ((total - countdownMs) / total) * 100));
  }, [countdownMs, pauseSeconds]);

  const totalProgressPct = steps.length > 0 ? ((currentIndex + 1) / steps.length) * 100 : 0;

  if (!open || !activeStep) return null;

  return (
    <div
      data-testid="bpmn-tour-overlay"
      className="fixed inset-x-0 bottom-0 z-50 px-3 pb-3 pointer-events-none flex justify-center"
    >
      <div className="pointer-events-auto w-full max-w-4xl bg-[#0F172A]/96 backdrop-blur-md text-white border border-[#334155] rounded-2xl shadow-2xl overflow-hidden">
        {/* Top Progress Strip */}
        <div className="h-1 w-full bg-[#1E293B]">
          <div
            className="h-full bg-[#3B82F6] transition-all duration-300"
            style={{ width: `${totalProgressPct}%` }}
          />
        </div>

        {/* Header Row */}
        <div className="px-4 py-2.5 border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-[#2563EB] text-[10px] font-bold tracking-wide uppercase shrink-0">
              Tour {currentIndex + 1}/{steps.length}
            </span>
            {activeStep.diagramDomain && (
              <span className="text-[11px] font-medium text-[#93C5FD] truncate hidden sm:inline">
                {activeStep.diagramDomain}
              </span>
            )}
            <span className="text-[#475569] hidden sm:inline">·</span>
            <span className="text-xs font-semibold text-[#F8FAFC] truncate">
              {activeStep.diagramName}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={generatingStory}
              onClick={handleGenerateAiStory}
              className="h-7 px-2.5 rounded-md bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-[11px] font-medium text-[#93C5FD] flex items-center gap-1 disabled:opacity-60"
            >
              {generatingStory ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
              <span>Buat Cerita AI</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadScript}
              title="Unduh naskah presentasi (.md)"
              className="h-7 px-2 rounded-md bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1] flex items-center gap-1 text-[11px]"
            >
              <Download className="w-3 h-3" />
              <span className="hidden md:inline">Naskah</span>
            </button>
            <button
              type="button"
              onClick={() => setShowStepList((v) => !v)}
              className={`h-7 px-2 rounded-md flex items-center gap-1 text-[11px] ${
                showStepList ? "bg-[#2563EB] text-white" : "bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1]"
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Daftar</span>
            </button>
            <button
              type="button"
              aria-label="Tutup tour presentasi"
              onClick={() => {
                stopAllAudioAndTimers();
                onClose();
              }}
              className="h-7 w-7 rounded-md bg-[#1E293B] hover:bg-[#DC2626] text-[#CBD5E1] hover:text-white flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Collapsible Step List */}
        {showStepList && (
          <div className="max-h-44 overflow-y-auto border-b border-[#1E293B] bg-[#0B1222] px-3 py-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
            {steps.map((s, idx) => (
              <button
                key={s.key}
                type="button"
                onClick={() => handleJump(idx)}
                className={`px-2.5 py-1.5 rounded text-left text-[11px] flex items-center gap-2 transition-colors ${
                  idx === currentIndex
                    ? "bg-[#2563EB] text-white"
                    : "hover:bg-[#1E293B] text-[#CBD5E1]"
                }`}
              >
                <span className="font-mono text-[10px] opacity-75 w-5 shrink-0">{idx + 1}.</span>
                <span className="truncate flex-1">{s.label}</span>
                <span className="text-[9.5px] opacity-70 truncate max-w-[110px]">
                  {s.actorRole || s.lane}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Main Story Slide Body */}
        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-bold text-white leading-snug">
                  {activeStep.label}
                </h3>
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#1E293B] border border-[#334155] text-[#CBD5E1]">
                  {activeStep.actorRole || activeStep.lane}
                </span>
                {activeStep.dbOperation && (
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#064E3B] border border-[#059669]/50 text-[#A7F3D0]">
                    DB {activeStep.dbOperation} {activeStep.targetTable ? `→ ${activeStep.targetTable}` : ""}
                  </span>
                )}
                {activeStep.slaDuration && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#78350F]/60 border border-[#D97706]/50 text-[#FDE68A]">
                    SLA: {activeStep.slaDuration}
                  </span>
                )}
                {activeStep.apiEndpoint && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#1E3A8A]/60 border border-[#3B82F6]/40 text-[#BFDBFE]">
                    {activeStep.apiEndpoint}
                  </span>
                )}
              </div>
              <p className="text-sm text-[#E2E8F0] leading-relaxed">
                {activeStep.narration}
              </p>
            </div>

            {activeStep.targetUiRoute && onRedirectUi && (
              <button
                type="button"
                onClick={() => {
                  stopAllAudioAndTimers();
                  setIsPlaying(false);
                  onRedirectUi(activeStep.targetUiRoute!);
                }}
                className="h-8 px-3 rounded-lg bg-[#1E293B] hover:bg-[#2563EB] border border-[#334155] text-xs font-medium text-white flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka UI {activeStep.targetUiRoute}</span>
              </button>
            )}
          </div>

          {/* Pause Countdown Bar between explanation text and auto-redirect */}
          {phase === "pausing" && nextStep && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[#93C5FD]">
                <span>
                  Jeda penjelasan · pindah ke{" "}
                  <strong className="text-white">{nextStep.label}</strong>
                  {nextStep.diagramId !== activeStep.diagramId
                    ? ` (redirect ke ${nextStep.diagramName})`
                    : ""}
                </span>
                <span className="font-mono tabular-nums">
                  {(countdownMs / 1000).toFixed(1)} dtk
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#1E293B] overflow-hidden">
                <div
                  className="h-full bg-[#10B981] transition-all duration-75"
                  style={{ width: `${pauseProgressPct}%` }}
                />
              </div>
            </div>
          )}

          {phase === "loading_audio" && (
            <div className="text-xs text-[#93C5FD] flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Membuat suara Bahasa Indonesia (id-ID) via Gemini AI TTS ({geminiVoice})...</span>
            </div>
          )}

          {statusMessage && (
            <div className="text-xs text-[#86EFAC] bg-[#064E3B]/40 border border-[#059669]/40 px-3 py-1.5 rounded-lg">
              {statusMessage}
            </div>
          )}

          {errorMsg && (
            <div className="text-xs text-[#FECACA] bg-[#7F1D1D]/40 border border-[#DC2626]/50 px-3 py-1.5 rounded-lg flex flex-wrap items-center justify-between gap-2">
              <span className="flex-1 min-w-[200px]">{errorMsg}</span>
              {ttsMode === "browser" && (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStatusMessage(null);
                    setTtsMode("gemini");
                    if (isPlaying && activeStep) {
                      skipNextAutoSpeakRef.current = true;
                      void speakCurrentStep(activeStep, currentIndex, "gemini");
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium whitespace-nowrap"
                >
                  Pakai Gemini AI TTS (ID)
                </button>
              )}
            </div>
          )}

          {/* Controls Toolbar */}
          <div className="pt-2 border-t border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Langkah sebelumnya"
                disabled={currentIndex === 0}
                onClick={handlePrev}
                className="h-8 w-8 rounded-lg bg-[#1E293B] hover:bg-[#334155] disabled:opacity-40 flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold flex items-center gap-1.5"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Jeda</span>
                  </>
                ) : phase === "finished" ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Ulangi Tour</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Mulai Presentasi</span>
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label="Langkah berikutnya"
                disabled={currentIndex >= steps.length - 1}
                onClick={handleNext}
                className="h-8 w-8 rounded-lg bg-[#1E293B] hover:bg-[#334155] disabled:opacity-40 flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={muted ? "Aktifkan suara" : "Bisukan suara"}
                onClick={() => setMuted((m) => !m)}
                className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                  muted ? "bg-[#7F1D1D] text-[#FECACA]" : "bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1]"
                }`}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                disabled={testingVoice}
                onClick={handleTestVoice}
                title="Uji suara Bahasa Indonesia sekarang"
                className="h-8 px-2.5 rounded-lg bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-[11px] font-medium text-[#CBD5E1] hover:text-white flex items-center gap-1 disabled:opacity-60"
              >
                {testingVoice ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Volume2 className="w-3 h-3 text-[#10B981]" />
                )}
                <span className="hidden sm:inline">Tes Suara</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#CBD5E1]">
              {/* TTS Engine Selector */}
              <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-[#1E293B] border border-[#334155]">
                <button
                  type="button"
                  onClick={() => {
                    setStatusMessage(null);
                    setErrorMsg(null);
                    setTtsMode("gemini");
                    if (isPlaying && activeStep) {
                      skipNextAutoSpeakRef.current = true;
                      void speakCurrentStep(activeStep, currentIndex, "gemini");
                    }
                  }}
                  className={`px-2 py-0.5 rounded font-medium ${
                    ttsMode === "gemini" ? "bg-[#2563EB] text-white" : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  Gemini AI TTS (ID)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStatusMessage(null);
                    setErrorMsg(null);
                    setTtsMode("browser");
                    if (isPlaying && activeStep && !muted) {
                      // Call synchronously in user gesture when switching to Chrome TTS mid-tour
                      skipNextAutoSpeakRef.current = true;
                      void speakCurrentStep(activeStep, currentIndex, "browser");
                    }
                  }}
                  className={`px-2 py-0.5 rounded font-medium ${
                    ttsMode === "browser" ? "bg-[#2563EB] text-white" : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  Chrome TTS (Gratis)
                </button>
              </div>

              {ttsMode === "gemini" ? (
                <select
                  aria-label="Pilih suara Gemini AI TTS Bahasa Indonesia"
                  value={geminiVoice}
                  onChange={(e) => setGeminiVoice(e.target.value)}
                  className="h-7 px-2 rounded bg-[#1E293B] border border-[#334155] text-white"
                >
                  <option value="Kore">Kore · ID</option>
                  <option value="Puck">Puck · ID</option>
                  <option value="Charon">Charon · ID</option>
                  <option value="Fenrir">Fenrir · ID</option>
                  <option value="Zephyr">Zephyr · ID</option>
                </select>
              ) : (
                <select
                  aria-label="Pilih suara navigator browser"
                  value={selectedVoiceUri}
                  onChange={(e) => {
                    const nextUri = e.target.value;
                    userChoseVoiceRef.current = true;
                    setSelectedVoiceUri(nextUri);
                    if (isPlaying && activeStep && !muted) {
                      skipNextAutoSpeakRef.current = true;
                      void speakCurrentStep(activeStep, currentIndex, "browser", nextUri);
                    }
                  }}
                  className="h-7 px-2 rounded bg-[#1E293B] border border-[#334155] text-white max-w-[185px]"
                >
                  <option value="">Auto Bahasa Indonesia (id-ID)</option>
                  {availableVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {isIndonesianVoice(v) ? "ID · " : ""}{v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              )}

              <select
                aria-label="Kecepatan baca TTS"
                value={speechRate}
                onChange={(e) => setSpeechRate(Number(e.target.value))}
                className="h-7 px-1.5 rounded bg-[#1E293B] border border-[#334155] text-white"
              >
                <option value={0.85}>0.85x</option>
                <option value={1}>1.0x</option>
                <option value={1.15}>1.15x</option>
                <option value={1.3}>1.3x</option>
              </select>

              <select
                aria-label="Jeda pindah setelah penjelasan"
                value={pauseSeconds}
                onChange={(e) => setPauseSeconds(Number(e.target.value))}
                className="h-7 px-2 rounded bg-[#1E293B] border border-[#334155] text-white"
              >
                <option value={1.5}>Jeda 1.5 dtk</option>
                <option value={2.5}>Jeda 2.5 dtk</option>
                <option value={4}>Jeda 4 dtk</option>
                <option value={6}>Jeda 6 dtk</option>
                <option value={8}>Jeda 8 dtk</option>
              </select>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
