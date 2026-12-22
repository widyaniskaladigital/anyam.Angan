import type {
  CicdOption,
  DatabaseEngine,
  DbmlSchema,
  FolderPattern,
  FrontendFramework,
  GeneratedFile,
  GitFlowOption,
  PlatformFocus,
  PlatformTarget,
  ProjectConfig,
  SecurityOption,
  StudioProject,
  TestingOption,
  UiStyleConfig,
} from "../types/studio";

export interface PlatformTargetMeta {
  id: PlatformTarget;
  label: string;
  shortLabel: string;
  tagline: string;
  outputTargets: string;
}

export interface PlatformTechBaseOption {
  id: string;
  platform: PlatformTarget;
  label: string;
  shortLabel: string;
  language: string;
  runtime: string;
  bestFor: string;
  strengths: string[];
  tradeoff: string;
  linkedFrontendFramework?: FrontendFramework;
  defaultPattern: FolderPattern;
  buildOutputs: string;
  synergyWith?: Partial<Record<PlatformTarget, string>>;
}

export interface ScopedTestingOption {
  id: TestingOption;
  label: string;
  description: string;
  scope: Array<PlatformTarget | "shared">;
}

export interface ScopedSecurityOption {
  id: SecurityOption;
  label: string;
  description: string;
  scope: Array<PlatformTarget | "shared">;
}

export interface PlatformRecommendationSummary {
  targets: PlatformTarget[];
  recommendedStacks: Record<PlatformTarget, string>;
  stackReasons: Record<PlatformTarget, string>;
  recommendedPatterns: FolderPattern[];
  patternReason: string;
  recommendedTesting: TestingOption[];
  recommendedCoverage: number;
  testingReason: string;
  recommendedSecurity: SecurityOption[];
  securityReason: string;
  recommendedCicd: CicdOption;
  recommendedGitFlow: GitFlowOption;
  cicdReason: string;
  buildMatrixSummary: string[];
}

export const PLATFORM_TARGETS: PlatformTargetMeta[] = [
  {
    id: "web",
    label: "Web Application",
    shortLabel: "Web",
    tagline: "Browser app, dashboard, SaaS, portal admin & PWA",
    outputTargets: "Browser / Cloud Run / CDN / Docker",
  },
  {
    id: "mobile",
    label: "Mobile App",
    shortLabel: "Mobile",
    tagline: "Aplikasi native Android & iOS untuk operasional lapangan",
    outputTargets: "APK / AAB (Play Store) & IPA (App Store)",
  },
  {
    id: "desktop",
    label: "Desktop App",
    shortLabel: "Desktop",
    tagline: "Aplikasi Windows, macOS & Linux dengan akses perangkat lokal",
    outputTargets: "MSI / EXE / DMG / AppImage",
  },
];

