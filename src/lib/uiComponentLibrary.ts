import type {
  CssFramework,
  DbmlSchema,
  MockDatasets,
  UiPage,
  UiReusableComponent,
  UiStyleConfig,
} from "../types/studio";
import { adaptMarkupForCssFramework } from "./uiFrameworkStyles";

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function toPascalCase(str: string): string {
  return (
    str
      .split(/[^a-zA-Z0-9]+/)
      .filter(Boolean)
      .map((s) => s[0].toUpperCase() + s.slice(1))
      .join("") || "Component"
  );
}

/**
 * Replaces `{{propName}}` tokens with escaped default prop values.
 */
export function renderComponentTemplate(
  component: UiReusableComponent,
  overrides: Record<string, string> = {},
  cssFramework?: CssFramework
): string {
  let html = component.baseHtml || "";
  for (const prop of component.props) {
    const val = overrides[prop.name] ?? prop.defaultValue ?? "";
    const token = new RegExp(`\\{\\{\\s*${prop.name}\\s*\\}\\}`, "g");
    html = html.replace(token, escapeHtml(val));
  }
  return cssFramework ? adaptMarkupForCssFramework(html, cssFramework, "html") : html;
}

/**
 * Generates clean, documented Markdown for a single reusable component.
 */
export function exportUiComponentDocMarkdown(comp: UiReusableComponent): string {
  const propRows =
    comp.props.length > 0
      ? comp.props
          .map(
            (p) =>
              `| \`${p.name}\` | \`${p.type}\` | ${p.required ? "Ya" : "Opsional"} | \`${p.defaultValue || "-"}\` | ${p.description || "-"} |`
          )
          .join("\n")
      : "| *(tidak ada prop)* | - | - | - | - |";

  return `# ${comp.name}

> Kategori: **${comp.category}**

${comp.description}

## Panduan Penggunaan
${comp.documentation}

## Daftar Props
| Nama | Tipe | Wajib | Nilai Default | Keterangan |
| --- | --- | --- | --- | --- |
${propRows}

## Contoh Kode React (TSX)
\`\`\`tsx
${comp.baseTsx.trim()}
\`\`\`

## Base Template HTML
\`\`\`html
${comp.baseHtml.trim()}
\`\`\`
`;
}

/**
 * Builds the default reusable UI component foundation tailored to the project name & tables.
 */
