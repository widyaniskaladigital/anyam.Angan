import type {
  CssFramework,
  DbmlSchema,
  FrontendFramework,
  GeneratedFile,
  StudioProject,
  UiPage,
  UiReusableComponent,
  UiStyleConfig,
} from "../types/studio";
import {
  adaptMarkupForCssFramework,
  buildFrameworkStylesheet,
  CSS_FRAMEWORKS,
} from "./uiFrameworkStyles";
import { toPascalCase } from "./uiComponentLibrary";

export interface FrontendFrameworkMeta {
  id: FrontendFramework;
  label: string;
  shortLabel: string;
  ecosystem: "React" | "Vue" | "Svelte" | "Angular" | "Astro" | "Web";
  description: string;
  pageExt: string;
  compExt: string;
  monacoLang: string;
  pageTabLabel: string;
  compTabLabel: string;
  compDir: string;
  pagesDir: string;
  configFile: string;
  devScript: string;
  buildScript: string;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  ecosystemAccent: string;
  routingSyntax: string;
  stateSyntax: string;
  linkTagLabel: string;
}

export const DEFAULT_FRONTEND_FRAMEWORK: FrontendFramework = "react-vite";

export const FRONTEND_FRAMEWORKS: Record<FrontendFramework, FrontendFrameworkMeta> = {
  "react-vite": {
    id: "react-vite",
    label: "React 19 + Vite",
    shortLabel: "React",
    ecosystem: "React",
    description: "SPA cepat dengan komponen TSX modern & ekosistem npm luas.",
    pageExt: "tsx",
    compExt: "tsx",
    monacoLang: "typescript",
    pageTabLabel: "Page.tsx",
    compTabLabel: "TSX",
    compDir: "src/components/reusable",
    pagesDir: "src/pages",
    configFile: "vite.config.ts",
    devScript: "vite",
    buildScript: "vite build",
    dependencies: {
      react: "^19.0.0",
      "react-dom": "^19.0.0",
    },
    devDependencies: {
      "@types/react": "^19.0.0",
      "@types/react-dom": "^19.0.0",
      "@vitejs/plugin-react": "^4.3.4",
      vite: "^6.0.0",
    },
    ecosystemAccent: "#0EA5E9",
    routingSyntax: "navigate(route)",
    stateSyntax: "useState()",
    linkTagLabel: "<button onClick={navigate}>",
  },
  nextjs: {
    id: "nextjs",
    label: "Next.js 15 (App Router)",
    shortLabel: "Next.js",
    ecosystem: "React",
    description: "Full-stack React SSR/RSC dengan routing folder App Router.",
    pageExt: "tsx",
    compExt: "tsx",
    monacoLang: "typescript",
    pageTabLabel: "page.tsx",
    compTabLabel: "TSX",
    compDir: "src/components/reusable",
    pagesDir: "src/app",
    configFile: "next.config.ts",
    devScript: "next dev",
    buildScript: "next build",
    dependencies: {
      next: "^15.1.0",
      react: "^19.0.0",
      "react-dom": "^19.0.0",
    },
    devDependencies: {
      "@types/react": "^19.0.0",
      "@types/react-dom": "^19.0.0",
    },
    ecosystemAccent: "#334155",
    routingSyntax: "App Router · next/link",
    stateSyntax: "RSC / useState()",
    linkTagLabel: "<Link href>",
  },
  vue: {
    id: "vue",
    label: "Vue 3 + Vite",
    shortLabel: "Vue 3",
    ecosystem: "Vue",
    description: "Single-File Component (.vue) progresif dengan Composition API.",
    pageExt: "vue",
    compExt: "vue",
    monacoLang: "html",
    pageTabLabel: "Page.vue",
    compTabLabel: "Vue SFC",
    compDir: "src/components/reusable",
    pagesDir: "src/pages",
    configFile: "vite.config.ts",
    devScript: "vite",
    buildScript: "vite build",
    dependencies: {
      vue: "^3.5.13",
      "vue-router": "^4.5.0",
    },
    devDependencies: {
      "@vitejs/plugin-vue": "^5.2.1",
      vite: "^6.0.0",
    },
    ecosystemAccent: "#10B981",
    routingSyntax: "Vue Router · RouterLink",
    stateSyntax: "ref() / reactive()",
    linkTagLabel: "<RouterLink to>",
  },
  nuxt: {
    id: "nuxt",
    label: "Nuxt 3 (SSR Vue)",
    shortLabel: "Nuxt 3",
    ecosystem: "Vue",
    description: "Meta-framework Vue dengan file-based routing & auto-imports.",
    pageExt: "vue",
    compExt: "vue",
    monacoLang: "html",
    pageTabLabel: "page.vue",
    compTabLabel: "Vue SFC",
    compDir: "components/reusable",
    pagesDir: "pages",
    configFile: "nuxt.config.ts",
    devScript: "nuxt dev",
    buildScript: "nuxt build",
    dependencies: {
      nuxt: "^3.15.0",
      vue: "^3.5.13",
    },
    devDependencies: {},
    ecosystemAccent: "#00DC82",
    routingSyntax: "pages/ · NuxtLink",
    stateSyntax: "useState() / ref()",
    linkTagLabel: "<NuxtLink to>",
  },
  sveltekit: {
    id: "sveltekit",
    label: "SvelteKit 2",
    shortLabel: "SvelteKit",
    ecosystem: "Svelte",
    description: "Kompilasi ultra-ringan dengan Svelte 5 runes & file routing.",
    pageExt: "svelte",
    compExt: "svelte",
    monacoLang: "html",
    pageTabLabel: "+page.svelte",
    compTabLabel: "Svelte",
    compDir: "src/lib/components",
    pagesDir: "src/routes",
    configFile: "svelte.config.js",
    devScript: "vite dev",
    buildScript: "vite build",
    dependencies: {},
    devDependencies: {
      "@sveltejs/adapter-auto": "^4.0.0",
      "@sveltejs/kit": "^2.15.0",
      svelte: "^5.16.0",
      vite: "^6.0.0",
    },
    ecosystemAccent: "#FF3E00",
    routingSyntax: "src/routes/+page.svelte",
    stateSyntax: "$state() / $props()",
    linkTagLabel: "<a href>",
  },
  angular: {
    id: "angular",
    label: "Angular 19",
    shortLabel: "Angular",
    ecosystem: "Angular",
    description: "Standalone components terstruktur untuk skala enterprise.",
    pageExt: "component.ts",
    compExt: "component.ts",
    monacoLang: "typescript",
    pageTabLabel: "page.component.ts",
    compTabLabel: "Angular TS",
    compDir: "src/app/components",
    pagesDir: "src/app/pages",
    configFile: "angular.json",
    devScript: "ng serve",
    buildScript: "ng build",
    dependencies: {
      "@angular/common": "^19.0.0",
      "@angular/core": "^19.0.0",
      "@angular/platform-browser": "^19.0.0",
      "@angular/router": "^19.0.0",
      rxjs: "^7.8.1",
    },
    devDependencies: {
      "@angular/cli": "^19.0.0",
    },
    ecosystemAccent: "#DD0031",
    routingSyntax: "@angular/router",
    stateSyntax: "signal() / @Input()",
    linkTagLabel: "<a routerLink>",
  },
  astro: {
    id: "astro",
    label: "Astro 5",
    shortLabel: "Astro",
    ecosystem: "Astro",
    description: "Arsitektur Islands cepat untuk konten, portal & dashboard hybrid.",
    pageExt: "astro",
    compExt: "astro",
    monacoLang: "html",
    pageTabLabel: "page.astro",
    compTabLabel: "Astro",
    compDir: "src/components/reusable",
    pagesDir: "src/pages",
    configFile: "astro.config.mjs",
    devScript: "astro dev",
    buildScript: "astro build",
    dependencies: {
      astro: "^5.1.0",
    },
    devDependencies: {},
    ecosystemAccent: "#7C3AED",
    routingSyntax: "src/pages/*.astro",
    stateSyntax: "Astro.props / Islands",
    linkTagLabel: "<a href>",
  },
  vanilla: {
    id: "vanilla",
    label: "Vanilla HTML/TS + Vite",
    shortLabel: "Vanilla TS",
    ecosystem: "Web",
    description: "Ringan tanpa framework besar, cocok untuk hasil ekspor GrapesJS murni.",
    pageExt: "html",
    compExt: "html",
    monacoLang: "html",
    pageTabLabel: "page.html",
    compTabLabel: "HTML",
    compDir: "src/components",
    pagesDir: "src/pages",
    configFile: "vite.config.ts",
    devScript: "vite",
    buildScript: "vite build",
    dependencies: {},
    devDependencies: {
      vite: "^6.0.0",
    },
    ecosystemAccent: "#F59E0B",
    routingSyntax: "data-nav SPA router",
    stateSyntax: "Vanilla TS / DOM",
    linkTagLabel: "<a data-nav href>",
  },
};