export const PLATFORM_TECH_OPTIONS: Record<PlatformTarget, PlatformTechBaseOption[]> = {
  web: [
    {
      id: "react-express",
      platform: "web",
      label: "React 19 + Vite + Express/TS",
      shortLabel: "React + Express",
      language: "TypeScript",
      runtime: "Browser + Node.js 22",
      bestFor: "Dashboard internal, ERP, SaaS interaktif, dan API REST terpadu",
      strengths: ["Ekosistem terbesar", "Build Vite sangat cepat", "Berbagi tipe penuh dengan backend"],
      tradeoff: "SEO publik butuh prerender/SSR tambahan jika ada landing page masif",
      linkedFrontendFramework: "react-vite",
      defaultPattern: "feature-based",
      buildOutputs: "dist/ (SPA) + dist/server.js",
      synergyWith: {
        mobile: "Tipe & validasi Zod bisa langsung dipakai ulang oleh React Native / Expo.",
        desktop: "Bundle dist/ Vite bisa langsung dibungkus Tauri 2 tanpa menulis ulang UI.",
      },
    },
    {
      id: "nextjs-fullstack",
      platform: "web",
      label: "Next.js 15 App Router + Route Handlers",
      shortLabel: "Next.js 15",
      language: "TypeScript",
      runtime: "Node.js 22 / Edge",
      bestFor: "Portal publik, e-commerce, SEO tinggi & aplikasi full-stack modern",
      strengths: ["SSR/RSC bawaan", "Routing berbasis folder", "Optimal untuk performa Core Web Vitals"],
      tradeoff: "Arsitektur server/client boundary perlu disiplin agar tidak membengkak",
      linkedFrontendFramework: "nextjs",
      defaultPattern: "clean-architecture",
      buildOutputs: ".next/ standalone container",
      synergyWith: {
        mobile: "Sangat serasi dengan Expo/React Native dalam monorepo TypeScript.",
        desktop: "Gunakan API Route Handlers yang sama untuk klien desktop.",
      },
    },
    {
      id: "vue-nuxt",
      platform: "web",
      label: "Vue 3 / Nuxt 3 + Nitro API",
      shortLabel: "Nuxt 3 / Vue",
      language: "TypeScript",
      runtime: "Node.js 22 / Edge",
      bestFor: "Tim yang menyukai template deklaratif rapi & pengembangan cepat",
      strengths: ["Kurva belajar landai", "Auto-import & Nitro server cepat", "SFC sangat terstruktur"],
      tradeoff: "Berbagi UI langsung dengan mobile native butuh Capacitor/webview",
      linkedFrontendFramework: "nuxt",
      defaultPattern: "feature-based",
      buildOutputs: ".output/server & .output/public",
      synergyWith: {
        desktop: "Output statis Nuxt/Vue berjalan ringan di dalam shell Tauri 2.",
      },
    },
    {
      id: "sveltekit",
      platform: "web",
      label: "SvelteKit 2 + Server Actions",
      shortLabel: "SvelteKit 2",
      language: "TypeScript",
      runtime: "Node.js 22 / Adapter",
      bestFor: "Aplikasi web ultra-ringan, cepat, dan hemat resource klien",
      strengths: ["Ukuran bundle paling kecil", "Reaktivitas compiler Svelte 5", "DX sangat ringkas"],
      tradeoff: "Ekosistem komponen enterprise lebih ramping dibanding React",
      linkedFrontendFramework: "sveltekit",
      defaultPattern: "feature-based",
      buildOutputs: "build/ (adapter-node)",
      synergyWith: {
        desktop: "Sangat hemat RAM saat dikombinasikan dengan Tauri 2 di desktop.",
      },
    },
    {
      id: "astro-island",
      platform: "web",
      label: "Astro 5 Islands + API Layer",
      shortLabel: "Astro 5",
      language: "TypeScript",
      runtime: "Static + Node.js SSR",
      bestFor: "Katalog, dokumentasi, portal konten cepat dengan widget interaktif",
      strengths: ["Zero-JS by default", "Bisa campur React/Vue/Svelte", "Skor kecepatan tinggi"],
      tradeoff: "Kurang cocok untuk canvas/editor web berat yang seluruhnya stateful",
      linkedFrontendFramework: "astro",
      defaultPattern: "atomic",
      buildOutputs: "dist/ hybrid output",
    },
  ],
  mobile: [
    {
      id: "react-native-expo",
      platform: "mobile",
      label: "React Native + Expo SDK 52 (TS)",
      shortLabel: "React Native Expo",
      language: "TypeScript",
      runtime: "Android / iOS (Hermes)",
      bestFor: "Tim Web TypeScript yang ingin rilis Android & iOS cepat dengan shared logic",
      strengths: ["Berbagi Zod, API client & types dengan Web", "EAS Build & OTA update", "Akses native dewasa"],
      tradeoff: "Modul native ultra-khusus terkadang memerlukan prebuild custom dev client",
      defaultPattern: "feature-based",
      buildOutputs: "APK/AAB & IPA via EAS Build",
      synergyWith: {
        web: "Sinergi tertinggi jika Web memakai React/Next.js dalam satu monorepo TypeScript.",
      },
    },
    {
      id: "flutter",
      platform: "mobile",
      label: "Flutter 3 (Dart)",
      shortLabel: "Flutter 3",
      language: "Dart",
      runtime: "Android / iOS (Impeller)",
      bestFor: "UI presisi tinggi 120fps, offline-first, & aplikasi operasional kompleks",
      strengths: ["Rendering konsisten di semua device", "Ekosistem state management kuat (Riverpod)", "Bisa ekspansi ke Desktop"],
      tradeoff: "Berbeda bahasa (Dart) dengan backend/web TypeScript",
      defaultPattern: "clean-architecture",
      buildOutputs: "app-release.aab & Runner.ipa",
      synergyWith: {
        desktop: "Satu codebase Dart dapat dipakai langsung untuk Desktop Windows/macOS/Linux.",
      },
    },
    {
      id: "kotlin-multiplatform",
      platform: "mobile",
      label: "Kotlin Multiplatform (KMP) + Compose",
      shortLabel: "Kotlin KMP",
      language: "Kotlin",
      runtime: "Android Native / iOS Native",
      bestFor: "Aplikasi skala besar yang butuh performa native & integrasi perangkat berat",
      strengths: ["Performa native murni", "Logic sharing aman bertipe kuat", "Dukungan resmi JetBrains & Google"],
      tradeoff: "Waktu build iOS/Gradle lebih berat dan butuh keahlian Kotlin",
      defaultPattern: "clean-architecture",
      buildOutputs: "Android AAB & iOS XCFramework",
    },
    {
      id: "capacitor-pwa",
      platform: "mobile",
      label: "Capacitor 6 + Web Bundle (Hybrid)",
      shortLabel: "Capacitor",
      language: "TypeScript",
      runtime: "Android WebView / iOS WKWebView",
      bestFor: "Rilis tercepat dari Web app yang sudah jadi ke Play Store & App Store",
      strengths: ["Reuse UI Web hingga 90%", "Akses kamera/biometrik via plugin", "Biaya pemeliharaan rendah"],
      tradeoff: "Animasi kompleks & list sangat panjang tidak semulus native/Flutter",
      defaultPattern: "feature-based",
      buildOutputs: "android/ & ios/ native wrappers",
      synergyWith: {
        web: "Memanfaatkan build dist/ Web secara langsung tanpa duplikasi layar.",
      },
    },
  ],
  desktop: [
    {
      id: "tauri",
      platform: "desktop",
      label: "Tauri 2 (Rust + Web UI)",
      shortLabel: "Tauri 2",
      language: "Rust + TypeScript",
      runtime: "OS Native WebView + Rust Core",
      bestFor: "Aplikasi desktop modern yang ringan, aman, hemat RAM & terhubung ke Web UI",
      strengths: ["Ukuran installer ~8–15 MB", "Model keamanan kapabilitas ketat", "Konsumsi RAM jauh lebih kecil dari Electron"],
      tradeoff: "Memerlukan toolchain Rust untuk logika native/OS level",
      defaultPattern: "clean-architecture",
      buildOutputs: ".msi / .exe / .dmg / .AppImage",
      synergyWith: {
        web: "Membungkus langsung UI Web (React/Vue/Svelte) menjadi aplikasi desktop ringan.",
      },
    },
    {
      id: "electron",
      platform: "desktop",
      label: "Electron (TypeScript + Node.js)",
      shortLabel: "Electron",
      language: "TypeScript",
      runtime: "Chromium + Node.js",
      bestFor: "Aplikasi desktop kaya fitur seperti IDE/POS yang butuh integrasi Node/serial port",
      strengths: ["Ekosistem npm/printer/scanner luas", "Rendering identik di Windows/macOS/Linux", "Auto-update dewasa"],
      tradeoff: "Ukuran installer ~100MB+ & pemakaian memori lebih besar",
      defaultPattern: "feature-based",
      buildOutputs: "NSIS .exe / .dmg / .AppImage",
      synergyWith: {
        web: "Full reuse kode Web & modul Node.js dari stack backend.",
      },
    },
    {
      id: "flutter-desktop",
      platform: "desktop",
      label: "Flutter Desktop (Dart)",
      shortLabel: "Flutter Desktop",
      language: "Dart",
      runtime: "Native Skia/Impeller",
      bestFor: "Proyek yang sudah memakai Flutter di Mobile dan ingin satu codebase desktop",
      strengths: ["Satu bahasa & UI kit dengan Mobile", "Performa grafis sangat halus", "Dukungan offline SQLite baik"],
      tradeoff: "Integrasi menu OS/windowing khusus terkadang butuh plugin tambahan",
      defaultPattern: "clean-architecture",
      buildOutputs: "Windows MSIX / macOS .app / Linux bundle",
      synergyWith: {
        mobile: "Berbagi hingga 85%+ widget & logika bisnis langsung dengan Flutter Mobile.",
      },
    },
    {
      id: "dotnet-maui",
      platform: "desktop",
      label: ".NET 9 (Avalonia / MAUI)",
      shortLabel: ".NET 9 Desktop",
      language: "C#",
      runtime: ".NET 9 Native Runtime",
      bestFor: "ERP korporat Windows, kasir/manufaktur dengan integrasi driver hardware lokal",
      strengths: ["Integrasi Windows & Active Directory solid", "Tooling enterprise matang", "Akses hardware/COM port kuat"],
      tradeoff: "Berbeda ekosistem bahasa dari backend Node.js/TS",
      defaultPattern: "ddd",
      buildOutputs: "MSIX / Self-contained executable",
    },
  ],
};