export function createDefaultUiComponents(
  projectName = "Aplikasi Bisnis",
  tableNames: string[] = []
): UiReusableComponent[] {
  const safeProj = projectName.trim() || "Aplikasi Bisnis";
  const mainTable = tableNames[0] || "orders";

  return [
    {
      id: "uic_navbar",
      name: "AppShellNavbar",
      category: "navigation",
      description: "Bilahan navigasi atas konsisten dengan merek, tautan halaman, dan tombol aksi utama.",
      documentation:
        "Letakkan komponen ini di bagian paling atas setiap halaman terproteksi. Gunakan maksimal 4–5 tautan utama satu baris agar tetap rapi di desktop maupun tablet.",
      tags: ["header", "navigation", "shell"],
      props: [
        { name: "brand", type: "string", defaultValue: safeProj, required: true, description: "Nama aplikasi atau produk." },
        { name: "primaryAction", type: "string", defaultValue: "Masuk", required: false, description: "Label tombol utama di kanan." },
        { name: "actionHref", type: "string", defaultValue: "/login", required: false, description: "Route tujuan tombol utama." },
      ],
      baseHtml: `<header class="rk-navbar">
  <span class="rk-brand">{{brand}}</span>
  <nav class="rk-nav-links">
    <a href="#dashboard">Dashboard</a>
    <a href="#data">Data Utama</a>
    <a href="#laporan">Laporan</a>
    <a href="#pengaturan">Pengaturan</a>
  </nav>
  <a href="{{actionHref}}" class="rk-btn rk-btn-primary">{{primaryAction}}</a>
</header>`,
      baseCss: `.rk-navbar { min-height: 56px; }`,
      baseTsx: `import React from "react";

export interface AppShellNavbarProps {
  brand?: string;
  primaryAction?: string;
  onAction?: () => void;
}

export function AppShellNavbar({
  brand = ${JSON.stringify(safeProj)},
  primaryAction = "Keluar",
  onAction,
}: AppShellNavbarProps) {
  return (
    <header className="rk-navbar">
      <span className="rk-brand">{brand}</span>
      <nav className="rk-nav-links" aria-label="Navigasi Utama">
        <a href="/">Dashboard</a>
        <a href="/${mainTable}">Data ${toPascalCase(mainTable)}</a>
        <a href="/login">Akun</a>
      </nav>
      <button type="button" onClick={onAction} className="rk-btn rk-btn-primary">
        {primaryAction}
      </button>
    </header>
  );
}`,
    },
    {
      id: "uic_kpi",
      name: "MetricKpiCard",
      category: "data-display",
      description: "Kartu indikator kinerja tunggal dengan angka tabular sejajar dan keterangan tren.",
      documentation:
        "Gunakan dalam grid 3 atau 4 kolom untuk menampilkan metrik ringkasan seperti total transaksi, nilai omzet, atau antrean tertunda. Angka menggunakan tabular-nums agar kolom tetap sejajar.",
      tags: ["kpi", "stats", "metric"],
      props: [
        { name: "label", type: "string", defaultValue: "Total Rekaman", required: true, description: "Judul indikator." },
        { name: "value", type: "string", defaultValue: "1.248", required: true, description: "Nilai utama angka." },
        { name: "helper", type: "string", defaultValue: "+12% dibanding bulan lalu", required: false, description: "Keterangan konteks tren." },
      ],
      baseHtml: `<div class="rk-card">
  <div class="rk-meta-label">{{label}}</div>
  <div class="rk-kpi-value">{{value}}</div>
  <p class="rk-subtitle">{{helper}}</p>
</div>`,
      baseCss: `.rk-kpi-value { letter-spacing: -0.02em; }`,
      baseTsx: `import React from "react";

export interface MetricKpiCardProps {
  label: string;
  value: string | number;
  helper?: string;
}

export function MetricKpiCard({ label, value, helper }: MetricKpiCardProps) {
  return (
    <article className="rk-card">
      <div className="rk-meta-label">{label}</div>
      <div className="rk-kpi-value">{value}</div>
      {helper ? <p className="rk-subtitle">{helper}</p> : null}
    </article>
  );
}`,
    },
    {
      id: "uic_table",
      name: "DataTableSmart",
      category: "data-display",
      description: "Tabel data responsif siap pakai untuk menampilkan baris tabel DBML dan Mock Data.",
      documentation:
        "Ideal untuk daftar transaksi, inventaris, atau pengguna. Sertakan judul tabel, kolom ringkas, dan dukungan scroll horizontal pada layar sempit.",
      tags: ["table", "crud", "grid"],
      props: [
        { name: "title", type: "string", defaultValue: `Daftar ${toPascalCase(mainTable)}`, required: true, description: "Judul blok tabel." },
        { name: "meta", type: "string", defaultValue: `Sumber: ${mainTable}`, required: false, description: "Informasi sumber data." },
      ],
      baseHtml: `<section class="rk-card rk-stack">
  <div class="rk-row-between">
    <div>
      <h3 class="rk-title">{{title}}</h3>
      <p class="rk-subtitle">{{meta}}</p>
    </div>
    <button type="button" class="rk-btn rk-btn-primary">Tambah Data</button>
  </div>
  <div class="rk-table-wrap">
    <table class="rk-table">
      <thead>
        <tr><th>ID</th><th>Kode</th><th>Status</th><th>Nilai</th></tr>
      </thead>
      <tbody>
        <tr><td>1</td><td>REF-1001</td><td>Aktif</td><td>1.250.000</td></tr>
        <tr><td>2</td><td>REF-1002</td><td>Diproses</td><td>890.000</td></tr>
        <tr><td>3</td><td>REF-1003</td><td>Selesai</td><td>2.410.000</td></tr>
      </tbody>
    </table>
  </div>
</section>`,
      baseCss: `.rk-table-wrap { margin-top: 4px; }`,
      baseTsx: `import React from "react";

export interface DataTableSmartProps {
  title: string;
  rows: Array<Record<string, unknown>>;
  onAdd?: () => void;
}

export function DataTableSmart({ title, rows, onAdd }: DataTableSmartProps) {
  const columns = rows[0] ? Object.keys(rows[0]).slice(0, 6) : ["id", "status"];
  return (
    <section className="rk-card rk-stack">
      <div className="rk-row-between">
        <h3 className="rk-title">{title}</h3>
        {onAdd ? (
          <button type="button" onClick={onAdd} className="rk-btn rk-btn-primary">
            Tambah Data
          </button>
        ) : null}
      </div>
      <div className="rk-table-wrap">
        <table className="rk-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={idx}>
                {columns.map((col) => (
                  <td key={col}>{String(row[col] ?? "-")}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}`,
    },
    {
      id: "uic_toolbar",
      name: "FilterToolbar",
      category: "layout",
      description: "Baris pencarian cepat, filter status, dan tombol aksi ekspor data.",
      documentation:
        "Tempatkan tepat di atas DataTableSmart atau Grid Kartu untuk mempermudah pencarian dan penyaringan sisi klien.",
      tags: ["search", "filter", "toolbar"],
      props: [
        { name: "placeholder", type: "string", defaultValue: "Cari kode, nama, atau status...", required: false, description: "Teks bantu kolom pencarian." },
        { name: "ctaLabel", type: "string", defaultValue: "Ekspor CSV", required: false, description: "Label tombol sekunder." },
      ],
      baseHtml: `<div class="rk-card rk-toolbar">
  <input type="search" class="rk-input" style="flex:1; min-width:200px;" placeholder="{{placeholder}}" />
  <select class="rk-input" style="width:170px;">
    <option>Semua Status</option>
    <option>Aktif</option>
    <option>Selesai</option>
  </select>
  <button type="button" class="rk-btn rk-btn-secondary">{{ctaLabel}}</button>
</div>`,
      baseCss: `.rk-toolbar { padding: 12px 16px; }`,
      baseTsx: `import React from "react";

export interface FilterToolbarProps {
  query: string;
  onQueryChange: (next: string) => void;
  ctaLabel?: string;
  onCtaClick?: () => void;
}

export function FilterToolbar({
  query,
  onQueryChange,
  ctaLabel = "Ekspor CSV",
  onCtaClick,
}: FilterToolbarProps) {
  return (
    <div className="rk-card rk-toolbar">
      <input
        type="search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Cari kode, nama, atau status..."
        className="rk-input"
      />
      {onCtaClick ? (
        <button type="button" onClick={onCtaClick} className="rk-btn rk-btn-secondary">
          {ctaLabel}
        </button>
      ) : null}
    </div>
  );
}`,
    },
    {
      id: "uic_form",
      name: "ActionEntityForm",
      category: "form",
      description: "Formulir input entitas 2 kolom dengan validasi dan tombol simpan/batal.",
      documentation:
        "Gunakan untuk halaman tambah/ubah rekaman. Setiap input wajib memiliki label eksplisit dan pesan error inline bila validasi gagal.",
      tags: ["form", "input", "validation"],
      props: [
        { name: "title", type: "string", defaultValue: "Form Input Data", required: true, description: "Judul form." },
        { name: "submitText", type: "string", defaultValue: "Simpan Data", required: false, description: "Label tombol kirim." },
      ],
      baseHtml: `<form class="rk-card rk-stack">
  <h3 class="rk-title">{{title}}</h3>
  <div class="rk-grid">
    <div class="rk-col-6">
      <label class="rk-label">Nama Lengkap / Judul</label>
      <input type="text" class="rk-input" placeholder="Masukkan nilai..." />
    </div>
    <div class="rk-col-6">
      <label class="rk-label">Status</label>
      <select class="rk-input">
        <option>Draft</option>
        <option>Aktif</option>
        <option>Selesai</option>
      </select>
    </div>
  </div>
  <div style="display:flex; justify-content:flex-end; gap:8px;">
    <button type="button" class="rk-btn rk-btn-secondary">Batal</button>
    <button type="submit" class="rk-btn rk-btn-primary">{{submitText}}</button>
  </div>
</form>`,
      baseCss: ``,
      baseTsx: `import React from "react";

export interface ActionEntityFormProps {
  title: string;
  submitText?: string;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  children?: React.ReactNode;
}

export function ActionEntityForm({
  title,
  submitText = "Simpan Data",
  onSubmit,
  children,
}: ActionEntityFormProps) {
  return (
    <form onSubmit={onSubmit} className="rk-card rk-stack">
      <h3 className="rk-title">{title}</h3>
      {children}
      <div className="rk-toolbar" style={{ justifyContent: "flex-end" }}>
        <button type="submit" className="rk-btn rk-btn-primary">
          {submitText}
        </button>
      </div>
    </form>
  );
}`,
    },
    {
      id: "uic_auth_login",
      name: "AuthLoginCard",
      category: "auth",
      description: "Kartu autentikasi masuk akun lengkap dengan input email, kata sandi, dan tautan registrasi.",
      documentation:
        "Dipakai pada halaman `/login` yang terhubung langsung ke endpoint backend `POST /api/auth/login` (JWT + Refresh Token & RBAC).",
      tags: ["auth", "login", "security"],
      props: [
        { name: "title", type: "string", defaultValue: `Masuk ke ${safeProj}`, required: true, description: "Judul form login." },
        { name: "subtitle", type: "string", defaultValue: "Gunakan email dan kata sandi terdaftar.", required: false, description: "Petunjuk masuk." },
      ],
      baseHtml: `<div class="rk-auth-wrap">
  <form class="rk-card rk-auth-card">
    <h2 class="rk-title">{{title}}</h2>
    <p class="rk-subtitle">{{subtitle}}</p>
    <div class="rk-field-gap">
      <label class="rk-label">Email</label>
      <input type="email" class="rk-input" placeholder="nama@perusahaan.id" />
    </div>
    <div class="rk-field-gap">
      <label class="rk-label">Kata Sandi</label>
      <input type="password" class="rk-input" placeholder="Masukkan kata sandi" />
    </div>
    <button type="submit" class="rk-btn rk-btn-primary rk-field-gap" style="width:100%;">Masuk</button>
  </form>
</div>`,
      baseCss: ``,
      baseTsx: `import React, { useState } from "react";

export interface AuthLoginCardProps {
  title?: string;
  onLogin: (email: string, password: string) => Promise<void>;
}

export function AuthLoginCard({
  title = ${JSON.stringify(`Masuk ke ${safeProj}`)},
  onLogin,
}: AuthLoginCardProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await onLogin(email, password);
    } catch (err) {
      setError((err as Error).message || "Email atau kata sandi tidak sesuai.");
    }
  };

  return (
    <div className="rk-auth-wrap">
      <form onSubmit={handleSubmit} className="rk-card rk-auth-card">
        <h2 className="rk-title">{title}</h2>
        <div className="rk-field-gap">
          <label htmlFor="rk-login-email" className="rk-label">Email</label>
          <input id="rk-login-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rk-input" />
        </div>
        <div className="rk-field-gap">
          <label htmlFor="rk-login-password" className="rk-label">Kata Sandi</label>
          <input id="rk-login-password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="rk-input" />
        </div>
        {error ? <p role="alert" className="rk-subtitle" style={{ color: "#DC2626", marginTop: 8 }}>{error}</p> : null}
        <button type="submit" className="rk-btn rk-btn-primary rk-field-gap" style={{ width: "100%" }}>Masuk</button>
      </form>
    </div>
  );
}`,
    },
    {
      id: "uic_empty",
      name: "StatusEmptyState",
      category: "feedback",
      description: "Tampilan keadaan kosong dengan penjelasan jelas dan tombol tindakan pertama.",
      documentation:
        "Tampilkan komponen ini ketika filter pencarian atau tabel belum mengembalikan data agar pengguna tahu langkah berikutnya.",
      tags: ["empty", "feedback", "state"],
      props: [
        { name: "title", type: "string", defaultValue: "Belum ada data", required: true, description: "Judul state kosong." },
        { name: "description", type: "string", defaultValue: "Tambahkan rekaman pertama untuk memulai.", required: false, description: "Deskripsi langkah lanjutan." },
        { name: "cta", type: "string", defaultValue: "Buat Rekaman Baru", required: false, description: "Label tombol aksi." },
      ],
      baseHtml: `<div class="rk-empty">
  <h3 class="rk-title">{{title}}</h3>
  <p class="rk-subtitle" style="margin-bottom:14px;">{{description}}</p>
  <button type="button" class="rk-btn rk-btn-primary">{{cta}}</button>
</div>`,
      baseCss: ``,
      baseTsx: `import React from "react";

export interface StatusEmptyStateProps {
  title: string;
  description?: string;
  ctaLabel?: string;
  onAction?: () => void;
}

export function StatusEmptyState({
  title,
  description,
  ctaLabel = "Buat Rekaman Baru",
  onAction,
}: StatusEmptyStateProps) {
  return (
    <div className="rk-empty">
      <h3 className="rk-title">{title}</h3>
      {description ? <p className="rk-subtitle">{description}</p> : null}
      {onAction ? (
        <button type="button" onClick={onAction} className="rk-btn rk-btn-primary rk-field-gap">
          {ctaLabel}
        </button>
      ) : null}
    </div>
  );
}`,
    },
  ];
}