export function resolveFrontendFramework(styleCfg?: Partial<UiStyleConfig>): FrontendFramework {
  const val = styleCfg?.frontendFramework;
  if (val && val in FRONTEND_FRAMEWORKS) {
    return val;
  }
  return DEFAULT_FRONTEND_FRAMEWORK;
}

export function slugifyRoute(str: string): string {
  return (
    str
      .toLowerCase()
      .replace(/^\/+/, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "home"
  );
}

function convertLinksForFramework(html: string, framework: FrontendFramework): string {
  if (framework === "vue") {
    return html.replace(/<a\s+href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g, '<RouterLink to="$1"$2>$3</RouterLink>');
  }
  if (framework === "nuxt") {
    return html.replace(/<a\s+href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g, '<NuxtLink to="$1"$2>$3</NuxtLink>');
  }
  if (framework === "angular") {
    return html.replace(/<a\s+href="([^"]*)"([^>]*)>([\s\S]*?)<\/a>/g, '<a routerLink="$1"$2>$3</a>');
  }
  if (framework === "vanilla") {
    return html.replace(/<a\s+href="([^"]*)"(?![^>]*data-nav)([^>]*)>([\s\S]*?)<\/a>/g, '<a href="$1" data-nav$2>$3</a>');
  }
  return html;
}