export const SCOPED_TESTING_OPTIONS: ScopedTestingOption[] = [
  {
    id: "unit",
    label: "Unit Test (Node / Vitest / Dart)",
    description: "Validasi logika domain, kalkulasi, & parser",
    scope: ["shared"],
  },
  {
    id: "integration",
    label: "Integration API Test",
    description: "Uji kontrak REST/Auth & query database",
    scope: ["shared"],
  },
  {
    id: "db-migration",
    label: "Migrasi & Rollback DB Test",
    description: "Pastikan up/down migration idempoten",
    scope: ["shared"],
  },
  {
    id: "load",
    label: "Load / Stress Test (k6)",
    description: "Uji throughput & latensi endpoint utama",
    scope: ["web", "shared"],
  },
  {
    id: "e2e",
    label: "E2E Browser (Playwright)",
    description: "Uji alur bisnis hulu-hilir di browser",
    scope: ["web"],
  },
  {
    id: "mobile-widget",
    label: "Mobile Widget / Detox E2E",
    description: "Uji layar sentuh Android & iOS otomatis",
    scope: ["mobile"],
  },
  {
    id: "offline-sync",
    label: "Offline-First & Sync Conflict Test",
    description: "Simulasi putus koneksi & rekonsiliasi data",
    scope: ["mobile", "desktop"],
  },
  {
    id: "desktop-ipc",
    label: "Desktop IPC & Installer Smoke Test",
    description: "Uji keamanan bridge OS & paket instalasi",
    scope: ["desktop"],
  },
];

export const SCOPED_SECURITY_OPTIONS: ScopedSecurityOption[] = [
  {
    id: "jwt",
    label: "JWT + Refresh Token Rotation",
    description: "Access pendek + refresh revocable di DB",
    scope: ["shared"],
  },
  {
    id: "rbac",
    label: "RBAC Role Guard",
    description: "Otorisasi least-privilege per peran & endpoint",
    scope: ["shared"],
  },
  {
    id: "validation",
    label: "Validasi Input Ketat (Zod)",
    description: "Whitelist payload & cegah mass assignment",
    scope: ["shared"],
  },
  {
    id: "owasp",
    label: "Checklist Audit OWASP",
    description: "Hardening Top 10 Web/API/Mobile",
    scope: ["shared"],
  },
  {
    id: "env-vault",
    label: "Isolasi Secrets (.env / Vault)",
    description: "Nol API key atau kredensial di repositori",
    scope: ["shared"],
  },
  {
    id: "rate-limit",
    label: "Rate Limiting & Helmet",
    description: "Proteksi brute-force & security headers",
    scope: ["web", "shared"],
  },
  {
    id: "cors",
    label: "Strict CORS Policy",
    description: "Allowlist origin spesifik per environment",
    scope: ["web"],
  },
  {
    id: "csp-csrf",
    label: "CSP & CSRF Protection",
    description: "Mitigasi XSS, clickjacking & request palsu",
    scope: ["web"],
  },
  {
    id: "secure-storage",
    label: "Secure Storage (Keychain / Keystore)",
    description: "Simpan token mobile terenkripsi di hardware OS",
    scope: ["mobile"],
  },
  {
    id: "cert-pinning",
    label: "TLS Certificate Pinning",
    description: "Cegah serangan MITM pada jaringan publik",
    scope: ["mobile"],
  },
  {
    id: "ipc-sandbox",
    label: "IPC Allowlist & WebView Sandbox",
    description: "Batasi izin filesystem & command native",
    scope: ["desktop"],
  },
  {
    id: "code-signing",
    label: "Binary Code Signing & Auto-Update",
    description: "Tanda tangan digital installer Windows/macOS",
    scope: ["desktop"],
  },
  {
    id: "local-encryption",
    label: "Enkripsi Database Lokal (SQLCipher)",
    description: "Lindungi cache data offline di perangkat",
    scope: ["mobile", "desktop"],
  },
];

