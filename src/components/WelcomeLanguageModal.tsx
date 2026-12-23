import React, { useState } from "react";
import { ArrowRight, Check, Globe, Sparkles } from "lucide-react";
import { MESSAGES, type AppLanguage } from "../lib/i18n";

interface WelcomeLanguageModalProps {
  open: boolean;
  initialLang: AppLanguage;
  onComplete: (selectedLang: AppLanguage) => void;
}

export function WelcomeLanguageModal({
  open,
  initialLang,
  onComplete,
}: WelcomeLanguageModalProps) {
  const [selected, setSelected] = useState<AppLanguage>(initialLang);

  if (!open) return null;

  const copy = MESSAGES[selected].welcome;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rangka-welcome-title"
      data-testid="welcome-language-modal"
      className="fixed inset-0 z-[100] bg-[#0F172A]/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-xl bg-white dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#1E293B] rounded-2xl shadow-2xl overflow-hidden my-auto">
        {/* Top Accent Strip */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#2563EB] via-[#10B981] to-[#2563EB]" />

        <div className="p-5 sm:p-8 space-y-6">
          {/* Header & Intro */}
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1D4ED8] dark:text-[#60A5FA] bg-[#EFF6FF] dark:bg-[#1E3A8A]/40 border border-[#BFDBFE] dark:border-[#1D4ED8]/60 px-2.5 py-1 rounded-full">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{copy.badge}</span>
            </div>

            <div className="space-y-1.5">
              <h1
                id="rangka-welcome-title"
                className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] leading-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {copy.title}
              </h1>
              <p className="text-sm text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                {copy.subtitle}
              </p>
            </div>

            {/* 5-Stage Pipeline Strip */}
            <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8]">
              {copy.stages.map((stage, idx) => (
                <React.Fragment key={stage}>
                  <span className="px-2 py-0.5 rounded bg-[#F1F5F9] dark:bg-[#1E293B] text-[#334155] dark:text-[#E2E8F0]">
                    {idx + 1}. {stage}
                  </span>
                  {idx < copy.stages.length - 1 && (
                    <ArrowRight className="w-3 h-3 text-[#94A3B8] shrink-0" />
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Language Selection Cards */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              <Globe className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>{copy.chooseLabel}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                data-testid="welcome-lang-id"
                aria-pressed={selected === "id"}
                onClick={() => setSelected("id")}
                className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer ${
                  selected === "id"
                    ? "border-[#2563EB] bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 shadow-sm"
                    : "border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0B1120] hover:border-[#94A3B8]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] text-[10px] font-mono font-bold text-[#DC2626]">
                      ID
                    </span>
                    <span>{copy.idTitle}</span>
                  </span>
                  {selected === "id" && (
                    <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                  {copy.idDesc}
                </p>
              </button>

              <button
                type="button"
                data-testid="welcome-lang-en"
                aria-pressed={selected === "en"}
                onClick={() => setSelected("en")}
                className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer ${
                  selected === "en"
                    ? "border-[#2563EB] bg-[#EFF6FF] dark:bg-[#1E3A8A]/35 shadow-sm"
                    : "border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC] dark:bg-[#0B1120] hover:border-[#94A3B8]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="inline-flex items-center gap-2 text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] text-[10px] font-mono font-bold text-[#1D4ED8] dark:text-[#60A5FA]">
                      EN
                    </span>
                    <span>{copy.enTitle}</span>
                  </span>
                  {selected === "en" && (
                    <span className="w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                  {copy.enDesc}
                </p>
              </button>
            </div>
          </div>

          {/* Note & Primary Action */}
          <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-[#E2E8F0] dark:border-[#1E293B]">
            <p className="text-[11.5px] text-[#64748B] dark:text-[#94A3B8] leading-snug max-w-xs">
              {copy.aiSyncNote}
            </p>
            <button
              type="button"
              data-testid="welcome-continue-btn"
              onClick={() => onComplete(selected)}
              className="h-10 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm transition-colors cursor-pointer"
            >
              <span>{selected === "en" ? copy.ctaEn : copy.ctaId}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
