import type {
  DatabaseEngine,
  DbmlSchema,
  GeneratedFile,
  PlatformTarget,
  ProjectConfig,
  StudioProject,
} from "../types/studio";
import {
  CICD_LABELS,
  buildFolderPreviewTree,
  computeBlueprintTraceability,
  getTechOption,
  resolvePlatformScopeConfig,
  resolvePlatformStacks,
  resolvePlatformTargets,
} from "./platformArchitecture";
import { CSS_FRAMEWORKS, DEFAULT_UI_STYLE_CONFIG } from "./uiFrameworkStyles";
import { FRONTEND_FRAMEWORKS, resolveFrontendFramework } from "./frontendFrameworks";

export type AiSkillCategory =
  | "architecture"
  | "code"
  | "security"
  | "database"
  | "testing"
  | "product"
  | "devops";

export interface AiSkillMeta {
  id: string;
  title: string;
  shortLabel: string;
  category: AiSkillCategory;
  categoryLabel: string;
  summary: string;
  whenToUse: string;
  platformScope: PlatformTarget | "shared";
  stacks?: string[];
  recommendedFor?: Array<PlatformTarget | "shared">;
}

export const AI_SKILL_CATEGORY_LABELS: Record<AiSkillCategory | "all", string> = {
  all: "Semua",
  architecture: "Arsitektur",
  code: "Kode & Standar",
  security: "Keamanan",
  database: "Database",
  testing: "Testing & QA",
  product: "Perancangan Fitur",
  devops: "DevOps & Rilis",
};