export const CICD_LABELS: Record<CicdOption, string> = {
  "github-actions": "GitHub Actions",
  "gitlab-ci": "GitLab CI",
  "docker-compose": "Docker Compose",
  "cloud-run": "Cloud Run + Docker",
  "eas-fastlane": "EAS Build / Fastlane",
  "multi-os-release": "Multi-OS Matrix (Win/Mac/Linux/Web)",
};

export function getTechOption(
  platform: PlatformTarget,
  stackId: string | undefined
): PlatformTechBaseOption {
  const list = PLATFORM_TECH_OPTIONS[platform];
  return list.find((o) => o.id === stackId) || list[0];
}

export function resolvePlatformTargets(cfg: ProjectConfig): PlatformTarget[] {
  if (cfg.platformTargets && cfg.platformTargets.length > 0) {
    const valid = cfg.platformTargets.filter(
      (t): t is PlatformTarget => t === "web" || t === "mobile" || t === "desktop"
    );
    if (valid.length > 0) {
      return Array.from(new Set(valid));
    }
  }
  switch (cfg.platform) {
    case "mobile-flutter":
    case "mobile-rn":
      return ["mobile"];
    case "desktop-app":
      return ["desktop"];
    case "monorepo":
      return ["web", "mobile"];
    case "backend-api":
      return ["web"];
    case "web-spa":
    case "web-fullstack":
    default:
      return ["web"];
  }
}

export function deriveLegacyPlatformFocus(
  targets: PlatformTarget[],
  stacks: Record<PlatformTarget, string>
): PlatformFocus {
  const hasWeb = targets.includes("web");
  const hasMobile = targets.includes("mobile");
  const hasDesktop = targets.includes("desktop");
  if (targets.length >= 2) return "monorepo";
  if (hasMobile) {
    return stacks.mobile === "flutter" ? "mobile-flutter" : "mobile-rn";
  }
  if (hasDesktop) return "desktop-app";
  if (hasWeb) return "web-fullstack";
  return "web-fullstack";
}

function mapFrontendFrameworkToWebStack(fw?: FrontendFramework): string {
  if (fw === "nextjs") return "nextjs-fullstack";
  if (fw === "vue" || fw === "nuxt") return "vue-nuxt";
  if (fw === "sveltekit") return "sveltekit";
  if (fw === "astro") return "astro-island";
  return "react-express";
}

export function resolvePlatformStacks(
  cfg: ProjectConfig,
  styleCfg?: UiStyleConfig
): Record<PlatformTarget, string> {
  const targets = resolvePlatformTargets(cfg);
  const webDefault = styleCfg?.frontendFramework
    ? mapFrontendFrameworkToWebStack(styleCfg.frontendFramework)
    : "react-express";
  const mobileDefault =
    cfg.platform === "mobile-flutter" ? "flutter" : "react-native-expo";
  const desktopDefault = "tauri";

  const existingWeb = cfg.platformStacks?.web;
  const existingMobile = cfg.platformStacks?.mobile;
  const existingDesktop = cfg.platformStacks?.desktop;

  const validWeb = PLATFORM_TECH_OPTIONS.web.some((o) => o.id === existingWeb)
    ? existingWeb!
    : webDefault;
  const validMobile = PLATFORM_TECH_OPTIONS.mobile.some((o) => o.id === existingMobile)
    ? existingMobile!
    : mobileDefault;
  const validDesktop = PLATFORM_TECH_OPTIONS.desktop.some((o) => o.id === existingDesktop)
    ? existingDesktop!
    : desktopDefault;

  // If user didn't pick mobile yet and desktop is flutter-desktop, bias recommended in helper
  void targets;
  return {
    web: validWeb,
    mobile: validMobile,
    desktop: validDesktop,
  };
}

