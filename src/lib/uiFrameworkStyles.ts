import type { CssFramework, UiStyleConfig } from "../types/studio";

export const DEFAULT_UI_STYLE_CONFIG: UiStyleConfig = {
  frontendFramework: "react-vite",
  framework: "tailwind",
  primaryColor: "#2563EB",
  surfaceColor: "#FFFFFF",
  borderRadius: "rounded",
  fontFamily: "Plus Jakarta Sans, DM Sans, system-ui, sans-serif",
  customCss: `/* Tambahan CSS kustom proyek */\n.rk-highlight { outline: 2px dashed var(--rk-primary); outline-offset: 2px; }\n`,
};

export interface CssFrameworkMeta {
  id: CssFramework;
  label: string;
  shortLabel: string;
  description: string;
  installPackage: string | null;
  classPresets: {
    container: string;
    card: string;
    btnPrimary: string;
    btnSecondary: string;
    table: string;
    input: string;
    row: string;
    colHalf: string;
    colThird: string;
    badge: string;
  };
}

export const CSS_FRAMEWORKS: Record<CssFramework, CssFrameworkMeta> = {
  tailwind: {
    id: "tailwind",
    label: "Tailwind CSS v4",
    shortLabel: "Tailwind",
    description: "Utility-first modern dengan tokens warna & radius proyek.",
    installPackage: "tailwindcss",
    classPresets: {
      container: "max-w-6xl mx-auto p-6 space-y-4",
      card: "rk-card bg-white border border-slate-200 rounded-xl p-5",
      btnPrimary: "rk-btn rk-btn-primary",
      btnSecondary: "rk-btn rk-btn-secondary",
      table: "rk-table",
      input: "rk-input",
      row: "rk-grid",
      colHalf: "rk-col-6",
      colThird: "rk-col-4",
      badge: "rk-meta-label",
    },
  },
  bootstrap: {
    id: "bootstrap",
    label: "Bootstrap 5",
    shortLabel: "Bootstrap",
    description: "Grid klasik 12 kolom, komponen tombol, card, & tabel responsif.",
    installPackage: "bootstrap",
    classPresets: {
      container: "container py-4",
      card: "card rk-card p-3",
      btnPrimary: "btn btn-primary rk-btn rk-btn-primary",
      btnSecondary: "btn btn-outline-secondary rk-btn rk-btn-secondary",
      table: "table table-striped rk-table",
      input: "form-control rk-input",
      row: "row rk-grid",
      colHalf: "col-md-6 rk-col-6",
      colThird: "col-md-4 rk-col-4",
      badge: "rk-meta-label",
    },
  },
  bulma: {
    id: "bulma",
    label: "Bulma CSS",
    shortLabel: "Bulma",
    description: "Semantik Flexbox ringan tanpa dependensi JavaScript.",
    installPackage: "bulma",
    classPresets: {
      container: "container is-fluid p-5",
      card: "box rk-card",
      btnPrimary: "button is-link rk-btn rk-btn-primary",
      btnSecondary: "button is-light rk-btn rk-btn-secondary",
      table: "table is-fullwidth rk-table",
      input: "input rk-input",
      row: "columns rk-grid",
      colHalf: "column is-6 rk-col-6",
      colThird: "column is-4 rk-col-4",
      badge: "rk-meta-label",
    },
  },
  pico: {
    id: "pico",
    label: "Pico CSS (Classless)",
    shortLabel: "Pico CSS",
    description: "Styling otomatis dari elemen HTML semantik minimalis.",
    installPackage: "@picocss/pico",
    classPresets: {
      container: "container",
      card: "rk-card",
      btnPrimary: "rk-btn rk-btn-primary",
      btnSecondary: "secondary rk-btn rk-btn-secondary",
      table: "rk-table",
      input: "rk-input",
      row: "rk-grid",
      colHalf: "rk-col-6",
      colThird: "rk-col-4",
      badge: "rk-meta-label",
    },
  },
  custom: {
    id: "custom",
    label: "Custom CSS (Tokens Sendiri)",
    shortLabel: "Custom CSS",
    description: "Kontrol penuh variabel CSS & stylesheet manual proyek Anda.",
    installPackage: null,
    classPresets: {
      container: "rk-container",
      card: "rk-card",
      btnPrimary: "rk-btn rk-btn-primary",
      btnSecondary: "rk-btn rk-btn-secondary",
      table: "rk-table",
      input: "rk-input",
      row: "rk-grid",
      colHalf: "rk-col-6",
      colThird: "rk-col-4",
      badge: "rk-meta-label",
    },
  },
};

