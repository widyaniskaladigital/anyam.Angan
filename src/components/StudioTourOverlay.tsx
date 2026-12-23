import React, { useEffect, useMemo, useRef, useState } from "react";
import { getTtsLanguageTag } from "../lib/i18n";
import { useI18n } from "../lib/i18nContext";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Database,
  Download,
  ExternalLink,
  List,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
  Square,
  Terminal,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  DatabaseEngine,
  DbmlSchema,
  DbProgrammableObject,
  StepId,
} from "../types/studio";
import type { TtsAiSettings } from "../lib/aiSettingsUtils";
import {
  buildTourQueryPresets,
  exportStudioTourMarkdown,
  STAGE_ORDER,
  type StudioTourStep,
  type TourScope,
} from "../lib/studioTour";
import { nosqlToSqlQuery, sqlToNosqlQuery } from "../lib/queryConverter";

export type TtsEngineMode = "browser" | "gemini" | "custom";

interface StudioTourOverlayProps {
  open: boolean;
  projectName: string;
  activeStage: StepId;
  scope: TourScope;
  dbEngine: DatabaseEngine;
  schema: DbmlSchema;
  dbObjects: DbProgrammableObject[];
  steps: StudioTourStep[];
  customQuery: { sql: string; nosql: string };
  ttsSettings?: TtsAiSettings;
  onOpenTtsSettings?: () => void;
  onChangeScope: (next: TourScope) => void;
  onChangeCustomQuery: (next: { sql: string; nosql: string }) => void;
  onApplyLiveQuery: (sql: string, nosql: string, mode: DatabaseEngine) => void;
  onFocusStep: (step: StudioTourStep) => void;
  onJumpStage?: (stage: StepId) => void;
  onRedirectUi?: (route: string) => void;
  onClose: () => void;
}

type PlaybackPhase = "idle" | "loading_audio" | "speaking" | "pausing" | "finished";

const STAGE_SHORT: Record<StepId, string> = {
  bpmn: "BPMN",
  dbml: "DBML",
  mock: "Mock",
  ui: "UI",
  project: "Proyek",
};

const TEST_VOICE_SAMPLE_ID = "Halo, suara Bahasa Indonesia aktif.";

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

function pickDefaultIndonesianVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | undefined {
  return sortIndonesianFirst(voices).find((v) => isIndonesianVoice(v));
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
  "not-allowed":
    "Browser/iframe memblokir suara otomatis. Klik Tes Suara atau pakai Gemini AI TTS (ID).",
  "audio-busy": "Perangkat audio sedang dipakai aplikasi lain.",
  "synthesis-unavailable": "Mesin suara Chrome tidak tersedia di perangkat ini.",
  "synthesis-failed": "Mesin suara Chrome gagal memutar kalimat.",
  "language-unavailable":
    "Paket suara Bahasa Indonesia (id-ID) tidak tersedia di Chrome ini.",
  "voice-unavailable": "Suara yang dipilih tidak tersedia di perangkat ini.",
  network: "Suara Google online membutuhkan koneksi internet.",
};