export function getPlatformRecommendations(
  targets: PlatformTarget[],
  activeStacks: Record<PlatformTarget, string>,
  dbEngine: DatabaseEngine = "sql"
): PlatformRecommendationSummary {
  const hasWeb = targets.includes("web");
  const hasMobile = targets.includes("mobile");
  const hasDesktop = targets.includes("desktop");
  const multi = targets.length >= 2;

  const recommendedStacks: Record<PlatformTarget, string> = {
    web: activeStacks.web === "nextjs-fullstack" ? "nextjs-fullstack" : "react-express",
    mobile:
      hasWeb && (activeStacks.web === "react-express" || activeStacks.web === "nextjs-fullstack")
        ? "react-native-expo"
        : "flutter",
    desktop:
      !hasWeb && hasMobile && activeStacks.mobile === "flutter"
        ? "flutter-desktop"
        : "tauri",
  };

  const stackReasons: Record<PlatformTarget, string> = {
    web:
      recommendedStacks.web === "nextjs-fullstack"
        ? "Optimal untuk SEO, SSR & route API terpadu."
        : "Cocok untuk dashboard kompleks, SPA cepat & mudah disinergikan ke Mobile/Desktop.",
    mobile:
      recommendedStacks.mobile === "react-native-expo"
        ? "Disarankan karena satu bahasa TypeScript & berbagi tipe langsung dengan Web React/Next.js."
        : "Disarankan untuk performa 120fps native, offline-first & konsistensi lintas Android/iOS.",
    desktop:
      recommendedStacks.desktop === "flutter-desktop"
        ? "Disarankan karena memakai codebase Dart yang sama dengan Flutter Mobile."
        : "Disarankan karena installer sangat ringan (~10MB), aman & bisa membungkus UI Web langsung.",
  };

  // Point 2: Folder pattern recommendations
  let recommendedPatterns: FolderPattern[] = ["feature-based", "clean-architecture"];
  let patternReason =
    "Struktur modular menjaga batas fitur tetap rapi dan mudah dikembangkan tim.";
  if (multi) {
    recommendedPatterns = ["ddd", "clean-architecture"];
    patternReason =
      "Multi-platform aktif: gunakan Domain-Driven Design (DDD) atau Clean Architecture agar kontrak domain di packages/shared-contracts terpisah dari UI tiap platform.";
  } else if (hasMobile && activeStacks.mobile === "flutter") {
    recommendedPatterns = ["clean-architecture", "feature-based"];
    patternReason =
      "Flutter sangat rapi memakai Clean Architecture (domain/data/presentation) untuk mendukung offline-first & pengujian widget.";
  } else if (hasDesktop && activeStacks.desktop === "tauri") {
    recommendedPatterns = ["clean-architecture", "feature-based"];
    patternReason =
      "Pisahkan logika native Rust (src-tauri) dari UI melalui layer adapter/usecase yang jelas.";
  } else if (hasWeb) {
    recommendedPatterns = ["feature-based", "clean-architecture"];
    patternReason =
      "Feature-Based mempercepat iterasi modul Web sambil tetap siap diekspansi ke multi-platform.";
  }

  // Point 3: Testing recommendations
  const testingSet = new Set<TestingOption>(["unit", "integration"]);
  if (dbEngine === "sql") testingSet.add("db-migration");
  if (hasWeb) {
    testingSet.add("e2e");
    testingSet.add("load");
  }
  if (hasMobile) {
    testingSet.add("mobile-widget");
    testingSet.add("offline-sync");
  }
  if (hasDesktop) {
    testingSet.add("desktop-ipc");
    testingSet.add("offline-sync");
  }
  const recommendedTesting = Array.from(testingSet);
  const recommendedCoverage = targets.length === 3 ? 90 : multi ? 85 : 80;
  const testingReason = `Disarankan ${recommendedTesting.length} lapisan tes (target ${recommendedCoverage}%) untuk cakupan ${targets
    .map((t) => t.toUpperCase())
    .join(" + ")}.`;

  // Point 4: Security recommendations
  const secSet = new Set<SecurityOption>(["jwt", "rbac", "validation", "owasp", "env-vault"]);
  if (hasWeb) {
    secSet.add("rate-limit");
    secSet.add("cors");
    secSet.add("csp-csrf");
  }
  if (hasMobile) {
    secSet.add("secure-storage");
    secSet.add("cert-pinning");
    secSet.add("local-encryption");
  }
  if (hasDesktop) {
    secSet.add("ipc-sandbox");
    secSet.add("code-signing");
    secSet.add("local-encryption");
  }
  const recommendedSecurity = Array.from(secSet);
  const securityReason = `Mengaktifkan ${recommendedSecurity.length} kontrol keamanan khusus untuk ${targets
    .map((t) => t.toUpperCase())
    .join(" + ")}.`;

  // Point 5: CI/CD & Git Flow recommendations
  let recommendedCicd: CicdOption = "github-actions";
  let cicdReason = "Otomasi lint, test, dan build setiap Pull Request.";
  if (hasDesktop || targets.length === 3) {
    recommendedCicd = "multi-os-release";
    cicdReason =
      "Matriks build lintas OS (Windows/macOS/Linux + Web/Mobile) diperlukan untuk menghasilkan semua installer & bundle rilis.";
  } else if (hasMobile && !hasWeb) {
    recommendedCicd = "eas-fastlane";
    cicdReason = "EAS Build / Fastlane mempercepat signing Android AAB & iOS IPA otomatis.";
  } else if (hasWeb && !hasMobile && !hasDesktop) {
    recommendedCicd = "cloud-run";
    cicdReason = "Docker + Cloud Run siap autoscaling untuk layanan Web dan API REST.";
  }
  const recommendedGitFlow: GitFlowOption = multi ? "git-flow" : "github-flow";

  const buildMatrixSummary: string[] = [];
  if (hasWeb) {
    buildMatrixSummary.push(`Web: ${getTechOption("web", activeStacks.web).buildOutputs}`);
  }
  if (hasMobile) {
    buildMatrixSummary.push(`Mobile: ${getTechOption("mobile", activeStacks.mobile).buildOutputs}`);
  }
  if (hasDesktop) {
    buildMatrixSummary.push(`Desktop: ${getTechOption("desktop", activeStacks.desktop).buildOutputs}`);
  }

  return {
    targets,
    recommendedStacks,
    stackReasons,
    recommendedPatterns,
    patternReason,
    recommendedTesting,
    recommendedCoverage,
    testingReason,
    recommendedSecurity,
    securityReason,
    recommendedCicd,
    recommendedGitFlow,
    cicdReason,
    buildMatrixSummary,
  };
}