/**
 * Strips known framework alias classes added by Rangka so switching CSS frameworks
 * is idempotent and never accumulates stale classes from previous selections.
 */
const FRAMEWORK_ALIAS_CLASSES = new Set([
  // Tailwind aliases
  "max-w-6xl",
  "mx-auto",
  "p-6",
  "p-5",
  "space-y-4",
  "rounded-xl",
  "rounded-lg",
  "border",
  "border-slate-200",
  "border-slate-300",
  "bg-white",
  "font-semibold",
  "w-full",
  "text-sm",
  "text-xs",
  "grid",
  "grid-cols-12",
  "gap-4",
  "col-span-12",
  "md:col-span-6",
  "md:col-span-4",
  // Bootstrap aliases
  "container",
  "py-4",
  "p-3",
  "card",
  "btn",
  "btn-primary",
  "btn-outline-secondary",
  "table",
  "table-striped",
  "table-hover",
  "form-control",
  "form-label",
  "row",
  "g-3",
  "col-12",
  "col-md-6",
  "col-md-4",
  "navbar",
  "navbar-dark",
  // Bulma aliases
  "is-fluid",
  "box",
  "button",
  "is-link",
  "is-light",
  "is-fullwidth",
  "is-striped",
  "input",
  "columns",
  "is-multiline",
  "column",
  "is-6",
  "is-4",
  "label",
  // Pico alias
  "secondary",
]);

function mapClassesForFramework(rawClasses: string, cssFramework: CssFramework): string {
  const tokens = rawClasses
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t && !FRAMEWORK_ALIAS_CLASSES.has(t));

  const out: string[] = [];
  const add = (cls: string) => {
    for (const piece of cls.split(/\s+/)) {
      if (piece && !out.includes(piece)) out.push(piece);
    }
  };

  for (const tok of tokens) {
    if (cssFramework === "tailwind") {
      if (tok === "rk-container") add("rk-container max-w-6xl mx-auto p-6");
      else if (tok === "rk-card") add("rk-card bg-white border border-slate-200 rounded-xl p-5");
      else if (tok === "rk-btn-primary") add("rk-btn-primary rounded-lg font-semibold");
      else if (tok === "rk-btn-secondary") add("rk-btn-secondary rounded-lg border border-slate-300");
      else if (tok === "rk-input") add("rk-input w-full rounded-lg border border-slate-300");
      else if (tok === "rk-table") add("rk-table w-full text-sm");
      else if (tok === "rk-grid") add("rk-grid grid grid-cols-12 gap-4");
      else if (tok === "rk-col-6") add("rk-col-6 col-span-12 md:col-span-6");
      else if (tok === "rk-col-4") add("rk-col-4 col-span-12 md:col-span-4");
      else if (tok === "rk-label") add("rk-label text-xs font-semibold");
      else add(tok);
    } else if (cssFramework === "bootstrap") {
      if (tok === "rk-container") add("container py-4 rk-container");
      else if (tok === "rk-navbar") add("navbar navbar-dark rk-navbar");
      else if (tok === "rk-card") add("card rk-card p-3");
      else if (tok === "rk-btn") add("btn rk-btn");
      else if (tok === "rk-btn-primary") add("btn-primary rk-btn-primary");
      else if (tok === "rk-btn-secondary") add("btn-outline-secondary rk-btn-secondary");
      else if (tok === "rk-input") add("form-control rk-input");
      else if (tok === "rk-table") add("table table-striped table-hover rk-table");
      else if (tok === "rk-grid") add("row g-3 rk-grid");
      else if (tok === "rk-col-6") add("col-12 col-md-6 rk-col-6");
      else if (tok === "rk-col-4") add("col-12 col-md-4 rk-col-4");
      else if (tok === "rk-label") add("form-label rk-label");
      else add(tok);
    } else if (cssFramework === "bulma") {
      if (tok === "rk-container") add("container is-fluid rk-container");
      else if (tok === "rk-navbar") add("navbar rk-navbar");
      else if (tok === "rk-card") add("box rk-card");
      else if (tok === "rk-btn") add("button rk-btn");
      else if (tok === "rk-btn-primary") add("is-link rk-btn-primary");
      else if (tok === "rk-btn-secondary") add("is-light rk-btn-secondary");
      else if (tok === "rk-input") add("input rk-input");
      else if (tok === "rk-table") add("table is-fullwidth is-striped rk-table");
      else if (tok === "rk-grid") add("columns is-multiline rk-grid");
      else if (tok === "rk-col-6") add("column is-6 rk-col-6");
      else if (tok === "rk-col-4") add("column is-4 rk-col-4");
      else if (tok === "rk-label") add("label rk-label");
      else add(tok);
    } else if (cssFramework === "pico") {
      if (tok === "rk-container") add("container rk-container");
      else if (tok === "rk-btn-secondary") add("secondary rk-btn-secondary");
      else add(tok);
    } else {
      // Custom CSS uses clean rk-* BEM tokens only
      add(tok);
    }
  }

  return out.join(" ");
}