/**
 * Generates a self-contained preview stylesheet combining the chosen CSS framework
 * flavor, user design tokens, light/dark preview mode, AND the subtle frontend
 * ecosystem accent marker so switching either dropdown produces an unmistakable
 * visual update in Komponen & Docs, GrapesJS, and Preview Live.
 */
export function buildStackPreviewStylesheet(
  styleCfg: UiStyleConfig,
  previewTheme: "light" | "dark" = "light"
): string {
  const fwId = resolveFrontendFramework(styleCfg);
  const fw = FRONTEND_FRAMEWORKS[fwId];
  const baseCss = buildFrameworkStylesheet(styleCfg, previewTheme);
  const accent = fwId === "nextjs" && previewTheme === "dark" ? "#e2e8f0" : fw.ecosystemAccent;

  return `${baseCss}
/* Ekosistem Frontend: ${fw.label} */
:root { --rk-fw-accent: ${accent}; }
html, body {
  background-color: var(--rk-canvas) !important;
  color: var(--rk-ink) !important;
}
body { border-top: 3px solid var(--rk-fw-accent); }
.rk-stack-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px 8px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--rk-fw-accent) 14%, transparent);
  color: ${previewTheme === "dark" ? "#f1f5f9" : "#0f172a"};
  border: 1px solid color-mix(in srgb, var(--rk-fw-accent) 36%, transparent);
  font-weight: 600;
}
.rk-stack-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--rk-fw-accent);
  display: inline-block;
}
`;
}

/**
 * Builds the non-intrusive preview header strip reflecting both Frontend and CSS
 * framework selections (used in Komponen & Docs preview and Preview Live modal).
 */