export const AI_SKILLS_CATALOG: AiSkillMeta[] = [
  // Core / Shared Skills (emitted at .ai/skills/<id>/SKILL.md)
  {
    id: "system-architecture",
    title: "Arsitektur Sistem & Batas Modul",
    shortLabel: "System Architecture",
    category: "architecture",
    categoryLabel: "Arsitektur",
    summary: "Menjaga konsistensi BPMN → DBML → API → UI, ADR keputusan teknis, dan batas modul bersih.",
    whenToUse: "Saat menambah modul baru, memecah service, atau mengubah batas antar-platform.",
    platformScope: "shared",
    recommendedFor: ["shared"],
  },
  {
    id: "clean-code-standards",
    title: "Standar Penulisan Kode & Type Safety",
    shortLabel: "Clean Code Standards",
    category: "code",
    categoryLabel: "Kode & Standar",
    summary: "Konvensi penamaan, fungsi kecil terfokus, anti-duplikasi, strict typing & error handling eksplisit.",
    whenToUse: "Setiap kali menulis, merefaktor, atau meninjau kode produksi baru.",
    platformScope: "shared",
    recommendedFor: ["shared"],
  },
  {
    id: "security-owasp-appsec",
    title: "Keamanan Aplikasi & Audit OWASP",
    shortLabel: "Security & OWASP",
    category: "security",
    categoryLabel: "Keamanan",
    summary: "Hardening OWASP Top 10/MASVS, sanitasi input, SQL/NoSQL injection guard, XSS/CSRF/SSRF, dan secret hygiene.",
    whenToUse: "Saat membuat endpoint baru, autentikasi, upload file, integrasi API eksternal, atau audit pra-rilis.",
    platformScope: "shared",
    recommendedFor: ["shared"],
  },
  {
    id: "auth-rbac-governance",
    title: "Autentikasi, Sesi & Otorisasi RBAC",
    shortLabel: "Auth & RBAC Guard",
    category: "security",
    categoryLabel: "Keamanan",
    summary: "Token rotation, hashing scrypt/argon2, middleware least-privilege, dan audit trail aksi sensitif.",
    whenToUse: "Saat mengubah hak akses peran, alur login/register, atau proteksi route.",
    platformScope: "shared",
    recommendedFor: ["shared"],
  },
  {
    id: "database-migration-dba",
    title: "Manajemen Skema, Migrasi & Performa DB",
    shortLabel: "DB Migration & DBA",
    category: "database",
    categoryLabel: "Database",
    summary: "Migrasi maju-mundur aman (idempoten), indexing relasi FK, pencegahan N+1, dan optimasi query.",
    whenToUse: "Setiap kali mengedit DBML/NoSQL schema, menambah kolom wajib, atau membuat view/trigger.",
    platformScope: "shared",
    recommendedFor: ["shared"],
  },
  {
    id: "api-contract-openapi",
    title: "Kontrak API & Validasi Payload",
    shortLabel: "API Contract & Zod",
    category: "architecture",
    categoryLabel: "Arsitektur",
    summary: "Desain REST konsisten, validasi Zod/DTO, pagination standar, idempotency key & error schema seragam.",
    whenToUse: "Saat merancang endpoint baru yang dikonsumsi Web, Mobile, atau Desktop.",
    platformScope: "shared",
    recommendedFor: ["shared"],
  },
  {
    id: "ui-design-system",
    title: "Sistem Desain & Aksesibilitas UI",
    shortLabel: "UI Design System",
    category: "code",
    categoryLabel: "Kode & Standar",
    summary: "Pemakaian ulang komponen dasar, kontras WCAG AA, dukungan dark mode & responsivitas lintas layar.",
    whenToUse: "Saat membangun halaman/komponen baru di Web, Mobile, atau Desktop.",
    platformScope: "shared",
    recommendedFor: ["web", "mobile", "desktop"],
  },
  {
    id: "feature-prd-spec",
    title: "Perancangan Fitur & PRD Berkelanjutan",
    shortLabel: "Feature Spec & PRD",
    category: "product",
    categoryLabel: "Perancangan Fitur",
    summary: "Template spesifikasi fitur end-to-end: masalah, user story, acceptance criteria, dampak DBML/API/UI & risiko.",
    whenToUse: "Sebelum mulai mengkode fitur baru agar scope jelas dan tidak merusak rancangan lama.",
    platformScope: "shared",
    recommendedFor: ["shared"],
  },
  {
    id: "testing-qa-automation",
    title: "Otomasi Testing & Jaminan Mutu",
    shortLabel: "Testing & QA",
    category: "testing",
    categoryLabel: "Testing & QA",
    summary: "Strategi piramida tes (unit, integration, E2E Playwright, mobile widget, IPC desktop) & target coverage.",
    whenToUse: "Setiap menambah logika bisnis penting, memperbaiki bug, atau menyiapkan rilis.",
    platformScope: "shared",
    recommendedFor: ["shared"],
  },
  {
    id: "performance-offline-sync",
    title: "Performa, Caching & Sinkronisasi Offline",
    shortLabel: "Perf & Offline Sync",
    category: "architecture",
    categoryLabel: "Arsitektur",
    summary: "Budget bundle, caching cerdas, retry backoff, local queue & resolusi konflik data offline.",
    whenToUse: "Terutama saat Mobile atau Desktop beroperasi di jaringan tidak stabil.",
    platformScope: "shared",
    recommendedFor: ["mobile", "desktop"],
  },
  {
    id: "cicd-release-engineering",
    title: "CI/CD, Versioning & Rilis Multi-Platform",
    shortLabel: "CI/CD & Release",
    category: "devops",
    categoryLabel: "DevOps & Rilis",
    summary: "Pipeline build/test otomatis, code signing Web/Mobile/Desktop, changelog semver & rencana rollback.",
    whenToUse: "Saat mengonfigurasi pipeline deployment, release tag, atau distribusi toko aplikasi.",
    platformScope: "shared",
    recommendedFor: ["shared"],
  },
  {
    id: "observability-incident",
    title: "Observability, Logging & Respon Insiden",
    shortLabel: "Observability & Logs",
    category: "devops",
    categoryLabel: "DevOps & Rilis",
    summary: "Structured JSON log, correlation ID, health check, redaksi PII & panduan investigasi insiden.",
    whenToUse: "Saat menyiapkan layanan produksi atau mendiagnosis bug di staging/production.",
    platformScope: "shared",
    recommendedFor: ["web", "shared"],
  },
  {
    id: "code-review-guardian",
    title: "Review Kode & Pencegahan Regresi",
    shortLabel: "Code Review Rubric",
    category: "code",
    categoryLabel: "Kode & Standar",
    summary: "Checklist Pull Request ketat: correctness, security diff, performa, migrasi DB & kompatibilitas mundur.",
    whenToUse: "Sebelum melakukan merge branch fitur atau saat meminta AI meninjau diff kode.",
    platformScope: "shared",
    recommendedFor: ["shared"],
  },
  {
    id: "ai-agent-handoff",
    title: "Tata Kelola & Konteks Agent AI",
    shortLabel: "AI Agent Governance",
    category: "product",
    categoryLabel: "Perancangan Fitur",
    summary: "Aturan kerja aman untuk kolaborasi manusia + AI: baca kontrak dulu, larangan mock palsu & verifikasi wajib.",
    whenToUse: "Sebagai panduan induk bagi setiap AI assistant/agent yang melanjutkan proyek ini.",
    platformScope: "shared",
    recommendedFor: ["shared"],
  },

  // Web-Specialized Skills (.ai/skills/web/<id>/SKILL.md)
  {
    id: "web-perf-vitals",
    title: "Web Performance & Core Web Vitals",
    shortLabel: "Web Vitals & Perf",
    category: "architecture",
    categoryLabel: "Arsitektur",
    summary: "Optimasi LCP, INP, CLS, route code-splitting, caching aset statis, dan bundle budget browser.",
    whenToUse: "Saat menambah halaman web berat, tabel besar, grafik, atau mengaudit kecepatan muat.",
    platformScope: "web",
    recommendedFor: ["web"],
  },
  {
    id: "nextjs-rsc-boundaries",
    title: "Next.js RSC & Server Action Boundaries",
    shortLabel: "Next.js RSC Guard",
    category: "code",
    categoryLabel: "Kode & Standar",
    summary: "Pemisahan tegas Server vs Client Component, sanitasi Server Action, dan pencegahan leak env ke client.",
    whenToUse: "Khusus proyek Next.js App Router saat menulis layout, data fetch, atau mutasi.",
    platformScope: "web",
    stacks: ["nextjs-fullstack"],
    recommendedFor: ["web"],
  },

  // Mobile-Specialized Skills (.ai/skills/mobile/<id>/SKILL.md)
  {
    id: "mobile-masvs-hardening",
    title: "Mobile Hardening (OWASP MASVS)",
    shortLabel: "Mobile MASVS",
    category: "security",
    categoryLabel: "Keamanan",
    summary: "Secure storage hardware (Keychain/Keystore), TLS cert pinning, root/jailbreak check & redaksi log mobile.",
    whenToUse: "Saat menyimpan token, data offline terenkripsi, biometrik, atau menyiapkan build produksi mobile.",
    platformScope: "mobile",
    recommendedFor: ["mobile"],
  },
  {
    id: "mobile-store-release",
    title: "Rilis Play Store & App Store",
    shortLabel: "Store Release",
    category: "devops",
    categoryLabel: "DevOps & Rilis",
    summary: "Checklist metadata, izin OS minimal, signing keystore/provisioning, versioning AAB/IPA & review guidelines.",
    whenToUse: "Menjelang submission ke Google Play Console, TestFlight, atau Apple App Store.",
    platformScope: "mobile",
    recommendedFor: ["mobile"],
  },
  {
    id: "mobile-ux-touch",
    title: "Mobile UX, Gesture & Responsivitas Sentuh",
    shortLabel: "Mobile Touch UX",
    category: "code",
    categoryLabel: "Kode & Standar",
    summary: "Target sentuh minimal 44pt, safe-area inset, keyboard avoidance, navigasi satu tangan & state koneksi.",
    whenToUse: "Saat merancang layar Android/iOS, form panjang, scanner, atau aksi lapangan.",
    platformScope: "mobile",
    recommendedFor: ["mobile"],
  },
  {
    id: "flutter-riverpod-arch",
    title: "Flutter Clean Architecture & Riverpod",
    shortLabel: "Flutter + Riverpod",
    category: "architecture",
    categoryLabel: "Arsitektur",
    summary: "Pola data/domain/presentation Dart, AsyncValue state safety, disposer & golden/widget testing.",
    whenToUse: "Khusus proyek Flutter saat menambah modul layar, provider, atau repository offline.",
    platformScope: "mobile",
    stacks: ["flutter"],
    recommendedFor: ["mobile"],
  },
  {
    id: "expo-native-bridge",
    title: "Expo SDK 52 & Native Module Bridge",
    shortLabel: "Expo Native Bridge",
    category: "architecture",
    categoryLabel: "Arsitektur",
    summary: "Aturan Expo Router, config plugins, EAS Build/OTA update aman & akses kamera/biometrik/secure-store.",
    whenToUse: "Khusus proyek React Native / Expo saat memakai API native atau merilis update OTA.",
    platformScope: "mobile",
    stacks: ["react-native-expo"],
    recommendedFor: ["mobile"],
  },

  // Desktop-Specialized Skills (.ai/skills/desktop/<id>/SKILL.md)
  {
    id: "desktop-ipc-hardening",
    title: "Desktop IPC & Sandbox Hardening",
    shortLabel: "Desktop IPC Guard",
    category: "security",
    categoryLabel: "Keamanan",
    summary: "Isolasi renderer/WebView, allowlist perintah IPC ketat, validasi payload native & proteksi filesystem.",
    whenToUse: "Setiap kali menambah command/handler native, akses file lokal, printer, atau serial port.",
    platformScope: "desktop",
    recommendedFor: ["desktop"],
  },
  {
    id: "desktop-packaging-signing",
    title: "Packaging, Code Signing & Auto-Update",
    shortLabel: "Desktop Release",
    category: "devops",
    categoryLabel: "DevOps & Rilis",
    summary: "Bundling MSI/EXE/DMG/AppImage, Authenticode/Apple Notarization, verifikasi signature updater.",
    whenToUse: "Saat menyiapkan pipeline rilis desktop lintas OS Windows, macOS, dan Linux.",
    platformScope: "desktop",
    recommendedFor: ["desktop"],
  },
  {
    id: "desktop-os-integration",
    title: "Integrasi OS Desktop (Tray, Shortcut & Window)",
    shortLabel: "Desktop OS UX",
    category: "code",
    categoryLabel: "Kode & Standar",
    summary: "Manajemen state ukuran jendela, system tray, menu native, shortcut keyboard & multi-monitor DPI.",
    whenToUse: "Saat membangun interaksi khas aplikasi desktop seperti kasir POS, studio, atau utilitas lokal.",
    platformScope: "desktop",
    recommendedFor: ["desktop"],
  },
  {
    id: "tauri-rust-capabilities",
    title: "Tauri 2 Rust Commands & Capabilities ACL",
    shortLabel: "Tauri 2 Rust ACL",
    category: "security",
    categoryLabel: "Keamanan",
    summary: "Desain command Rust aman (Result/Error), granular capabilities JSON, CSP ketat & minimal binary size.",
    whenToUse: "Khusus proyek Tauri 2 saat menambah izin plugin atau command Rust di src-tauri.",
    platformScope: "desktop",
    stacks: ["tauri"],
    recommendedFor: ["desktop"],
  },
];

