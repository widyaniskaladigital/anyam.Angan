import type {
  CicdOption,
  DatabaseEngine,
  DbmlSchema,
  FolderPattern,
  FrontendFramework,
  GeneratedFile,
  GitFlowOption,
  PlatformFocus,
  PlatformScopeConfig,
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
  recommendedPatterns: FolderPattern[];
  patternTip: string;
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

export interface BlueprintTraceCheck {
  id: string;
  stage: "bpmn" | "dbml" | "mock" | "ui" | "platform";
  status: "ok" | "warn";
  title: string;
  detail: string;
}

export interface BlueprintTraceReport {
  totalChecks: number;
  passedChecks: number;
  warnChecks: number;
  checks: BlueprintTraceCheck[];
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
      recommendedPatterns: ["feature-based", "clean-architecture", "atomic"],
      patternTip: "Feature-Based atau Clean Architecture memisahkan fitur UI dari API Express.",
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
      recommendedPatterns: ["clean-architecture", "feature-based"],
      patternTip: "Pisahkan Server Components/Route Handlers di src/app/ dari domain/services.",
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
      recommendedPatterns: ["feature-based", "layered-mvc"],
      patternTip: "Gunakan composables & server/api Nitro per modul domain.",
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
      recommendedPatterns: ["feature-based", "clean-architecture"],
      patternTip: "Colocate +page.server.ts dan komponen fitur di src/lib/features/.",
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
      recommendedPatterns: ["atomic", "feature-based"],
      patternTip: "Atomic Design sangat pas untuk menyusun island & layout Astro yang reusable.",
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
      recommendedPatterns: ["feature-based", "clean-architecture"],
      patternTip: "Expo Router + folder features/ menjaga navigasi layar dan hook API tetap rapi.",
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
      recommendedPatterns: ["clean-architecture", "feature-based"],
      patternTip: "Flutter paling kuat dengan Clean Architecture (data / domain / presentation) + Riverpod.",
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
      recommendedPatterns: ["clean-architecture", "ddd"],
      patternTip: "Pisahkan domain/repository di commonMain dan UI spesifik di androidMain/iosMain.",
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
      recommendedPatterns: ["feature-based", "atomic"],
      patternTip: "Gunakan adapter platform tipis agar plugin kamera/storage tetap terisolasi.",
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
      recommendedPatterns: ["clean-architecture", "ddd"],
      patternTip: "Pisahkan command Rust (src-tauri/src/commands) dari state & adapter frontend.",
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
      recommendedPatterns: ["feature-based", "layered-mvc"],
      patternTip: "Pisahkan tegas main process, preload bridge, dan renderer tanpa nodeIntegration.",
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
      recommendedPatterns: ["clean-architecture", "feature-based"],
      patternTip: "Tambahkan layer desktop_shell/ (tray, shortcuts, window state) di atas fitur inti.",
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
      recommendedPatterns: ["ddd", "clean-architecture"],
      patternTip: "Gunakan MVVM / Clean Architecture memisahkan Views, ViewModels, dan Infrastructure.",
      buildOutputs: "MSIX / Self-contained executable",
    },
  ],
};

