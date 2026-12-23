import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import {
  DEFAULT_AI_SETTINGS,
  parseExtraParamsJson,
  sanitizeLanguageTag,
  validateExternalEndpointUrl,
  type ServerAiSettings,
} from "./src/lib/aiSettingsUtils.ts";
import {
  getAiLanguageInstruction,
  normalizeAppLanguage,
} from "./src/lib/i18n.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_GEMINI_MODELS = new Set([
  "gemini-helium",
  "gemini-3.5-flash-lite",
]);
const ALLOWED_GEMINI_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);

let serverAiSettings: ServerAiSettings = structuredClone(DEFAULT_AI_SETTINGS);

function buildCustomAuthHeaders(
  headerType: "bearer" | "x-api-key",
  apiKey: string | undefined
): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const cleanKey = apiKey?.trim();
  if (!cleanKey) return headers;
  if (headerType === "x-api-key") {
    headers["x-api-key"] = cleanKey;
  } else {
    headers.Authorization = `Bearer ${cleanKey}`;
  }
  return headers;
}

function getAiStatusPayload() {
  const geminiConfigured = Boolean(getGeminiClient());
  const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());
  const customAiKeyConfigured = Boolean(process.env.CUSTOM_AI_API_KEY?.trim());
  const customTtsKeyConfigured = Boolean(process.env.CUSTOM_TTS_API_KEY?.trim());
  const baseUrl = getSafeOpenAiBaseUrl();
  let openaiBaseHost: string | null = null;
  if (baseUrl) {
    try {
      openaiBaseHost = new URL(baseUrl).host;
    } catch {
      openaiBaseHost = null;
    }
  }
  return {
    geminiConfigured,
    openaiConfigured,
    customAiKeyConfigured,
    customTtsKeyConfigured,
    openaiModel: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
    openaiBaseHost,
    defaultProvider: "gemini" as const,
    defaultGeminiModel: "gemini-helium",
    settings: serverAiSettings,
  };
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

// Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