export function getSkillById(skillId: string): AiSkillMeta | undefined {
  return AI_SKILLS_CATALOG.find((s) => s.id === skillId);
}

/**
 * Returns the canonical blueprint file path for a skill.
 * Core/shared skills stay at `.ai/skills/<id>/SKILL.md` for compatibility;
 * specialized platform skills live at `.ai/skills/<platform>/<id>/SKILL.md`.
 */
export function getSkillFilePath(skill: AiSkillMeta): string {
  if (skill.platformScope === "shared") {
    return `.ai/skills/${skill.id}/SKILL.md`;
  }
  return `.ai/skills/${skill.platformScope}/${skill.id}/SKILL.md`;
}

/**
 * Returns all relevant AI skills for a specific platform & tech stack
 * (platform-specialized + stack-matching + core shared skills).
 */
export function getSkillsForPlatform(
  platform: PlatformTarget,
  stackId?: string
): AiSkillMeta[] {
  return AI_SKILLS_CATALOG.filter((skill) => {
    if (skill.platformScope === platform) {
      if (skill.stacks && skill.stacks.length > 0 && stackId) {
        return skill.stacks.includes(stackId);
      }
      return true;
    }
    if (skill.platformScope === "shared") {
      if (skill.recommendedFor && !skill.recommendedFor.includes("shared")) {
        return skill.recommendedFor.includes(platform);
      }
      return true;
    }
    return false;
  });
}

export function getRecommendedSkillIds(
  cfg: ProjectConfig,
  _dbEngine: DatabaseEngine = "sql"
): string[] {
  const targets = resolvePlatformTargets(cfg);
  const selected = new Set<string>([
    "system-architecture",
    "clean-code-standards",
    "security-owasp-appsec",
    "database-migration-dba",
    "api-contract-openapi",
    "feature-prd-spec",
    "testing-qa-automation",
    "code-review-guardian",
    "ai-agent-handoff",
  ]);
  if (cfg.security.includes("jwt") || cfg.security.includes("rbac")) {
    selected.add("auth-rbac-governance");
  }
  if (targets.includes("web") || targets.includes("mobile") || targets.includes("desktop")) {
    selected.add("ui-design-system");
  }
  if (targets.includes("web")) {
    selected.add("web-perf-vitals");
    if (cfg.platformStacks?.web === "nextjs-fullstack") {
      selected.add("nextjs-rsc-boundaries");
    }
  }
  if (targets.includes("mobile")) {
    selected.add("performance-offline-sync");
    selected.add("mobile-masvs-hardening");
    selected.add("mobile-store-release");
    selected.add("mobile-ux-touch");
    if (cfg.platformStacks?.mobile === "flutter") {
      selected.add("flutter-riverpod-arch");
    }
    if (cfg.platformStacks?.mobile === "react-native-expo") {
      selected.add("expo-native-bridge");
    }
  }
  if (targets.includes("desktop")) {
    selected.add("performance-offline-sync");
    selected.add("desktop-ipc-hardening");
    selected.add("desktop-packaging-signing");
    selected.add("desktop-os-integration");
    if (cfg.platformStacks?.desktop === "tauri") {
      selected.add("tauri-rust-capabilities");
    }
  }
  if (cfg.cicd) {
    selected.add("cicd-release-engineering");
  }
  if (targets.includes("web") || targets.length >= 2) {
    selected.add("observability-incident");
  }
  return Array.from(selected);
}

export function resolveSelectedSkillIds(
  cfg: ProjectConfig,
  dbEngine: DatabaseEngine = "sql"
): string[] {
  const validSet = new Set(AI_SKILLS_CATALOG.map((s) => s.id));
  if (Array.isArray(cfg.aiSkills)) {
    return Array.from(new Set(cfg.aiSkills.filter((id) => validSet.has(id))));
  }
  if (cfg.platformConfigs) {
    const targets = resolvePlatformTargets(cfg);
    const merged = new Set<string>();
    for (const t of targets) {
      for (const id of cfg.platformConfigs[t]?.aiSkills || []) {
        if (validSet.has(id)) merged.add(id);
      }
    }
    if (merged.size > 0) return Array.from(merged);
  }
  return getRecommendedSkillIds(cfg, dbEngine);
}

