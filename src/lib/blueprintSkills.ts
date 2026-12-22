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
  getTechOption,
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
  {
    id: "system-architecture",
    title: "Arsitektur Sistem & Batas Modul",
    shortLabel: "System Architecture",
    category: "architecture",
    categoryLabel: "Arsitektur",
    summary: "Menjaga konsistensi BPMN → DBML → API → UI, ADR keputusan teknis, dan batas modul bersih.",
    whenToUse: "Saat menambah modul baru, memecah service, atau mengubah batas antar-platform.",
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
    recommendedFor: ["shared"],
  },
  {
    id: "security-owasp-appsec",
    title: "Keamanan Aplikasi & Audit OWASP",
    shortLabel: "Security & OWASP",
    category: "security",
    categoryLabel: "Keamanan",
    summary: "Hardening OWASP Top 10, sanitasi input, SQL/NoSQL injection guard, XSS/CSRF/SSRF, dan secret hygiene.",
    whenToUse: "Saat membuat endpoint baru, autentikasi, upload file, integrasi API eksternal, atau audit pra-rilis.",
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
    recommendedFor: ["shared"],
  },
];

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
  if (targets.includes("mobile") || targets.includes("desktop")) {
    selected.add("performance-offline-sync");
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
  if (Array.isArray(cfg.aiSkills)) {
    const validSet = new Set(AI_SKILLS_CATALOG.map((s) => s.id));
    return cfg.aiSkills.filter((id) => validSet.has(id));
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
  const tableSample = schema.tables.slice(0, 10).map((t) => `\`${t.name}\``).join(", ") || "(belum ada tabel)";
  const platformSummary = targets
    .map((t) => `${t.toUpperCase()} (${getTechOption(t, stacks[t]).label})`)
    .join(", ");

  const rulesBySkill: Record<string, string[]> = {
    "system-architecture": [
      `Pertahankan pola folder **${cfg.folderPattern}** di seluruh modul baru.`,
      `Jaga traceability end-to-end: **BPMN (${project.bpmnDiagrams?.length || 1} diagram) → DBML (${schema.tables.length} entitas) → API → UI (${project.uiPages.length} route)**.`,
      targets.length >= 2
        ? "Taruh tipe DTO & kontrak validasi bersama di `packages/shared-contracts/` agar Web, Mobile, dan Desktop tidak menyimpang."
        : "Pisahkan logika bisnis murni dari lapisan transport HTTP/UI agar mudah diuji dan diekspansi.",
      "Catat keputusan arsitektur besar sebagai ADR singkat di `docs/adr/` (Konteks, Keputusan, Konsekuensi).",
    ],
    "clean-code-standards": [
      "Tulis fungsi kecil dengan satu tanggung jawab jelas; hindari duplikasi logika lintas file.",
      "Wajib gunakan strict typing (`TypeScript` / `Dart` / `Kotlin` / `Rust`) tanpa `any` atau silent catch kosong.",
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
      `Lapisan tes aktif: **${cfg.testing.join(", ") || "unit"}** dengan target coverage minimal **${cfg.coverageTarget}%**.`,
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
  };

  const rules = rulesBySkill[skill.id] || [
    "Ikuti standar kualitas, keamanan, dan arsitektur yang tertulis di `AGENTS.md`.",
  ];

  return `---
name: ${skill.id}
description: ${skill.summary}
category: ${skill.category}
platforms: ${targets.join(", ")}
---

# ${skill.title}

## Tujuan & Kapan Digunakan
${skill.summary}

- **Gunakan saat**: ${skill.whenToUse}
- **Proyek**: ${project.name}
- **Platform Aktif**: ${platformSummary}
- **Pola Folder**: \`${cfg.folderPattern}\`

## Aturan Wajib Spesifik Proyek
${rules.map((r, i) => `${i + 1}. ${r}`).join("\n")}

## Checklist Verifikasi Sebelum Selesai
- [ ] Perubahan selaras dengan BPMN, DBML/NoSQL schema, API spec, dan target platform aktif.
- [ ] Tidak ada kredensial, API key, atau data rahasia yang tertanam di kode.
- [ ] Pengujian terkait (${cfg.testing.join(", ") || "unit"}) telah dijalankan dan lulus.
- [ ] Dokumentasi terdampak (\`docs/\`, \`AGENTS.md\`) telah diperbarui bila ada kontrak baru.
`;
}

export function generateAiSkillsBlueprintFiles(
  project: StudioProject,
  schema: DbmlSchema
): GeneratedFile[] {
  const cfg = project.projectConfig;
  const dbEngine = project.dbEngine || "sql";
  const targets = resolvePlatformTargets(cfg);
  const stacks = resolvePlatformStacks(cfg, project.uiStyleConfig);
  const styleCfg = project.uiStyleConfig || DEFAULT_UI_STYLE_CONFIG;
  const frontendFw = FRONTEND_FRAMEWORKS[resolveFrontendFramework(styleCfg)];
  const cssFw = CSS_FRAMEWORKS[styleCfg.framework];
  const selectedIds = resolveSelectedSkillIds(cfg, dbEngine);
  const selectedSkills = AI_SKILLS_CATALOG.filter((s) => selectedIds.includes(s.id));

  const files: GeneratedFile[] = [];

  // 1. Master AGENTS.md for any AI coding assistant / team member
  files.push({
    path: "AGENTS.md",
    language: "md",
    content: `# AGENTS.md — Panduan Kerja Proyek ${project.name}

File ini adalah sumber kebenaran utama bagi developer dan AI coding agent yang mengelola atau mengembangkan **${project.name}** di masa depan.

## 1. Profil Arsitektur
- **Platform Target**: ${targets.map((t) => t.toUpperCase()).join(", ")}
${targets
  .map((t) => {
    const m = getTechOption(t, stacks[t]);
    return `  - **${t.toUpperCase()}**: ${m.label} (${m.language}) → \`${m.buildOutputs}\``;
  })
  .join("\n")}
- **Frontend Web & Styling**: ${frontendFw.label} + ${cssFw.label}
- **Database Engine**: ${dbEngine.toUpperCase()} (${schema.tables.length} entitas, ${schema.refs.length} relasi)
- **Pola Folder**: \`${cfg.folderPattern}\`
- **Testing & Coverage Gate**: ${cfg.testing.join(", ") || "unit"} (target ${cfg.coverageTarget}%)
- **Keamanan Aktif**: ${cfg.security.join(", ") || "standar minimum"}
- **Git Flow & CI/CD**: \`${cfg.gitFlow}\` · ${CICD_LABELS[cfg.cicd]} · \`${cfg.commitConvention}\` · \`${cfg.versionScheme}\`

## 2. Alur Kerja Wajib Saat Menambah Fitur
1. Baca \`docs/bpmn/expanded-flows.md\` dan \`database/schema.dbml\` (atau \`nosql-schema.json\`).
2. Buat/perbarui spesifikasi singkat menggunakan skill \`.ai/skills/feature-prd-spec/SKILL.md\`.
3. Perbarui migrasi DB (\`database/migrations/\`) & rollback sebelum mengubah handler API.
4. Sinkronkan kontrak bersama${targets.length >= 2 ? " di `packages/shared-contracts/`" : ""} dan validasi Zod/DTO.
5. Implementasikan UI sesuai komponen reusable (\`docs/components/\`) & target platform aktif.
6. Jalankan lint, unit test, integration/E2E test, dan audit keamanan (\`.ai/prompts/security-audit-checklist.md\`).

## 3. Aturan Keamanan Non-Nego
- Dilarang menanam secret/API key/password di kode sumber atau seed SQL.
- Semua query database wajib berparameter dan seluruh mutasi dilindungi middleware RBAC.
- Jangan menghapus migrasi historis; selalu tambahkan migrasi baru yang idempoten.

## 4. Skill AI Terbundel (${selectedSkills.length})
${selectedSkills
  .map((s) => `- [${s.title}](./.ai/skills/${s.id}/SKILL.md) — ${s.categoryLabel}`)
  .join("\n") || "- (belum ada skill AI dipilih)"}
`,
  });

  // 2. Machine-readable manifest
  files.push({
    path: ".ai/blueprint-manifest.json",
    language: "json",
    content: JSON.stringify(
      {
        schemaVersion: "2026.1",
        projectName: project.name,
        description: project.description,
        platformTargets: targets,
        platformStacks: Object.fromEntries(
          targets.map((t) => [t, getTechOption(t, stacks[t]).label])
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
          path: `.ai/skills/${s.id}/SKILL.md`,
        })),
      },
      null,
      2
    ),
  });

  // 3. Skills index README
  files.push({
    path: ".ai/skills/README.md",
    language: "md",
    content: `# Koleksi Skill AI Profesional — ${project.name}

Bundel ini berisi **${selectedSkills.length} skill AI terkurasi** untuk membantu tim & AI coding agent menjaga kualitas kode, keamanan, konsistensi database, serta pengembangan fitur jangka panjang.

| Skill | Kategori | Kapan Digunakan |
| --- | --- | --- |
${
  selectedSkills
    .map((s) => `| [${s.shortLabel}](./${s.id}/SKILL.md) | ${s.categoryLabel} | ${s.whenToUse} |`)
    .join("\n") || "| (kosong) | - | Pilih minimal satu skill di tahap Proyek |"
}

## Cara Menggunakan
1. Arahkan AI coding assistant untuk membaca \`AGENTS.md\` terlebih dahulu di awal sesi.
2. Lampirkan atau referensikan file \`SKILL.md\` sesuai tugas (mis. \`security-owasp-appsec\` untuk audit keamanan, \`feature-prd-spec\` untuk fitur baru).
3. Gunakan template siap pakai di \`.ai/prompts/\` untuk review PR, audit keamanan, dan desain fitur berikutnya.
`,
  });

  // 4. Individual SKILL.md files
  for (const skill of selectedSkills) {
    files.push({
      path: `.ai/skills/${skill.id}/SKILL.md`,
      language: "md",
      content: buildSkillMarkdown(skill, project, schema),
    });
  }

  // 5. Reusable governance prompts
  files.push(
    {
      path: ".ai/prompts/new-feature-checklist.md",
      language: "md",
      content: `# Prompt Template: Rancang & Implementasikan Fitur Baru

Gunakan prompt ini ketika meminta tim atau AI menambahkan fitur ke **${project.name}**:

> Baca \`AGENTS.md\` dan \`.ai/blueprint-manifest.json\`. Saya ingin menambahkan fitur: **[JELASKAN FITUR]**.
> 1. Buat spesifikasi singkat (tujuan, user story, acceptance criteria, edge cases) mengikuti \`.ai/skills/feature-prd-spec/SKILL.md\`.
> 2. Petakan dampak ke diagram BPMN, skema **${dbEngine.toUpperCase()}** (\`database/migrations/\`), endpoint API, dan platform aktif (${targets.map((t) => t.toUpperCase()).join(", ")}).
> 3. Implementasikan kode mengikuti pola **${cfg.folderPattern}** dan komponen reusable yang sudah ada.
> 4. Tambahkan pengujian (${cfg.testing.join(", ") || "unit"}) dan jalankan verifikasi lint + test + build.
> 5. Tutup dengan audit keamanan singkat terhadap input validation, RBAC, dan secret hygiene.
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
2. **Arsitektur**: Apakah mematuhi pola \`${cfg.folderPattern}\` dan kontrak platform (${targets.map((t) => t.toUpperCase()).join(", ")})?
3. **Keamanan**: Apakah mematuhi kontrol aktif (${cfg.security.join(", ") || "standar minimum"})?
4. **Database**: Apakah migrasi idempoten, ber-index, dan memiliki rollback?
5. **Pengujian**: Apakah coverage >= **${cfg.coverageTarget}%** dan semua tes terkait lulus?
6. **Keterbacaan**: Apakah penamaan jelas, fungsi ringkas, dan tidak meninggalkan kode mati atau duplikasi?
`,
    }
  );

  return files;
}