export function buildStackPreviewStripHtml(
  styleCfg: UiStyleConfig,
  contextLabel?: string
): string {
  const fw = FRONTEND_FRAMEWORKS[resolveFrontendFramework(styleCfg)];
  const css = CSS_FRAMEWORKS[styleCfg.framework];
  const safeCtx = (contextLabel || fw.routingSyntax).replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<div class="rk-stack-bar" data-fw="${fw.id}" data-css="${css.id}">
  <span class="rk-stack-pill"><span class="rk-stack-dot"></span>${fw.label} + ${css.shortLabel}</span>
  <span>${safeCtx} · ${fw.stateSyntax}</span>
</div>`;
}

export function buildComponentCodeForFramework(
  comp: UiReusableComponent,
  framework: FrontendFramework,
  cssFramework: CssFramework = "tailwind"
): string {
  const cls = toPascalCase(comp.name);
  const rawHtml = (comp.baseHtml || `<section class="rk-card"><h3 class="rk-title">${cls}</h3></section>`).trim();
  const css = (comp.baseCss || "").trim();
  const cssMeta = CSS_FRAMEWORKS[cssFramework];

  if (framework === "react-vite" || framework === "nextjs") {
    const adaptedTsx = adaptMarkupForCssFramework(comp.baseTsx, cssFramework, "jsx");
    const header = `// ${FRONTEND_FRAMEWORKS[framework].label} + ${cssMeta.label}\n`;
    const nextDirective =
      framework === "nextjs" && !adaptedTsx.includes('"use client"') && /useState|onClick|onChange|onSubmit/.test(adaptedTsx)
        ? `"use client";\n\n`
        : "";
    return `${header}${nextDirective}${adaptedTsx.trim()}\n`;
  }

  const adaptedHtml = convertLinksForFramework(
    adaptMarkupForCssFramework(rawHtml, cssFramework, "html"),
    framework
  );

  if (framework === "vue" || framework === "nuxt") {
    const propsBlock =
      comp.props.length > 0
        ? `const props = defineProps<{\n${comp.props
            .map((p) => `  ${p.name}?: ${p.type === "array" ? "unknown[]" : p.type === "function" ? "() => void" : p.type};`)
            .join("\n")}\n}>();`
        : `// Tanpa props tambahan`;
    const vueHtml = adaptedHtml.replace(/\{\{\s*(\w+)\s*\}\}/g, "{{ props.$1 ?? '' }}");
    return `<script setup lang="ts">\n// ${FRONTEND_FRAMEWORKS[framework].label} + ${cssMeta.label}\n${propsBlock}\n</script>\n\n<template>\n${vueHtml}\n</template>${
      css ? `\n\n<style scoped>\n${css}\n</style>` : ""
    }\n`;
  }

  if (framework === "sveltekit") {
    const propsBlock =
      comp.props.length > 0
        ? `let { ${comp.props.map((p) => `${p.name} = ${JSON.stringify(p.defaultValue || "")}`).join(", ")} } = $props();`
        : `// Komponen Svelte 5 siap pakai`;
    const svelteHtml = adaptedHtml.replace(/\{\{\s*(\w+)\s*\}\}/g, "{$1}");
    return `<script lang="ts">\n  // SvelteKit 2 + ${cssMeta.label}\n  ${propsBlock}\n</script>\n\n${svelteHtml}${
      css ? `\n\n<style>\n${css}\n</style>` : ""
    }\n`;
  }

  if (framework === "angular") {
    const selector = `rk-${slugifyRoute(comp.name)}`;
    const hasRouterLink = adaptedHtml.includes("routerLink=");
    const inputs = comp.props
      .map((p) => `  @Input() ${p.name} = ${JSON.stringify(p.defaultValue || "")};`)
      .join("\n");
    const safeTemplate = adaptedHtml.replace(/`/g, "\\`");
    return `// Angular 19 + ${cssMeta.label}\nimport { Component, Input } from "@angular/core";\n${
      hasRouterLink ? 'import { RouterLink } from "@angular/router";\n' : ""
    }\n@Component({\n  selector: "${selector}",\n  standalone: true,${
      hasRouterLink ? "\n  imports: [RouterLink]," : ""
    }\n  template: \`\n${safeTemplate}\n  \`,${
      css ? `\n  styles: [\`${css.replace(/`/g, "\\`")}\`],` : ""
    }\n})\nexport class ${cls}Component {\n${inputs || "  // Tambah @Input() sesuai kebutuhan"}\n}\n`;
  }

  if (framework === "astro") {
    const propsDefaults = comp.props
      .map((p) => `  ${p.name} = ${JSON.stringify(p.defaultValue || "")},`)
      .join("\n");
    const astroHtml = adaptedHtml.replace(/\{\{\s*(\w+)\s*\}\}/g, "{$1}");
    return `---\n// Astro 5 + ${cssMeta.label}\nconst {\n${propsDefaults}\n} = Astro.props;\n---\n\n${astroHtml}${
      css ? `\n\n<style>\n${css}\n</style>` : ""
    }\n`;
  }

  // Vanilla HTML template module
  return `<!-- Komponen Reusable: ${cls} · Vanilla TS + ${cssMeta.label} -->\n<div data-rk-component="${cls}" data-css="${cssFramework}">\n${adaptedHtml}\n</div>${
    css ? `\n<style>\n${css}\n</style>` : ""
  }\n`;
}

export function buildPageCodeForFramework(
  page: UiPage,
  allPages: UiPage[],
  tableNames: string[],
  framework: FrontendFramework,
  cssFramework: CssFramework = "tailwind"
): string {
  const compName = toPascalCase(page.name) || "Page";
  const primaryTable =
    page.components.find((c) => c.tableBinding)?.tableBinding ||
    tableNames[0] ||
    "records";
  const otherRoutes = allPages.filter((p) => p.id !== page.id).slice(0, 4);
  const fwCssLabel = CSS_FRAMEWORKS[cssFramework].label;

  const finalize = (code: string, syntax: "html" | "jsx") =>
    adaptMarkupForCssFramework(code, cssFramework, syntax);

  if (framework === "react-vite") {
    if (page.customCode && !page.customCode.includes("<template>") && !page.customCode.includes("@Component")) {
      return finalize(page.customCode, "jsx");
    }
    return finalize(
      `// Halaman: ${page.name} (${page.route}) · React 19 + ${fwCssLabel}