function buildSkillMarkdown(
  skill: AiSkillMeta,
  project: StudioProject,
  schema: DbmlSchema
): string {
  const cfg = project.projectConfig;
  const targets = resolvePlatformTargets(cfg);
  const stacks = resolvePlatformStacks(cfg, project.uiStyleConfig);
  const styleCfg = project.uiStyleConfig || DEFAULT_UI_STYLE_CONFIG;
  const frontendFw = FRONTEND_FRAMEWORKS[resolveFrontendFramework(styleCfg)];
  const cssFw = CSS_FRAMEWORKS[styleCfg.framework];
  const dbEngine = project.dbEngine || "sql";
  const tableSample =
    schema.tables.slice(0, 10).map((t) => `\`${t.name}\``).join(", ") || "(belum ada tabel)";
  const scopePlatform = skill.platformScope === "shared" ? targets[0] : skill.platformScope;
  const scopeCfg = resolvePlatformScopeConfig(cfg, scopePlatform, styleCfg, dbEngine);
  const platformSummary =
    skill.platformScope === "shared"
      ? targets.map((t) => `${t.toUpperCase()} (${getTechOption(t, stacks[t]).label})`).join(", ")
      : `${skill.platformScope.toUpperCase()} (${getTechOption(skill.platformScope, scopeCfg.stack).label})`;

  const rulesBySkill: Record<string, string[]> = {
    "system-architecture": [
      `Pertahankan pola folder **${scopeCfg.folderPattern}** (serta konfigurasi per-platform di \`docs/platforms/\`).`,
      `Jaga traceability end-to-end: **BPMN (${project.bpmnDiagrams?.length || 1} diagram) → DBML (${schema.tables.length} entitas) → API → UI (${project.uiPages.length} route)**.`,
      targets.length >= 2
        ? "Taruh tipe DTO & kontrak validasi bersama di `packages/shared-contracts/` agar Web, Mobile, dan Desktop tidak menyimpang."
        : "Pisahkan logika bisnis murni dari lapisan transport HTTP/UI agar mudah diuji dan diekspansi.",
      "Catat keputusan arsitektur besar sebagai ADR singkat di `docs/adr/` (Konteks, Keputusan, Konsekuensi).",
    ],
    "clean-code-standards": [
      "Tulis fungsi kecil dengan satu tanggung jawab jelas; hindari duplikasi logika lintas file.",
      "Wajib gunakan strict typing (`TypeScript` / `Dart` / `Kotlin` / `Rust` / `C#`) tanpa `any` atau silent catch kosong.",
      "Validasi batas input (null, empty string, boundary number) secara eksplisit dengan pesan error yang mudah dipahami pengguna.",
      `Ikuti konvensi commit \`${cfg.commitConvention}\` dan skema versi \`${cfg.versionScheme}\`.`,
    ],
    "security-owasp-appsec": [
      dbEngine === "sql"
        ? "Semua query SQL wajib memakai parameterized statement (`$1`, `$2`) atau ORM terparametrisasi — dilarang string interpolation."
        : "Validasi operator query MongoDB & tolak key berbahaya seperti `$where` atau injection objek dari input user.",
      "Jangan pernah menanam API key, password, JWT secret, atau token produksi di kode sumber atau file seed.",
      ...(targets.includes("web")
        ? ["Web: aktifkan Helmet/CSP, Strict CORS allowlist, sanitasi XSS, dan proteksi CSRF untuk cookie sesi."]
        : []),
      ...(targets.includes("mobile")
        ? ["Mobile: gunakan Keychain/Keystore untuk kredensial, TLS certificate pinning, dan hindari logging token di console."]
        : []),
      ...(targets.includes("desktop")
        ? ["Desktop: terapkan WebView sandbox, allowlist perintah IPC ketat, binary code signing, dan enkripsi cache lokal."]
        : []),
      `Kontrol keamanan aktif proyek: ${cfg.security.join(", ") || "standar minimum"}.`,
    ],
    "auth-rbac-governance": [
      "Gunakan hashing password lambat berbasis salt unik (`scrypt` / `argon2`) dengan perbandingan `timingSafeEqual`.",
      "Access Token berumur pendek; Refresh Token wajib di-hash di tabel `auth_sessions` dan dapat dicabut (revoke).",
      "Terapkan pemeriksaan RBAC di server untuk setiap operasi mutasi (`POST`, `PUT`, `PATCH`, `DELETE`).",
      "Catat aksi kritis (login gagal berulang, hapus data, ubah role) ke `auth_audit_logs` tanpa menyimpan password/token.",
    ],
    "database-migration-dba": [
      `Engine utama: **${dbEngine.toUpperCase()}**. Tabel inti saat ini: ${tableSample}.`,
      "Setiap perubahan skema wajib disertai file migrasi maju bernomor urut (`database/migrations/`) dan strategi rollback aman.",
      "Tambahkan index pada kolom Foreign Key, email/kode unik, dan kolom filter/sort yang sering dipakai query.",
      "Jangan menjalankan operasi destruktif (`DROP TABLE`, `TRUNCATE`) di produksi tanpa backup & persetujuan eksplisit.",
    ],
    "api-contract-openapi": [
      "Validasi setiap payload request menggunakan skema Zod/DTO eksplisit; tolak kolom di luar allowlist.",
      "Gunakan format respons konsisten dengan pagination (`limit`, `offset`) dan status HTTP yang akurat (200/201/400/401/403/404/409/500).",
      "Perbarui `docs/API_SPEC.md` setiap kali menambah atau mengubah endpoint.",
      "Untuk operasi pembayaran atau transaksi kritis, sertakan `idempotency_key` untuk mencegah duplikasi request.",
    ],
    "ui-design-system": [
      `Stack UI Web aktif: **${frontendFw.label}** + **${cssFw.label}**.`,
      "Selalu gunakan komponen reusable dari landasan komponen (`docs/components/`) sebelum membuat markup baru.",
      "Jaga kontras minimal WCAG AA (4.5:1), focus ring terlihat, target sentuh >= 44px di mobile, dan dukungan penuh Light/Dark Mode.",
      "Tangani 4 state UI wajib: data tersedia, kosong (empty state), memuat (loading), dan gagal (error state).",
    ],
    "feature-prd-spec": [
      "Awali setiap fitur baru dengan ringkasan 5 poin: Masalah, Tujuan Terukur, Alur BPMN terdampak, Perubahan DBML/API/UI, dan Kriteria Penerimaan.",
      "Pecah pekerjaan besar menjadi iterasi kecil yang dapat diuji secara independen.",
      "Identifikasi risiko keamanan, migrasi data lama, dan dampak lintas platform sebelum menulis implementasi.",
      "Gunakan `.ai/prompts/new-feature-checklist.md` sebagai panduan kickoff fitur.",
    ],
    "testing-qa-automation": [
      `Lapisan tes aktif: **${cfg.testing.join(", ") || "unit"}** dengan target rata-rata coverage **${cfg.coverageTarget}%**.`,
      "Uji logika domain murni (kalkulasi, validator, state machine) dengan unit test deterministik terlebih dahulu.",
      "Tambahkan integration test untuk endpoint auth & CRUD utama termasuk kasus negatif (401/403/400).",
      ...(targets.includes("mobile")
        ? ["Sertakan pengujian layar utama Android/iOS & simulasi koneksi terputus (offline-sync)."]
        : []),
      ...(targets.includes("desktop")
        ? ["Sertakan smoke test installer & verifikasi batas allowlist IPC desktop."]
        : []),
    ],
    "performance-offline-sync": [
      "Terapkan lazy loading per route dan batasi payload API dengan pagination & proyeksi kolom.",
      "Simpan antrean mutasi lokal saat offline dengan ID idempoten dan strategi resolusi konflik berbasis timestamp/versi.",
      "Gunakan exponential backoff pada retry jaringan dan beri indikator jelas bila pengguna berada dalam mode offline.",
    ],
    "cicd-release-engineering": [
      `Pipeline aktif: **${CICD_LABELS[cfg.cicd]}** dengan alur branching **${cfg.gitFlow}**.`,
      "Gate CI wajib: install bersih → lint/typecheck → unit & integration test → build semua target platform.",
      "Verifikasi rollback plan & backup database sebelum menjalankan migrasi produksi.",
      "Jangan pernah menyimpan keystore Android, sertifikat Apple, atau token deploy di dalam repository Git.",
    ],
    "observability-incident": [
      "Gunakan structured JSON logging dengan field `timestamp`, `level`, `requestId`, `route`, dan `durationMs`.",
      "Redaksi data sensitif (password, authorization header, NIK, token) sebelum log ditulis.",
      "Sediakan endpoint `/api/health` untuk readiness/liveness probe orkestrator.",
      "Simpan runbook singkat untuk insiden umum: database lambat, gagal auth, dan kegagalan integrasi pihak ketiga.",
    ],
    "code-review-guardian": [
      "Periksa apakah diff tetap dalam cakupan task tanpa merusak perilaku existing.",
      "Cek potensi celah keamanan: query raw, missing RBAC guard, XSS, atau hardcoded secret.",
      "Pastikan tidak ada migrasi destruktif, N+1 query, atau unhandled promise rejection.",
      "Minta bukti pengujian (unit/integration/E2E) sebelum menyetujui Pull Request.",
    ],
    "ai-agent-handoff": [
      "Selalu baca `AGENTS.md` dan `.ai/blueprint-manifest.json` sebelum melakukan perubahan besar.",
      "Gunakan data & skema asli proyek ini (`database/schema.dbml`, `docs/API_SPEC.md`, `docs/bpmn/`); dilarang mengarang endpoint atau tabel fiktif.",
      "Setelah mengedit kode, wajib jalankan lint, unit test, dan build untuk memastikan tidak ada regresi.",
      "Jelaskan perubahan, risiko, dan kebutuhan setup environment (jika ada) secara ringkas dan transparan.",
    ],
    "web-perf-vitals": [
      `Jaga Core Web Vitals (LCP < 2.5s, INP < 200ms, CLS < 0.1) pada seluruh ${project.uiPages.length} route Web.`,
      "Gunakan dynamic import/lazy loading untuk modul grafik, editor, atau tabel besar.",
      "Tetapkan cache-control panjang untuk aset hashed dan kompresi brotli/gzip di server produksi.",
      "Pantau ukuran bundle setelah menambah dependency baru.",
    ],
    "nextjs-rsc-boundaries": [
      "Biarkan halaman & loader data sebagai Server Component secara default; tambahkan `'use client'` hanya pada daun interaktif.",
      "Validasi seluruh input Server Actions dengan skema Zod & lakukan pemeriksaan auth/RBAC di server.",
      "Jangan pernah meneruskan env secret non-`NEXT_PUBLIC_` ke props Client Component.",
    ],
    "mobile-masvs-hardening": [
      "Simpan Access/Refresh Token di Keychain (iOS) / Keystore (Android) — jangan di AsyncStorage/SharedPreferences biasa.",
      "Aktifkan TLS Certificate Pinning untuk komunikasi produksi & nonaktifkan cleartext HTTP.",
      "Enkripsi database lokal offline menggunakan SQLCipher dan hapus cache sensitif saat logout.",
      "Audit izin AndroidManifest/Info.plist agar hanya meminta akses perangkat yang benar-benar diperlukan.",
    ],
    "mobile-store-release": [
      "Gunakan penomoran versi konsisten (semver + build number naik otomatis) di setiap rilis AAB/IPA.",
      "Simpan keystore Android & sertifikat Apple secara aman di secret manager CI (EAS / Fastlane Match).",
      "Siapkan changelog, privacy policy, dan catatan permission usage sebelum mengirim review ke toko aplikasi.",
    ],
    "mobile-ux-touch": [
      "Pastikan setiap kontrol interaktif memiliki area sentuh minimal 44×44 pt dan feedback visual cepat.",
      "Tangani safe-area inset (notch/home indicator), keyboard avoidance pada form, dan orientasi tablet.",
      "Berikan indikator jelas saat perangkat sedang offline, sinkronisasi tertunda, atau gagal kirim.",
    ],
    "flutter-riverpod-arch": [
      "Pertahankan pemisahan `domain/`, `data/`, dan `presentation/` di setiap fitur `lib/features/<modul>/`.",
      "Gunakan `AsyncValue` Riverpod untuk menangani state loading/error/data secara eksplisit.",
      "Sertakan `flutter_test` widget & golden test untuk layar transaksi kritis.",
    ],
    "expo-native-bridge": [
      "Gunakan Expo Router (`src/app/`) secara konsisten dan isolasi akses hardware (`expo-secure-store`, kamera, biometrik) di `src/lib/`.",
      "Pisahkan channel build `preview` dan `production` di `apps/mobile/eas.json`.",
      "Pastikan pembaruan OTA kompatibel dengan runtime native aktif (gunakan `runtimeVersion` policy).",
    ],
    "desktop-ipc-hardening": [
      "Matikan akses Node.js/OS langsung di renderer; gunakan allowlist perintah IPC eksplisit.",
      "Validasi seluruh argumen yang masuk dari UI ke proses native (cegah path traversal & command injection).",
      "Batasi akses filesystem hanya ke direktori aplikasi atau file yang dipilih pengguna via dialog OS.",
      "Jalankan smoke test keamanan IPC sebelum merilis installer baru.",
    ],
    "desktop-packaging-signing": [
      "Siapkan matriks build otomatis untuk Windows (MSI/EXE), macOS (DMG/Notarized), dan Linux (AppImage).",
      "Tandatangani seluruh binary installer (Authenticode / Developer ID) untuk mencegah peringatan OS.",
      "Verifikasi tanda tangan kriptografi paket auto-update sebelum dipasang di mesin pengguna.",
    ],
    "desktop-os-integration": [
      "Simpan & pulihkan posisi/ukuran jendela utama dengan aman bila monitor dilepas.",
      "Sediakan shortcut keyboard inti untuk alur kerja cepat (pencarian, simpan, navigasi antar-modul).",
      "Pastikan tampilan tetap tajam pada DPI tinggi (125%–200%) dan konsisten dengan tema Light/Dark OS.",
    ],
    "tauri-rust-capabilities": [
      "Definisikan izin minimum pada `src-tauri/capabilities/default.json` per window/label.",
      "Kembalikan `Result<T, AppError>` terstruktur dari setiap `#[tauri::command]` tanpa `unwrap()` pada input pengguna.",
      "Jaga CSP ketat pada `tauri.conf.json` dan minimalkan crate Rust tambahan agar installer tetap ringan.",
    ],
  };

  const rules = rulesBySkill[skill.id] || [
    "Ikuti standar kualitas, keamanan, dan arsitektur yang tertulis di `AGENTS.md`.",
  ];

  return `---
name: ${skill.id}
description: ${skill.summary}
category: ${skill.category}
scope: ${skill.platformScope}
platforms: ${skill.platformScope === "shared" ? targets.join(", ") : skill.platformScope}
---

# ${skill.title}

## Tujuan & Kapan Digunakan
${skill.summary}

- **Scope**: \`${skill.platformScope.toUpperCase()}\`
- **Gunakan saat**: ${skill.whenToUse}
- **Proyek**: ${project.name}
- **Target Platform**: ${platformSummary}
- **Pola Folder Aktif**: \`${scopeCfg.folderPattern}\`

## Aturan Wajib Spesifik Proyek
${rules.map((r, i) => `${i + 1}. ${r}`).join("\n")}

## Checklist Verifikasi Sebelum Selesai
- [ ] Perubahan selaras dengan BPMN, DBML/NoSQL schema, API spec, dan konfigurasi scope **${scopePlatform.toUpperCase()}**.
- [ ] Tidak ada kredensial, API key, atau data rahasia yang tertanam di kode.
- [ ] Pengujian terkait (${scopeCfg.testing.join(", ") || "unit"}) telah dijalankan (target **${scopeCfg.coverageTarget}%**).
- [ ] Dokumentasi terdampak (\`docs/\`, \`AGENTS.md\`) telah diperbarui bila ada kontrak baru.
`;
}

