import type {
  DbmlSchema,
  GeneratedFile,
  ProjectConfig,
  StudioProject,
} from "../types/studio";
import { expandBpmnDiagramFlow, exportExpandedFlowMarkdown } from "./bpmnUtils";
import { dbmlToSql } from "./dbmlParser";
import { exportDbObjectsAsNosql, exportDbObjectsAsSql } from "./dbObjects";
import { datasetsToSqlInserts } from "./mockGenerator";
import { nosqlToMongoValidatorJs } from "./nosqlSchema";
import { datasetsToNosqlJs } from "./queryEngine";

export const PLATFORM_LABELS: Record<ProjectConfig["platform"], string> = {
  "web-fullstack": "Web Full-Stack (React + Express/TS)",
  "web-spa": "Web Frontend SPA (React + Vite)",
  "mobile-flutter": "Mobile (Flutter / Dart)",
  "mobile-rn": "Mobile (React Native / Expo)",
  "backend-api": "Backend API Only (Node / Express)",
  monorepo: "Monorepo (Web + Mobile + API)",
};

export const PATTERN_LABELS: Record<ProjectConfig["folderPattern"], string> = {
  "feature-based": "Feature-Based (Screaming Architecture)",
  "clean-architecture": "Clean Architecture (Domain / Usecase / Infra)",
  "layered-mvc": "Layered / MVC Klasik",
  ddd: "Domain-Driven Design (DDD)",
  atomic: "Atomic Design (Fokus Komponen UI)",
};

function toPascalCase(str: string): string {
  return str
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((s) => s[0].toUpperCase() + s.slice(1).toLowerCase())
    .join("");
}

function buildFeaturePaths(
  cfg: ProjectConfig,
  tableNames: string[]
): GeneratedFile[] {
  const files: GeneratedFile[] = [];
  const root =
    cfg.platform === "mobile-flutter"
      ? "lib"
      : cfg.platform === "monorepo"
      ? "apps/api/src"
      : "src";
  const ext = cfg.platform === "mobile-flutter" ? "dart" : "ts";
  const entities = tableNames.length > 0 ? tableNames.slice(0, 6) : ["items"];

  for (const name of entities) {
    const cls = toPascalCase(name);
    if (cfg.folderPattern === "clean-architecture") {
      files.push({
        path: `${root}/domain/entities/${name}.${ext}`,
        language: ext,
        content:
          ext === "dart"
            ? `class ${cls} {\n  final int id;\n  const ${cls}({required this.id});\n}\n`
            : `export interface ${cls}Entity {\n  id: number;\n  createdAt?: string;\n}\n`,
      });
      files.push({
        path: `${root}/application/usecases/get_${name}.${ext}`,
        language: ext,
        content:
          ext === "dart"
            ? `// UseCase untuk membaca daftar ${name}\nclass Get${cls}List {}\n`
            : `import type { ${cls}Entity } from "../../domain/entities/${name}";\n\nexport async function get${cls}List(): Promise<${cls}Entity[]> {\n  return [];\n}\n`,
      });
      files.push({
        path: `${root}/infrastructure/repositories/${name}_repo.${ext}`,
        language: ext,
        content:
          ext === "dart"
            ? `// Implementasi repository untuk ${name}\nclass ${cls}RepositoryImpl {}\n`
            : `// Implementasi akses database berparameter untuk tabel ${name}\nexport const ${name}Repo = {\n  table: "${name}",\n};\n`,
      });
    } else if (cfg.folderPattern === "layered-mvc") {
      files.push({
        path: `${root}/models/${name}.model.${ext}`,
        language: ext,
        content: `// Model entitas untuk tabel ${name}\nexport const ${name}Table = "${name}";\n`,
      });
      files.push({
        path: `${root}/controllers/${name}.controller.${ext}`,
        language: ext,
        content: `// Controller HTTP untuk resource /api/${name}\nexport async function list${cls}() {\n  return { table: "${name}", items: [] };\n}\n`,
      });
      files.push({
        path: `${root}/routes/${name}.routes.${ext}`,
        language: ext,
        content: `// Definisi endpoint CRUD untuk /api/${name}\nexport const ${name}RoutePath = "/api/${name}";\n`,
      });
    } else if (cfg.folderPattern === "ddd") {
      files.push({
        path: `${root}/bounded-contexts/${name}/domain/${name}.aggregate.${ext}`,
        language: ext,
        content: `// Aggregate Root DDD untuk konteks ${name}\nexport class ${cls}Aggregate {\n  constructor(public readonly id: string) {}\n}\n`,
      });
      files.push({
        path: `${root}/bounded-contexts/${name}/application/${name}.service.${ext}`,
        language: ext,
        content: `// Application service orkestrasi use-case ${name}\nexport const ${name}AppService = { context: "${name}" };\n`,
      });
    } else if (cfg.folderPattern === "atomic") {
      files.push({
        path: `${root}/components/organisms/${cls}Section.tsx`,
        language: "tsx",
        content: `// Organism UI terhubung ke entitas ${name}\nexport function ${cls}Section() {\n  return <section>Daftar ${cls}</section>;\n}\n`,
      });
    } else {
      // feature-based default
      files.push({
        path: `${root}/features/${name}/${name}.types.${ext}`,
        language: ext,
        content: `// Kontrak tipe untuk fitur ${name}\nexport interface ${cls}Record {\n  id: number | string;\n}\n`,
      });
      files.push({
        path: `${root}/features/${name}/${name}.service.${ext}`,
        language: ext,
        content: `// Logika bisnis & query data untuk fitur ${name}\nexport async function fetch${cls}() {\n  return [];\n}\n`,
      });
    }
  }

  if (cfg.folderPattern === "atomic") {
    files.unshift(
      {
        path: `${root}/components/atoms/Button.tsx`,
        language: "tsx",
        content: `// Komponen atom dasar Button\nexport function Button({ children }: { children: React.ReactNode }) {\n  return <button>{children}</button>;\n}\n`,
      },
      {
        path: `${root}/components/molecules/SearchBar.tsx`,
        language: "tsx",
        content: `// Komponen molekul pencarian\nexport function SearchBar() {\n  return <input type="search" placeholder="Cari data..." />;\n}\n`,
      }
    );
  }

  if (cfg.platform === "monorepo") {
    files.push(
      {
        path: "apps/web/src/App.tsx",
        language: "tsx",
        content: `// Aplikasi Web Monorepo\nexport default function App() {\n  return <main>Web Client Ready</main>;\n}\n`,
      },
      {
        path: "apps/mobile/App.tsx",
        language: "tsx",
        content: `// Aplikasi Mobile Monorepo\nexport default function MobileApp() {\n  return null;\n}\n`,
      },
      {
        path: "packages/shared-types/index.ts",
        language: "ts",
        content: `// Tipe bersama lintas web, mobile, dan backend\nexport const ENTITIES = ${JSON.stringify(entities)};\n`,
      }
    );
  }

  return files;
}

