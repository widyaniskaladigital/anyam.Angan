import React, { useEffect, useState } from "react";
import { Loader2, Send, Sparkles, X, Check } from "lucide-react";
import type { AiStatus, StepId } from "../types/studio";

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
  projectContext: string;
  onClose: () => void;
  onApplyStructured: (step: StepId, data: Record<string, unknown>) => string | null;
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
    "Berikan saran perbaikan UX agar alur pengguna lebih ringkas.",
    "Rancang susunan komponen halaman utama berdasarkan entitas DBML.",
  ],
  project: [
    "Bandingkan Feature-Based vs Clean Architecture untuk skala proyek ini.",
    "Rekomendasikan konfigurasi platform, testing, keamanan, dan CI/CD optimal.",
  ],
};

export function AiAssistantDrawer({
  open,
  step,
  initialPrompt,
  projectContext,
  onClose,
  onApplyStructured,
}: AiAssistantDrawerProps) {
  const [provider, setProvider] = useState<"gemini" | "openai">("gemini");
  const [geminiModel, setGeminiModel] = useState("gemini-helium");
  const [openaiModel, setOpenaiModel] = useState("gpt-4o-mini");
  const [mode, setMode] = useState<"chat" | "apply">("chat");
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [messages, setMessages] = useState<AiMessage[]>([]);
  const [appliedId, setAppliedId] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);

  useEffect(() => {
    setApplyError(null);
  }, [step]);

  useEffect(() => {
    if (!open) return;
    fetch("/api/ai/status")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: AiStatus | null) => {
        if (data) {
          setStatus(data);
          if (data.openaiModel) setOpenaiModel(data.openaiModel);
        }
      })
      .catch(() => {
        // Ignore transient status fetch failure
      });
  }, [open]);

  useEffect(() => {
    if (open && initialPrompt) {
      setInput(initialPrompt);
    }
  }, [open, initialPrompt]);

  if (!open) return null;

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
          provider,
          model: provider === "gemini" ? geminiModel : openaiModel,
          step,
          mode: activeMode,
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
            text: data.error || "Gagal memproses permintaan AI.",
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a_${Date.now()}`,
            role: "assistant",
            text: data.text || "Selesai.",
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
          text: "Tidak dapat terhubung ke server AI. Pastikan server berjalan.",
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
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/25 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[440px] h-full bg-white border-l border-[#E2E8F0] shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#2563EB]" />
              <span>Asisten AI</span>
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Konteks aktif: {STEP_LABELS[step]}
            </p>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setAppliedId(null);
                  setApplyError(null);
                }}
                className="px-2 h-8 rounded-md text-xs text-[#64748B] hover:text-[#DC2626] hover:bg-[#FEF2F2]"
              >
                Bersihkan
              </button>
            )}
            <button
              type="button"
              aria-label="Tutup Asisten AI"
              onClick={onClose}
              className="w-8 h-8 rounded-md hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Provider & Mode Controls (No raw API key inputs!) */}
        <div className="p-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-2.5">
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#E2E8F0]/70 rounded-lg">
            <button
              type="button"
              onClick={() => setProvider("gemini")}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                provider === "gemini"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#475569]"
              }`}
            >
              Gemini (Default)
            </button>
            <button
              type="button"
              onClick={() => setProvider("openai")}
              className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                provider === "openai"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#475569]"
              }`}
            >
              OpenAI-Compatible
            </button>
          </div>

          <div className="flex items-center gap-2">
            {provider === "gemini" ? (
              <select
                aria-label="Model Gemini"
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="flex-1 h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-white font-mono"
              >
                <option value="gemini-helium">gemini-helium</option>
                <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
              </select>
            ) : (
              <input
                type="text"
                aria-label="Nama model OpenAI-compatible"
                value={openaiModel}
                onChange={(e) => setOpenaiModel(e.target.value)}
                placeholder="gpt-4o-mini"
                className="flex-1 h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-white font-mono"
              />
            )}

            <select
              aria-label="Mode output AI"
              value={mode}
              onChange={(e) => setMode(e.target.value as "chat" | "apply")}
              className="h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-white"
            >
              <option value="chat">Saran & Diskusi</option>
              <option value="apply">Ubah Kanvas (JSON)</option>
            </select>
          </div>

          {provider === "openai" && status && !status.openaiConfigured && (
            <p className="text-[11px] text-[#B45309] leading-snug">
              Konfigurasikan <span className="font-mono">OPENAI_API_KEY</span> (dan
              opsional <span className="font-mono">OPENAI_API_BASE</span>) di{" "}
              <strong>Settings &gt; Secrets</strong> server untuk memakai provider lain.
            </p>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 && (
            <div className="space-y-3">
              <p className="text-xs text-[#64748B] leading-relaxed">
                Tanyakan saran arsitektur atau pilih mode{" "}
                <strong>Ubah Kanvas (JSON)</strong> untuk langsung memperbarui tahap{" "}
                {STEP_LABELS[step]}.
              </p>
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[#475569]">
                  Contoh prompt cepat
                </div>
                {QUICK_PROMPTS[step].map((q) => (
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
                          <span>Diterapkan</span>
                        </>
                      ) : (
                        <span>Terapkan ke Kanvas</span>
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
              <span>Memproses konteks {STEP_LABELS[step]}...</span>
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
            placeholder={`Tulis instruksi untuk ${STEP_LABELS[step]}...`}
            aria-label="Instruksi untuk Asisten AI"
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
              Tekan Enter untuk kirim
            </span>
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Kirim</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