/**
 * Generates a standalone, printable/shareable Architecture Specification Markdown document
 * covering BPMN, DBML, Mock Data, Visual App, per-platform scopes, and live traceability checks.
 */
export function generateArchitectureSpecMarkdown(
  project: StudioProject,
  schema: DbmlSchema
): string {
  const cfg = project.projectConfig;
  const dbEngine = project.dbEngine || "sql";
  const styleCfg = project.uiStyleConfig || DEFAULT_UI_STYLE_CONFIG;
  const frontendFw = FRONTEND_FRAMEWORKS[resolveFrontendFramework(styleCfg)];
  const cssFw = CSS_FRAMEWORKS[styleCfg.framework];
  const targets = resolvePlatformTargets(cfg);
  const sampleEntity = schema.tables[0]?.name || "orders";
  const trace = computeBlueprintTraceability(project, schema);
  const diagrams =
    project.bpmnDiagrams && project.bpmnDiagrams.length > 0
      ? project.bpmnDiagrams
      : [{ id: "main", name: "Alur Utama", diagram: project.bpmn }];

  const platformSections = targets
    .map((t) => {
      const sc = resolvePlatformScopeConfig(cfg, t, styleCfg, dbEngine);
      const tech = getTechOption(t, sc.stack);
      const tree = buildFolderPreviewTree(t, sc.stack, sc.folderPattern, sampleEntity);
      const skillTitles = sc.aiSkills
        .map((id) => getSkillById(id))
        .filter((s): s is AiSkillMeta => Boolean(s))
        .map((s) => `\`${getSkillFilePath(s)}\` (${s.shortLabel})`);
      return `### Platform: ${t.toUpperCase()} — ${tech.label}
- **Bahasa / Runtime**: ${tech.language} · ${tech.runtime}
- **Output Build**: \`${tech.buildOutputs}\`
- **Pola Folder (Poin 2)**: \`${sc.folderPattern}\`
- **Strategi Testing (Poin 3)**: ${sc.testing.join(", ") || "standar"} (Target Coverage: **${sc.coverageTarget}%**)
- **Keamanan (Poin 4)**: ${sc.security.join(", ") || "standar minimum"}
- **Koleksi Skill AI (Poin 6)**: ${sc.aiSkills.length} skill aktif
${skillTitles.length ? `  - ${skillTitles.join("\n  - ")}` : ""}

\`\`\`text
${tree.join("\n")}
\`\`\``;
    })
    .join("\n\n");

  const totalRows = Object.values(project.mockData).reduce(
    (sum, rows) => sum + (Array.isArray(rows) ? rows.length : 0),
    0
  );

  return `# Spesifikasi Arsitektur Lengkap — ${project.name}

> ${project.description}

## 1. Ringkasan Eksekutif & Cakupan Sistem
- **Platform Target (${targets.length})**: ${targets.map((t) => t.toUpperCase()).join(" + ")}
- **Web Frontend & CSS**: ${frontendFw.label} + ${cssFw.label}
- **Database Engine**: ${dbEngine.toUpperCase()} (${schema.tables.length} tabel, ${schema.refs.length} relasi)
- **Diagram BPMN**: ${diagrams.length} diagram (${(project.reusableComponents || []).length} sub-aksi reusable)
- **Data Uji (Mock Data)**: ${totalRows} total baris data
- **Visual App**: ${project.uiPages.length} route halaman · ${(project.uiComponents || []).length} komponen reusable
- **Git Flow & CI/CD (Poin 5)**: \`${cfg.gitFlow}\` · ${CICD_LABELS[cfg.cicd]} · \`${cfg.commitConvention}\` · \`${cfg.versionScheme}\`

## 2. Arsitektur Per Platform (Scope Mandiri)

${platformSections}

## 3. Audit Keterlacakan End-to-End (${trace.passedChecks}/${trace.totalChecks} Lulus)
| Status | Tahap | Pemeriksaan | Detail |
| --- | --- | --- | --- |
${trace.checks
  .map(
    (c) =>
      `| ${c.status === "ok" ? "OK" : "PERLU CEK"} | ${c.stage.toUpperCase()} | ${c.title} | ${c.detail} |`
  )
  .join("\n")}

## 4. Entitas Database (${schema.tables.length})
${schema.tables
  .map((t) => `- **\`${t.name}\`** (${t.columns.length} kolom, ${project.mockData[t.name]?.length || 0} baris mock)`)
  .join("\n") || "- (belum ada tabel)"}