function getSafeOpenAiBaseUrl(): string | null {
  const raw = (process.env.OPENAI_API_BASE || "https://api.openai.com/v1").trim();
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    // Block loopback and cloud metadata hosts
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "169.254.169.254" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

const STEP_SYSTEM_INSTRUCTIONS: Record<string, string> = {
  bpmn: `Anda adalah arsitek proses bisnis senior (ahli BPMN 2.0). Bantu pengguna merancang alur bisnis yang jelas, logis, dan siap diterjemahkan ke skema database.
Jika diminta membuat/memodifikasi diagram (mode "apply"), kembalikan JSON murni dengan struktur:
{
  "summary": "ringkasan singkat dalam Bahasa Indonesia",
  "nodes": [{ "id": "n1", "type": "start|end|task|service|gateway|datastore|note", "label": "Label singkat", "lane": "Nama Aktor", "x": 120, "y": 140, "description": "penjelasan singkat" }],
  "edges": [{ "id": "e1", "from": "n1", "to": "n2", "label": "" }]
}
Gunakan koordinat x antara 80..980 dan y antara 80..520 agar rapi dan tidak bertumpuk (jarak horizontal ~190px, jarak antar lane ~140px).
Jika mode "chat", jawab singkat, terstruktur, praktis dalam Bahasa Indonesia.`,

  dbml: `Anda adalah arsitek database relasional senior (ahli DBML & PostgreSQL).
Jika mode "apply", kembalikan JSON murni:
{
  "summary": "ringkasan perubahan skema dalam Bahasa Indonesia",
  "dbml": "Table users {\\n  id int [pk, increment]\\n  ...\\n}\\nRef: ..."
}
Pastikan sintaks DBML valid: setiap Table punya pk, relasi memakai Ref: child.fk_id > parent.id, tipe data konsisten (int, varchar, text, decimal, boolean, timestamp, enum).
Jika mode "chat", jawab ringkas dan actionable dalam Bahasa Indonesia dengan cuplikan DBML bila perlu.`,

  mock: `Anda adalah QA & data engineer ahli pembuatan data dummy realistis berbahasa Indonesia.
Jika mode "apply", kembalikan JSON murni berupa objek mapping nama tabel ke array objek baris:
{
  "summary": "ringkasan data yang dibuat",
  "datasets": {
    "nama_tabel": [ { "kolom": "nilai" } ]
  }
}
Pastikan Foreign Key konsisten antar tabel dan gunakan nama/konteks Indonesia yang natural.
Jika mode "chat", jawab ringkas dalam Bahasa Indonesia.`,

  ui: `Anda adalah arsitek sistem desain & frontend senior (ahli Design System, React/Next.js/Vue/Nuxt/SvelteKit/Angular/Astro, Tailwind/Bootstrap/Bulma/Pico/Custom CSS, dan GrapesJS).
Jika mode "apply":
1) Jika pengguna meminta membuat landasan komponen reusable / base template / dokumentasi komponen, kembalikan JSON murni:
{
  "summary": "ringkasan komponen reusable yang dibuat",
  "uiComponents": [
    {
      "id": "uic_custom_1",
      "name": "NamaKomponenPascalCase",
      "category": "layout|navigation|data-display|form|feedback|auth|custom",
      "description": "fungsi singkat komponen",
      "documentation": "panduan penggunaan, aksesibilitas, dan contoh",
      "props": [{ "name": "title", "type": "string", "defaultValue": "Judul", "required": true, "description": "Keterangan prop" }],
      "baseHtml": "<section class=\\"rk-card\\"><h3 class=\\"rk-title\\">{{title}}</h3></section>",
      "baseCss": "",
      "baseTsx": "import React from 'react';\\nexport function NamaKomponenPascalCase({ title = 'Judul' }: { title?: string }) { return <section className='rk-card'><h3 className='rk-title'>{title}</h3></section>; }"
    }
  ]
}
2) Jika pengguna meminta tata letak halaman, kembalikan JSON murni:
{
  "summary": "ringkasan rancangan layar",
  "pageName": "Nama Halaman",
  "components": [
    {
      "id": "c1",
      "type": "navbar|hero|stats|table|form|card_grid|chart|search|button|empty",
      "title": "Judul Komponen",
      "subtitle": "Subjudul singkat",
      "tableBinding": "nama_tabel_opsional",
      "width": "full|half|third",
      "accent": "#2563EB",
      "visible": true
    }
  ]
}
Jika mode "chat", berikan saran UX/UI & design system praktis dalam Bahasa Indonesia.`,

  project: `Anda adalah principal software architect yang ahli memilih arsitektur folder, strategi testing, keamanan OWASP, dan CI/CD version control.
Jika mode "apply", kembalikan JSON murni:
{
  "summary": "alasan rekomendasi arsitektur",
  "config": {
    "platform": "web-fullstack|web-spa|mobile-flutter|mobile-rn|backend-api|monorepo",
    "folderPattern": "feature-based|clean-architecture|layered-mvc|ddd|atomic",
    "testing": ["unit", "integration", "e2e", "db-migration", "load"],
    "security": ["jwt", "rbac", "rate-limit", "validation", "owasp", "cors", "env-vault"],
    "gitFlow": "trunk-based|github-flow|git-flow",
    "cicd": "github-actions|gitlab-ci|docker-compose|cloud-run"
  }
}
Jika mode "chat", jawab singkat, tajam, dan praktis dalam Bahasa Indonesia.`,
};

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Try extracting fenced JSON block
  }
  const match = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (match?.[1]) {
    try {
      const parsed = JSON.parse(match[1].trim());
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

async function callGemini(params: {
  model: string;
  systemInstruction: string;
  input: string;
  wantJson: boolean;
}) {
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error(
      "GEMINI_API_KEY belum tersedia di server. Silakan periksa panel Settings > Secrets."
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const safeModel = ALLOWED_GEMINI_MODELS.has(params.model)
    ? params.model
    : "gemini-helium";

  const interaction = await ai.interactions.create({
    model: safeModel,
    input: params.input,
    system_instruction: params.systemInstruction,
    store: false,
    ...(params.wantJson
      ? {
          response_format: {
            type: "text",
            mime_type: "application/json",
          },
        }
      : {}),
  });

  const text = interaction.output_text?.trim() || "";
  if (!text) {
    throw new Error("Respons AI kosong. Coba ulangi prompt dengan instruksi lebih jelas.");
  }
  return { text, modelUsed: safeModel };
}

async function callOpenAiCompatible(params: {
  model: string;
  systemInstruction: string;
  input: string;
  wantJson: boolean;
}) {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    const err = new Error(
      "OPENAI_API_KEY belum dikonfigurasi di server. Tambahkan OPENAI_API_KEY (dan opsional OPENAI_API_BASE / OPENAI_MODEL) di Settings > Secrets, atau gunakan Gemini (Default)."
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const baseUrl = getSafeOpenAiBaseUrl();
  if (!baseUrl) {
    const err = new Error(
      "OPENAI_API_BASE tidak valid atau mengarah ke alamat lokal yang tidak diizinkan."
    ) as Error & { status?: number };
    err.status = 400;
    throw err;
  }

  const chosenModel =
    params.model?.trim() || process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: chosenModel,
      messages: [
        { role: "system", content: params.systemInstruction },
        { role: "user", content: params.input },
      ],
      ...(params.wantJson ? { response_format: { type: "json_object" } } : {}),
    }),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    const err = new Error(
      `Provider OpenAI-compatible mengembalikan status ${response.status}. ${errBody.slice(0, 180)}`
    ) as Error & { status?: number };
    err.status = response.status >= 400 && response.status < 600 ? response.status : 502;
    throw err;
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    model?: string;
  };
  const text = data.choices?.[0]?.message?.content?.trim() || "";
  if (!text) {
    throw new Error("Respons dari provider OpenAI-compatible kosong.");
  }
  return { text, modelUsed: data.model || chosenModel };
}

async function callCustomGenerateEndpoint(params: {
  systemInstruction: string;
  input: string;
  wantJson: boolean;
  modelOverride?: string;
}) {
  const custom = serverAiSettings.generate.custom;
  const urlCheck = validateExternalEndpointUrl(custom.endpointUrl);
  if (!urlCheck.ok) {
    const err = new Error(urlCheck.error) as Error & { status?: number };
    err.status = 400;
    throw err;
  }
  const extraCheck = parseExtraParamsJson(custom.extraParamsJson);
  if (!extraCheck.ok) {
    const err = new Error(extraCheck.error) as Error & { status?: number };
    err.status = 400;
    throw err;
  }
  const chosenModel = (params.modelOverride || custom.model || "custom-model").trim().slice(0, 120);
  const headers = buildCustomAuthHeaders(custom.headerType, process.env.CUSTOM_AI_API_KEY);
  const payload: Record<string, unknown> = {
    ...extraCheck.params,
    model: chosenModel,
    messages: [
      { role: "system", content: params.systemInstruction },
      { role: "user", content: params.input },
    ],
    ...(params.wantJson ? { response_format: { type: "json_object" } } : {}),
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(urlCheck.url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      const err = new Error(
        `Endpoint AI custom mengembalikan status ${response.status}. ${errBody.slice(0, 180)}`
      ) as Error & { status?: number };
      err.status = response.status >= 400 && response.status < 600 ? response.status : 502;
      throw err;
    }
    const rawContentType = response.headers.get("content-type") || "";
    if (!rawContentType.includes("json")) {
      const plain = (await response.text()).trim();
      if (!plain) throw new Error("Respons dari endpoint AI custom kosong.");
      return { text: plain, modelUsed: chosenModel };
    }
    const data = (await response.json()) as Record<string, unknown>;
    const openAiText = (data.choices as Array<{ message?: { content?: string } }> | undefined)?.[0]?.message?.content;
    const textCandidate =
      openAiText ||
      (typeof data.output_text === "string" ? data.output_text : "") ||
      (typeof data.text === "string" ? data.text : "") ||
      (typeof data.response === "string" ? data.response : "");
    const text = String(textCandidate || "").trim();
    if (!text) {
      throw new Error("Format respons JSON dari endpoint AI custom tidak berisi teks output.");
    }
    return {
      text,
      modelUsed: typeof data.model === "string" ? data.model : chosenModel,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function callCustomTtsEndpoint(text: string, voice: string, language: string) {
  const custom = serverAiSettings.tts.custom;
  const urlCheck = validateExternalEndpointUrl(custom.endpointUrl);
  if (!urlCheck.ok) {
    const err = new Error(urlCheck.error) as Error & { status?: number };
    err.status = 400;
    throw err;
  }
  const extraCheck = parseExtraParamsJson(custom.extraParamsJson);
  if (!extraCheck.ok) {
    const err = new Error(extraCheck.error) as Error & { status?: number };
    err.status = 400;
    throw err;
  }
  const chosenVoice = (voice || custom.voice || "Kore").trim().slice(0, 80);
  const chosenModel = (custom.model || "custom-tts").trim().slice(0, 120);
  const headers = buildCustomAuthHeaders(custom.headerType, process.env.CUSTOM_TTS_API_KEY);
  const payload: Record<string, unknown> = {
    ...extraCheck.params,
    model: chosenModel,
    input: text,
    text,
    voice: chosenVoice,
    language,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const response = await fetch(urlCheck.url, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      const err = new Error(
        `Endpoint TTS custom mengembalikan status ${response.status}. ${errBody.slice(0, 180)}`
      ) as Error & { status?: number };
      err.status = response.status >= 400 && response.status < 600 ? response.status : 502;
      throw err;
    }
    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (contentType.startsWith("audio/") || contentType.includes("octet-stream")) {
      const buf = Buffer.from(await response.arrayBuffer());
      if (!buf.length) throw new Error("Audio dari endpoint TTS custom kosong.");
      return {
        mimeType: contentType.startsWith("audio/") ? contentType.split(";")[0] : "audio/mpeg",
        data: buf.toString("base64"),
        model: chosenModel,
      };
    }
    const json = (await response.json()) as Record<string, unknown>;
    const audioData =
      (typeof json.data === "string" && json.data) ||
      (typeof json.audioBase64 === "string" && json.audioBase64) ||
      (typeof json.audio === "string" && json.audio) ||
      "";
    if (!audioData) {
      throw new Error("Respons JSON endpoint TTS custom tidak berisi field audio/data base64.");
    }
    return {
      mimeType: typeof json.mimeType === "string" ? json.mimeType : "audio/wav",
      data: audioData,
      model: typeof json.model === "string" ? json.model : chosenModel,
    };
  } finally {
    clearTimeout(timer);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/ai/status", (_req, res) => {
    res.json(getAiStatusPayload());
  });

  app.get("/api/ai/settings", (_req, res) => {
    res.json(getAiStatusPayload());
  });

  app.put("/api/ai/settings", (req, res) => {
    const body = req.body ?? {};
    const gen = body.generate ?? {};
    const tts = body.tts ?? {};

    const genProvider =
      gen.provider === "openai" || gen.provider === "custom" ? gen.provider : "gemini";
    const genCustomUrl = validateExternalEndpointUrl(String(gen.custom?.endpointUrl || ""), {
      allowEmpty: genProvider !== "custom",
    });
    if (!genCustomUrl.ok) {
      return res.status(400).json({ error: `AI Generate: ${genCustomUrl.error}` });
    }
    const genCustomExtra = parseExtraParamsJson(String(gen.custom?.extraParamsJson || "{}"));
    if (!genCustomExtra.ok) {
      return res.status(400).json({ error: `AI Generate: ${genCustomExtra.error}` });
    }

    const ttsProvider =
      tts.provider === "custom" || tts.provider === "browser" ? tts.provider : "gemini";
    const ttsCustomUrl = validateExternalEndpointUrl(String(tts.custom?.endpointUrl || ""), {
      allowEmpty: ttsProvider !== "custom",
    });
    if (!ttsCustomUrl.ok) {
      return res.status(400).json({ error: `AI TTS: ${ttsCustomUrl.error}` });
    }
    const ttsCustomExtra = parseExtraParamsJson(String(tts.custom?.extraParamsJson || "{}"));
    if (!ttsCustomExtra.ok) {
      return res.status(400).json({ error: `AI TTS: ${ttsCustomExtra.error}` });
    }

    serverAiSettings = {
      generate: {
        provider: genProvider,
        geminiModel: ALLOWED_GEMINI_MODELS.has(String(gen.geminiModel))
          ? String(gen.geminiModel)
          : "gemini-helium",
        openaiModel: String(gen.openaiModel || "gpt-4o-mini").trim().slice(0, 120) || "gpt-4o-mini",
        custom: {
          endpointUrl: genCustomUrl.url,
          model: String(gen.custom?.model || "").trim().slice(0, 120),
          headerType: gen.custom?.headerType === "x-api-key" ? "x-api-key" : "bearer",
          extraParamsJson: genCustomExtra.normalized,
        },
      },
      tts: {
        provider: ttsProvider,
        geminiVoice: ALLOWED_GEMINI_VOICES.has(String(tts.geminiVoice))
          ? String(tts.geminiVoice)
          : "Kore",
        language: sanitizeLanguageTag(String(tts.language || "id-ID")),
        custom: {
          endpointUrl: ttsCustomUrl.url,
          model: String(tts.custom?.model || "").trim().slice(0, 120),
          voice: String(tts.custom?.voice || "Kore").trim().slice(0, 80) || "Kore",
          headerType: tts.custom?.headerType === "x-api-key" ? "x-api-key" : "bearer",
          extraParamsJson: ttsCustomExtra.normalized,
        },
      },
    };

    return res.json(getAiStatusPayload());
  });

  app.post("/api/ai/assist", async (req, res) => {
    try {
      const body = req.body ?? {};
      const requestedProvider =
        body.provider === "openai" || body.provider === "custom" || body.provider === "gemini"
          ? body.provider
          : serverAiSettings.generate.provider;
      const step = String(body.step || "bpmn");
      const mode = body.mode === "apply" ? "apply" : "chat";
      const model =
        typeof body.model === "string" && body.model.trim()
          ? body.model.slice(0, 120)
          : serverAiSettings.generate.geminiModel;
      const lang = normalizeAppLanguage(body.lang);
      const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 4000) : "";
      const context = typeof body.context === "string" ? body.context.slice(0, 12000) : "";

      if (!prompt) {
        return res.status(400).json({
          error:
            lang === "en"
              ? "Prompt instruction cannot be empty."
              : "Instruksi prompt tidak boleh kosong.",
        });
      }
      if (!(step in STEP_SYSTEM_INSTRUCTIONS)) {
        return res.status(400).json({
          error: lang === "en" ? "Invalid stage." : "Tahap tidak valid.",
        });
      }

      const modeDesc =
        lang === "en"
          ? mode === "apply"
            ? "apply (return valid JSON matching the schema)"
            : "chat (concise advice & clear explanation)"
          : mode === "apply"
          ? "apply (kembalikan JSON valid sesuai skema)"
          : "chat (penjelasan & saran ringkas)";

      const systemInstruction = `${STEP_SYSTEM_INSTRUCTIONS[step]}\n\n${getAiLanguageInstruction(
        lang
      )}\n\nMode: ${modeDesc}.`;

      const input =
        lang === "en"
          ? `Current project context:\n${context}\n\nUser request:\n${prompt}`
          : `Konteks proyek saat ini:\n${context}\n\nPermintaan pengguna:\n${prompt}`;
      const result =
        requestedProvider === "custom"
          ? await callCustomGenerateEndpoint({
              modelOverride: model,
              systemInstruction,
              input,
              wantJson: mode === "apply",
            })
          : requestedProvider === "openai"
          ? await callOpenAiCompatible({
              model,
              systemInstruction,
              input,
              wantJson: mode === "apply",
            })
          : await callGemini({
              model,
              systemInstruction,
              input,
              wantJson: mode === "apply",
            });

      const structured = mode === "apply" ? extractJsonObject(result.text) : null;
      return res.json({
        provider: requestedProvider,
        model: result.modelUsed,
        mode,
        text: structured && typeof structured.summary === "string" ? structured.summary : result.text,
        rawText: result.text,
        structured,
      });
    } catch (err: unknown) {
      const e = err as Error & { status?: number; code?: string };
      const msg = e?.message || "Terjadi kesalahan saat menghubungi layanan AI.";
      const lower = msg.toLowerCase();
      let friendly = msg;
      let status = e?.status || 500;

      if (lower.includes("403") || lower.includes("permission_denied") || lower.includes("api_key_invalid")) {
        friendly = "API key tidak valid atau belum aktif. Silakan periksa Settings > Secrets.";
        status = 403;
      } else if (lower.includes("429") || lower.includes("resource_exhausted")) {
        friendly = "Batas kuota API tercapai sementara. Coba lagi beberapa saat atau periksa kuota di Settings > Secrets.";
        status = 429;
      }

      return res.status(status).json({ error: friendly });
    }
  });

  // Generate an executive storytelling narration script for a BPMN tour
  app.post("/api/ai/tour-story", async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(400).json({
          error:
            "GEMINI_API_KEY belum tersedia di server. Periksa panel Settings > Secrets untuk membuat cerita AI, atau gunakan narasi otomatis bawaan.",
        });
      }
      const body = req.body ?? {};
      const lang = normalizeAppLanguage(body.lang);
      const projectName = String(body.projectName || (lang === "en" ? "Business System" : "Sistem Bisnis")).slice(0, 120);
      const steps = Array.isArray(body.steps) ? body.steps.slice(0, 30) : [];
      if (steps.length === 0) {
        return res.status(400).json({
          error:
            lang === "en"
              ? "Tour step list cannot be empty."
              : "Daftar langkah tour tidak boleh kosong.",
        });
      }

      const compactSteps = steps.map((s: Record<string, unknown>, i: number) => ({
        idx: i,
        key: String(s.key || ""),
        stage: String(s.stageLabel || s.stage || "BPMN"),
        domain: String(s.diagramDomain || s.subtitle || ""),
        diagram: String(s.diagramName || ""),
        label: String(s.title || s.label || ""),
        actor: String(s.actorRole || s.lane || ""),
        type: String(s.nodeType || ""),
        db: s.dbOperation
          ? `${s.dbOperation} ${s.targetTable || ""}`
          : s.dbTable
          ? `${lang === "en" ? "Table" : "Tabel"} ${s.dbTable}`
          : "",
        query: String(s.demoQuerySql || s.demoQueryNosql || ""),
        sla: String(s.slaDuration || ""),
        api: String(s.apiEndpoint || ""),
      }));

      const tourSysInstruction =
        lang === "en"
          ? "You are an executive business-system architecture narrator speaking fluent English. Write smooth, concise, engaging storytelling (1-2 sentences per step, natural for Text-to-Speech) walking end-to-end across BPMN, DBML, Mock Data, Visual App, and Project Blueprint. Return pure JSON matching the schema."
          : "Anda adalah narator presentasi arsitektur sistem bisnis berbahasa Indonesia. Tulis naskah cerita mengalir, ringkas, jelas (1-2 kalimat per langkah, natural untuk dibacakan dengan Text-to-Speech) dari hulu ke hilir melintasi BPMN, DBML, Mock Data, Visual App, dan Proyek. Kembalikan JSON murni sesuai skema.";
      const tourInput =
        lang === "en"
          ? `Project: ${projectName}\nTurn these tour steps into an engaging English presentation script with pauseMs between 1800 and 4500:\n${JSON.stringify(
              compactSteps
            )}`
          : `Proyek: ${projectName}\nUbah urutan langkah tour berikut menjadi naskah cerita presentasi berbahasa Indonesia yang menarik dan enak didengar, dengan jeda (pauseMs antara 1800 sampai 4500):\n${JSON.stringify(
              compactSteps
            )}`;

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction: tourSysInstruction,
        input: tourInput,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              segments: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    key: { type: "string" },
                    narration: { type: "string" },
                    pauseMs: { type: "integer" },
                  },
                  required: ["key", "narration"],
                },
              },
            },
            required: ["segments"],
          },
        },
      });

      const parsed = extractJsonObject(interaction.output_text || "{}");
      if (!parsed || !Array.isArray(parsed.segments)) {
        return res.status(502).json({
          error: "Format naskah cerita dari AI belum lengkap. Coba ulangi beberapa saat lagi.",
        });
      }
      return res.json({
        model: "gemini-helium",
        segments: parsed.segments,
      });
    } catch (err: unknown) {
      const e = err as Error & { status?: number };
      return res.status(e?.status || 500).json({
        error: e?.message || "Gagal membuat naskah cerita presentasi AI.",
      });
    }
  });

  // Bounded in-memory cache + in-flight deduplication so repeat narrations return in <5ms
  // and concurrent clicks never burn upstream Gemini TTS rate limits (429)
  const ttsCache = new Map<string, { mimeType: string; data: string; model: string }>();
  const inFlightTts = new Map<
    string,
    Promise<{ mimeType: string; data: string; model: string; cached: boolean }>
  >();
  const TTS_CACHE_MAX = 60;
  const TTS_ATTEMPT_TIMEOUT_MS = 10000;
  const TTS_MODELS = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"];

  async function callTtsModel(model: string, text: string, voice: string, language: string) {
    const apiPromise = audioAi.interactions.create({
      model,
      input: [
        {
          type: "text",
          text,
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            language,
            voice,
          },
        ],
      },
      store: false,
    });

    const timeoutPromise = new Promise<never>((_, reject) => {
      const timer = setTimeout(() => {
        reject(
          Object.assign(
            new Error(`Model ${model} melewati batas waktu (${TTS_ATTEMPT_TIMEOUT_MS / 1000} dtk).`),
            { status: 504 }
          )
        );
      }, TTS_ATTEMPT_TIMEOUT_MS);
      apiPromise.finally(() => clearTimeout(timer)).catch(() => {});
    });

    const interaction = await Promise.race([apiPromise, timeoutPromise]);
    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error(`Respons audio kosong dari ${model}.`);
    }
    return {
      mimeType: audio.mime_type || "audio/wav",
      data: audio.data,
      model,
    };
  }

  async function synthesizeIndonesianTts(text: string, voice: string, language: string) {
    const cacheKey = `${language}:${voice}:${text}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      return { ...cached, cached: true };
    }
    const existing = inFlightTts.get(cacheKey);
    if (existing) {
      return existing;
    }

    const job = (async () => {
      let lastErr: unknown = null;
      for (const model of TTS_MODELS) {
        try {
          const entry = await callTtsModel(model, text, voice, language);
          if (ttsCache.size >= TTS_CACHE_MAX) {
            const oldestKey = ttsCache.keys().next().value;
            if (oldestKey) ttsCache.delete(oldestKey);
          }
          ttsCache.set(cacheKey, entry);
          return { ...entry, cached: false };
        } catch (err) {
          lastErr = err;
          // Try next model on timeout / 429 / 5xx / empty audio
          const status = (err as { status?: number })?.status;
          if (status === 400 || status === 401 || status === 403) break;
        }
      }
      throw lastErr || new Error("Gagal menghasilkan suara AI TTS.");
    })();

    inFlightTts.set(cacheKey, job);
    try {
      return await job;
    } finally {
      inFlightTts.delete(cacheKey);
    }
  }

  // Synthesize natural WAV audio using Gemini 3.8 Flash TTS (default) or configured custom TTS endpoint
  app.post("/api/ai/tts", async (req, res) => {
    try {
      const body = req.body ?? {};
      const text = typeof body.text === "string" ? body.text.trim().slice(0, 1200) : "";
      if (!text) {
        return res.status(400).json({ error: "Teks narasi TTS tidak boleh kosong." });
      }
      const requestedProvider =
        body.provider === "custom" || body.provider === "gemini" || body.provider === "browser"
          ? body.provider
          : serverAiSettings.tts.provider;
      const language = sanitizeLanguageTag(
        typeof body.language === "string" ? body.language : serverAiSettings.tts.language
      );

      if (requestedProvider === "browser") {
        return res.status(400).json({
          error: "Mode suara Chrome (Gratis) dijalankan langsung di browser tanpa melalui server.",
        });
      }

      if (requestedProvider === "custom") {
        const customVoice =
          typeof body.voice === "string" && body.voice.trim()
            ? body.voice.trim().slice(0, 80)
            : serverAiSettings.tts.custom.voice;
        const result = await callCustomTtsEndpoint(text, customVoice, language);
        return res.json({
          mimeType: result.mimeType,
          data: result.data,
          cached: false,
          voice: customVoice,
          language,
          model: result.model,
          provider: "custom",
        });
      }

      const apiKey = process.env.GEMINI_API_KEY?.trim();
      if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
        return res.status(400).json({
          error:
            "GEMINI_API_KEY belum tersedia di server. Gunakan opsi TTS Chrome Gratis atau konfigurasi endpoint TTS custom.",
        });
      }
      const voice = ALLOWED_GEMINI_VOICES.has(String(body.voice))
        ? String(body.voice)
        : serverAiSettings.tts.geminiVoice;

      const result = await synthesizeIndonesianTts(text, voice, language);
      return res.json({
        mimeType: result.mimeType,
        data: result.data,
        cached: result.cached,
        voice,
        language,
        model: result.model,
        provider: "gemini",
      });
    } catch (err: unknown) {
      const e = err as Error & { status?: number };
      const status = e?.status || 500;
      const msg =
        status === 429 || /429|quota|rate/i.test(e?.message || "")
          ? "Batas kuota suara Gemini AI TTS sedang penuh (429). Tunggu sebentar atau beralih ke Chrome TTS (Gratis) / Provider TTS Custom."
          : e?.message || "Gagal menghasilkan suara AI TTS.";
      return res.status(status === 429 ? 429 : status).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Rangka studio berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Gagal memulai server:", err);
  process.exit(1);
});