/**
 * Converts a UiPage into clean HTML ready for GrapesJS initial load.
 */
export function buildPageInitialHtml(
  page: UiPage,
  mockData: MockDatasets,
  schema?: DbmlSchema,
  styleCfg?: UiStyleConfig
): string {
  if (typeof page.customHtml === "string" && page.customHtml.trim().length > 0) {
    return styleCfg?.framework
      ? adaptMarkupForCssFramework(page.customHtml, styleCfg.framework, "html")
      : page.customHtml;
  }

  const cardClass = "rk-card";

  const blocks = page.components
    .filter((c) => c.visible)
    .map((c) => {
      const spanClass =
        c.width === "half"
          ? "rk-col-6"
          : c.width === "third"
          ? "rk-col-4"
          : "rk-col-12";
      const rows = c.tableBinding ? (mockData[c.tableBinding] || []).slice(0, 4) : [];

      if (c.type === "navbar") {
        return `  <header class="rk-navbar ${spanClass}" data-block="${escapeHtml(c.id)}">
    <span class="rk-brand">${escapeHtml(c.title)}</span>
    <span class="rk-meta-label">${escapeHtml(c.subtitle || page.route)}</span>
    <button type="button" class="rk-btn rk-btn-primary">Aksi Utama</button>
  </header>`;
      }

      if (c.type === "stats") {
        return `  <div class="${spanClass} rk-grid" data-block="${escapeHtml(c.id)}">
    <div class="rk-col-4 ${cardClass}">
      <div class="rk-meta-label">Total ${escapeHtml(c.tableBinding || "Rekaman")}</div>
      <div class="rk-kpi-value">${escapeHtml(rows.length || 0)}</div>
    </div>
    <div class="rk-col-4 ${cardClass}">
      <div class="rk-meta-label">Tabel DBML</div>
      <div class="rk-kpi-value">${escapeHtml(schema?.tables.length ?? 0)}</div>
    </div>
    <div class="rk-col-4 ${cardClass}">
      <div class="rk-meta-label">Status</div>
      <div class="rk-kpi-value">Aktif</div>
    </div>
  </div>`;
      }

      if (c.type === "table" && rows.length > 0) {
        const cols = Object.keys(rows[0]).slice(0, 5);
        const headHtml = cols.map((col) => `<th>${escapeHtml(col)}</th>`).join("");
        const bodyHtml = rows
          .map(
            (r) =>
              `          <tr>${cols
                .map((col) => `<td>${escapeHtml(r[col] ?? "")}</td>`)
                .join("")}</tr>`
          )
          .join("\n");
        return `  <section class="${spanClass} ${cardClass} rk-stack" data-block="${escapeHtml(c.id)}">
    <div class="rk-row-between">
      <h3 class="rk-title">${escapeHtml(c.title)}</h3>
      <span class="rk-meta-label">${escapeHtml(c.tableBinding || "")}</span>
    </div>
    <div class="rk-table-wrap">
      <table class="rk-table">
        <thead><tr>${headHtml}</tr></thead>
        <tbody>
${bodyHtml}
        </tbody>
      </table>
    </div>
  </section>`;
      }

      if (c.type === "form") {
        const schemaTable = schema?.tables.find((t) => t.name === c.tableBinding);
        const cols = schemaTable?.columns.filter((col) => !col.pk).slice(0, 4) || [
          { name: "nama", type: "varchar" },
          { name: "status", type: "varchar" },
        ];
        const fieldsHtml = cols
          .map(
            (col) => `      <div class="rk-col-6">
        <label class="rk-label">${escapeHtml(col.name)}</label>
        <input class="rk-input" type="text" placeholder="${escapeHtml(col.name)} (${escapeHtml(col.type)})" />
      </div>`
          )
          .join("\n");
        return `  <form class="${spanClass} ${cardClass} rk-stack" data-block="${escapeHtml(c.id)}">
    <h3 class="rk-title">${escapeHtml(c.title)}</h3>
    <div class="rk-grid">
${fieldsHtml}
    </div>
    <div style="display:flex; justify-content:flex-end;">
      <button type="submit" class="rk-btn rk-btn-primary">Simpan</button>
    </div>
  </form>`;
      }

      if (c.type === "button") {
        return `  <div class="${spanClass}" style="display:flex; justify-content:flex-end;" data-block="${escapeHtml(c.id)}">
    <button type="button" class="rk-btn rk-btn-primary">${escapeHtml(c.title)}</button>
  </div>`;
      }

      return `  <section class="${spanClass} ${cardClass}" data-block="${escapeHtml(c.id)}">
    <h3 class="rk-title">${escapeHtml(c.title)}</h3>
    ${c.subtitle ? `<p class="rk-subtitle">${escapeHtml(c.subtitle)}</p>` : ""}
  </section>`;
    })
    .join("\n");

  const rawHtml = `<main class="rk-container rk-stack">
  <div class="rk-row-between">
    <div>
      <h1>${escapeHtml(page.name)}</h1>
      <p class="rk-meta-label">Route: ${escapeHtml(page.route)}</p>
    </div>
  </div>
  <div class="rk-grid">
${blocks}
  </div>
</main>`;
  return styleCfg?.framework
    ? adaptMarkupForCssFramework(rawHtml, styleCfg.framework, "html")
    : rawHtml;
}