## 5. Daftar Route Halaman UI (${project.uiPages.length})
${project.uiPages.map((p) => `- **${p.name}** — \`${p.route}\` (${p.components.length} komponen)`).join("\n")}
`;
}

export function generateAiSkillsBlueprintFiles(
  project: StudioProject,
  schema: DbmlSchema
): GeneratedFile[] {
  const cfg = project.projectConfig;
  const dbEngine = project.dbEngine || "sql";
  const targets = resolvePlatformTargets(cfg);
  const styleCfg = project.uiStyleConfig || DEFAULT_UI_STYLE_CONFIG;
  const frontendFw = FRONTEND_FRAMEWORKS[resolveFrontendFramework(styleCfg)];
  const cssFw = CSS_FRAMEWORKS[styleCfg.framework];
  const selectedIds = resolveSelectedSkillIds(cfg, dbEngine);
  const selectedSkills = AI_SKILLS_CATALOG.filter((s) => selectedIds.includes(s.id));

  const perPlatformScopes = targets.map((t) => {
    const sc = resolvePlatformScopeConfig(cfg, t, styleCfg, dbEngine);
    const tech = getTechOption(t, sc.stack);
    return { platform: t, scope: sc, tech };
  });

  const files: GeneratedFile[] = [];

  // 1. Master AGENTS.md with per-platform scoped matrix
  files.push({
    path: "AGENTS.md",
    language: "md",
    content: `# AGENTS.md — Panduan Kerja Proyek ${project.name}

