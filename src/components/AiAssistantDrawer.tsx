import React, { useEffect, useState } from "react";
import {
  Check,
  Loader2,
  MessageSquare,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import type { AiStatus, StepId } from "../types/studio";
import {
  ALLOWED_GEMINI_TEXT_MODELS,
  ALLOWED_GEMINI_VOICES,
  DEFAULT_AI_SETTINGS,
  type AiGenerateProvider,
  type AiTtsProvider,
  type CustomAuthHeaderType,
  type ServerAiSettings,
} from "../lib/aiSettingsUtils";
import { useI18n } from "../lib/i18nContext";

interface AiMessage {
  id: string;
  role: "user" | "assistant" | "error";
  text: string;
  mode?: "chat" | "apply";
  structured?: Record<string, unknown> | null;
  provider?: string;
  model?: string;
}

interface AiAssistantDrawerProps {
  open: boolean;
  step: StepId;
  initialPrompt?: string;
  initialTab?: "chat" | "settings";
  projectContext: string;
  onClose: () => void;
  onApplyStructured: (step: StepId, data: Record<string, unknown>) => string | null;
  onSettingsUpdated?: (settings: ServerAiSettings, status: AiStatus) => void;
}

const STEP_LABELS: Record<StepId, string> = {
  bpmn: "1. BPMN Canvas",
  dbml: "2. Skema DBML",
  mock: "3. Data Mockup",
  ui: "4. Visual App",
  project: "5. Arsitektur Proyek",
};

const QUICK_PROMPTS: Record<StepId, string[]> = {
  bpmn: [
    "Review alur BPMN dan cari potensi bottleneck atau cabang yang kurang.",
    "Buat alur BPMN lengkap untuk sistem e-commerce dari checkout sampai pengiriman.",
  ],
  dbml: [
    "Tambahkan indeks performa dan kolom audit pada skema DBML ini.",
    "Perbaiki relasi foreign key dan sarankan normalisasi yang lebih bersih.",
  ],
  mock: [
    "Berikan ide skenario data edge-case untuk menguji aplikasi ini.",
    "Buatkan dataset mockup realistis bahasa Indonesia sesuai tabel DBML.",
  ],
  ui: [
    "Buatkan 3 komponen UI reusable (card, tabel, form) lengkap dengan dokumentasi, props, HTML/CSS, dan kode komponen.",
    "Rekomendasikan kombinasi Frontend Framework (React, Next.js, Vue, Nuxt, SvelteKit, Angular, Astro) dan CSS Framework terbaik.",
    "Rancang susunan halaman & route utama berdasarkan entitas DBML.",
  ],
  project: [
    "Bandingkan Feature-Based vs Clean Architecture untuk skala proyek ini.",
    "Rekomendasikan konfigurasi platform, testing, keamanan, dan CI/CD optimal.",
  ],
};

function StatusDot({ ok, label }: { ok?: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-md border ${
        ok
          ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]"
          : "bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]"
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${ok ? "bg-[#059669]" : "bg-[#D97706]"}`}
      />
      <span className="font-mono">{label}</span>
      <span className="font-sans">{ok ? "Tersedia" : "Belum disetel"}</span>
    </span>
  );
}

export function AiAssistantDrawer({
  open,
  step,
  initialPrompt,
  initialTab = "chat",
  projectContext,
  onClose,
  onApplyStructured,
  onSettingsUpdated,
}: AiAssistantDrawerProps) {
  const { lang, t } = useI18n();
  const [drawerTab, setDrawerTab] = useState<"chat" | "settings">(initialTab);
  const [settings, setSettings] = useState<ServerAiSettings>(DEFAULT_AI_SETTINGS);
  const [mode, setMode] = useState<"chat" | "apply">("chat");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDrawerTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    setApplyError(null);
  }, [step]);

  useEffect(() => {
    if (!open) return;
    fetch("/api/ai/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: AiStatus | null) => {
        if (data) {
          setStatus(data);
          if (data.settings) {
            setSettings(data.settings);
          } else if (data.openaiModel) {
            setSettings((prev) => ({
              ...prev,
              generate: { ...prev.generate, openaiModel: data.openaiModel },
            }));
          }
        }
      })
      .catch(() => {
        // Ignore transient status fetch failure
      });
  }, [open]);

  useEffect(() => {
    if (open && initialPrompt) {
      setInput(initialPrompt);
      setDrawerTab("chat");
    }
  }, [open, initialPrompt]);

  if (!open) return null;

  const activeGenProvider = settings.generate.provider;
  const activeGenModel =
    activeGenProvider === "gemini"
      ? settings.generate.geminiModel
      : activeGenProvider === "openai"
      ? settings.generate.openaiModel
      : settings.generate.custom.model;

  const saveSettings = async () => {
    setSavingSettings(true);
    setSettingsMessage(null);
    try {
      const res = await fetch("/api/ai/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsMessage({
          kind: "error",
          text: data.error || t.aiDrawer.saveSettingsInvalid,
        });
      } else {
        setStatus(data);
        if (data.settings) {
          setSettings(data.settings);
          onSettingsUpdated?.(data.settings, data);
        }
        setSettingsMessage({
          kind: "ok",
          text: t.aiDrawer.saveSettingsOk,
        });
      }
    } catch {
      setSettingsMessage({
        kind: "error",
        text: t.aiDrawer.saveSettingsError,
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const sendPrompt = async (customPrompt?: string, overrideMode?: "chat" | "apply") => {
    const text = (customPrompt ?? input).trim();
    if (!text || loading) return;
    const activeMode = overrideMode ?? mode;

    const userMsg: AiMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      text,
      mode: activeMode,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setApplyError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: activeGenProvider,
          model: activeGenModel,
          step,
          mode: activeMode,
          lang,
          prompt: text,
          context: projectContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e_${Date.now()}`,
            role: "error",
            text: data.error || t.aiDrawer.genericError,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: "assistant",
            text: data.text || (lang === "en" ? "Done." : "Selesai."),
            mode: data.mode,
            structured: data.structured ?? null,
            provider: data.provider,
            model: data.model,
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: "error",
          text: t.aiDrawer.serverConnError,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Asisten AI Rangka"
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/25"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-[460px] 2xl:max-w-[520px] h-full bg-white border-l border-[#E2E8F0] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              <span>{t.aiDrawer.title}</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              {t.aiDrawer.activeContext}: {t.aiDrawer.stepLabels[step]}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {drawerTab === "chat" && messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setAppliedId(null);
                  setApplyError(null);
                }}
                className="px-2 h-8 rounded-md text-xs text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
              >
                {t.aiDrawer.clear}
              </button>
            )}
            <button
              type="button"
              aria-label={t.aiDrawer.closeAria}
              onClick={onClose}
              className="w-8 h-8 rounded-md hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Drawer Tabs: Chat vs Separate AI Generate & AI TTS Provider Settings */}
        <div className="px-4 pt-3 pb-2 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B]">
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#E2E8F0] dark:bg-[#1E293B] rounded-lg">
            <button
              type="button"
              onClick={() => setDrawerTab("chat")}
              className={`py-1.5 text-xs font-medium rounded-md flex items-center justify-center gap-1.5 transition-colors ${
                drawerTab === "chat"
                  ? "bg-white dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] shadow-xs"
                  : "text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#E2E8F0]"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{t.aiDrawer.tabChat}</span>
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab("settings")}
              className={`py-1.5 text-xs font-medium rounded-md flex items-center justify-center gap-1.5 transition-colors ${
                drawerTab === "settings"
                  ? "bg-white dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F8FAFC] shadow-xs"
                  : "text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#E2E8F0]"
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{t.aiDrawer.tabSettings}</span>
            </button>
          </div>
        </div>

        {drawerTab === "settings" ? (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Security notice — keys stay strictly on server env vars */}
            <div className="p-3 rounded-xl bg-[#F0F9FF] border border-[#BAE6FD] flex items-start gap-2.5 text-[11px] text-[#0C4A6E] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#0284C7] shrink-0 mt-0.5" />
              <div>
                <strong>API key tersimpan aman di server.</strong> Di sini Anda bisa mengatur
                routing provider, tautan endpoint eksternal, model, suara, dan parameter JSON
                secara terpisah untuk <strong>AI Generate</strong> dan <strong>AI TTS</strong>.
                Kunci rahasia diatur melalui <strong>Settings &gt; Secrets</strong> server.
              </div>
            </div>

            {/* Section 1: AI Generate Default */}
            <section className="p-3.5 rounded-xl border border-[#E2E8F0] bg-white space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>AI Generate Default (Chat, JSON &amp; Naskah)</span>
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg">
                {(
                  [
                    { id: "gemini", label: "Gemini" },
                    { id: "openai", label: "OpenAI" },
                    { id: "custom", label: "Custom URL" },
                  ] as Array<{ id: AiGenerateProvider; label: string }>
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        generate: { ...prev.generate, provider: p.id },
                      }))
                    }
                    className={`py-1.5 text-[11px] font-medium rounded-md transition-colors ${
                      settings.generate.provider === p.id
                        ? "bg-white text-[#0F172A] shadow-xs"
                        : "text-[#475569]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {settings.generate.provider === "gemini" && (
                  <StatusDot ok={status?.geminiConfigured} label="GEMINI_API_KEY" />
                )}
                {settings.generate.provider === "openai" && (
                  <StatusDot ok={status?.openaiConfigured} label="OPENAI_API_KEY" />
                )}
                {settings.generate.provider === "custom" && (
                  <StatusDot ok={status?.customAiKeyConfigured} label="CUSTOM_AI_API_KEY" />
                )}
              </div>

              {settings.generate.provider === "gemini" && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#475569]">Model Gemini</span>
                  <select
                    value={settings.generate.geminiModel}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        generate: { ...prev.generate, geminiModel: e.target.value },
                      }))
                    }
                    className="w-full h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
                  >
                    {ALLOWED_GEMINI_TEXT_MODELS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {settings.generate.provider === "openai" && (
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#475569]">
                    Nama Model OpenAI-Compatible
                  </span>
                  <input
                    type="text"
                    value={settings.generate.openaiModel}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        generate: { ...prev.generate, openaiModel: e.target.value },
                      }))
                    }
                    placeholder="gpt-4o-mini"
                    className="w-full h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
                  />
                </label>
              )}

              {settings.generate.provider === "custom" && (
                <div className="space-y-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#475569]">
                      Tautan Endpoint AI (https://...)
                    </span>
                    <input
                      type="url"
                      aria-label="URL Endpoint AI Generate Custom"
                      value={settings.generate.custom.endpointUrl}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          generate: {
                            ...prev.generate,
                            custom: { ...prev.generate.custom, endpointUrl: e.target.value },
                          },
                        }))
                      }
                      placeholder="https://api.contoh.id/v1/chat/completions"
                      className="w-full h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[#475569]">Model</span>
                      <input
                        type="text"
                        value={settings.generate.custom.model}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            generate: {
                              ...prev.generate,
                              custom: { ...prev.generate.custom, model: e.target.value },
                            },
                          }))
                        }
                        placeholder="llama-3.1-70b"
                        className="w-full h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[#475569]">Skema Header</span>
                      <select
                        value={settings.generate.custom.headerType}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            generate: {
                              ...prev.generate,
                              custom: {
                                ...prev.generate.custom,
                                headerType: e.target.value as CustomAuthHeaderType,
                              },
                            },
                          }))
                        }
                        className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
                      >
                        <option value="bearer">Authorization: Bearer</option>
                        <option value="x-api-key">x-api-key</option>
                      </select>
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#475569]">
                      Parameter Tambahan (JSON)
                    </span>
                    <textarea
                      rows={2}
                      value={settings.generate.custom.extraParamsJson}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          generate: {
                            ...prev.generate,
                            custom: { ...prev.generate.custom, extraParamsJson: e.target.value },
                          },
                        }))
                      }
                      placeholder='{"temperature": 0.4}'
                      className="w-full p-2 text-[11px] rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono resize-none"
                    />
                  </label>
                </div>
              )}
            </section>

            {/* Section 2: AI TTS (Terpisah dari AI Generate Default!) */}
            <section className="p-3.5 rounded-xl border border-[#E2E8F0] bg-white space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-[#059669]" />
                  <span>AI TTS Suara Narasi (Terpisah)</span>
                </h3>
              </div>

              <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg">
                {(
                  [
                    { id: "gemini", label: "Gemini TTS" },
                    { id: "custom", label: "Custom TTS" },
                    { id: "browser", label: "Chrome Gratis" },
                  ] as Array<{ id: AiTtsProvider; label: string }>
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      setSettings((prev) => ({
                        ...prev,
                        tts: { ...prev.tts, provider: p.id },
                      }))
                    }
                    className={`py-1.5 text-[11px] font-medium rounded-md transition-colors ${
                      settings.tts.provider === p.id
                        ? "bg-white text-[#0F172A] shadow-xs"
                        : "text-[#475569]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {settings.tts.provider === "gemini" && (
                  <StatusDot ok={status?.geminiConfigured} label="GEMINI_API_KEY" />
                )}
                {settings.tts.provider === "custom" && (
                  <StatusDot ok={status?.customTtsKeyConfigured} label="CUSTOM_TTS_API_KEY" />
                )}
                {settings.tts.provider === "browser" && (
                  <span className="text-[11px] text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded-md">
                    Berjalan langsung di browser tanpa kunci server
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#475569]">Bahasa Default</span>
                  <input
                    type="text"
                    value={settings.tts.language}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        tts: { ...prev.tts, language: e.target.value },
                      }))
                    }
                    placeholder="id-ID"
                    className="w-full h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
                  />
                </label>

                {settings.tts.provider === "gemini" && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#475569]">Suara Gemini</span>
                    <select
                      value={settings.tts.geminiVoice}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          tts: { ...prev.tts, geminiVoice: e.target.value },
                        }))
                      }
                      className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
                    >
                      {ALLOWED_GEMINI_VOICES.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {settings.tts.provider === "custom" && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#475569]">Nama Suara</span>
                    <input
                      type="text"
                      value={settings.tts.custom.voice}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          tts: {
                            ...prev.tts,
                            custom: { ...prev.tts.custom, voice: e.target.value },
                          },
                        }))
                      }
                      placeholder="id_female_1"
                      className="w-full h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
                    />
                  </label>
                )}
              </div>

              {settings.tts.provider === "custom" && (
                <div className="space-y-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#475569]">
                      Tautan Endpoint TTS Custom (https://...)
                    </span>
                    <input
                      type="url"
                      aria-label="URL Endpoint AI TTS Custom"
                      value={settings.tts.custom.endpointUrl}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          tts: {
                            ...prev.tts,
                            custom: { ...prev.tts.custom, endpointUrl: e.target.value },
                          },
                        }))
                      }
                      placeholder="https://tts.contoh.id/v1/audio/speech"
                      className="w-full h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[#475569]">Model TTS</span>
                      <input
                        type="text"
                        value={settings.tts.custom.model}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            tts: {
                              ...prev.tts,
                              custom: { ...prev.tts.custom, model: e.target.value },
                            },
                          }))
                        }
                        placeholder="tts-1"
                        className="w-full h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-medium text-[#475569]">Skema Header</span>
                      <select
                        value={settings.tts.custom.headerType}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            tts: {
                              ...prev.tts,
                              custom: {
                                ...prev.tts.custom,
                                headerType: e.target.value as CustomAuthHeaderType,
                              },
                            },
                          }))
                        }
                        className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
                      >
                        <option value="bearer">Authorization: Bearer</option>
                        <option value="x-api-key">x-api-key</option>
                      </select>
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-[#475569]">
                      Parameter Tambahan TTS (JSON)
                    </span>
                    <textarea
                      rows={2}
                      value={settings.tts.custom.extraParamsJson}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          tts: {
                            ...prev.tts,
                            custom: { ...prev.tts.custom, extraParamsJson: e.target.value },
                          },
                        }))
                      }
                      placeholder='{"speed": 1.0, "format": "mp3"}'
                      className="w-full p-2 text-[11px] rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono resize-none"
                    />
                  </label>
                </div>
              )}
            </section>

            {settingsMessage && (
              <div
                role="alert"
                className={`p-2.5 rounded-lg text-xs border ${
                  settingsMessage.kind === "ok"
                    ? "bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]"
                    : "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
                }`}
              >
                {settingsMessage.text}
              </div>
            )}

            <button
              type="button"
              onClick={saveSettings}
              disabled={savingSettings}
              className="w-full h-9 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-medium flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {savingSettings ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>{savingSettings ? t.aiDrawer.savingSettingsBtn : t.aiDrawer.saveSettingsBtn}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Active Provider Strip */}
            <div className="px-4 py-2.5 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <div className="text-[11px] text-[#475569] truncate">
                Generate:{" "}
                <strong className="font-mono text-[#0F172A]">
                  {activeGenProvider}
                  {activeGenModel ? ` · ${activeGenModel}` : ""}
                </strong>
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Mode output AI"
                  value={mode}
                  onChange={(e) => setMode(e.target.value as "chat" | "apply")}
                  className="h-7 px-2 text-[11px] rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
                >
                  <option value="chat">{t.aiDrawer.modeChat}</option>
                  <option value="apply">{t.aiDrawer.modeApply}</option>
                </select>
                <button
                  type="button"
                  onClick={() => setDrawerTab("settings")}
                  className="h-7 px-2 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-[11px] text-[#334155]"
                >
                  {t.aiDrawer.configureBtn}
                </button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {messages.length === 0 && (
                <div className="space-y-3">
                  <p className="text-xs text-[#64748B] leading-relaxed">
                    {t.aiDrawer.emptyIntro} ({t.aiDrawer.stepLabels[step]})
                  </p>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[#475569]">
                      {t.aiDrawer.quickPrompts}
                    </div>
                    {t.aiDrawer.prompts[step].map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => sendPrompt(q, "chat")}
                        className="w-full text-left p-2.5 rounded-lg border border-[#E2E8F0] hover:border-[#2563EB]/40 hover:bg-[#F8FAFC] text-xs text-[#334155] transition-colors"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl p-3 text-xs leading-relaxed ${
                    m.role === "user"
                      ? "bg-[#EFF6FF] text-[#1E3A8A] ml-8"
                      : m.role === "error"
                      ? "bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]"
                      : "bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A] mr-4"
                  }`}
                >
                  <div className="whitespace-pre-wrap">{m.text}</div>
                  {m.role === "assistant" && m.model && (
                    <div className="mt-2 pt-1.5 border-t border-[#E2E8F0] flex items-center justify-between gap-2 text-[10px] text-[#64748B] font-mono">
                      <span>
                        {m.provider} · {m.model}
                      </span>
                      {m.structured && (
                        <button
                          type="button"
                          onClick={() => {
                            const err = onApplyStructured(step, m.structured!);
                            if (err) {
                              setApplyError(err);
                            } else {
                              setApplyError(null);
                              setAppliedId(m.id);
                            }
                          }}
                          className="px-2 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-sans font-medium flex items-center gap-1"
                        >
                          {appliedId === m.id ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>{t.aiDrawer.appliedBtn}</span>
                            </>
                          ) : (
                            <span>{t.aiDrawer.applyBtn}</span>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                  {m.role === "assistant" && m.structured && applyError && (
                    <p role="alert" className="mt-1.5 text-[11px] text-[#DC2626]">
                      {applyError}
                    </p>
                  )}
                </div>
              ))}

              {loading && (
                <div className="flex items-center gap-2 text-xs text-[#64748B] p-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
                  <span>{t.aiDrawer.sending}</span>
                </div>
              )}
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendPrompt();
              }}
              className="p-3.5 border-t border-[#E2E8F0] bg-white space-y-2"
            >
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={`${t.aiDrawer.placeholderPrefix} ${t.aiDrawer.stepLabels[step]}...`}
                aria-label={t.header.aiAssistant}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendPrompt();
                  }
                }}
                className="w-full p-2.5 text-xs rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white resize-none"
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#64748B]">
                  {t.aiDrawer.enterHint}
                </span>
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t.aiDrawer.send}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
