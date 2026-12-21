import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_GEMINI_MODELS = new Set([
  "gemini-helium",
  "gemini-3.5-flash-lite",
]);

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

  ui: `Anda adalah product designer senior seperti Figma & sistem desain modern.
Jika mode "apply", kembalikan JSON murni berupa daftar komponen layar untuk kanvas visual:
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
Jika mode "chat", berikan saran UX/UI praktis dan ringkas dalam Bahasa Indonesia.`,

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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/ai/status", (_req, res) => {
    const geminiConfigured = Boolean(getGeminiClient());
    const openaiConfigured = Boolean(process.env.OPENAI_API_KEY?.trim());
    const baseUrl = getSafeOpenAiBaseUrl();
    let openaiBaseHost: string | null = null;
    if (baseUrl) {
      try {
        openaiBaseHost = new URL(baseUrl).host;
      } catch {
        openaiBaseHost = null;
      }
    }
    res.json({
      geminiConfigured,
      openaiConfigured,
      openaiModel: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
      openaiBaseHost,
      defaultProvider: "gemini",
      defaultGeminiModel: "gemini-helium",
    });
  });

  app.post("/api/ai/assist", async (req, res) => {
    try {
      const body = req.body ?? {};
      const provider = body.provider === "openai" ? "openai" : "gemini";
      const step = String(body.step || "bpmn");
      const mode = body.mode === "apply" ? "apply" : "chat";
      const model = typeof body.model === "string" ? body.model.slice(0, 120) : "gemini-helium";
      const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 4000) : "";
      const context = typeof body.context === "string" ? body.context.slice(0, 12000) : "";

      if (!prompt) {
        return res.status(400).json({ error: "Instruksi prompt tidak boleh kosong." });
      }
      if (!(step in STEP_SYSTEM_INSTRUCTIONS)) {
        return res.status(400).json({ error: "Tahap tidak valid." });
      }

      const systemInstruction = `${STEP_SYSTEM_INSTRUCTIONS[step]}\n\nMode saat ini: ${
        mode === "apply" ? "apply (kembalikan JSON valid sesuai skema)" : "chat (penjelasan & saran ringkas)"
      }.`;

      const input = `Konteks proyek saat ini:\n${context}\n\nPermintaan pengguna:\n${prompt}`;
      const result =
        provider === "openai"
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
        provider,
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