File ini adalah sumber kebenaran utama bagi developer dan AI coding agent yang mengelola atau mengembangkan **${project.name}** di masa depan.

## 1. Matriks Arsitektur Per Platform (Scope Mandiri)
| Platform | Teknologi Base | Pola Folder | Coverage | Kontrol Aman | Skill AI | Output Build |
| --- | --- | --- | --- | --- | --- | --- |
${perPlatformScopes
  .map(
    ({ platform, scope, tech }) => {
      const langSuffix = tech.label.toLowerCase().includes(tech.language.toLowerCase())
        ? ""
        : ` (${tech.language})`;
      return `| **${platform.toUpperCase()}** | ${tech.label}${langSuffix} | \`${scope.folderPattern}\` | ${scope.coverageTarget}% | ${scope.security.length} | ${scope.aiSkills.length} | \`${tech.buildOutputs}\` |`;
    }
  )
  .join("\n")}

- **Frontend Web & Styling**: ${frontendFw.label} + ${cssFw.label}
- **Database Engine**: ${dbEngine.toUpperCase()} (${schema.tables.length} entitas, ${schema.refs.length} relasi)
- **Git Flow & CI/CD**: \`${cfg.gitFlow}\` · ${CICD_LABELS[cfg.cicd]} · \`${cfg.commitConvention}\` · \`${cfg.versionScheme}\`

## 2. Alur Kerja Wajib Saat Menambah Fitur
1. Baca \`docs/bpmn/expanded-flows.md\` dan \`database/schema.dbml\` (atau \`nosql-schema.json\`).
2. Buat/perbarui spesifikasi singkat menggunakan skill \`.ai/skills/feature-prd-spec/SKILL.md\`.
3. Perbarui migrasi DB (\`database/migrations/\`) & rollback sebelum mengubah handler API.
4. Sinkronkan kontrak bersama${targets.length >= 2 ? " di `packages/shared-contracts/`" : ""} dan validasi Zod/DTO.
5. Ikuti \`docs/platforms/{WEB,MOBILE,DESKTOP}_ARCHITECTURE.md\` sesuai platform yang disentuh.
6. Jalankan lint, unit test, integration/E2E test, dan audit keamanan (\`.ai/prompts/security-audit-checklist.md\`).

## 3. Aturan Keamanan Non-Nego
- Dilarang menanam secret/API key/password di kode sumber atau seed SQL.
- Semua query database wajib berparameter dan seluruh mutasi dilindungi middleware RBAC.
- Jangan menghapus migrasi historis; selalu tambahkan migrasi baru yang idempoten.

## 4. Skill AI Terbundel (${selectedSkills.length})
${
  selectedSkills
    .map((s) => `- [${s.title}](./${getSkillFilePath(s)}) — ${s.categoryLabel} · \`${s.platformScope.toUpperCase()}\``)
    .join("\n") || "- (belum ada skill AI dipilih)"
}
`,
  });

  // 2. Machine-readable manifest including independent platformConfigs
  files.push({
    path: ".ai/blueprint-manifest.json",
    language: "json",
    content: JSON.stringify(
      {
        schemaVersion: "2026.2",
        projectName: project.name,
        description: project.description,
        platformTargets: targets,
        platformStacks: Object.fromEntries(
          perPlatformScopes.map(({ platform, tech }) => [platform, tech.label])
        ),
        platformConfigs: Object.fromEntries(
          perPlatformScopes.map(({ platform, scope, tech }) => [
            platform,
            {
              stack: scope.stack,
              stackLabel: tech.label,
              folderPattern: scope.folderPattern,
              testing: scope.testing,
              coverageTarget: scope.coverageTarget,
              security: scope.security,
              aiSkills: scope.aiSkills,
            },
          ])
        ),
        webStack: {
          frontendFramework: frontendFw.id,
          cssFramework: cssFw.id,
        },
        database: {
          engine: dbEngine,
          tables: schema.tables.map((t) => t.name),
          relationsCount: schema.refs.length,
        },
        architecture: {
          folderPattern: cfg.folderPattern,
          gitFlow: cfg.gitFlow,
          cicd: cfg.cicd,
          commitConvention: cfg.commitConvention,
          versionScheme: cfg.versionScheme,
        },
        quality: {
          testing: cfg.testing,
          coverageTarget: cfg.coverageTarget,
          security: cfg.security,
        },
        bundledSkills: selectedSkills.map((s) => ({
          id: s.id,
          title: s.title,
          category: s.category,
          scope: s.platformScope,
          path: getSkillFilePath(s),
        })),
      },
      null,
      2
    ),
  });

  // 3. Skills index README grouped by scope
  const groups: Array<{ key: PlatformTarget | "shared"; title: string }> = [
    { key: "shared", title: "Shared / Lintas Platform" },
    ...targets.map((t) => ({ key: t, title: `Khusus Platform ${t.toUpperCase()}` })),
  ];
  const groupSections = groups
    .map(({ key, title }) => {
      const items = selectedSkills.filter((s) => s.platformScope === key);
      if (items.length === 0) return "";
      return `## ${title} (${items.length})
