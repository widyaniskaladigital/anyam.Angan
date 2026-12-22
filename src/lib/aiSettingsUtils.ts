export type AiGenerateProvider = "gemini" | "openai" | "custom";
export type AiTtsProvider = "gemini" | "custom" | "browser";
export type CustomAuthHeaderType = "bearer" | "x-api-key";

export interface CustomEndpointSettings {
  endpointUrl: string;
  model: string;
  headerType: CustomAuthHeaderType;
  extraParamsJson: string;
}

export interface GenerateAiSettings {
  provider: AiGenerateProvider;
  geminiModel: string;
  openaiModel: string;
  custom: CustomEndpointSettings;
}

export interface TtsAiSettings {
  provider: AiTtsProvider;
  geminiVoice: string;
  language: string;
  custom: CustomEndpointSettings & {
    voice: string;
  };
}

export interface ServerAiSettings {
  generate: GenerateAiSettings;
  tts: TtsAiSettings;
}

export const DEFAULT_AI_SETTINGS: ServerAiSettings = {
  generate: {
    provider: "gemini",
    geminiModel: "gemini-helium",
    openaiModel: "gpt-4o-mini",
    custom: {
      endpointUrl: "",
      model: "",
      headerType: "bearer",
      extraParamsJson: "{}",
    },
  },
  tts: {
    provider: "gemini",
    geminiVoice: "Kore",
    language: "id-ID",
    custom: {
      endpointUrl: "",
      model: "",
      voice: "Kore",
      headerType: "bearer",
      extraParamsJson: "{}",
    },
  },
};

export const ALLOWED_GEMINI_TEXT_MODELS = [
  "gemini-helium",
  "gemini-3.5-flash-lite",
] as const;

export const ALLOWED_GEMINI_VOICES = [
  "Kore",
  "Puck",
  "Charon",
  "Fenrir",
  "Zephyr",
] as const;

const MAX_EXTRA_PARAMS_KEYS = 20;
const BLOCKED_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "[::1]",
  "169.254.169.254",
  "metadata.google.internal",
  "metadata",
]);

function isPrivateIpv4(host: string): boolean {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const [a, b, c, d] = [match[1], match[2], match[3], match[4]].map(Number);
  if ([a, b, c, d].some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateIpv6(host: string): boolean {
  const clean = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (!clean.includes(":")) return false;
  if (clean === "::1" || clean === "::") return true;
  if (clean.startsWith("fe80:") || clean.startsWith("fc") || clean.startsWith("fd")) return true;
  if (clean.includes("::ffff:")) {
    const v4Part = clean.split("::ffff:")[1];
    if (v4Part && isPrivateIpv4(v4Part)) return true;
  }
  return false;
}

/**
 * Validates an external AI/TTS endpoint URL against unsafe protocols,
 * embedded credentials, loopback addresses, metadata hosts, and private networks.
 */
export function validateExternalEndpointUrl(
  raw: string,
  options?: { allowEmpty?: boolean }
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    if (options?.allowEmpty) return { ok: true, url: "" };
    return { ok: false, error: "URL endpoint custom tidak boleh kosong." };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Format URL tidak valid. Gunakan awalan https://" };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "Hanya protokol https:// atau http:// yang diizinkan." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "URL tidak boleh menyertakan kredensial langsung." };
  }
  const host = parsed.hostname.toLowerCase();
  if (
    BLOCKED_HOSTS.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    isPrivateIpv4(host) ||
    isPrivateIpv6(host)
  ) {
    return {
      ok: false,
      error: "Alamat lokal atau jaringan privat tidak diizinkan untuk endpoint eksternal.",
    };
  }
  return { ok: true, url: parsed.toString() };
}

/**
 * Parses and sanitizes extra JSON parameters provided for a custom AI or TTS endpoint.
 */
export function parseExtraParamsJson(
  raw: string
): { ok: true; params: Record<string, unknown>; normalized: string } | { ok: false; error: string } {
  const trimmed = (raw || "").trim();
  if (!trimmed) {
    return { ok: true, params: {}, normalized: "{}" };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: "Parameter tambahan harus berupa objek JSON valid (contoh: {\"temperature\": 0.4})." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "Parameter tambahan harus berupa objek JSON {}, bukan array atau teks." };
  }
  const entries = Object.entries(parsed as Record<string, unknown>);
  if (entries.length > MAX_EXTRA_PARAMS_KEYS) {
    return { ok: false, error: `Maksimal ${MAX_EXTRA_PARAMS_KEYS} parameter tambahan diizinkan.` };
  }
  const forbidden = new Set(["__proto__", "constructor", "prototype", "apiKey", "api_key", "authorization"]);
  const safe: Record<string, unknown> = {};
  for (const [k, v] of entries) {
    if (forbidden.has(k) || forbidden.has(k.toLowerCase())) continue;
    safe[k.slice(0, 64)] = v;
  }
  return { ok: true, params: safe, normalized: JSON.stringify(safe, null, 2) };
}

export function sanitizeLanguageTag(raw: string): string {
  const trimmed = (raw || "").trim();
  return /^[a-z]{2}(-[A-Z]{2})?$/.test(trimmed) ? trimmed : "id-ID";
}