export function applyRecommendedProjectConfig(
  cfg: ProjectConfig,
  styleCfg: UiStyleConfig,
  dbEngine: DatabaseEngine = "sql"
): { config: ProjectConfig; nextFrontendFramework?: FrontendFramework } {
  const targets = resolvePlatformTargets(cfg);
  const currentStacks = resolvePlatformStacks(cfg, styleCfg);
  const rec = getPlatformRecommendations(targets, currentStacks, dbEngine);

  const nextStacks: Partial<Record<PlatformTarget, string>> = {};
  for (const t of targets) {
    nextStacks[t] = rec.recommendedStacks[t];
  }
  const fullStacks: Record<PlatformTarget, string> = {
    web: nextStacks.web || currentStacks.web,
    mobile: nextStacks.mobile || currentStacks.mobile,
    desktop: nextStacks.desktop || currentStacks.desktop,
  };

  const webMeta = getTechOption("web", fullStacks.web);
  const nextConfig: ProjectConfig = {
    ...cfg,
    platform: deriveLegacyPlatformFocus(targets, fullStacks),
    platformTargets: targets,
    platformStacks: nextStacks,
    folderPattern: rec.recommendedPatterns[0],
    testing: rec.recommendedTesting,
    coverageTarget: rec.recommendedCoverage,
    security: rec.recommendedSecurity,
    cicd: rec.recommendedCicd,
    gitFlow: rec.recommendedGitFlow,
  };

  return {
    config: nextConfig,
    nextFrontendFramework: targets.includes("web") ? webMeta.linkedFrontendFramework : undefined,
  };
}

function slugify(str: string): string {
  return (
    str
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "rangka-app"
  );
}

function toPascal(str: string): string {
  return str
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((s) => s[0].toUpperCase() + s.slice(1).toLowerCase())
    .join("");
}

/**
 * Generates real platform-specific starter files and architecture documentation
 * for every checked target platform (Web, Mobile, Desktop) plus shared contracts
 * when 2+ platforms are selected.
 */