export function generateProjectScaffold(
  project: StudioProject,
  schema: DbmlSchema
): GeneratedFile[] {
  const cfg = project.projectConfig;
  const tableNames = schema.tables.map((t) => t.name);
  const files: GeneratedFile[] = [];

  const slug =
    project.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "rangka-project";

  // Core README blueprint
  files.push({
    path: "README.md",
    language: "md",
    content: `# ${project.name}

${project.description}

## Ringkasan Arsitektur
- **Platform**: ${PLATFORM_LABELS[cfg.platform]}
- **Pola Folder**: ${PATTERN_LABELS[cfg.folderPattern]}
- **Testing**: ${cfg.testing.join(", ") || "Belum dipilih"} (Target coverage: ${cfg.coverageTarget}%)
- **Keamanan**: ${cfg.security.join(", ") || "Standar minimum"}
- **Git Flow**: ${cfg.gitFlow} · **Commit**: ${cfg.commitConvention} · **Versioning**: ${cfg.versionScheme}
- **CI/CD**: ${cfg.cicd}

## Entitas Database (${tableNames.length})
${tableNames.map((t) => `- \`${t}\``).join("\n") || "- (belum ada tabel)"}

## Halaman UI (${project.uiPages.length})
${project.uiPages.map((p) => `- **${p.name}** (\`${p.route}\`)`).join("\n")}

## Artefak Rangka
- \`docs/bpmn.json\` — Diagram proses bisnis
- \`database/schema.dbml\` — Skema DBML
- \`database/001_init.sql\` — Migrasi PostgreSQL DDL
- \`database/seed.sql\` — Data mockup untuk testing
- \`design/ui-blueprint.json\` — Rancangan layar visual
`,
  });

  // Artifacts from previous stages (multi-BPMN + SQL/NoSQL + programmable objects + TSX pages)
  const bpmnList =
    project.bpmnDiagrams && project.bpmnDiagrams.length > 0
      ? project.bpmnDiagrams
      : [{ id: "main", name: "Alur Utama", diagram: project.bpmn }];

  files.push({
    path: "docs/bpmn.json",
    language: "json",
    content: JSON.stringify(bpmnList, null, 2),
  });
  for (const item of bpmnList) {
    const bSlug = item.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || item.id;
    files.push({
      path: `docs/bpmn/${bSlug}.json`,
      language: "json",
      content: JSON.stringify(item, null, 2),
    });
  }

  // Export reusable BPMN action components and expanded end-to-end flow documentation
  if ((project.reusableComponents || []).length > 0) {
    files.push({
      path: "docs/bpmn/reusable-components.json",
      language: "json",
      content: JSON.stringify(project.reusableComponents, null, 2),
    });
  }

  if (bpmnList.length > 0) {
    const expandedSections = bpmnList.map((diag) => {
      const exp = expandBpmnDiagramFlow(
        diag.id,
        bpmnList,
        project.reusableComponents || []
      );
      return exportExpandedFlowMarkdown(diag.name, exp.steps);
    });
    files.push({
      path: "docs/bpmn/expanded-flows.md",
      language: "md",
      content: expandedSections.join("\n---\n\n"),
    });
  }

  const dbEngine = project.dbEngine || "sql";
  const dbObjects = project.dbObjects || [];
  if (dbEngine === "sql") {
    files.push({
      path: "database/schema.dbml",
      language: "dbml",
      content: project.dbml,
    });
    files.push({
      path: "database/001_init.sql",
      language: "sql",
      content: dbmlToSql(schema),
    });
    files.push({
      path: "database/002_objects.sql",
      language: "sql",
      content: exportDbObjectsAsSql(dbObjects),
    });
    files.push({
      path: "database/seed.sql",
      language: "sql",
      content: datasetsToSqlInserts(project.mockData),
    });
  } else {
    const nosqlRaw = project.nosqlSchema || "{}";
    files.push({
      path: "database/nosql-schema.json",
      language: "json",
      content: nosqlRaw,
    });
    files.push({
      path: "database/nosql-validators.js",
      language: "js",
      content: nosqlToMongoValidatorJs(nosqlRaw),
    });
    files.push({
      path: "database/nosql-objects.js",
      language: "js",
      content: exportDbObjectsAsNosql(dbObjects),
    });
    files.push({
      path: "database/nosql-seed.js",
      language: "js",
      content: datasetsToNosqlJs(project.mockData, slug.replace(/-/g, "_")),
    });
  }

  files.push({
    path: "design/ui-blueprint.json",
    language: "json",
    content: JSON.stringify(project.uiPages, null, 2),
  });

  // Generate editable page files with redirect actions wired to routes
  for (const page of project.uiPages) {
    const compName = toPascalCase(page.name) || "Page";
    const defaultTsx = `// Halaman: ${page.name} (${page.route})
import React from "react";

export function ${compName}Page({
  mockData,
  navigate,
}: {
  mockData: Record<string, Record<string, unknown>[]>;
  navigate: (route: string) => void;
}) {
  return (
    <main className="space-y-4 p-6">
      <h1 className="text-xl font-semibold">${page.name}</h1>
      {/* Komponen terhubung ke Mock Data */}
      <pre className="text-xs bg-slate-900 text-slate-100 p-4 rounded-lg">
        {JSON.stringify(${JSON.stringify(page.components.map((c) => ({ type: c.type, title: c.title, table: c.tableBinding, action: c.actionType, target: c.actionTarget })))}, null, 2)}
      </pre>
      <div className="flex gap-2">
        ${project.uiPages
          .filter((p) => p.id !== page.id)
          .slice(0, 3)
          .map((p) => `<button onClick={() => navigate("${p.route}")}>Ke ${p.name}</button>`)
          .join("\n        ")}
      </div>
    </main>
  );
}
`;
    files.push({
      path: `src/pages/${compName}Page.tsx`,
      language: "tsx",
      content: page.customCode || defaultTsx,
    });
  }

  // Environment template
  const envLines = [
    "# Konfigurasi environment (jangan commit nilai rahasia asli)",
    "NODE_ENV=development",
    "PORT=3000",
    "DATABASE_URL=postgresql://user:password@localhost:5432/" + slug,
  ];
  if (cfg.security.includes("jwt")) {
    envLines.push("JWT_ACCESS_SECRET=");
    envLines.push("JWT_REFRESH_SECRET=");
  }
  if (cfg.security.includes("cors")) {
    envLines.push("ALLOWED_ORIGINS=http://localhost:3000");
  }
  files.push({
    path: ".env.example",
    language: "env",
    content: envLines.join("\n") + "\n",
  });

  // .gitignore
  files.push({
    path: ".gitignore",
    language: "text",
    content: "node_modules/\ndist/\n.env\n.env.local\ncoverage/\n*.log\n",
  });

  // Feature / pattern files
  files.push(...buildFeaturePaths(cfg, tableNames));

  // Testing files
  if (cfg.testing.includes("unit")) {
    files.push({
      path: `tests/unit/${tableNames[0] || "domain"}.test.ts`,
      language: "ts",
      content: `import test from "node:test";\nimport assert from "node:assert/strict";\n\ntest("skema ${tableNames[0] || "domain"} terdefinisi", () => {\n  assert.equal(true, true);\n});\n`,
    });
  }
  if (cfg.testing.includes("integration")) {
    files.push({
      path: `tests/integration/api.test.ts`,
      language: "ts",
      content: `// Uji integrasi endpoint REST utama\n// Target coverage: ${cfg.coverageTarget}%\nexport {};\n`,
    });
  }
  if (cfg.testing.includes("e2e")) {
    files.push({
      path: `tests/e2e/main-flow.spec.ts`,
      language: "ts",
      content: `// Uji E2E Playwright berdasarkan alur BPMN: ${project.name}\n// Pastikan halaman utama (${project.uiPages[0]?.route || "/"}) termuat tanpa error.\nexport {};\n`,
    });
  }
  if (cfg.testing.includes("load")) {
    files.push({
      path: `tests/load/smoke.k6.js`,
      language: "js",
      content: `// Skrip smoke load test k6\nexport const options = { vus: 10, duration: "30s" };\n`,
    });
  }

  // Security files
  files.push({
    path: "SECURITY.md",
    language: "md",
    content: `# Kebijakan & Checklist Keamanan — ${project.name}

Kontrol aktif:
${cfg.security.map((s) => `- [x] ${s}`).join("\n") || "- [ ] Belum ada kontrol dipilih"}

## Checklist Pra-Rilis
- [ ] Semua query database memakai prepared statement / ORM berparameter
- [ ] Input eksternal divalidasi skema ketat (Zod / validator backend)
- [ ] Tidak ada API key atau kredensial tertanam di repositori
- [ ] Pengujian otorisasi akses dijalankan untuk setiap endpoint sensitif
`,
  });

  if (cfg.security.includes("validation")) {
    files.push({
      path: "src/shared/validation.ts",
      language: "ts",
      content: `// Contoh skema validasi input terpusat sebelum masuk ke handler\nexport function assertNonEmpty(value: unknown, field: string): string {\n  if (typeof value !== "string" || value.trim().length === 0) {\n    throw new Error(\`Field \${field} wajib diisi\`);\n  }\n  return value.trim();\n}\n`,
    });
  }

  // CI/CD & Version Control files
  if (cfg.cicd === "github-actions") {
    files.push({
      path: ".github/workflows/ci.yml",
      language: "yaml",
      content: `name: CI Pipeline\n\non:\n  push:\n    branches: [${cfg.gitFlow === "git-flow" ? "main, develop" : "main"}]\n  pull_request:\n    branches: [main]\n\njobs:\n  verify:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: actions/setup-node@v4\n        with:\n          node-version: 22\n      - run: npm ci\n      - run: npm run lint\n      - run: npm run build\n`,
    });
  } else if (cfg.cicd === "gitlab-ci") {
    files.push({
      path: ".gitlab-ci.yml",
      language: "yaml",
      content: `stages:\n  - test\n  - build\n\ntest_job:\n  stage: test\n  script:\n    - npm ci\n    - npm run lint\n\nbuild_job:\n  stage: build\n  script:\n    - npm run build\n`,
    });
  }

  if (cfg.cicd === "docker-compose" || cfg.cicd === "cloud-run") {
    files.push({
      path: "docker-compose.yml",
      language: "yaml",
      content: `services:\n  db:\n    image: postgres:16-alpine\n    environment:\n      POSTGRES_DB: ${slug}\n      POSTGRES_USER: app_user\n      POSTGRES_PASSWORD: change_me_in_env\n    ports:\n      - "5432:5432"\n    volumes:\n      - ./database/001_init.sql:/docker-entrypoint-initdb.d/001_init.sql:ro\n`,
    });
  }

  files.push({
    path: "CONTRIBUTING.md",
    language: "md",
    content: `# Alur Kerja Git & Rilis\n\n- **Branching Strategy**: \`${cfg.gitFlow}\`\n- **Konvensi Commit**: \`${cfg.commitConvention === "conventional" ? "Conventional Commits (feat:, fix:, chore:)" : "Bebas terstruktur"}\`\n- **Skema Versi**: \`${cfg.versionScheme}\`\n`,
  });

  // Apply user-customized or added files (overrides same-path defaults)
  const fileMap = new Map<string, GeneratedFile>();
  for (const f of files) {
    fileMap.set(f.path, f);
  }
  for (const cf of project.customFiles || []) {
    if (cf.path.trim()) {
      fileMap.set(cf.path.trim(), { ...cf, path: cf.path.trim() });
    }
  }

  // Sort neatly by path
  return Array.from(fileMap.values()).sort((a, b) =>
    a.path.localeCompare(b.path)
  );
}