export const SCOPED_TESTING_OPTIONS: ScopedTestingOption[] = [
  {
    id: "unit",
    label: "Unit Test",
    description: "Validasi logika domain, kalkulasi, & parser",
    scope: ["shared"],
  },
  {
    id: "integration",
    label: "Integration / API Contract Test",
    description: "Uji kontrak REST/Auth & respons error",
    scope: ["shared"],
  },
  {
    id: "db-migration",
    label: "Migrasi & Rollback DB Test",
    description: "Pastikan skema up/down idempoten & aman",
    scope: ["shared"],
  },
  {
    id: "load",
    label: "Load / Stress Test (k6)",
    description: "Uji throughput & latensi endpoint utama",
    scope: ["web"],
  },
  {
    id: "e2e",
    label: "E2E Browser (Playwright)",
    description: "Uji alur bisnis hulu-hilir di browser",
    scope: ["web"],
  },
  {
    id: "mobile-widget",
    label: "Widget / Screen E2E Test",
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
    label: "IPC Security & Installer Smoke Test",
    description: "Uji bridge OS, izin sandbox & paket installer",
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
    label: "Validasi Input Ketat (Zod / Schema)",
    description: "Whitelist payload & cegah mass assignment",
    scope: ["shared"],
  },
  {
    id: "owasp",
    label: "Checklist Audit OWASP",
    description: "Hardening Top 10 sesuai standar platform",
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
    scope: ["web"],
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

/**
 * Returns testing options customized with tech-specific labels for a given platform & stack.
 */
export function getTestingOptionsForPlatform(
  platform: PlatformTarget,
  stackId: string
): ScopedTestingOption[] {
  const base = SCOPED_TESTING_OPTIONS.filter(
    (o) => o.scope.includes(platform) || (platform === "web" && o.scope.includes("shared")) || (platform !== "web" && (o.id === "unit" || o.id === "integration"))
  );
  return base.map((opt) => {
    if (platform === "mobile" && opt.id === "mobile-widget") {
      if (stackId === "flutter") {
        return { ...opt, label: "Widget & Golden Test (flutter_test)", description: "Uji tampilan widget, gesture & screenshot Android/iOS" };
      }
      if (stackId === "react-native-expo") {
        return { ...opt, label: "RN Testing Library + Maestro/Detox", description: "Uji navigasi layar sentuh & interaksi Hermes" };
      }
      if (stackId === "kotlin-multiplatform") {
        return { ...opt, label: "Compose UI Test & CommonTest", description: "Uji UI Jetpack/Compose & shared Kotlin logic" };
      }
      return { ...opt, label: "Capacitor WebView & Plugin Test", description: "Uji alur web di container Android/iOS" };
    }
    if (platform === "mobile" && opt.id === "unit") {
      if (stackId === "flutter") return { ...opt, label: "Dart Unit Test (flutter test)" };
      if (stackId === "kotlin-multiplatform") return { ...opt, label: "Kotlin Test (commonTest)" };
      return { ...opt, label: "Unit Test (Jest / Vitest)" };
    }
    if (platform === "desktop" && opt.id === "desktop-ipc") {
      if (stackId === "tauri") {
        return { ...opt, label: "Rust Command & Capability Test", description: "Uji invoke allowlist, CSP & paket MSI/DMG/AppImage" };
      }
      if (stackId === "electron") {
        return { ...opt, label: "Electron Preload IPC & Playwright", description: "Uji contextIsolation, preload bridge & installer" };
      }
      if (stackId === "dotnet-maui") {
        return { ...opt, label: "xUnit ViewModel & MSIX Smoke Test", description: "Uji logika C# & integrasi hardware Windows" };
      }
      return { ...opt, label: "Flutter Desktop Window & Smoke Test", description: "Uji shortcut, tray & installer lintas OS" };
    }
    if (platform === "desktop" && opt.id === "unit") {
      if (stackId === "tauri") return { ...opt, label: "Cargo Unit Test (Rust) + Vitest" };
      if (stackId === "dotnet-maui") return { ...opt, label: "xUnit / NUnit (.NET 9)" };
      if (stackId === "flutter-desktop") return { ...opt, label: "Dart Unit Test (flutter test)" };
      return { ...opt, label: "Unit Test (Vitest / Node)" };
    }
    if (platform === "web" && opt.id === "unit") {
      return { ...opt, label: "Unit Test (Vitest / Node Test)" };
    }
    return opt;
  });
}

/**
 * Returns security options customized with tech-specific labels for a given platform & stack.
 */
export function getSecurityOptionsForPlatform(
  platform: PlatformTarget,
  stackId: string
): ScopedSecurityOption[] {
  const base = SCOPED_SECURITY_OPTIONS.filter(
    (o) =>
      o.scope.includes(platform) ||
      (platform === "web" && o.scope.includes("shared")) ||
      (platform !== "web" && ["jwt", "rbac", "validation", "owasp", "env-vault"].includes(o.id))
  );
  return base.map((opt) => {
    if (platform === "mobile" && opt.id === "secure-storage") {
      if (stackId === "flutter") {
        return { ...opt, label: "flutter_secure_storage (Keychain/Keystore)" };
      }
      if (stackId === "react-native-expo") {
        return { ...opt, label: "expo-secure-store (Keychain/Keystore)" };
      }
      if (stackId === "kotlin-multiplatform") {
        return { ...opt, label: "EncryptedSharedPrefs / iOS Keychain" };
      }
    }
    if (platform === "mobile" && opt.id === "owasp") {
      return { ...opt, label: "OWASP MASVS (Mobile Hardening)", description: "Standar keamanan aplikasi Android & iOS" };
    }
    if (platform === "desktop" && opt.id === "ipc-sandbox") {
      if (stackId === "tauri") {
        return { ...opt, label: "Tauri 2 Capabilities & ACL Allowlist", description: "Izin granular per window, command Rust & filesystem" };
      }
      if (stackId === "electron") {
        return { ...opt, label: "ContextIsolation + Sandbox + Preload ACL", description: "Matikan nodeIntegration & batasi channel IPC" };
      }
      if (stackId === "dotnet-maui") {
        return { ...opt, label: "AppContainer & Least-Privilege Policy", description: "Batasi izin filesystem & eksekusi proses lokal" };
      }
    }
    if (platform === "web" && opt.id === "owasp") {
      return { ...opt, label: "OWASP Top 10 (Web & API)", description: "Guard SQLi, XSS, SSRF, Broken Auth & IDOR" };
    }
    return opt;
  });
}

/**
 * Generates an authentic preview folder tree reflecting the selected platform, tech stack, and pattern.
 */
export function buildFolderPreviewTree(
  platform: PlatformTarget,
  stackId: string,
  pattern: FolderPattern,
  sampleEntity = "orders"
): string[] {
  const ent = sampleEntity || "orders";
  const Cap = ent.charAt(0).toUpperCase() + ent.slice(1);

  if (platform === "mobile") {
    if (stackId === "flutter") {
      if (pattern === "clean-architecture") {
        return [
          `apps/mobile/lib/core/{api_client,secure_storage}.dart`,
          `apps/mobile/lib/features/${ent}/domain/entities/${ent}.dart`,
          `apps/mobile/lib/features/${ent}/domain/usecases/get_${ent}.dart`,
          `apps/mobile/lib/features/${ent}/data/repositories/${ent}_repo_impl.dart`,
          `apps/mobile/lib/features/${ent}/presentation/screens/${ent}_screen.dart`,
          `apps/mobile/test/features/${ent}/${ent}_widget_test.dart`,
        ];
      }
      return [
        `apps/mobile/lib/core/config.dart`,
        `apps/mobile/lib/modules/${ent}/${ent}_model.dart`,
        `apps/mobile/lib/modules/${ent}/${ent}_provider.dart`,
        `apps/mobile/lib/modules/${ent}/${ent}_page.dart`,
        `apps/mobile/test/${ent}_test.dart`,
      ];
    }
    if (stackId === "kotlin-multiplatform") {
      return [
        `apps/mobile/composeApp/src/commonMain/kotlin/domain/${Cap}.kt`,
        `apps/mobile/composeApp/src/commonMain/kotlin/data/${Cap}Repository.kt`,
        `apps/mobile/composeApp/src/commonMain/kotlin/ui/${Cap}Screen.kt`,
        `apps/mobile/composeApp/src/androidMain/kotlin/Platform.android.kt`,
        `apps/mobile/composeApp/src/iosMain/kotlin/Platform.ios.kt`,
      ];
    }
    if (stackId === "capacitor-pwa") {
      return [
        `capacitor.config.ts`,
        `src/mobile/plugins/{biometric,camera,storage}.ts`,
        `src/features/${ent}/${Cap}MobileView.tsx`,
        `android/app/src/main/java/...`,
        `ios/App/App/...`,
      ];
    }
    // react-native-expo
    if (pattern === "clean-architecture") {
      return [
        `apps/mobile/src/app/(tabs)/${ent}.tsx`,
        `apps/mobile/src/domain/entities/${ent}.ts`,
        `apps/mobile/src/application/usecases/fetch${Cap}.ts`,
        `apps/mobile/src/infrastructure/storage/secureStore.ts`,
        `apps/mobile/src/__tests__/${ent}.test.tsx`,
      ];
    }
    return [
      `apps/mobile/src/app/(tabs)/${ent}.tsx`,
      `apps/mobile/src/features/${ent}/components/${Cap}Card.tsx`,
      `apps/mobile/src/features/${ent}/hooks/use${Cap}.ts`,
      `apps/mobile/src/lib/apiClient.ts`,
      `apps/mobile/src/features/${ent}/${ent}.test.tsx`,
    ];
  }

  if (platform === "desktop") {
    if (stackId === "tauri") {
      return [
        `apps/desktop/src-tauri/tauri.conf.json`,
        `apps/desktop/src-tauri/capabilities/default.json`,
        `apps/desktop/src-tauri/src/commands/${ent}_cmd.rs`,
        `apps/desktop/src-tauri/src/state/app_state.rs`,
        `apps/desktop/src-tauri/src/db/local_store.rs`,
        `apps/desktop/src/features/${ent}/${Cap}DesktopView.tsx`,
      ];
    }
    if (stackId === "electron") {
      return [
        `apps/desktop/electron/main.ts`,
        `apps/desktop/electron/preload.ts`,
        `apps/desktop/electron/ipc/${ent}.handler.ts`,
        `apps/desktop/electron/security/permissions.ts`,
        `apps/desktop/src/renderer/${ent}/${Cap}Page.tsx`,
      ];
    }
    if (stackId === "dotnet-maui") {
      return [
        `apps/desktop/DesktopApp.csproj`,
        `apps/desktop/Domain/Entities/${Cap}.cs`,
        `apps/desktop/Application/Services/${Cap}Service.cs`,
        `apps/desktop/ViewModels/${Cap}ViewModel.cs`,
        `apps/desktop/Views/${Cap}Page.xaml`,
      ];
    }
    return [
      `apps/desktop/lib/desktop/{window,tray,shortcuts}.dart`,
      `apps/desktop/lib/features/${ent}/${ent}_screen.dart`,
      `apps/desktop/lib/core/local_db.dart`,
      `apps/desktop/test/${ent}_desktop_test.dart`,
    ];
  }

  // Web platform trees
  if (stackId === "nextjs-fullstack") {
    if (pattern === "clean-architecture") {
      return [
        `src/app/(dashboard)/${ent}/page.tsx`,
        `src/app/api/${ent}/route.ts`,
        `src/domain/entities/${ent}.ts`,
        `src/application/usecases/list${Cap}.ts`,
        `src/infrastructure/db/${ent}.repo.ts`,
      ];
    }
    return [
      `src/app/(dashboard)/${ent}/page.tsx`,
      `src/app/api/${ent}/route.ts`,
      `src/features/${ent}/${Cap}Table.tsx`,
      `src/features/${ent}/${ent}.schema.ts`,
      `src/features/${ent}/${ent}.actions.ts`,
    ];
  }
  if (stackId === "sveltekit") {
    return [
      `src/routes/${ent}/+page.svelte`,
      `src/routes/${ent}/+page.server.ts`,
      `src/lib/features/${ent}/${ent}.service.ts`,
      `src/lib/components/${Cap}Card.svelte`,
    ];
  }
  if (stackId === "vue-nuxt") {
    return [
      `pages/${ent}/index.vue`,
      `server/api/${ent}/index.get.ts`,
      `composables/use${Cap}.ts`,
      `components/${ent}/${Cap}Table.vue`,
    ];
  }
  if (stackId === "astro-island") {
    return [
      `src/pages/${ent}.astro`,
      `src/components/atoms/Button.astro`,
      `src/components/organisms/${Cap}Island.tsx`,
      `src/pages/api/${ent}.ts`,
    ];
  }
  // react-express default
  if (pattern === "clean-architecture") {
    return [
      `src/domain/entities/${ent}.ts`,
      `src/application/usecases/get${Cap}List.ts`,
      `src/infrastructure/repositories/${ent}.repo.ts`,
      `src/backend/routes/${ent}.routes.ts`,
      `src/pages/${Cap}Page.tsx`,
    ];
  }
  if (pattern === "ddd") {
    return [
      `src/bounded-contexts/${ent}/domain/${ent}.aggregate.ts`,
      `src/bounded-contexts/${ent}/application/${ent}.service.ts`,
      `src/bounded-contexts/${ent}/infrastructure/${ent}.repo.ts`,
      `src/bounded-contexts/${ent}/presentation/${Cap}Page.tsx`,
    ];
  }
  if (pattern === "atomic") {
    return [
      `src/components/atoms/Button.tsx`,
      `src/components/molecules/SearchBar.tsx`,
      `src/components/organisms/${Cap}Section.tsx`,
      `src/pages/${Cap}Page.tsx`,
    ];
  }
  if (pattern === "layered-mvc") {
    return [
      `src/models/${ent}.model.ts`,
      `src/controllers/${ent}.controller.ts`,
      `src/routes/${ent}.routes.ts`,
      `src/views/${Cap}View.tsx`,
    ];
  }
  return [
    `src/features/${ent}/${ent}.types.ts`,
    `src/features/${ent}/${ent}.service.ts`,
    `src/features/${ent}/${Cap}Page.tsx`,
    `src/backend/routes/${ent}.routes.ts`,
  ];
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
  const webDefault = styleCfg?.frontendFramework
    ? mapFrontendFrameworkToWebStack(styleCfg.frontendFramework)
    : "react-express";
  const mobileDefault =
    cfg.platform === "mobile-flutter" ? "flutter" : "react-native-expo";
  const desktopDefault = "tauri";

  const wCand = cfg.platformConfigs?.web?.stack || cfg.platformStacks?.web;
  const mCand = cfg.platformConfigs?.mobile?.stack || cfg.platformStacks?.mobile;
  const dCand = cfg.platformConfigs?.desktop?.stack || cfg.platformStacks?.desktop;

  return {
    web: PLATFORM_TECH_OPTIONS.web.some((o) => o.id === wCand) ? wCand! : webDefault,
    mobile: PLATFORM_TECH_OPTIONS.mobile.some((o) => o.id === mCand) ? mCand! : mobileDefault,
    desktop: PLATFORM_TECH_OPTIONS.desktop.some((o) => o.id === dCand) ? dCand! : desktopDefault,
  };
}

export function getDefaultPlatformTesting(
  platform: PlatformTarget,
  _stackId: string,
  dbEngine: DatabaseEngine = "sql"
): TestingOption[] {
  if (platform === "mobile") {
    return ["unit", "integration", "mobile-widget", "offline-sync"];
  }
  if (platform === "desktop") {
    return ["unit", "integration", "desktop-ipc", "offline-sync"];
  }
  const webTests: TestingOption[] = ["unit", "integration", "e2e", "load"];
  if (dbEngine === "sql") webTests.push("db-migration");
  return webTests;
}

export function getDefaultPlatformSecurity(
  platform: PlatformTarget
): SecurityOption[] {
  if (platform === "mobile") {
    return ["jwt", "rbac", "validation", "owasp", "env-vault", "secure-storage", "cert-pinning", "local-encryption"];
  }
  if (platform === "desktop") {
    return ["jwt", "rbac", "validation", "owasp", "env-vault", "ipc-sandbox", "code-signing", "local-encryption"];
  }
  return ["jwt", "rbac", "validation", "owasp", "env-vault", "rate-limit", "cors", "csp-csrf"];
}

export function getDefaultPlatformCoverage(platform: PlatformTarget): number {
  if (platform === "desktop") return 85;
  if (platform === "mobile") return 85;
  return 80;
}

export function getDefaultPlatformSkills(
  platform: PlatformTarget,
  stackId: string
): string[] {
  const core = [
    "clean-code-standards",
    "security-owasp-appsec",
    "auth-rbac-governance",
    "database-migration-dba",
    "feature-prd-spec",
    "code-review-guardian",
    "ai-agent-handoff",
  ];
  if (platform === "web") {
    return [
      ...core,
      "system-architecture",
      "api-contract-openapi",
      "ui-design-system",
      "testing-qa-automation",
      "observability-incident",
      "web-perf-vitals",
      ...(stackId === "nextjs-fullstack" ? ["nextjs-rsc-boundaries"] : []),
    ];
  }
  if (platform === "mobile") {
    return [
      ...core,
      "performance-offline-sync",
      "mobile-masvs-hardening",
      "mobile-store-release",
      "mobile-ux-touch",
      ...(stackId === "flutter" ? ["flutter-riverpod-arch"] : stackId === "react-native-expo" ? ["expo-native-bridge"] : []),
    ];
  }
  // desktop
  return [
    ...core,
    "performance-offline-sync",
    "desktop-ipc-hardening",
    "desktop-packaging-signing",
    "desktop-os-integration",
    ...(stackId === "tauri" ? ["tauri-rust-capabilities"] : []),
  ];
}

export function resolvePlatformScopeConfig(
  cfg: ProjectConfig,
  platform: PlatformTarget,
  styleCfg?: UiStyleConfig,
  dbEngine: DatabaseEngine = "sql"
): PlatformScopeConfig {
  const stacks = resolvePlatformStacks(cfg, styleCfg);
  const stack = stacks[platform];
  const existing = cfg.platformConfigs?.[platform];

  if (existing) {
    return {
      stack: PLATFORM_TECH_OPTIONS[platform].some((o) => o.id === existing.stack)
        ? existing.stack
        : stack,
      folderPattern: existing.folderPattern,
      testing: Array.isArray(existing.testing) ? existing.testing : getDefaultPlatformTesting(platform, stack, dbEngine),
      coverageTarget: typeof existing.coverageTarget === "number" ? existing.coverageTarget : getDefaultPlatformCoverage(platform),
      security: Array.isArray(existing.security) ? existing.security : getDefaultPlatformSecurity(platform),
      aiSkills: Array.isArray(existing.aiSkills) ? existing.aiSkills : getDefaultPlatformSkills(platform, stack),
    };
  }

  // Fallback for legacy projects without platformConfigs: derive realistic scoped defaults
  const stackMeta = getTechOption(platform, stack);
  const allowedTesting = new Set(getTestingOptionsForPlatform(platform, stack).map((o) => o.id));
  const allowedSecurity = new Set(getSecurityOptionsForPlatform(platform, stack).map((o) => o.id));
  const inheritedTesting = cfg.testing.filter((id) => allowedTesting.has(id));
  const inheritedSecurity = cfg.security.filter((id) => allowedSecurity.has(id));

  return {
    stack,
    folderPattern:
      cfg.platformTargets && cfg.platformTargets.length === 1
        ? cfg.folderPattern
        : stackMeta.defaultPattern,
    testing:
      inheritedTesting.length > 0
        ? inheritedTesting
        : getDefaultPlatformTesting(platform, stack, dbEngine),
    coverageTarget:
      typeof cfg.coverageTarget === "number"
        ? cfg.coverageTarget
        : getDefaultPlatformCoverage(platform),
    security:
      inheritedSecurity.length > 0
        ? inheritedSecurity
        : getDefaultPlatformSecurity(platform),
    aiSkills: Array.isArray(cfg.aiSkills)
      ? cfg.aiSkills
      : getDefaultPlatformSkills(platform, stack),
  };
}

/**
 * Updates one platform's independent scope config and keeps top-level legacy mirrors synced.
 */
export function updatePlatformScopeConfig(
  cfg: ProjectConfig,
  platform: PlatformTarget,
  patch: Partial<PlatformScopeConfig>,
  styleCfg?: UiStyleConfig,
  dbEngine: DatabaseEngine = "sql"
): ProjectConfig {
  const targets = resolvePlatformTargets(cfg);
  const nextConfigs: Partial<Record<PlatformTarget, PlatformScopeConfig>> = {};
  for (const t of targets) {
    const current = resolvePlatformScopeConfig(cfg, t, styleCfg, dbEngine);
    nextConfigs[t] = t === platform ? { ...current, ...patch } : current;
  }

  const nextStacks: Partial<Record<PlatformTarget, string>> = {};
  const mergedTesting = new Set<TestingOption>();
  const mergedSecurity = new Set<SecurityOption>();
  const mergedSkills = new Set<string>();
  let totalCoverage = 0;

  for (const t of targets) {
    const sc = nextConfigs[t]!;
    nextStacks[t] = sc.stack;
    sc.testing.forEach((x) => mergedTesting.add(x));
    sc.security.forEach((x) => mergedSecurity.add(x));
    sc.aiSkills.forEach((x) => mergedSkills.add(x));
    totalCoverage += sc.coverageTarget;
  }

  const fullStacks: Record<PlatformTarget, string> = {
    web: nextStacks.web || resolvePlatformStacks(cfg, styleCfg).web,
    mobile: nextStacks.mobile || resolvePlatformStacks(cfg, styleCfg).mobile,
    desktop: nextStacks.desktop || resolvePlatformStacks(cfg, styleCfg).desktop,
  };

  return {
    ...cfg,
    platform: deriveLegacyPlatformFocus(targets, fullStacks),
    platformTargets: targets,
    platformStacks: nextStacks,
    platformConfigs: nextConfigs,
    folderPattern: nextConfigs[targets[0]]?.folderPattern || cfg.folderPattern,
    testing: Array.from(mergedTesting),
    security: Array.from(mergedSecurity),
    coverageTarget: Math.round(totalCoverage / Math.max(1, targets.length)),
    aiSkills: Array.from(mergedSkills),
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

  let recommendedPatterns: FolderPattern[] = ["feature-based", "clean-architecture"];
  let patternReason =
    "Struktur modular menjaga batas fitur tetap rapi dan mudah dikembangkan tim.";
  if (multi) {
    recommendedPatterns = ["ddd", "clean-architecture"];
    patternReason =
      "Multi-platform aktif: gunakan kontrak domain bersama di packages/shared-contracts dan isolasi folder per platform.";
  } else if (hasMobile && activeStacks.mobile === "flutter") {
    recommendedPatterns = ["clean-architecture", "feature-based"];
    patternReason =
      "Flutter sangat rapi memakai Clean Architecture (domain/data/presentation).";
  } else if (hasDesktop && activeStacks.desktop === "tauri") {
    recommendedPatterns = ["clean-architecture", "feature-based"];
    patternReason =
      "Pisahkan command native Rust (src-tauri) dari UI melalui layer adapter yang jelas.";
  } else if (hasWeb) {
    recommendedPatterns = ["feature-based", "clean-architecture"];
    patternReason =
      "Feature-Based mempercepat iterasi modul Web sambil tetap siap diekspansi.";
  }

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

  const nextConfigs: Partial<Record<PlatformTarget, PlatformScopeConfig>> = {};
  const nextStacks: Partial<Record<PlatformTarget, string>> = {};
  const mergedTesting = new Set<TestingOption>();
  const mergedSecurity = new Set<SecurityOption>();
  const mergedSkills = new Set<string>();

  for (const t of targets) {
    const stackId = rec.recommendedStacks[t];
    const meta = getTechOption(t, stackId);
    const testing = getDefaultPlatformTesting(t, stackId, dbEngine);
    const security = getDefaultPlatformSecurity(t);
    const aiSkills = getDefaultPlatformSkills(t, stackId);
    nextStacks[t] = stackId;
    nextConfigs[t] = {
      stack: stackId,
      folderPattern: meta.defaultPattern,
      testing,
      coverageTarget: getDefaultPlatformCoverage(t),
      security,
      aiSkills,
    };
    testing.forEach((x) => mergedTesting.add(x));
    security.forEach((x) => mergedSecurity.add(x));
    aiSkills.forEach((x) => mergedSkills.add(x));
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
    platformConfigs: nextConfigs,
    folderPattern: rec.recommendedPatterns[0],
    testing: Array.from(mergedTesting),
    coverageTarget: rec.recommendedCoverage,
    security: Array.from(mergedSecurity),
    aiSkills: Array.from(mergedSkills),
    cicd: rec.recommendedCicd,
    gitFlow: rec.recommendedGitFlow,
  };

  return {
    config: nextConfig,
    nextFrontendFramework: targets.includes("web") ? webMeta.linkedFrontendFramework : undefined,
  };
}

/**
 * Real deterministic traceability audit across BPMN -> DBML -> Mock Data -> UI -> Platform Scopes.
 */
export function computeBlueprintTraceability(
  project: StudioProject,
  schema: DbmlSchema
): BlueprintTraceReport {
  const checks: BlueprintTraceCheck[] = [];
  const tableSet = new Set(schema.tables.map((t) => t.name));

  // 1. BPMN -> DBML target table check
  const diagrams = project.bpmnDiagrams && project.bpmnDiagrams.length > 0
    ? project.bpmnDiagrams
    : [{ id: "main", name: "Alur Utama", diagram: project.bpmn }];
  const missingBpmnTables = new Set<string>();
  let dbActionCount = 0;
  for (const d of diagrams) {
    for (const n of d.diagram.nodes) {
      if (n.targetTable) {
        dbActionCount++;
        if (!tableSet.has(n.targetTable)) missingBpmnTables.add(n.targetTable);
      }
    }
  }
  checks.push({
    id: "bpmn-dbml",
    stage: "bpmn",
    status: missingBpmnTables.size === 0 ? "ok" : "warn",
    title: "Keterhubungan BPMN → DBML",
    detail:
      missingBpmnTables.size === 0
        ? `${diagrams.length} diagram (${dbActionCount} aksi DB) terhubung valid ke tabel DBML.`
        : `Tabel di BPMN belum ada di DBML: ${Array.from(missingBpmnTables).slice(0, 4).join(", ")}.`,
  });

  // 2. DBML schema integrity
  const orphanTables = schema.tables.filter(
    (t) => !schema.refs.some((r) => r.fromTable === t.name || r.toTable === t.name)
  );
  checks.push({
    id: "dbml-relations",
    stage: "dbml",
    status: schema.errors.length === 0 && schema.tables.length > 0 ? "ok" : "warn",
    title: "Validitas Skema & Relasi Database",
    detail:
      schema.errors.length === 0
        ? `${schema.tables.length} tabel, ${schema.refs.length} relasi (${orphanTables.length} tabel referensi mandiri).`
        : `${schema.errors.length} error sintaks DBML perlu diperbaiki.`,
  });

  // 3. Mock Data coverage
  const emptyTables = schema.tables
    .map((t) => t.name)
    .filter((name) => (project.mockData[name]?.length || 0) === 0);
  checks.push({
    id: "mock-coverage",
    stage: "mock",
    status: emptyTables.length === 0 ? "ok" : "warn",
    title: "Cakupan Data Uji (Mock Data)",
    detail:
      emptyTables.length === 0
        ? `Seluruh ${schema.tables.length} tabel memiliki baris data uji realistis.`
        : `${emptyTables.length} tabel belum berisi data: ${emptyTables.slice(0, 4).join(", ")}.`,
  });

  // 4. UI Page table bindings
  const missingUiBindings = new Set<string>();
  for (const p of project.uiPages) {
    for (const c of p.components) {
      if (c.tableBinding && !tableSet.has(c.tableBinding)) {
        missingUiBindings.add(c.tableBinding);
      }
    }
  }
  checks.push({
    id: "ui-bindings",
    stage: "ui",
    status: missingUiBindings.size === 0 ? "ok" : "warn",
    title: "Binding Data Visual App → DBML",
    detail:
      missingUiBindings.size === 0
        ? `${project.uiPages.length} route UI & ${(project.uiComponents || []).length} komponen reusable terhubung rapi.`
        : `Binding tabel tidak ditemukan: ${Array.from(missingUiBindings).slice(0, 4).join(", ")}.`,
  });

  // 5. Per-platform scope completeness
  const targets = resolvePlatformTargets(project.projectConfig);
  for (const t of targets) {
    const sc = resolvePlatformScopeConfig(
      project.projectConfig,
      t,
      project.uiStyleConfig,
      project.dbEngine || "sql"
    );
    const meta = getTechOption(t, sc.stack);
    const ok = sc.testing.length >= 2 && sc.security.length >= 3 && sc.aiSkills.length >= 1;
    checks.push({
      id: `platform-${t}`,
      stage: "platform",
      status: ok ? "ok" : "warn",
      title: `Scope ${t.toUpperCase()} (${meta.shortLabel})`,
      detail: ok
        ? `Folder ${sc.folderPattern} · ${sc.testing.length} tes (${sc.coverageTarget}%) · ${sc.security.length} kontrol aman · ${sc.aiSkills.length} skill AI.`
        : `Lengkapi minimal 2 lapis tes, 3 kontrol keamanan, dan 1 skill AI untuk ${t.toUpperCase()}.`,
    });
  }

  const passedChecks = checks.filter((c) => c.status === "ok").length;
  return {
    totalChecks: checks.length,
    passedChecks,
    warnChecks: checks.length - passedChecks,
    checks,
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
 * driven by EACH platform's independent PlatformScopeConfig.
 */
export function generatePlatformScaffoldFiles(
  project: StudioProject,
  schema: DbmlSchema
): GeneratedFile[] {
  const files: GeneratedFile[] = [];
  const cfg = project.projectConfig;
  const dbEngine = project.dbEngine || "sql";
  const targets = resolvePlatformTargets(cfg);
  const slug = slugify(project.name);
  const pkgId = `id.rangka.${slug.replace(/-/g, "")}`;
  const entities = schema.tables.slice(0, 12);
  const sampleEntity = schema.tables[0]?.name || "orders";

  if (targets.includes("web")) {
    const sc = resolvePlatformScopeConfig(cfg, "web", project.uiStyleConfig, dbEngine);
    const webMeta = getTechOption("web", sc.stack);
    const tree = buildFolderPreviewTree("web", sc.stack, sc.folderPattern, sampleEntity);
    files.push({
      path: "docs/platforms/WEB_ARCHITECTURE.md",
      language: "md",
      content: `# Arsitektur Platform Web — ${project.name}

- **Teknologi Base**: ${webMeta.label} (${webMeta.language})
- **Runtime**: ${webMeta.runtime}
- **Pola Folder (Scope Web)**: \`${sc.folderPattern}\`
- **Testing & Coverage Gate**: ${sc.testing.join(", ") || "standar"} (target **${sc.coverageTarget}%**)
- **Kontrol Keamanan**: ${sc.security.join(", ") || "standar minimum"}
- **Skill AI Terpasang**: ${sc.aiSkills.length} skill
- **Target Build**: \`${webMeta.buildOutputs}\`

## Struktur Folder Scope Web
\`\`\`text
${tree.join("\n")}
\`\`\`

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
    const sc = resolvePlatformScopeConfig(cfg, "mobile", project.uiStyleConfig, dbEngine);
    const mMeta = getTechOption("mobile", sc.stack);
    const tree = buildFolderPreviewTree("mobile", sc.stack, sc.folderPattern, sampleEntity);
    files.push({
      path: "docs/platforms/MOBILE_ARCHITECTURE.md",
      language: "md",
      content: `# Arsitektur Platform Mobile — ${project.name}

- **Teknologi Base**: ${mMeta.label} (${mMeta.language})
- **Runtime**: ${mMeta.runtime}
- **Pola Folder (Scope Mobile)**: \`${sc.folderPattern}\`
- **Testing & Coverage Gate**: ${sc.testing.join(", ") || "standar"} (target **${sc.coverageTarget}%**)
- **Kontrol Keamanan**: ${sc.security.join(", ") || "standar minimum"}
- **Skill AI Terpasang**: ${sc.aiSkills.length} skill
- **Target Rilis**: \`${mMeta.buildOutputs}\`

## Struktur Folder Scope Mobile
\`\`\`text
${tree.join("\n")}
\`\`\`

## Keunggulan Utama
${mMeta.strengths.map((s) => `- ${s}`).join("\n")}

## Standar Produksi Mobile
- Simpan Access/Refresh Token di Keychain (iOS) / Keystore (Android).
- Aktifkan TLS Certificate Pinning untuk API produksi.
- Gunakan strategi offline-first (queue mutasi lokal + rekonsiliasi timestamp) untuk koneksi lapangan.
- Pastikan target sentuh minimal 44×44 pt dan uji pada ukuran layar kecil (390px) serta tablet.
`,
    });

    if (sc.stack === "flutter") {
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
// Pattern aktif: ${sc.folderPattern} · Coverage target: ${sc.coverageTarget}%
class ApiClient {
  static const String defaultBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://api.example.com',
  );
}
`,
        }
      );
    } else if (sc.stack === "react-native-expo") {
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
          Client Mobile React Native / Expo · Pattern: ${sc.folderPattern} · Entitas: ${schema.tables.length}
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
    } else if (sc.stack === "kotlin-multiplatform") {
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
    const sc = resolvePlatformScopeConfig(cfg, "desktop", project.uiStyleConfig, dbEngine);
    const dMeta = getTechOption("desktop", sc.stack);
    const tree = buildFolderPreviewTree("desktop", sc.stack, sc.folderPattern, sampleEntity);
    files.push({
      path: "docs/platforms/DESKTOP_ARCHITECTURE.md",
      language: "md",
      content: `# Arsitektur Platform Desktop — ${project.name}

- **Teknologi Base**: ${dMeta.label} (${dMeta.language})
- **Runtime**: ${dMeta.runtime}
- **Pola Folder (Scope Desktop)**: \`${sc.folderPattern}\`
- **Testing & Coverage Gate**: ${sc.testing.join(", ") || "standar"} (target **${sc.coverageTarget}%**)
- **Kontrol Keamanan**: ${sc.security.join(", ") || "standar minimum"}
- **Skill AI Terpasang**: ${sc.aiSkills.length} skill
- **Target Installer**: \`${dMeta.buildOutputs}\`

## Struktur Folder Scope Desktop
\`\`\`text
${tree.join("\n")}
\`\`\`

## Keunggulan Utama
${dMeta.strengths.map((s) => `- ${s}`).join("\n")}

## Standar Keamanan & Rilis Desktop
- Aktifkan isolasi konteks/sandbox dan batasi IPC hanya ke perintah yang masuk allowlist.
- Tandatangani seluruh binary installer (Authenticode / Apple Notarization) sebelum distribusi.
- Gunakan auto-update terverifikasi kriptografi dan enkripsi database cache lokal.
`,
    });

    if (sc.stack === "tauri") {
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
    } else if (sc.stack === "electron") {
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
    } else if (sc.stack === "flutter-desktop") {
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

| Platform | Teknologi Base | Pola Folder | Coverage | Keamanan | Skill AI |
| --- | --- | --- | --- | --- | --- |
${targets
  .map((t) => {
    const sc = resolvePlatformScopeConfig(cfg, t, project.uiStyleConfig, dbEngine);
    const m = getTechOption(t, sc.stack);
    return `| **${t.toUpperCase()}** | ${m.label} | \`${sc.folderPattern}\` | ${sc.coverageTarget}% | ${sc.security.length} kontrol | ${sc.aiSkills.length} skill |`;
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