export function generatePlatformScaffoldFiles(
  project: StudioProject,
  schema: DbmlSchema
): GeneratedFile[] {
  const files: GeneratedFile[] = [];
  const cfg = project.projectConfig;
  const targets = resolvePlatformTargets(cfg);
  const stacks = resolvePlatformStacks(cfg, project.uiStyleConfig);
  const slug = slugify(project.name);
  const pkgId = `id.rangka.${slug.replace(/-/g, "")}`;
  const entities = schema.tables.slice(0, 12);

  if (targets.includes("web")) {
    const webMeta = getTechOption("web", stacks.web);
    files.push({
      path: "docs/platforms/WEB_ARCHITECTURE.md",
      language: "md",
      content: `# Arsitektur Platform Web — ${project.name}

- **Teknologi Base**: ${webMeta.label} (${webMeta.language})
- **Runtime**: ${webMeta.runtime}
- **Target Build**: \`${webMeta.buildOutputs}\`
- **Alasan Pemilihan**: ${webMeta.bestFor}

## Keunggulan Utama
${webMeta.strengths.map((s) => `- ${s}`).join("\n")}

## Catatan Arsitektur & Keamanan
- Terapkan CSP ketat, strict CORS allowlist, dan rate limiting di gateway API.
- Simpan seluruh state sensitif di memory atau HttpOnly cookie — hindari token mentah di \`localStorage\`.
- Optimalkan route splitting per halaman (${project.uiPages.length} route aktif).
`,
    });
  }

  if (targets.includes("mobile")) {
    const mMeta = getTechOption("mobile", stacks.mobile);
    files.push({
      path: "docs/platforms/MOBILE_ARCHITECTURE.md",
      language: "md",
      content: `# Arsitektur Platform Mobile — ${project.name}

- **Teknologi Base**: ${mMeta.label} (${mMeta.language})
- **Runtime**: ${mMeta.runtime}
- **Target Rilis**: \`${mMeta.buildOutputs}\`
- **Alasan Pemilihan**: ${mMeta.bestFor}

## Keunggulan Utama
${mMeta.strengths.map((s) => `- ${s}`).join("\n")}

## Standar Produksi Mobile
- Simpan Access/Refresh Token di Keychain (iOS) / Keystore (Android).
- Aktifkan TLS Certificate Pinning untuk API produksi.
- Gunakan strategi offline-first (queue mutasi lokal + rekonsiliasi timestamp) untuk koneksi lapangan.
- Pastikan target sentuh minimal 44×44 pt dan uji pada ukuran layar kecil (390px) serta tablet.
`,
    });

    if (stacks.mobile === "flutter") {
      files.push(
        {
          path: "apps/mobile/pubspec.yaml",
          language: "yaml",
          content: `name: ${slug.replace(/-/g, "_")}_mobile
description: Aplikasi mobile Flutter untuk ${project.name}
publish_to: "none"
version: 1.0.0+1

environment:
  sdk: ">=3.5.0 <4.0.0"

dependencies:
  flutter:
    sdk: flutter
  http: ^1.2.2
  flutter_secure_storage: ^9.2.2
  flutter_riverpod: ^2.6.1

dev_dependencies:
  flutter_test:
    sdk: flutter
  flutter_lints: ^5.0.0

flutter:
  uses-material-design: true
`,
        },
        {
          path: "apps/mobile/lib/main.dart",
          language: "dart",
          content: `import 'package:flutter/material.dart';
import 'core/api_client.dart';

void main() {
  runApp(const RangkaMobileApp());
}

class RangkaMobileApp extends StatelessWidget {
  const RangkaMobileApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: ${JSON.stringify(project.name)},
      theme: ThemeData(colorSchemeSeed: const Color(0xFF2563EB), useMaterial3: true),
      darkTheme: ThemeData(colorSchemeSeed: const Color(0xFF2563EB), brightness: Brightness.dark, useMaterial3: true),
      home: const HomeScreen(),
    );
  }
}

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text(${JSON.stringify(project.name)})),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Koneksi API terkonfigurasi:', style: TextStyle(fontWeight: FontWeight.w600)),
            const SizedBox(height: 8),
            Text(ApiClient.defaultBaseUrl),
          ],
        ),
      ),
    );
  }
}
`,
        },
        {
          path: "apps/mobile/lib/core/api_client.dart",
          language: "dart",
          content: `// Client API terpusat dengan secure token storage untuk ${project.name}
class ApiClient {
  static const String defaultBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://api.example.com',
  );
}
`,
        }
      );
    } else if (stacks.mobile === "react-native-expo") {
      files.push(
        {
          path: "apps/mobile/package.json",
          language: "json",
          content: JSON.stringify(
            {
              name: `${slug}-mobile`,
              version: "1.0.0",
              private: true,
              main: "node_modules/expo/AppEntry.js",
              scripts: {
                start: "expo start",
                android: "expo start --android",
                ios: "expo start --ios",
                test: "jest",
              },
              dependencies: {
                expo: "~52.0.0",
                react: "18.3.1",
                "react-native": "0.76.3",
                "expo-secure-store": "~14.0.0",
              },
            },
            null,
            2
          ),
        },
        {
          path: "apps/mobile/app.json",
          language: "json",
          content: JSON.stringify(
            {
              expo: {
                name: project.name,
                slug,
                version: "1.0.0",
                orientation: "portrait",
                ios: { bundleIdentifier: pkgId, supportsTablet: true },
                android: { package: pkgId },
              },
            },
            null,
            2
          ),
        },
        {
          path: "apps/mobile/App.tsx",
          language: "tsx",
          content: `import React from "react";
import { SafeAreaView, StyleSheet, Text, View } from "react-native";

export default function App() {
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.card}>
        <Text style={styles.title}>${project.name}</Text>
        <Text style={styles.subtitle}>
          Client Mobile React Native / Expo · Entitas aktif: ${schema.tables.length}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#F7F8FA", padding: 20, justifyContent: "center" },
  card: { backgroundColor: "#FFFFFF", borderRadius: 12, padding: 20, borderWidth: 1, borderColor: "#E2E8F0" },
  title: { fontSize: 20, fontWeight: "700", color: "#0F172A" },
  subtitle: { fontSize: 13, color: "#64748B", marginTop: 6 },
});
`,
        }
      );
    } else if (stacks.mobile === "kotlin-multiplatform") {
      files.push(
        {
          path: "apps/mobile/composeApp/build.gradle.kts",
          language: "kotlin",
          content: `plugins {
    kotlin("multiplatform")
    id("org.jetbrains.compose")
}

kotlin {
    androidTarget()
    iosArm64()
    iosSimulatorArm64()
}
`,
        },
        {
          path: "apps/mobile/composeApp/src/commonMain/kotlin/App.kt",
          language: "kotlin",
          content: `import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable

@Composable
fun App() {
    MaterialTheme {
        Text(${JSON.stringify(`${project.name} — KMP Mobile`)})
    }
}
`,
        }
      );
    } else {
      files.push({
        path: "capacitor.config.ts",
        language: "ts",
        content: `import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: ${JSON.stringify(pkgId)},
  appName: ${JSON.stringify(project.name)},
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
};

export default config;
`,
      });
    }
  }

  if (targets.includes("desktop")) {
    const dMeta = getTechOption("desktop", stacks.desktop);
    files.push({
      path: "docs/platforms/DESKTOP_ARCHITECTURE.md",
      language: "md",
      content: `# Arsitektur Platform Desktop — ${project.name}

- **Teknologi Base**: ${dMeta.label} (${dMeta.language})
- **Runtime**: ${dMeta.runtime}
- **Target Installer**: \`${dMeta.buildOutputs}\`
- **Alasan Pemilihan**: ${dMeta.bestFor}

## Keunggulan Utama
${dMeta.strengths.map((s) => `- ${s}`).join("\n")}

## Standar Keamanan & Rilis Desktop
- Aktifkan isolasi konteks/sandbox dan batasi IPC hanya ke perintah yang masuk allowlist.
- Tandatangani seluruh binary installer (Authenticode / Apple Notarization) sebelum distribusi.
- Gunakan auto-update terverifikasi kriptografi dan enkripsi database cache lokal.
`,
    });

    if (stacks.desktop === "tauri") {
      files.push(
        {
          path: "apps/desktop/src-tauri/tauri.conf.json",
          language: "json",
          content: JSON.stringify(
            {
              $schema: "https://schema.tauri.app/config/2",
              productName: project.name,
              version: "1.0.0",
              identifier: pkgId,
              build: {
                beforeBuildCommand: "npm run build",
                frontendDist: "../../dist",
              },
              app: {
                windows: [
                  {
                    title: project.name,
                    width: 1280,
                    height: 820,
                    minWidth: 960,
                    minHeight: 640,
                  },
                ],
                security: {
                  csp: "default-src 'self'; connect-src 'self' https:",
                },
              },
              bundle: {
                active: true,
                targets: ["msi", "dmg", "appimage"],
              },
            },
            null,
            2
          ),
        },
        {
          path: "apps/desktop/src-tauri/Cargo.toml",
          language: "toml",
          content: `[package]
name = "${slug.replace(/-/g, "_")}_desktop"
version = "1.0.0"
edition = "2021"

[dependencies]
tauri = { version = "2", features = [] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
`,
        },
        {
          path: "apps/desktop/src-tauri/src/main.rs",
          language: "rust",
          content: `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[tauri::command]
fn app_info() -> &'static str {
    ${JSON.stringify(`${project.name} Desktop (Tauri 2)`)}
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![app_info])
        .run(tauri::generate_context!())
        .expect("gagal menjalankan aplikasi desktop Tauri");
}
`,
        }
      );
    } else if (stacks.desktop === "electron") {
      files.push(
        {
          path: "apps/desktop/electron/main.ts",
          language: "ts",
          content: `import { app, BrowserWindow } from "electron";
import path from "node:path";

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    title: ${JSON.stringify(project.name)},
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  win.loadURL(process.env.DESKTOP_START_URL || "http://localhost:3000");
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
`,
        },
        {
          path: "apps/desktop/electron/preload.ts",
          language: "ts",
          content: `import { contextBridge, ipcRenderer } from "electron";

// Allowlist IPC terbatas (jangan ekspos ipcRenderer mentah ke renderer)
contextBridge.exposeInMainWorld("rangkaDesktop", {
  getVersion: () => ipcRenderer.invoke("app:version"),
});
`,
        }
      );
    } else if (stacks.desktop === "flutter-desktop") {
      files.push({
        path: "apps/desktop/README.md",
        language: "md",
        content: `# ${project.name} — Flutter Desktop\n\nJalankan:\n\`\`\`bash\nflutter config --enable-windows-desktop --enable-macos-desktop --enable-linux-desktop\nflutter run -d macos # atau windows / linux\n\`\`\`\n`,
      });
    } else {
      files.push(
        {
          path: "apps/desktop/DesktopApp.csproj",
          language: "xml",
          content: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>WinExe</OutputType>
    <TargetFramework>net9.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
  </PropertyGroup>
</Project>
`,
        },
        {
          path: "apps/desktop/Program.cs",
          language: "csharp",
          content: `namespace ${toPascal(slug)}Desktop;

internal static class Program
{
    public static void Main(string[] args)
    {
        Console.WriteLine(${JSON.stringify(`${project.name} (.NET 9 Desktop)`)});
    }
}
`,
        }
      );
    }
  }

  // Multi-platform shared contracts & architecture strategy
  if (targets.length >= 2) {
    const interfaceBlocks = entities
      .map((t) => {
        const name = `${toPascal(t.name)}Dto`;
        const fields = t.columns.slice(0, 12).map((c) => {
          const lower = c.type.toLowerCase();
          const tsType = /int|serial|decimal|numeric|float|double/.test(lower)
            ? "number"
            : /bool/.test(lower)
            ? "boolean"
            : "string";
          return `  ${c.name}${c.notNull || c.pk ? "" : "?"}: ${tsType};`;
        });
        return `export interface ${name} {\n${fields.join("\n")}\n}`;
      })
      .join("\n\n");

    files.push(
      {
        path: "packages/shared-contracts/src/index.ts",
        language: "ts",
        content: `// Kontrak data bersama untuk ${targets.map((t) => t.toUpperCase()).join(" + ")}
// Dihasilkan otomatis dari skema DBML (${schema.tables.length} entitas)

export const ACTIVE_PLATFORMS = ${JSON.stringify(targets)} as const;

${interfaceBlocks || "export interface BaseEntityDto {\n  id: number | string;\n}"}
`,
      },
      {
        path: "docs/platforms/MULTI_PLATFORM_STRATEGY.md",
        language: "md",
        content: `# Strategi Multi-Platform — ${project.name}

Platform aktif: **${targets.map((t) => t.toUpperCase()).join(", ")}**

| Platform | Teknologi Base | Output Build |
| --- | --- | --- |
${targets
  .map((t) => {
    const m = getTechOption(t, stacks[t]);
    return `| **${t.toUpperCase()}** | ${m.label} | \`${m.buildOutputs}\` |`;
  })
  .join("\n")}

## Aturan Sinkronisasi Lintas Platform
1. Semua perubahan model data wajib dimulai dari \`database/schema.dbml\`, lalu disinkronkan ke \`packages/shared-contracts/\`.
2. Gunakan endpoint REST API yang sama (\`docs/API_SPEC.md\`) dengan versioning \`/api/v1/...\`.
3. Validasi akses RBAC selalu dijalankan di server — validasi UI di Web/Mobile/Desktop hanya untuk kenyamanan pengguna.
4. Uji kontrak integrasi sebelum melakukan rilis bersamaan ke Web, Play Store/App Store, atau installer Desktop.
`,
      }
    );
  }

  return files;
}