/**
 * Rewrites HTML/JSX `class="..."` / `className="..."` attributes idempotently
 * so previews, GrapesJS blocks, and exported snippets match the selected CSS framework.
 */
export function adaptMarkupForCssFramework(
  markup: string,
  cssFramework: CssFramework,
  syntax: "html" | "jsx" = "html"
): string {
  const updated = (markup || "").replace(
    /\b(className|class)="([^"]*)"/g,
    (_match, attr: string, classes: string) => {
      const nextClasses = mapClassesForFramework(classes, cssFramework);
      const outAttr = syntax === "jsx" ? "className" : attr;
      return `${outAttr}="${nextClasses}"`;
    }
  );
  if (syntax === "jsx") {
    return updated.replace(/\bfor="/g, 'htmlFor="');
  }
  return updated;
}

function sanitizeHexColor(hex: string, fallback: string): string {
  return /^#[0-9a-fA-F]{3,8}$/.test((hex || "").trim()) ? hex.trim() : fallback;
}

function resolveRadiusPx(mode: UiStyleConfig["borderRadius"]): string {
  if (mode === "sharp") return "2px";
  if (mode === "soft") return "16px";
  return "10px";
}

function sanitizeFontFamily(val: string): string {
  const clean = (val || "").replace(/[;{}<>]/g, "").trim();
  return clean || "Plus Jakarta Sans, DM Sans, system-ui, sans-serif";
}

/**
 * Generates a self-contained CSS stylesheet matching the selected CSS framework,
 * design tokens, and light/dark preview mode so GrapesJS, sandbox previews, and
 * exported apps render crisply without requiring external CDNs.
 */