/**
 * Generates an HTML table snippet populated with mock rows for dropping directly into GrapesJS.
 */
export function buildMockTableBlockHtml(
  tableName: string,
  rows: Array<Record<string, unknown>>,
  cssFramework?: CssFramework
): string {
  const sample = rows.slice(0, 5);
  const cols = sample[0] ? Object.keys(sample[0]).slice(0, 5) : ["id", "name", "status"];
  const thead = cols.map((c) => `<th>${escapeHtml(c)}</th>`).join("");
  const tbody =
    sample.length > 0
      ? sample
          .map(
            (r) =>
              `<tr>${cols.map((c) => `<td>${escapeHtml(r[c] ?? "")}</td>`).join("")}</tr>`
          )
          .join("")
      : `<tr>${cols.map(() => `<td>-</td>`).join("")}</tr>`;
  const raw = `<section class="rk-card rk-stack">
  <div class="rk-row-between">
    <h3 class="rk-title">Tabel ${escapeHtml(toPascalCase(tableName))}</h3>
    <span class="rk-meta-label">${escapeHtml(tableName)}</span>
  </div>
  <div class="rk-table-wrap">
    <table class="rk-table">
      <thead><tr>${thead}</tr></thead>
      <tbody>${tbody}</tbody>
    </table>
  </div>
</section>`;
  return cssFramework ? adaptMarkupForCssFramework(raw, cssFramework, "html") : raw;
}