import React from "react";

export function ${compName}Page({
  mockData,
  navigate,
}: {
  mockData: Record<string, Record<string, unknown>[]>;
  navigate: (route: string) => void;
}) {
  const rows = mockData.${primaryTable} || [];

  return (
    <main className="rk-container rk-stack">
      <header className="rk-row-between">
        <div>
          <h1 className="rk-title">${page.name}</h1>
          <p className="rk-subtitle">Route: ${page.route} · Data ${primaryTable} ({rows.length} baris)</p>
        </div>
        <div className="rk-toolbar">
${otherRoutes
  .map(
    (p) =>
      `          <button type="button" onClick={() => navigate(${JSON.stringify(p.route)})} className="rk-btn rk-btn-secondary">Ke ${p.name}</button>`
  )
  .join("\n")}
        </div>
      </header>
      <section className="rk-card">
        <p className="rk-meta-label">Terhubung ke tabel DBML: ${primaryTable}</p>
      </section>
    </main>
  );
}
`,
      "jsx"
    );
  }

  if (framework === "nextjs") {
    return finalize(
      `// App Router Page: ${page.name} (${page.route}) · Next.js 15 + ${fwCssLabel}
import Link from "next/link";

export default async function ${compName}Page() {
  return (
    <main className="rk-container rk-stack">
      <header className="rk-row-between">
        <div>
          <h1 className="rk-title">${page.name}</h1>
          <p className="rk-subtitle">Route: ${page.route} · Sumber data: ${primaryTable}</p>
        </div>
        <nav className="rk-toolbar">
${otherRoutes
  .map(
    (p) =>
      `          <Link href=${JSON.stringify(p.route)} className="rk-btn rk-btn-secondary">${p.name}</Link>`
  )
  .join("\n")}
        </nav>
      </header>
      <section className="rk-card">
        <p className="rk-subtitle">Muat data API /api/${primaryTable} melalui Server Component atau Client Hook.</p>
      </section>
    </main>
  );
}
`,
      "jsx"
    );
  }

  if (framework === "vue" || framework === "nuxt") {
    const linkTag = framework === "nuxt" ? "NuxtLink" : "RouterLink";
    return finalize(
      `<script setup lang="ts">
// Halaman: ${page.name} (${page.route}) · ${FRONTEND_FRAMEWORKS[framework].label} + ${fwCssLabel}
import { ref } from "vue";

const tableName = ref(${JSON.stringify(primaryTable)});
const rows = ref<Array<Record<string, unknown>>>([]);
</script>

<template>
  <main class="rk-container rk-stack">
    <header class="rk-row-between">
      <div>
        <h1 class="rk-title">${page.name}</h1>
        <p class="rk-subtitle">Route: ${page.route} · Tabel: {{ tableName }} ({{ rows.length }} baris)</p>
      </div>
      <nav class="rk-toolbar">
${otherRoutes
  .map(
    (p) =>
      `        <${linkTag} to=${JSON.stringify(p.route)} class="rk-btn rk-btn-secondary">${p.name}</${linkTag}>`
  )
  .join("\n")}
      </nav>
    </header>
    <section class="rk-card">
      <p class="rk-subtitle">Sambungkan composable API untuk /api/${primaryTable}.</p>
    </section>
  </main>
</template>
`,
      "html"
    );
  }

  if (framework === "sveltekit") {
    return finalize(
      `<script lang="ts">
  // Halaman: ${page.name} (${page.route}) · SvelteKit 2 + ${fwCssLabel}
  let tableName = $state(${JSON.stringify(primaryTable)});
  let rows = $state<Array<Record<string, unknown>>>([]);