export function StudioTourOverlay({
  open,
  projectName,
  activeStage,
  scope,
  dbEngine,
  schema,
  dbObjects,
  steps: incomingSteps,
  customQuery,
  ttsSettings,
  onOpenTtsSettings,
  onChangeScope,
  onChangeCustomQuery,
  onApplyLiveQuery,
  onFocusStep,
  onJumpStage,
  onRedirectUi,
  onClose,
}: StudioTourOverlayProps) {
  const { lang, t } = useI18n();
  const [steps, setSteps] = useState<StudioTourStep[]>(incomingSteps);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [phase, setPhase] = useState<PlaybackPhase>("idle");
  const [ttsMode, setTtsMode] = useState<TtsEngineMode>(ttsSettings?.provider || "gemini");
  const [geminiVoice, setGeminiVoice] = useState(ttsSettings?.geminiVoice || "Kore");
  const [speechRate, setSpeechRate] = useState(1.0);
  const [pauseSeconds, setPauseSeconds] = useState(2.5);
  const [muted, setMuted] = useState(false);
  const [countdownMs, setCountdownMs] = useState(0);
  const [showStepList, setShowStepList] = useState(false);
  const [showQueryDrawer, setShowQueryDrawer] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [queryDraftMode, setQueryDraftMode] = useState<DatabaseEngine>(dbEngine);
  const [querySqlDraft, setQuerySqlDraft] = useState("");
  const [queryNosqlDraft, setQueryNosqlDraft] = useState("");
  const [generatingStory, setGeneratingStory] = useState(false);
  const [testingVoice, setTestingVoice] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceUri, setSelectedVoiceUri] = useState<string>("");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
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
  const lastStepKeySignatureRef = useRef("");

  const presets = useMemo(
    () => buildTourQueryPresets(schema, dbObjects),
    [schema, dbObjects]
  );

  // Sync TTS provider/voice when updated from Provider AI & TTS settings panel
  useEffect(() => {
    if (!ttsSettings) return;
    setTtsMode(ttsSettings.provider);
    if (ttsSettings.geminiVoice) {
      setGeminiVoice(ttsSettings.geminiVoice);
    }
  }, [ttsSettings?.provider, ttsSettings?.geminiVoice]);

  // Sync draft query when presets/customQuery/engine changes
  useEffect(() => {
    setQueryDraftMode(dbEngine);
    const defaultPreset = presets[0];
    setQuerySqlDraft(customQuery.sql || defaultPreset?.sql || "");
    setQueryNosqlDraft(customQuery.nosql || defaultPreset?.nosql || "");
  }, [dbEngine, customQuery.sql, customQuery.nosql, presets]);

  // Reset steps when overlay opens or tour step signature changes (e.g. scope/stage switch)
  const stepSignature = useMemo(
    () => `${scope}:${incomingSteps.map((s) => s.key).join("|")}`,
    [scope, incomingSteps]
  );

  useEffect(() => {
    if (!open) {
      stopAllAudioAndTimers();
      lastStepKeySignatureRef.current = "";
      return;
    }
    if (lastStepKeySignatureRef.current !== stepSignature) {
      stopAllAudioAndTimers();
      lastStepKeySignatureRef.current = stepSignature;
      setSteps(incomingSteps);
      setCurrentIndex(0);
      setIsPlaying(false);
      setPhase("idle");
      setErrorMsg(null);
      setStatusMessage(null);
      setCountdownMs(0);
      setShowStepList(false);
      if (incomingSteps[0]) {
        onFocusStep(incomingSteps[0]);
      }
    }
  }, [open, stepSignature]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopAllAudioAndTimers();
    };
  }, []);

  // Load free Chrome / Browser Web Speech API voices prioritizing id-ID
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

  const clearTimers = () => {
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
  };

  const stopAllAudioAndTimers = () => {
    runTokenRef.current += 1;
    clearTimers();
    if (abortControllerRef.current) {
      try {
        abortControllerRef.current.abort();
      } catch {
        // ignore abort error
      }
      abortControllerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        if (
          window.speechSynthesis.speaking ||
          window.speechSynthesis.pending ||
          utterRef.current
        ) {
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
    setTestingVoice(false);
  };

  // Focus diagram / table / mock query / UI page whenever active step changes
  useEffect(() => {
    if (open && activeStep) {
      onFocusStep(activeStep);
    }
  }, [open, currentIndex, activeStep?.key]);

  const fetchGeminiTtsUrl = async (
    text: string,
    voice: string,
    signal?: AbortSignal,
    timeoutMs = 10000,
    providerOverride?: "gemini" | "custom"
  ): Promise<string> => {
    const activeProv = providerOverride || (ttsMode === "custom" ? "custom" : "gemini");
    const effectiveVoice =
      activeProv === "custom" ? ttsSettings?.custom.voice || voice : voice;
    const effectiveLang =
      ttsSettings?.language && ttsSettings.language !== "id-ID"
        ? ttsSettings.language
        : getTtsLanguageTag(lang);
    const cacheKey = `${activeProv}:${effectiveLang}:${effectiveVoice}:${text}`;
    const existing = audioCacheRef.current.get(cacheKey);
    if (existing) return existing;

    const controller = new AbortController();
    let timedOut = false;
    const timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    const onExternalAbort = () => controller.abort();
    signal?.addEventListener("abort", onExternalAbort, { once: true });

    try {
      const resp = await fetch("/api/ai/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: activeProv,
          text,
          voice: effectiveVoice,
          language: effectiveLang,
        }),
        signal: controller.signal,
      });
      const data = (await resp.json()) as {
        data?: string;
        mimeType?: string;
        error?: string;
      };
      if (!resp.ok || !data.data) {
        throw new Error(
          data.error || "Audio TTS Bahasa Indonesia belum dapat dibuat."
        );
      }
      const wavUrl = `data:${data.mimeType || "audio/wav"};base64,${data.data}`;
      audioCacheRef.current.set(cacheKey, wavUrl);
      return wavUrl;
    } catch (err) {
      if (timedOut) {
        throw new Error(
          "Server suara AI melewati batas waktu (10 detik). Coba lagi atau gunakan Chrome TTS."
        );
      }
      throw err;
    } finally {
      window.clearTimeout(timeoutId);
      signal?.removeEventListener("abort", onExternalAbort);
    }
  };

  const prefetchNextGeminiAudio = (stepIdx: number) => {
    if (ttsMode !== "gemini" || muted) return;
    const target = steps[stepIdx + 1];
    if (!target) return;
    const cacheKey = `id-ID:${geminiVoice}:${target.narration}`;
    if (
      audioCacheRef.current.has(cacheKey) ||
      prefetchingRef.current.has(cacheKey)
    ) {
      return;
    }
    prefetchingRef.current.add(cacheKey);
    void fetchGeminiTtsUrl(target.narration, geminiVoice, undefined, 12000)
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
    options?: { overrideVoiceUri?: string; isTest?: boolean }
  ) => {
    const isTest = Boolean(options?.isTest);
    const hasSpeech =
      typeof window !== "undefined" && "speechSynthesis" in window;
    if (!hasSpeech) {
      setErrorMsg("Browser ini tidak mendukung Chrome TTS (Web Speech API).");
      setTestingVoice(false);
      setIsPlaying(false);
      setPhase("idle");
      return;
    }

    const chunks = splitNarrationChunks(text);
    if (chunks.length === 0) {
      onComplete();
      return;
    }

    const voiceUriToUse =
      options?.overrideVoiceUri !== undefined
        ? options.overrideVoiceUri
        : selectedVoiceUri;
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

    const abortFailure = (msg: string) => {
      clearWatchers();
      utterRef.current = null;
      if (runTokenRef.current !== token) return;
      setStatusMessage(null);
      setErrorMsg(msg);
      setTestingVoice(false);
      setIsPlaying(false);
      setPhase("idle");
    };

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
      if (!isTest) setPhase("speaking");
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
          (voiceUriToUse
            ? liveVoices.find((v) => v.voiceURI === voiceUriToUse)
            : undefined) || pickDefaultIndonesianVoice(liveVoices);
        if (picked) {
          utter.voice = picked;
          utter.lang = picked.lang || "id-ID";
          assignedVoice = true;
        }
      }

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
            "Suara Chrome terpilih gagal diputar. Mencoba suara default Bahasa Indonesia..."
          );
          try {
            window.speechSynthesis.cancel();
          } catch {
            // ignore
          }
          speakDelayTimerRef.current = window.setTimeout(
            () => speakChunk(true),
            60
          );
          return;
        }

        const friendly =
          SPEECH_ERROR_ID[code] || `Gagal memutar suara Chrome (${code}).`;
        if (
          isTest ||
          code === "synthesis-failed" ||
          code === "synthesis-unavailable" ||
          code === "not-allowed" ||
          code === "language-unavailable"
        ) {
          abortFailure(friendly);
          return;
        }
        setErrorMsg(friendly);
        nextChunk();
      };

      try {
        window.speechSynthesis.speak(utter);
      } catch (err) {
        abortFailure(
          `Chrome TTS gagal dijalankan (${(err as Error)?.message || "unknown"}).`
        );
        return;
      }

      // Watchdog: cleanly stop spinner if Chrome swallows speech without events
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
              speakDelayTimerRef.current = window.setTimeout(
                () => speakChunk(true),
                60
              );
              return;
            }
            abortFailure(
              "Chrome tidak mengeluarkan suara di tab/perangkat ini (kemungkinan paket suara OS belum ada atau dibatasi iframe). Klik Gemini AI TTS (ID) agar suara Bahasa Indonesia langsung terdengar."
            );
          }
        }, 1800);
      }

      const safetyMs = isTest
        ? 4500
        : Math.max(
            4000,
            Math.round(
              (chunkText.split(/\s+/).length * 580) /
                Math.max(0.6, speechRate)
            )
          );
      fallbackReadTimerRef.current = window.setTimeout(nextChunk, safetyMs);
    };

    const wasActive =
      window.speechSynthesis.speaking || window.speechSynthesis.pending;
    if (wasActive) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
      speakDelayTimerRef.current = window.setTimeout(
        () => speakChunk(false),
        60
      );
    } else {
      speakChunk(false);
    }
  };

  const speakCurrentStep = async (
    step: StudioTourStep,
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
      const readingMs = Math.min(
        4500,
        Math.max(1500, step.narration.length * 38)
      );
      fallbackReadTimerRef.current = window.setTimeout(() => {
        beginPauseThenAdvance(stepIdx, token);
      }, readingMs);
      return;
    }

    if (mode === "gemini" || mode === "custom") {
      setPhase("loading_audio");
      const controller = new AbortController();
      abortControllerRef.current = controller;
      try {
        const wavUrl = await fetchGeminiTtsUrl(
          step.narration,
          geminiVoice,
          controller.signal,
          12000,
          mode
        );
        if (runTokenRef.current !== token) return;
        abortControllerRef.current = null;

        prefetchNextGeminiAudio(stepIdx);

        const audio = new Audio(wavUrl);
        audio.volume = 1.0;
        audio.playbackRate = speechRate;
        audioRef.current = audio;
        setPhase("speaking");
        audio.onended = () => beginPauseThenAdvance(stepIdx, token);
        audio.onerror = () => {
          setErrorMsg(
            "Audio AI gagal diputar. Beralih sementara ke suara browser Bahasa Indonesia."
          );
          speakWithBrowserIndonesian(step.narration, token, () =>
            beginPauseThenAdvance(stepIdx, token)
          );
        };
        await audio.play();
        return;
      } catch (err) {
        if (runTokenRef.current !== token) return;
        abortControllerRef.current = null;
        if ((err as Error)?.name === "AbortError") return;
        const msg = (err as Error).message || "Audio TTS AI gagal dimuat.";
        setErrorMsg(
          `${msg} Menggunakan suara browser Bahasa Indonesia sebagai cadangan.`
        );
        speakWithBrowserIndonesian(step.narration, token, () =>
          beginPauseThenAdvance(stepIdx, token)
        );
        return;
      }
    }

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
      { overrideVoiceUri }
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
    // Allow cancelling an in-progress voice test immediately on second click
    if (testingVoice) {
      stopAllAudioAndTimers();
      setTestingVoice(false);
      setStatusMessage("Tes suara dibatalkan.");
      window.setTimeout(() => setStatusMessage(null), 2000);
      return;
    }

    if (muted) setMuted(false);
    stopAllAudioAndTimers();
    const token = runTokenRef.current;
    setTestingVoice(true);
    setErrorMsg(null);
    setStatusMessage(
      ttsMode === "custom"
        ? "Memuat sampel dari endpoint TTS custom..."
        : ttsMode === "gemini"
        ? "Memuat sampel cepat suara Gemini AI (ID)..."
        : "Menguji suara Chrome (id-ID)..."
    );

    try {
      if (ttsMode === "gemini" || ttsMode === "custom") {
        const controller = new AbortController();
        abortControllerRef.current = controller;
        const wavUrl = await fetchGeminiTtsUrl(
          TEST_VOICE_SAMPLE_ID,
          geminiVoice,
          controller.signal,
          15000,
          ttsMode
        );
        if (runTokenRef.current !== token) return;
        abortControllerRef.current = null;
        const audio = new Audio(wavUrl);
        audio.volume = 1.0;
        audio.playbackRate = speechRate;
        audioRef.current = audio;
        setStatusMessage("Memutar sampel suara Bahasa Indonesia...");
        audio.onended = () => {
          if (runTokenRef.current !== token) return;
          setTestingVoice(false);
          setStatusMessage("Suara Gemini AI (ID) siap digunakan.");
          window.setTimeout(() => setStatusMessage(null), 2500);
        };
        audio.onerror = () => {
          if (runTokenRef.current !== token) return;
          setTestingVoice(false);
          setStatusMessage(null);
          setErrorMsg("Gagal memutar audio tes Gemini AI TTS.");
        };
        await audio.play();
      } else {
        speakWithBrowserIndonesian(
          TEST_VOICE_SAMPLE_ID,
          token,
          () => {
            if (runTokenRef.current !== token) return;
            setTestingVoice(false);
            setStatusMessage("Suara Chrome TTS selesai diuji.");
            window.setTimeout(() => setStatusMessage(null), 2500);
          },
          { isTest: true }
        );
      }
    } catch (err) {
      if (runTokenRef.current !== token) return;
      abortControllerRef.current = null;
      setTestingVoice(false);
      setStatusMessage(null);
      if ((err as Error)?.name !== "AbortError") {
        setErrorMsg((err as Error).message || "Tes suara gagal.");
      }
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

  const handleJumpToStagePill = (targetStage: StepId) => {
    const idx = steps.findIndex((s) => s.stage === targetStage);
    if (idx >= 0) {
      handleJump(idx);
      return;
    }
    onJumpStage?.(targetStage);
  };

  const handleGenerateAiStory = async () => {
    setGeneratingStory(true);
    setErrorMsg(null);
    setStatusMessage(
      lang === "en"
        ? "Writing presentation story script with Gemini AI..."
        : "Menyusun naskah cerita presentasi dengan Gemini AI..."
    );
    try {
      const resp = await fetch("/api/ai/tour-story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectName,
          lang,
          steps: steps.slice(0, 30),
        }),
      });
      const data = (await resp.json()) as {
        segments?: Array<{ key: string; narration: string; pauseMs?: number }>;
        error?: string;
      };
      if (!resp.ok || !Array.isArray(data.segments)) {
        throw new Error(data.error || (lang === "en" ? "Failed to generate AI story." : "Gagal menyusun cerita AI."));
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
      window.setTimeout(() => setStatusMessage(null), 3500);
    } catch (err) {
      setStatusMessage(null);
      setErrorMsg((err as Error).message);
    } finally {
      setGeneratingStory(false);
    }
  };

  const handleDownloadScript = () => {
    const md = exportStudioTourMarkdown(projectName, steps);
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `naskah-tour-${projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSwitchQueryMode = (nextMode: DatabaseEngine) => {
    if (nextMode === queryDraftMode) return;
    if (nextMode === "nosql" && querySqlDraft.trim()) {
      const conv = sqlToNosqlQuery(querySqlDraft);
      if (conv.converted) setQueryNosqlDraft(conv.query);
    } else if (nextMode === "sql" && queryNosqlDraft.trim()) {
      const conv = nosqlToSqlQuery(queryNosqlDraft);
      if (conv.converted) setQuerySqlDraft(conv.query);
    }
    setQueryDraftMode(nextMode);
  };

  const handleRunCustomDemoQuery = () => {
    let sql = querySqlDraft.trim();
    let nosql = queryNosqlDraft.trim();
    if (queryDraftMode === "sql" && sql) {
      const conv = sqlToNosqlQuery(sql);
      if (conv.converted) {
        nosql = conv.query;
        setQueryNosqlDraft(nosql);
      }
    } else if (queryDraftMode === "nosql" && nosql) {
      const conv = nosqlToSqlQuery(nosql);
      if (conv.converted) {
        sql = conv.query;
        setQuerySqlDraft(sql);
      }
    }
    onChangeCustomQuery({ sql, nosql });
    onApplyLiveQuery(sql, nosql, queryDraftMode);
    setStatusMessage("Query demo dijalankan live di Mock Data → Query Console.");
    window.setTimeout(() => setStatusMessage(null), 2600);
  };

  const pauseProgressPct = useMemo(() => {
    const total = Math.max(800, pauseSeconds * 1000);
    return Math.max(0, Math.min(100, ((total - countdownMs) / total) * 100));
  }, [countdownMs, pauseSeconds]);

  const totalProgressPct =
    steps.length > 0 ? ((currentIndex + 1) / steps.length) * 100 : 0;

  if (!open || !activeStep) return null;

  return (
    <div
      data-testid="studio-tour-overlay"
      className="fixed inset-x-0 bottom-0 z-50 px-2 pb-2 sm:px-3 sm:pb-3 pointer-events-none flex justify-center"
    >
      <div className="pointer-events-auto w-full max-w-6xl bg-[#0F172A] text-white border border-[#334155] rounded-xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[48vh] sm:max-h-[78vh]">
        {/* Top Progress Strip */}
        <div className="h-1 w-full bg-[#1E293B]">
          <div
            className="h-full bg-gradient-to-r from-[#2563EB] to-[#10B981] transition-all duration-300"
            style={{ width: `${totalProgressPct}%` }}
          />
        </div>

        {/* Header Row */}
        <div className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 border-b border-[#1E293B] flex flex-wrap lg:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-[#2563EB] text-[10px] font-bold tracking-wide uppercase shrink-0 tabular-nums">
              Tour {currentIndex + 1}/{steps.length}
            </span>

            {/* Scope Toggle */}
            <div className="flex items-center p-0.5 rounded-md bg-[#1E293B] border border-[#334155] text-[10px] font-semibold shrink-0">
              <button
                type="button"
                onClick={() => onChangeScope("stage")}
                className={`px-2 py-0.5 rounded transition-colors ${
                  scope === "stage"
                    ? "bg-[#10B981] text-[#052E16]"
                    : "text-[#94A3B8] hover:text-white"
                }`}
              >
                {t.tour.tabFocus}
              </button>
              <button
                type="button"
                onClick={() => onChangeScope("full")}
                className={`px-2 py-0.5 rounded transition-colors ${
                  scope === "full"
                    ? "bg-[#2563EB] text-white"
                    : "text-[#94A3B8] hover:text-white"
                }`}
              >
                {t.tour.fullTour}
              </button>
            </div>

            {/* Stage Indicator Pills */}
            <div className="hidden lg:flex items-center gap-0.5 text-[10px] shrink-0">
              {STAGE_ORDER.map((st, idx) => {
                const isCurrent = activeStep.stage === st;
                const isInTour = steps.some((s) => s.stage === st);
                return (
                  <React.Fragment key={st}>
                    <button
                      type="button"
                      onClick={() => handleJumpToStagePill(st)}
                      className={`px-1.5 py-0.5 rounded transition-colors whitespace-nowrap ${
                        isCurrent
                          ? "bg-[#064E3B] text-[#6EE7B7] border border-[#10B981]/60 font-semibold"
                          : isInTour || activeStage === st
                          ? "text-[#CBD5E1] hover:bg-[#1E293B]"
                          : "text-[#64748B] hover:text-[#CBD5E1] hover:bg-[#1E293B]"
                      }`}
                    >
                      {STAGE_SHORT[st]}
                    </button>
                    {idx < STAGE_ORDER.length - 1 && (
                      <span className="text-[#475569]">›</span>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowQueryDrawer((v) => !v)}
              className={`h-7 px-2 rounded-md border text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap ${
                showQueryDrawer || activeStep.stage === "mock"
                  ? "bg-[#064E3B] border-[#10B981]/60 text-[#A7F3D0]"
                  : "bg-[#1E293B] hover:bg-[#334155] border-[#334155] text-[#CBD5E1]"
              }`}
            >
              <Terminal className="w-3 h-3" />
              <span>Query Demo</span>
            </button>
            <button
              type="button"
              disabled={generatingStory}
              onClick={handleGenerateAiStory}
              className="h-7 px-2 rounded-md bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-[11px] font-medium text-[#93C5FD] flex items-center gap-1 disabled:opacity-60"
            >
              {generatingStory ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
              <span className="hidden md:inline">Cerita AI</span>
            </button>
            {onOpenTtsSettings && (
              <button
                type="button"
                onClick={onOpenTtsSettings}
                title="Atur Provider AI Generate & AI TTS secara terpisah"
                className="h-7 px-2 rounded-md bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-[11px] font-medium text-[#A7F3D0] flex items-center gap-1"
              >
                <Settings2 className="w-3 h-3" />
                <span className="hidden lg:inline">Provider TTS</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDownloadScript}
              title="Unduh naskah presentasi (.md)"
              className="h-7 px-2 rounded-md bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1] flex items-center gap-1 text-[11px]"
            >
              <Download className="w-3 h-3" />
              <span className="hidden xl:inline">Naskah</span>
            </button>
            <button
              type="button"
              onClick={() => setShowStepList((v) => !v)}
              className={`h-7 px-2 rounded-md flex items-center gap-1 text-[11px] ${
                showStepList
                  ? "bg-[#2563EB] text-white"
                  : "bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1]"
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Daftar</span>
            </button>
            <button
              type="button"
              onClick={() => setMinimized((v) => !v)}
              title={minimized ? "Perluas panel tour" : "Perkecil agar kanvas lebih lega"}
              aria-label={minimized ? "Perluas panel tour" : "Perkecil panel tour"}
              className="h-7 w-7 rounded-md bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1] hover:text-white flex items-center justify-center transition-colors"
            >
              {minimized ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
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

        {/* Collapsible Live Query Demo Configurator */}
        {!minimized && showQueryDrawer && (
          <div className="border-b border-[#1E293B] bg-[#0B1222] px-4 py-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="w-3.5 h-3.5 text-[#10B981]" />
                <span className="text-[11px] font-semibold text-[#E2E8F0]">
                  Atur & Uji Query Demo Live (Presentasi Data Nyata)
                </span>
              </div>
              <div className="flex items-center gap-1 p-0.5 rounded bg-[#1E293B] border border-[#334155] text-[10px]">
                <button
                  type="button"
                  onClick={() => handleSwitchQueryMode("sql")}
                  className={`px-2 py-0.5 rounded font-medium ${
                    queryDraftMode === "sql"
                      ? "bg-[#2563EB] text-white"
                      : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  SQL (SQLite)
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchQueryMode("nosql")}
                  className={`px-2 py-0.5 rounded font-medium ${
                    queryDraftMode === "nosql"
                      ? "bg-[#10B981] text-[#052E16]"
                      : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  NoSQL (Mongo)
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setQuerySqlDraft(p.sql);
                    setQueryNosqlDraft(p.nosql);
                  }}
                  title={p.description}
                  className="px-2 py-0.5 rounded-md bg-[#1E293B] hover:bg-[#334155] border border-[#334155] text-[10.5px] text-[#CBD5E1] hover:text-white transition-colors"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-stretch gap-2">
              <textarea
                aria-label="Query demo presentasi"
                rows={2}
                value={queryDraftMode === "sql" ? querySqlDraft : queryNosqlDraft}
                onChange={(e) =>
                  queryDraftMode === "sql"
                    ? setQuerySqlDraft(e.target.value)
                    : setQueryNosqlDraft(e.target.value)
                }
                placeholder={
                  queryDraftMode === "sql"
                    ? "SELECT * FROM orders LIMIT 10;"
                    : "db.orders.find({}).limit(10)"
                }
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0F172A] border border-[#334155] text-[11px] font-mono text-[#E2E8F0] focus:outline-none focus:border-[#10B981] resize-none"
              />
              <button
                type="button"
                onClick={handleRunCustomDemoQuery}
                className="px-3 rounded-lg bg-[#10B981] hover:bg-[#059669] text-[#052E16] font-semibold text-xs flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Uji Query Live</span>
              </button>
            </div>
          </div>
        )}

        {/* Collapsible Step List */}
        {!minimized && showStepList && (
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
                <span className="font-mono text-[10px] opacity-75 w-5 shrink-0">
                  {idx + 1}.
                </span>
                <span className="text-[9px] px-1 py-0.5 rounded bg-black/25 font-semibold uppercase shrink-0">
                  {STAGE_SHORT[s.stage]}
                </span>
                <span className="truncate flex-1">{s.title}</span>
              </button>
            ))}
          </div>
        )}

        {minimized ? (
          <div className="px-3.5 py-1.5 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#064E3B] text-[#6EE7B7] shrink-0">
                {activeStep.stageLabel}
              </span>
              <span className="font-semibold text-white truncate">
                {activeStep.title}
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Langkah sebelumnya"
                disabled={currentIndex === 0}
                onClick={handlePrev}
                className="h-7 w-7 rounded bg-[#1E293B] hover:bg-[#334155] disabled:opacity-40 flex items-center justify-center"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                className="h-7 px-2.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold flex items-center gap-1 text-[11px]"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3 h-3" />
                    <span>Jeda</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" />
                    <span>Mulai</span>
                  </>
                )}
              </button>
              <button
                type="button"
                aria-label="Langkah berikutnya"
                disabled={currentIndex >= steps.length - 1}
                onClick={handleNext}
                className="h-7 w-7 rounded bg-[#1E293B] hover:bg-[#334155] disabled:opacity-40 flex items-center justify-center"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
        <>
        {/* Main Animated Story Slide Body */}
        <div className="px-3 sm:px-3.5 py-2 sm:py-2.5 space-y-1.5 sm:space-y-2 overflow-y-auto flex-1 min-h-0">
          <div
            key={activeStep.key}
            className="flex flex-wrap items-start justify-between gap-2 tour-fade-in"
          >
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#1E293B] border border-[#334155] text-[#93C5FD] uppercase">
                  {activeStep.stageLabel}
                </span>
                <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                  {activeStep.title}
                </h3>
                {activeStep.actorRole && (
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#1E293B] border border-[#334155] text-[#CBD5E1]">
                    {activeStep.actorRole}
                  </span>
                )}
                {activeStep.dbOperation && (
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#064E3B] border border-[#059669]/50 text-[#A7F3D0]">
                    DB {activeStep.dbOperation}{" "}
                    {activeStep.targetTable ? `→ ${activeStep.targetTable}` : ""}
                  </span>
                )}
                {activeStep.dbTable && activeStep.stage === "dbml" && (
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#064E3B] border border-[#10B981]/60 text-[#A7F3D0]">
                    {activeStep.dbColumn
                      ? `Field: ${activeStep.dbTable}.${activeStep.dbColumn}`
                      : `Tabel: ${activeStep.dbTable}`}
                  </span>
                )}
                {activeStep.uiViewMode && activeStep.stage === "ui" && (
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#0F172A] border border-[#475569] text-[#E2E8F0]">
                    Mode:{" "}
                    {activeStep.uiViewMode === "foundation"
                      ? "Komponen & Docs"
                      : activeStep.uiViewMode === "grapes"
                      ? "GrapesJS"
                      : "Monaco"}
                  </span>
                )}
                {activeStep.uiActionTrigger && activeStep.stage === "ui" && (
                  <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded bg-[#1E3A8A]/70 border border-[#3B82F6]/60 text-[#BFDBFE]">
                    Aksi: {activeStep.uiActionTrigger}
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
              {activeStep.subtitle && (
                <div className="text-[11px] text-[#94A3B8]">
                  {activeStep.subtitle}
                </div>
              )}
              {activeStep.goal && (
                <div className="text-[11.5px] text-[#A7F3D0] bg-[#064E3B]/45 border border-[#10B981]/35 rounded-md px-2.5 py-1 leading-snug">
                  <strong className="uppercase tracking-wide text-[9.5px] mr-1.5 text-[#6EE7B7]">
                    {t.tour.goal}
                  </strong>
                  <span>{activeStep.goal}</span>
                </div>
              )}
              <p className="text-xs sm:text-[13px] text-[#E2E8F0] leading-snug">
                <strong className="uppercase tracking-wide text-[9.5px] mr-1.5 text-[#93C5FD]">
                  {t.tour.explanation}
                </strong>
                <span>{activeStep.narration}</span>
              </p>
            </div>

            {activeStep.uiRoute && onRedirectUi && activeStep.stage !== "ui" && (
              <button
                type="button"
                onClick={() => {
                  stopAllAudioAndTimers();
                  setIsPlaying(false);
                  onRedirectUi(activeStep.uiRoute!);
                }}
                className="h-8 px-3 rounded-lg bg-[#1E293B] hover:bg-[#2563EB] border border-[#334155] text-xs font-medium text-white flex items-center gap-1.5 shrink-0 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka UI {activeStep.uiRoute}</span>
              </button>
            )}
          </div>

          {/* Pause Countdown Bar */}
          {phase === "pausing" && nextStep && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-[#93C5FD]">
                <span>
                  Jeda penjelasan · pindah ke{" "}
                  <strong className="text-white">{nextStep.title}</strong>
                  {nextStep.stage !== activeStep.stage
                    ? ` (redirect ke ${nextStep.stageLabel})`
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
              <span>
                Membuat suara Bahasa Indonesia (id-ID) via Gemini AI TTS (
                {geminiVoice})...
              </span>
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
              {ttsMode === "browser" ? (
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
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStatusMessage(null);
                    setTtsMode("browser");
                    if (isPlaying && activeStep && !muted) {
                      skipNextAutoSpeakRef.current = true;
                      void speakCurrentStep(activeStep, currentIndex, "browser");
                    }
                  }}
                  className="px-2.5 py-1 rounded bg-[#059669] hover:bg-[#047857] text-white text-[11px] font-medium whitespace-nowrap"
                >
                  Pakai Chrome TTS (Gratis)
                </button>
              )}
            </div>
          )}
        </div>

        {/* Sticky Controls Toolbar — always visible on mobile without scrolling */}
        <div className="px-3 sm:px-3.5 py-2 border-t border-[#1E293B] bg-[#0F172A] shrink-0 flex flex-wrap lg:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 text-xs">
          <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
              <button
                type="button"
                aria-label="Langkah sebelumnya"
                disabled={currentIndex === 0}
                onClick={handlePrev}
                className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg bg-[#1E293B] hover:bg-[#334155] disabled:opacity-40 flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                className="h-7 sm:h-8 px-2.5 sm:px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold flex items-center gap-1 sm:gap-1.5 whitespace-nowrap"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>{t.tour.pause}</span>
                  </>
                ) : phase === "finished" ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t.tour.restart}</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>{t.tour.startPresentation}</span>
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
                  muted
                    ? "bg-[#7F1D1D] text-[#FECACA]"
                    : "bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1]"
                }`}
              >
                {muted ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={handleTestVoice}
                title={
                  testingVoice
                    ? "Klik untuk membatalkan tes suara"
                    : "Uji suara Bahasa Indonesia sekarang"
                }
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition-colors ${
                  testingVoice
                    ? "bg-[#7F1D1D]/70 border-[#DC2626] text-[#FECACA] hover:bg-[#991B1B]"
                    : "bg-[#1E293B] hover:bg-[#334155] border-[#334155] text-[#CBD5E1] hover:text-white"
                }`}
              >
                {testingVoice ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span className="hidden sm:inline">Stop Tes</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3 h-3 text-[#10B981]" />
                    <span className="hidden sm:inline">Tes Suara</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#CBD5E1]">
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
                    ttsMode === "gemini"
                      ? "bg-[#2563EB] text-white"
                      : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  Gemini AI TTS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStatusMessage(null);
                    setErrorMsg(null);
                    setTtsMode("custom");
                    if (!ttsSettings?.custom.endpointUrl) {
                      onOpenTtsSettings?.();
                    } else if (isPlaying && activeStep && !muted) {
                      skipNextAutoSpeakRef.current = true;
                      void speakCurrentStep(activeStep, currentIndex, "custom");
                    }
                  }}
                  className={`px-2 py-0.5 rounded font-medium ${
                    ttsMode === "custom"
                      ? "bg-[#059669] text-white"
                      : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  Custom TTS
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStatusMessage(null);
                    setErrorMsg(null);
                    setTtsMode("browser");
                    if (isPlaying && activeStep && !muted) {
                      skipNextAutoSpeakRef.current = true;
                      void speakCurrentStep(activeStep, currentIndex, "browser");
                    }
                  }}
                  className={`px-2 py-0.5 rounded font-medium ${
                    ttsMode === "browser"
                      ? "bg-[#2563EB] text-white"
                      : "text-[#94A3B8] hover:text-white"
                  }`}
                >
                  Chrome Gratis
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
                      void speakCurrentStep(
                        activeStep,
                        currentIndex,
                        "browser",
                        nextUri
                      );
                    }
                  }}
                  className="h-7 px-2 rounded bg-[#1E293B] border border-[#334155] text-white max-w-[185px]"
                >
                  <option value="">Auto Bahasa Indonesia (id-ID)</option>
                  {availableVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {isIndonesianVoice(v) ? "ID · " : ""}
                      {v.name} ({v.lang})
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
        </>
        )}
      </div>
    </div>
  );
}