export function buildFrameworkStylesheet(
  styleCfg: UiStyleConfig,
  previewTheme: "light" | "dark" = "light"
): string {
  const primary = sanitizeHexColor(styleCfg.primaryColor, "#2563EB");
  const isDark = previewTheme === "dark";
  const surface = isDark
    ? "#111827"
    : sanitizeHexColor(styleCfg.surfaceColor, "#FFFFFF");
  const canvas = isDark ? "#0b1120" : "#f8fafc";
  const ink = isDark ? "#f1f5f9" : "#0f172a";
  const muted = isDark ? "#94a3b8" : "#475569";
  const line = isDark ? "#1f2937" : "#e2e8f0";
  const subtleBg = isDark ? "#0f172a" : "#f8fafc";
  const rowBorder = isDark ? "#1e293b" : "#f1f5f9";
  const inputBg = isDark ? "#0f172a" : "#f8fafc";
  const inputFocusBg = isDark ? "#111827" : "#ffffff";
  const radius = resolveRadiusPx(styleCfg.borderRadius);
  const font = sanitizeFontFamily(styleCfg.fontFamily);

  const baseTokens = `
:root {
  --rk-primary: ${primary};
  --rk-primary-dark: color-mix(in srgb, ${primary} 82%, ${isDark ? "#ffffff" : "#0f172a"});
  --rk-surface: ${surface};
  --rk-canvas: ${canvas};
  --rk-ink: ${ink};
  --rk-muted: ${muted};
  --rk-line: ${line};
  --rk-subtle: ${subtleBg};
  --rk-radius: ${radius};
  --rk-font: ${font};
}
*, *::before, *::after { box-sizing: border-box; }
body {
  margin: 0;
  font-family: var(--rk-font);
  background: var(--rk-canvas);
  color: var(--rk-ink);
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}
h1, h2, h3, h4 { margin: 0 0 0.5rem; line-height: 1.25; }
p { margin: 0; }
.rk-container, .container { width: 100%; max-width: 1120px; margin: 0 auto; padding: 20px; }
.rk-stack { display: flex; flex-direction: column; gap: 16px; }
.rk-row-between { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.rk-grid, .row, .columns { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 16px; }
.rk-col-12 { grid-column: span 12; }
.rk-col-6, .col-md-6, .is-6 { grid-column: span 6; }
.rk-col-4, .col-md-4, .is-4 { grid-column: span 4; }
.rk-col-3, .col-md-3, .is-3 { grid-column: span 3; }
@media (max-width: 768px) {
  .rk-col-6, .rk-col-4, .rk-col-3, .col-md-6, .col-md-4, .col-md-3, .is-6, .is-4, .is-3 {
    grid-column: span 12;
  }
}
.rk-navbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 20px;
  background: var(--rk-surface);
  border-bottom: 1px solid var(--rk-line);
}
.rk-brand { font-weight: 700; font-size: 15px; color: var(--rk-ink); }
.rk-nav-links { display: flex; align-items: center; gap: 18px; font-size: 13px; color: var(--rk-muted); }
.rk-nav-links a { color: inherit; text-decoration: none; }
.rk-nav-links a:hover { color: var(--rk-primary); }
.rk-card, .card, .box {
  background: var(--rk-surface);
  border: 1px solid var(--rk-line);
  border-radius: var(--rk-radius);
  padding: 18px;
}
.rk-title { font-size: 15px; font-weight: 600; color: var(--rk-ink); }
.rk-subtitle { font-size: 12.5px; color: var(--rk-muted); margin-top: 4px; }
.rk-kpi-value { font-size: 28px; font-weight: 700; font-variant-numeric: tabular-nums; margin-top: 6px; color: var(--rk-ink); }
.rk-meta-label { font-size: 12px; color: var(--rk-muted); }
.rk-btn, .btn, .button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 16px;
  font-size: 13px;
  font-weight: 600;
  border-radius: var(--rk-radius);
  border: 1px solid transparent;
  cursor: pointer;
  text-decoration: none;
  transition: opacity 0.15s ease, background 0.15s ease, border-color 0.15s ease;
}
.rk-btn-primary, .btn-primary, .button.is-link {
  background: var(--rk-primary);
  color: #ffffff;
}
.rk-btn-primary:hover, .btn-primary:hover, .button.is-link:hover {
  background: var(--rk-primary-dark);
}
.rk-btn-secondary, .btn-outline-secondary, .button.is-light {
  background: var(--rk-surface);
  color: var(--rk-ink);
  border-color: var(--rk-line);
}
.rk-input, .form-control, .input, select, textarea {
  width: 100%;
  padding: 8px 12px;
  font-size: 13px;
  font-family: var(--rk-font);
  color: var(--rk-ink);
  background: ${inputBg};
  border: 1px solid var(--rk-line);
  border-radius: var(--rk-radius);
}
.rk-input:focus, .form-control:focus, .input:focus {
  outline: 2px solid color-mix(in srgb, var(--rk-primary) 35%, transparent);
  border-color: var(--rk-primary);
  background: ${inputFocusBg};
}
.rk-label, .form-label, .label { display: block; font-size: 12px; font-weight: 600; color: var(--rk-muted); margin-bottom: 5px; }
.rk-table-wrap { width: 100%; overflow-x: auto; border: 1px solid var(--rk-line); border-radius: var(--rk-radius); background: var(--rk-surface); }
.rk-table, .table { width: 100%; border-collapse: collapse; font-size: 12.5px; text-align: left; }
.rk-table th, .table th {
  padding: 10px 14px;
  font-weight: 600;
  color: var(--rk-muted);
  background: ${subtleBg};
  border-bottom: 1px solid var(--rk-line);
  white-space: nowrap;
}
.rk-table td, .table td {
  padding: 10px 14px;
  color: var(--rk-ink);
  border-bottom: 1px solid ${rowBorder};
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.rk-table tbody tr:last-child td, .table tbody tr:last-child td { border-bottom: none; }
.rk-empty {
  text-align: center;
  padding: 36px 20px;
  border: 1px dashed ${isDark ? "#334155" : "#cbd5e1"};
  border-radius: var(--rk-radius);
  background: var(--rk-surface);
}
.rk-auth-wrap {
  min-height: 440px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px 16px;
}
.rk-auth-card { width: 100%; max-width: 400px; }
.rk-field-gap { margin-top: 12px; }
.rk-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.rk-stack-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 16px;
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, monospace;
  color: var(--rk-muted);
  background: ${isDark ? "#0f172a" : "#f1f5f9"};
  border-bottom: 1px solid var(--rk-line);
}
.rk-stack-bar strong { color: var(--rk-ink); font-weight: 600; }
`.trim();

  const frameworkFlavor = (() => {
    switch (styleCfg.framework) {
      case "bootstrap":
        return `
/* Preset Bootstrap 5 */
body { background: ${isDark ? "#0d1117" : "#f4f6f9"}; }
.rk-navbar, .navbar {
  background: ${isDark ? "#020617" : "#212529"};
  color: #f8f9fa;
  border-bottom: 3px solid var(--rk-primary);
  border-radius: 0;
}
.rk-navbar .rk-brand { color: #ffffff; letter-spacing: -0.01em; }
.rk-navbar .rk-nav-links { color: #cbd5e1; }
.card, .rk-card {
  border-radius: 6px;
  border-color: ${isDark ? "#2d3748" : "#dee2e6"};
  border-top: 3px solid color-mix(in srgb, var(--rk-primary) 55%, ${isDark ? "#1e293b" : "#dee2e6"});
  box-shadow: 0 2px 4px rgba(15,23,42,${isDark ? "0.28" : "0.06"});
}
.rk-btn, .btn { border-radius: 5px; letter-spacing: 0.01em; }
.rk-btn-secondary, .btn-outline-secondary { border-width: 1.5px; }
.rk-input, .form-control { border-radius: 5px; border-color: ${isDark ? "#334155" : "#ced4da"}; }
.table-striped tbody tr:nth-of-type(odd) td, .rk-table tbody tr:nth-of-type(odd) td {
  background: ${isDark ? "rgba(30,41,59,0.5)" : "#f8f9fa"};
}
.rk-table th, .table th {
  text-transform: uppercase;
  font-size: 11px;
  letter-spacing: 0.04em;
  border-bottom-width: 2px;
}
`;
      case "bulma":
        return `
/* Preset Bulma CSS */
body { background: ${isDark ? "#0b1220" : "#fafafa"}; }
.rk-navbar, .navbar {
  background: ${isDark ? "#111827" : "#ffffff"};
  border-bottom: 2px solid #00d1b2;
  box-shadow: 0 2px 10px -4px rgba(15,23,42,${isDark ? "0.45" : "0.14"});
}
.box, .rk-card {
  border: 1px solid ${isDark ? "#1f2937" : "#ededed"};
  border-radius: 8px;
  box-shadow: 0 0.5em 1em -0.125em rgba(10,10,10,${isDark ? "0.35" : "0.08"}), 0 0 0 1px rgba(10,10,10,0.02);
  padding: 20px;
}
.rk-btn, .button {
  border-radius: 4px;
  padding: 9px 18px;
  font-weight: 600;
}
.rk-btn-secondary, .button.is-light {
  background: ${isDark ? "#1e293b" : "#f5f5f5"};
  border-color: transparent;
}
.rk-input, .input {
  border-radius: 4px;
  box-shadow: inset 0 0.0625em 0.125em rgba(10,10,10,0.05);
}
.rk-table td, .table td, .rk-table th, .table th { padding: 12px 16px; }
.rk-table tbody tr:hover td, .table tbody tr:hover td {
  background: ${isDark ? "rgba(0,209,178,0.08)" : "rgba(0,209,178,0.06)"};
}
`;
      case "pico":
        return `
/* Preset Pico CSS (Classless) */
body {
  background: ${isDark ? "#11191f" : "#ffffff"};
  line-height: 1.65;
  font-size: 15px;
}
.rk-navbar {
  background: transparent;
  border-bottom: 1px solid ${isDark ? "#24333e" : "#d5dce2"};
  padding: 16px 22px;
}
.rk-card {
  background: ${isDark ? "#141e26" : "#fbfcfd"};
  border: 1px solid ${isDark ? "#24333e" : "#d5dce2"};
  border-radius: 6px;
  box-shadow: none;
  padding: 24px;
}
.rk-btn-primary {
  border-radius: 6px;
  padding: 11px 20px;
  font-weight: 500;
}
.rk-btn-secondary, .secondary {
  background: ${isDark ? "#1f2d38" : "#eef1f4"};
  color: var(--rk-ink);
  border-color: ${isDark ? "#334756" : "#cfd6dd"};
}
.rk-input {
  border-radius: 6px;
  padding: 11px 14px;
  border-color: ${isDark ? "#334756" : "#c5cfd8"};
}
.rk-table th, .rk-table td { padding: 13px 16px; border-bottom-color: ${isDark ? "#24333e" : "#e5e9ee"}; }
`;
      case "custom":
        return `
/* Mode Custom CSS (Design Tokens Penuh) */
body {
  background-image: radial-gradient(${isDark ? "#1e293b" : "#cbd5e1"} 0.8px, transparent 0.8px);
  background-size: 20px 20px;
}
.rk-navbar {
  border-left: 4px solid var(--rk-primary);
  border-bottom: 1px dashed var(--rk-line);
}
.rk-card {
  border: 1.5px dashed color-mix(in srgb, var(--rk-primary) 42%, var(--rk-line));
  box-shadow: 4px 4px 0 color-mix(in srgb, var(--rk-primary) 12%, transparent);
}
.rk-meta-label, .rk-label {
  font-family: ui-monospace, SFMono-Regular, monospace;
  text-transform: uppercase;
  font-size: 11px;
  letter-spacing: 0.05em;
}
.rk-btn-primary {
  box-shadow: 0 3px 0 color-mix(in srgb, var(--rk-primary) 55%, #0f172a);
}
${styleCfg.customCss || ""}
`;
      case "tailwind":
      default:
        return `
/* Preset Tailwind CSS v4 */
.rk-navbar {
  background: ${isDark ? "rgba(15,23,42,0.92)" : "rgba(255,255,255,0.95)"};
  border-bottom: 1px solid var(--rk-line);
}
.rk-card {
  border-radius: var(--rk-radius);
  box-shadow: 0 1px 2px rgba(15,23,42,${isDark ? "0.28" : "0.04"}), 0 1px 3px rgba(15,23,42,${isDark ? "0.2" : "0.03"});
}
.rk-btn-primary {
  box-shadow: 0 1px 2px color-mix(in srgb, var(--rk-primary) 35%, transparent);
}
.rk-kpi-value { letter-spacing: -0.025em; }
`;
    }
  })();

  const userExtra =
    styleCfg.framework !== "custom" && styleCfg.customCss?.trim()
      ? `\n/* Override CSS Tambahan */\n${styleCfg.customCss.trim()}\n`
      : "";

  return `${baseTokens}\n${frameworkFlavor}${userExtra}`;
}