| Skill | Kategori | File | Kapan Digunakan |
| --- | --- | --- | --- |
${items
  .map((s) => {
    const rel = s.platformScope === "shared" ? `./${s.id}/SKILL.md` : `./${s.platformScope}/${s.id}/SKILL.md`;
    return `| [${s.shortLabel}](${rel}) | ${s.categoryLabel} | \`${getSkillFilePath(s)}\` | ${s.whenToUse} |`;
  })
  .join("\n")}`;
    })
    .filter(Boolean)
    .join("\n\n");

  files.push({
    path: ".ai/skills/README.md",
    language: "md",
    content: `# Koleksi Skill AI Profesional — ${project.name}

Bundel ini berisi **${selectedSkills.length} skill AI terkurasi** yang dikelompokkan berdasarkan scope platform aktif (${targets.map((t) => t.toUpperCase()).join(", ")}).

${groupSections || "_Pilih minimal satu skill AI di dalam tab platform pada tahap Proyek._"}

## Cara Menggunakan
1. Arahkan AI coding assistant untuk membaca \`AGENTS.md\` terlebih dahulu di awal sesi.
2. Lampirkan atau referensikan file \`SKILL.md\` sesuai platform & tugas (mis. \`.ai/skills/mobile/mobile-masvs-hardening/SKILL.md\` atau \`.ai/skills/feature-prd-spec/SKILL.md\`).
3. Gunakan template siap pakai di \`.ai/prompts/\` untuk review PR, audit keamanan, dan desain fitur berikutnya.
`,
  });

  // 4. Individual SKILL.md files at their scoped paths
  for (const skill of selectedSkills) {
    files.push({
      path: getSkillFilePath(skill),
      language: "md",
      content: buildSkillMarkdown(skill, project, schema),
    });
  }

  // 5. Architecture spec doc inside blueprint
  files.push({
    path: "docs/ARCHITECTURE_SPEC.md",
    language: "md",
    content: generateArchitectureSpecMarkdown(project, schema),
  });

  // 6. Reusable governance prompts
  files.push(
    {
      path: ".ai/prompts/new-feature-checklist.md",
      language: "md",
      content: `# Prompt Template: Rancang & Implementasikan Fitur Baru

Gunakan prompt ini ketika meminta tim atau AI menambahkan fitur ke **${project.name}**:

> Baca \`AGENTS.md\` dan \`.ai/blueprint-manifest.json\`. Saya ingin menambahkan fitur: **[JELASKAN FITUR]**.
> 1. Buat spesifikasi singkat (tujuan, user story, acceptance criteria, edge cases) mengikuti \`.ai/skills/feature-prd-spec/SKILL.md\`.
> 2. Petakan dampak ke diagram BPMN, skema **${dbEngine.toUpperCase()}** (\`database/migrations/\`), endpoint API, dan platform aktif (${targets.map((t) => t.toUpperCase()).join(", ")}).
> 3. Patuhi pola folder & standar pengujian masing-masing platform di \`docs/platforms/\`.
> 4. Tutup dengan audit keamanan singkat terhadap input validation, RBAC, dan secret hygiene.
`,
    },
    {
      path: ".ai/prompts/security-audit-checklist.md",
      language: "md",
      content: `# Prompt Template: Audit Keamanan (${targets.map((t) => t.toUpperCase()).join(" + ")})

> Lakukan audit keamanan mendalam pada perubahan terbaru **${project.name}** berdasarkan \`.ai/skills/security-owasp-appsec/SKILL.md\`:
> - [ ] Tidak ada API key, password, token, atau kredensial hardcoded.
> - [ ] Semua query **${dbEngine.toUpperCase()}** tervalidasi & bebas injection.
> - [ ] Middleware auth & RBAC diterapkan di seluruh endpoint sensitif.
> - [ ] Input divalidasi dengan allowlist (Zod / DTO) dan error tidak membocorkan stack trace internal.
${targets.includes("web") ? "> - [ ] Web: Header Helmet/CSP, strict CORS, rate limiting, dan sanitasi XSS aktif.\n" : ""}${targets.includes("mobile") ? "> - [ ] Mobile: Secure storage (Keychain/Keystore), TLS cert pinning, dan enkripsi cache offline aktif.\n" : ""}${targets.includes("desktop") ? "> - [ ] Desktop: IPC allowlist, WebView sandbox, binary code signing, dan enkripsi DB lokal aktif.\n" : ""}> Keluarkan temuan berdasarkan tingkat risiko (Critical / High / Medium / Low) beserta patch perbaikan minimal.
`,
    },
    {
      path: ".ai/prompts/code-review-rubric.md",
      language: "md",
      content: `# Rubrik Review Kode — ${project.name}

1. **Kebenaran & Edge Cases**: Apakah alur utama dan kasus gagal (empty/null/timeout/unauthorized) tertangani?
2. **Arsitektur Per Platform**: Apakah mematuhi matriks \`AGENTS.md\` & kontrak platform (${targets.map((t) => t.toUpperCase()).join(", ")})?
3. **Keamanan**: Apakah mematuhi kontrol aktif (${cfg.security.join(", ") || "standar minimum"})?
4. **Database**: Apakah migrasi idempoten, ber-index, dan memiliki rollback?
5. **Pengujian**: Apakah target coverage tiap platform terpenuhi dan semua tes terkait lulus?
6. **Keterbacaan**: Apakah penamaan jelas, fungsi ringkas, dan tidak meninggalkan kode mati atau duplikasi?
`,
    }
  );

  return files;
}