</script>

<main class="rk-container rk-stack">
  <header class="rk-row-between">
    <div>
      <h1 class="rk-title">${page.name}</h1>
      <p class="rk-subtitle">Route: ${page.route} · Tabel: {tableName} ({rows.length} baris)</p>
    </div>
    <nav class="rk-toolbar">
${otherRoutes
  .map(
    (p) =>
      `      <a href=${JSON.stringify(p.route)} class="rk-btn rk-btn-secondary">${p.name}</a>`
  )
  .join("\n")}
    </nav>
  </header>
  <section class="rk-card">
    <p class="rk-subtitle">Gunakan +page.server.ts load() untuk mengambil data /api/${primaryTable}.</p>
  </section>
</main>
`,
      "html"
    );
  }

  if (framework === "angular") {
    return finalize(
      `import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";

@Component({
  selector: "app-${slugifyRoute(page.name)}-page",
  standalone: true,
  imports: [RouterLink],
  template: \`
    <main class="rk-container rk-stack">
      <header class="rk-row-between">
        <div>
          <h1 class="rk-title">${page.name}</h1>
          <p class="rk-subtitle">Route: ${page.route} · Sumber: ${primaryTable}</p>
        </div>
        <nav class="rk-toolbar">
${otherRoutes
  .map(
    (p) =>
      `          <a routerLink=${JSON.stringify(p.route)} class="rk-btn rk-btn-secondary">${p.name}</a>`
  )
  .join("\n")}
        </nav>
      </header>
      <section class="rk-card">
        <p class="rk-subtitle">Sambungkan HttpClient ke endpoint /api/${primaryTable}.</p>
      </section>
    </main>
  \`,
})
export class ${compName}PageComponent {
  readonly tableName = ${JSON.stringify(primaryTable)};
}
`,
      "html"
    );
  }

  if (framework === "astro") {
    return finalize(
      `---
// Halaman: ${page.name} (${page.route}) · Astro 5 + ${fwCssLabel}
import BaseLayout from "../layouts/BaseLayout.astro";
const pageTitle = ${JSON.stringify(page.name)};
const tableName = ${JSON.stringify(primaryTable)};
---

<BaseLayout title={pageTitle}>
  <main class="rk-container rk-stack">
    <header class="rk-row-between">
      <div>
        <h1 class="rk-title">{pageTitle}</h1>
        <p class="rk-subtitle">Route: ${page.route} · Tabel: {tableName}</p>
      </div>
      <nav class="rk-toolbar">
${otherRoutes
  .map(
    (p) =>
      `        <a href=${JSON.stringify(p.route)} class="rk-btn rk-btn-secondary">${p.name}</a>`
  )
  .join("\n")}
      </nav>
    </header>
    <section class="rk-card">
      <p class="rk-subtitle">Ambil data dari /api/${primaryTable} saat SSR atau client island.</p>
    </section>
  </main>
</BaseLayout>
`,
      "html"
    );
  }

  // Vanilla HTML/TS
  return finalize(
    page.customHtml ||
      `<!-- Halaman: ${page.name} (${page.route}) · Vanilla TS + ${fwCssLabel} -->
<main class="rk-container rk-stack" data-route="${page.route}">
  <header class="rk-row-between">
    <div>
      <h1 class="rk-title">${page.name}</h1>
      <p class="rk-subtitle">Route: ${page.route} · Sumber: ${primaryTable}</p>
    </div>
    <nav class="rk-toolbar">
${otherRoutes
  .map(
    (p) =>
      `      <a href="${p.route}" data-nav class="rk-btn rk-btn-secondary">${p.name}</a>`
  )
  .join("\n")}
    </nav>
  </header>
  <section class="rk-card">
    <p class="rk-subtitle">Muat data live dari /api/${primaryTable}.</p>
  </section>
</main>
`,
    "html"
  );
}

/**
 * Generates framework-specific frontend scaffold files (pages, reusable components,
 * routes, shell layout, and config files) so the exported .zip matches the exact
 * frontend framework chosen by the user.
 */
export function generateFrontendScaffoldFiles(
  project: StudioProject,
  schema: DbmlSchema,
  styleCfg: UiStyleConfig,
  uiComponents: UiReusableComponent[]
): GeneratedFile[] {
  const framework = resolveFrontendFramework(styleCfg);
  const fw = FRONTEND_FRAMEWORKS[framework];
  const cssMeta = CSS_FRAMEWORKS[styleCfg.framework];
  const tableNames = schema.tables.map((t) => t.name);
  const files: GeneratedFile[] = [];

  // Reusable components converted into target frontend framework format
  const exportsList: string[] = [];
  for (const comp of uiComponents) {
    const cls = toPascalCase(comp.name);
    const fileName =
      framework === "angular"
        ? `${slugifyRoute(comp.name)}.component.ts`
        : `${cls}.${fw.compExt}`;
    files.push({
      path: `${fw.compDir}/${fileName}`,
      language: fw.monacoLang === "html" ? "html" : fw.compExt === "tsx" ? "tsx" : "ts",
      content: buildComponentCodeForFramework(comp, framework, styleCfg.framework),
    });
    if (framework === "react-vite" || framework === "nextjs") {
      exportsList.push(`export * from "./${cls}";`);
    }
  }
  if (framework === "react-vite" || framework === "nextjs") {
    files.push({
      path: `${fw.compDir}/index.ts`,
      language: "ts",
      content: exportsList.join("\n") + "\n",
    });
  }

  // Framework-specific route pages
  const hasRootPage = project.uiPages.some((p) => p.route === "/");
  for (const page of project.uiPages) {
    const cls = toPascalCase(page.name) || "Page";
    const slug = page.route === "/" ? "" : slugifyRoute(page.route);
    let pagePath: string;
    if (framework === "nextjs") {
      pagePath = slug ? `src/app/${slug}/page.tsx` : `src/app/page.tsx`;
    } else if (framework === "nuxt") {
      pagePath = slug ? `pages/${slug}.vue` : `pages/index.vue`;
    } else if (framework === "sveltekit") {
      pagePath = slug ? `src/routes/${slug}/+page.svelte` : `src/routes/+page.svelte`;
    } else if (framework === "angular") {
      pagePath = `src/app/pages/${slug || "home"}.component.ts`;
    } else if (framework === "astro") {
      pagePath = slug ? `src/pages/${slug}.astro` : `src/pages/index.astro`;
    } else if (framework === "vue") {
      pagePath = `src/pages/${cls}Page.vue`;
    } else if (framework === "vanilla") {
      pagePath = `src/pages/${slug || "home"}.html`;
    } else {
      pagePath = `src/pages/${cls}Page.tsx`;
    }
    files.push({
      path: pagePath,
      language: fw.monacoLang === "html" ? "html" : fw.pageExt === "tsx" ? "tsx" : "ts",
      content: buildPageCodeForFramework(
        page,
        project.uiPages,
        tableNames,
        framework,
        styleCfg.framework
      ),
    });
  }

  // Ensure file-based routers always have a root "/" entry page
  if (!hasRootPage && project.uiPages[0]) {
    const lead = project.uiPages[0];
    const indexCode = buildPageCodeForFramework(
      { ...lead, route: "/" },
      project.uiPages,
      tableNames,
      framework,
      styleCfg.framework
    );
    if (framework === "nextjs") {
      files.push({ path: "src/app/page.tsx", language: "tsx", content: indexCode });
    } else if (framework === "nuxt") {
      files.push({ path: "pages/index.vue", language: "html", content: indexCode });
    } else if (framework === "sveltekit") {
      files.push({ path: "src/routes/+page.svelte", language: "html", content: indexCode });
    } else if (framework === "astro") {
      files.push({ path: "src/pages/index.astro", language: "html", content: indexCode });
    }
  }

  // Framework entry shell & config file
  if (framework === "nextjs") {
    files.push(
      {
        path: "next.config.ts",
        language: "ts",
        content: `import type { NextConfig } from "next";\n\nconst nextConfig: NextConfig = {\n  reactStrictMode: true,\n};\n\nexport default nextConfig;\n`,
      },
      {
        path: "src/app/layout.tsx",
        language: "tsx",
        content: `import type { Metadata } from "next";\nimport "../styles/design-system.css";\n\nexport const metadata: Metadata = {\n  title: ${JSON.stringify(project.name)},\n  description: ${JSON.stringify(project.description)},\n};\n\nexport default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="id">\n      <body>{children}</body>\n    </html>\n  );\n}\n`,
      }
    );
  } else if (framework === "vue") {
    files.push(
      {
        path: "vite.config.ts",
        language: "ts",
        content: `import { defineConfig } from "vite";\nimport vue from "@vitejs/plugin-vue";\n\nexport default defineConfig({\n  plugins: [vue()],\n});\n`,
      },
      {
        path: "src/main.ts",
        language: "ts",
        content: `import { createApp } from "vue";\nimport "./styles/design-system.css";\nimport App from "./App.vue";\n\ncreateApp(App).mount("#app");\n`,
      },
      {
        path: "src/App.vue",
        language: "html",
        content: `<template>\n  <div class="rk-container">\n    <h1 class="rk-title">${project.name}</h1>\n    <p class="rk-subtitle">Vue 3 + ${cssMeta.label}</p>\n  </div>\n</template>\n`,
      }
    );
  } else if (framework === "nuxt") {
    files.push(
      {
        path: "nuxt.config.ts",
        language: "ts",
        content: `export default defineNuxtConfig({\n  devtools: { enabled: true },\n  css: ["~/src/styles/design-system.css"],\n});\n`,
      },
      {
        path: "app.vue",
        language: "html",
        content: `<template>\n  <NuxtPage />\n</template>\n`,
      }
    );
  } else if (framework === "sveltekit") {
    files.push(
      {
        path: "svelte.config.js",
        language: "js",
        content: `import adapter from "@sveltejs/adapter-auto";\n\nexport default {\n  kit: {\n    adapter: adapter(),\n  },\n};\n`,
      },
      {
        path: "src/routes/+layout.svelte",
        language: "html",
        content: `<script lang="ts">\n  import "../styles/design-system.css";\n  let { children } = $props();\n</script>\n\n{@render children()}\n`,
      }
    );
  } else if (framework === "angular") {
    const routeEntries = project.uiPages
      .map((p) => {
        const slug = p.route === "/" ? "" : slugifyRoute(p.route);
        const cls = toPascalCase(p.name) || "Page";
        return `  { path: ${JSON.stringify(slug)}, loadComponent: () => import("./pages/${slug || "home"}.component").then((m) => m.${cls}PageComponent) },`;
      })
      .join("\n");
    files.push(
      {
        path: "angular.json",
        language: "json",
        content: JSON.stringify(
          {
            $schema: "./node_modules/@angular/cli/lib/config/schema.json",
            version: 1,
            projects: {
              [slugifyRoute(project.name)]: {
                projectType: "application",
                root: "",
                sourceRoot: "src",
              },
            },
          },
          null,
          2
        ),
      },
      {
        path: "src/app/app.routes.ts",
        language: "ts",
        content: `import type { Routes } from "@angular/router";\n\nexport const routes: Routes = [\n${routeEntries}\n];\n`,
      },
      {
        path: "src/app/app.component.ts",
        language: "ts",
        content: `import { Component } from "@angular/core";\nimport { RouterOutlet } from "@angular/router";\n\n@Component({\n  selector: "app-root",\n  standalone: true,\n  imports: [RouterOutlet],\n  template: \`<router-outlet />\`,\n})\nexport class AppComponent {}\n`,
      }
    );
  } else if (framework === "astro") {
    files.push(
      {
        path: "astro.config.mjs",
        language: "js",
        content: `import { defineConfig } from "astro/config";\n\nexport default defineConfig({\n  output: "server",\n});\n`,
      },
      {
        path: "src/layouts/BaseLayout.astro",
        language: "html",
        content: `---\nimport "../styles/design-system.css";\nconst { title = ${JSON.stringify(project.name)} } = Astro.props;\n---\n<!doctype html>\n<html lang="id">\n  <head>\n    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n    <title>{title}</title>\n  </head>\n  <body>\n    <slot />\n  </body>\n</html>\n`,
      }
    );
  } else if (framework === "vanilla") {
    files.push(
      {
        path: "vite.config.ts",
        language: "ts",
        content: `import { defineConfig } from "vite";\n\nexport default defineConfig({\n  build: { outDir: "dist" },\n});\n`,
      },
      {
        path: "src/router.ts",
        language: "ts",
        content: `export const APP_ROUTES = ${JSON.stringify(
          project.uiPages.map((p) => ({ name: p.name, route: p.route })),
          null,
          2
        )};\n`,
      }
    );
  } else {
    // react-vite default
    files.push({
      path: "vite.config.ts",
      language: "ts",
      content: `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\n\nexport default defineConfig({\n  plugins: [react()],\n});\n`,
    });
  }

  return files;
}
