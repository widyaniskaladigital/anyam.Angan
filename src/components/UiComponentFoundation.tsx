import React, { useEffect, useMemo, useState } from "react";
import { useI18n } from "../lib/i18nContext";
import {
  BookOpen,
  Code2,
  Copy,
  FileCode,
  Palette,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type {
  UiReusableCategory,
  UiReusableComponent,
  UiStyleConfig,
} from "../types/studio";
import {
  exportUiComponentDocMarkdown,
  renderComponentTemplate,
  toPascalCase,
} from "../lib/uiComponentLibrary";
import {
  adaptMarkupForCssFramework,
  CSS_FRAMEWORKS,
} from "../lib/uiFrameworkStyles";
import {
  buildComponentCodeForFramework,
  buildStackPreviewStripHtml,
  buildStackPreviewStylesheet,
  FRONTEND_FRAMEWORKS,
  resolveFrontendFramework,
} from "../lib/frontendFrameworks";
import { StudioMonacoEditor } from "./StudioMonacoEditor";

interface UiComponentFoundationProps {
  components: UiReusableComponent[];
  styleConfig: UiStyleConfig;
  previewTheme?: "light" | "dark";
  onChangeComponents: (next: UiReusableComponent[]) => void;
  onChangeStyleConfig: (next: UiStyleConfig) => void;
}

const CATEGORIES: Array<{ id: "all" | UiReusableCategory; label: string }> = [
  { id: "all", label: "Semua" },
  { id: "layout", label: "Layout" },
  { id: "navigation", label: "Navigasi" },
  { id: "data-display", label: "Data & KPI" },
  { id: "form", label: "Form" },
  { id: "auth", label: "Auth / Login" },
  { id: "feedback", label: "Feedback" },
  { id: "custom", label: "Kustom" },
];

type DetailTab = "preview" | "docs" | "html" | "fwcode" | "css";

export function UiComponentFoundation({
  components,
  styleConfig,
  previewTheme = "light",
  onChangeComponents,
  onChangeStyleConfig,
}: UiComponentFoundationProps) {
  const { t } = useI18n();
  const [selectedId, setSelectedId] = useState<string>(components[0]?.id ?? "");
  const [category, setCategory] = useState<"all" | UiReusableCategory>("all");
  const [search, setSearch] = useState("");
  const [detailTab, setDetailTab] = useState<DetailTab>("preview");
  const [mobilePane, setMobilePane] = useState<"list" | "preview">("preview");
  const [newCompName, setNewCompName] = useState("");
  const [previewModeOverride, setPreviewModeOverride] = useState<"light" | "dark" | null>(null);
  const effectivePreviewTheme = previewModeOverride ?? previewTheme;

  useEffect(() => {
    setPreviewModeOverride(null);
  }, [previewTheme]);

  const frontendFwId = resolveFrontendFramework(styleConfig);
  const frontendMeta = FRONTEND_FRAMEWORKS[frontendFwId];
  const cssMeta = CSS_FRAMEWORKS[styleConfig.framework];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return components.filter((c) => {
      if (category !== "all" && c.category !== category) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      );
    });
  }, [components, category, search]);

  const activeComp =
    components.find((c) => c.id === selectedId) ?? filtered[0] ?? components[0] ?? null;

  const frameworkCss = useMemo(
    () => buildStackPreviewStylesheet(styleConfig, effectivePreviewTheme),
    [styleConfig, effectivePreviewTheme]
  );

  const previewDoc = useMemo(() => {
    if (!activeComp) return "";
    const rendered = renderComponentTemplate(activeComp, {}, styleConfig.framework);
    const strip = buildStackPreviewStripHtml(
      styleConfig,
      `${activeComp.name}.${frontendMeta.compExt}`
    );
    return `<!doctype html><html lang="id"><head><meta charset="utf-8"><style>${frameworkCss.replace(
      /<\/style/gi,
      "<\\/style"
    )}\n${(activeComp.baseCss || "").replace(
      /<\/style/gi,
      "<\\/style"
    )}\nhtml,body{margin:0;overflow-x:auto;}.rk-preview-stage{padding:20px;min-width:520px;box-sizing:border-box;}.rk-nav,.rk-navbar,header nav{white-space:nowrap;}</style></head><body>${strip}<div class="rk-preview-stage">${rendered}</div></body></html>`;
  }, [activeComp, frameworkCss, styleConfig, frontendMeta.compExt]);

  const adaptedHtmlCode = useMemo(() => {
    if (!activeComp) return "";
    return adaptMarkupForCssFramework(activeComp.baseHtml, styleConfig.framework, "html");
  }, [activeComp, styleConfig.framework]);

  const fwComponentCode = useMemo(() => {
    if (!activeComp) return "";
    return buildComponentCodeForFramework(activeComp, frontendFwId, styleConfig.framework);
  }, [activeComp, frontendFwId, styleConfig.framework]);

  const updateActive = (patch: Partial<UiReusableComponent>) => {
    if (!activeComp) return;
    onChangeComponents(
      components.map((c) => (c.id === activeComp.id ? { ...c, ...patch } : c))
    );
  };

  const handleAddComponent = () => {
    const raw = newCompName.trim();
    if (!raw) return;
    const compName = toPascalCase(raw);
    const id = `uic_${Date.now().toString(36)}`;
    const next: UiReusableComponent = {
      id,
      name: compName,
      category: "custom",
      description: `Komponen reusable ${compName} siap dipakai di GrapesJS dan diekspor ke ${frontendMeta.shortLabel}.`,
      documentation: `Gunakan komponen **${compName}** sebagai blok standar di halaman proyek Anda. Sesuaikan prop \`title\` dan \`description\` sesuai kebutuhan.`,
      props: [
        { name: "title", type: "string", defaultValue: raw, required: true, description: "Judul utama komponen." },
        { name: "description", type: "string", defaultValue: "Keterangan komponen reusable.", required: false, description: "Deskripsi singkat." },
      ],
      baseHtml: `<section class="rk-card">\n  <h3 class="rk-title">{{title}}</h3>\n  <p class="rk-subtitle">{{description}}</p>\n</section>`,
      baseCss: ``,
      baseTsx: `import React from "react";\n\nexport function ${compName}({ title = ${JSON.stringify(raw)}, description = "Keterangan komponen reusable." }: { title?: string; description?: string }) {\n  return (\n    <section className="rk-card">\n      <h3 className="rk-title">{title}</h3>\n      <p className="rk-subtitle">{description}</p>\n    </section>\n  );\n}\n`,
    };
    onChangeComponents([...components, next]);
    setSelectedId(id);
    setNewCompName("");
    setDetailTab("preview");
  };

  const handleDuplicate = (comp: UiReusableComponent) => {
    const id = `uic_${Date.now().toString(36)}`;
    const copy: UiReusableComponent = {
      ...comp,
      id,
      name: `${comp.name}Copy`,
    };
    onChangeComponents([...components, copy]);
    setSelectedId(id);
  };

  const handleDelete = (id: string) => {
    if (components.length <= 1) return;
    const next = components.filter((c) => c.id !== id);
    onChangeComponents(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id ?? "");
    }
  };

  const isReactFamily = frontendFwId === "react-vite" || frontendFwId === "nextjs";

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#F7F8FA]">
      {/* Compact Design Token Bar (Framework selectors live once in parent header) */}
      <div className="h-10 px-4 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-4 overflow-x-auto">
        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F172A]">
            <Palette className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>{t.studio.uiTokensLabel}</span>
          </div>

          <label className="flex items-center gap-1.5 text-xs text-[#475569]">
            <span>{t.studio.uiAccentLabel}</span>
            <input
              type="color"
              aria-label="Warna aksen utama"
              value={styleConfig.primaryColor}
              onChange={(e) =>
                onChangeStyleConfig({
                  ...styleConfig,
                  primaryColor: e.target.value,
                })
              }
              className="w-6 h-6 p-0 border border-[#E2E8F0] rounded cursor-pointer bg-transparent"
            />
          </label>

          <div className="flex items-center gap-0.5 p-0.5 bg-[#F1F5F9] rounded-md">
            {(
              [
                { id: "sharp", label: "Tajam" },
                { id: "rounded", label: "Sedang" },
                { id: "soft", label: "Lembut" },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() =>
                  onChangeStyleConfig({ ...styleConfig, borderRadius: r.id })
                }
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                  styleConfig.borderRadius === r.id
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        <span className="text-[11px] text-[#64748B] whitespace-nowrap shrink-0 flex items-center gap-1.5">
          <span
            className="w-2 h-2 rounded-full inline-block shrink-0"
            style={{ backgroundColor: frontendMeta.ecosystemAccent }}
          />
          <span>
            {frontendMeta.label} + {cssMeta.shortLabel} · {components.length} komponen reusable
          </span>
        </span>
      </div>

      {/* Mobile Pane Switcher for Component Foundation */}
      <div
        role="tablist"
        aria-label="Panel Komponen Mobile"
        className="lg:hidden h-9 shrink-0 px-2 border-b border-[#E2E8F0] bg-[#F8FAFC] grid grid-cols-2 items-center gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "list"}
          onClick={() => setMobilePane("list")}
          className={`h-6.5 px-2 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap ${
            mobilePane === "list"
              ? "bg-white text-[#1D4ED8] shadow-xs font-semibold"
              : "text-[#64748B]"
          }`}
        >
          Daftar ({components.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "preview"}
          onClick={() => setMobilePane("preview")}
          className={`h-6.5 px-2 rounded text-[11.5px] font-medium transition-colors whitespace-nowrap ${
            mobilePane === "preview"
              ? "bg-white text-[#1D4ED8] shadow-xs font-semibold"
              : "text-[#64748B]"
          }`}
        >
          Pratinjau &amp; Docs
        </button>
      </div>

      {/* Main Split: Library List | Preview / Docs / Code */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Left: Reusable Component Library */}
        <aside
          className={`${
            mobilePane === "list" ? "flex flex-1 min-h-0" : "hidden"
          } lg:flex lg:flex-none w-full lg:w-[252px] xl:w-[264px] 2xl:w-[288px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-white flex-col`}
        >
          <div className="p-3 border-b border-[#E2E8F0] space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari komponen..."
                aria-label="Cari komponen reusable"
                className="w-full h-8 pl-8 pr-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
              />
            </div>
            <select
              aria-label="Filter kategori komponen"
              value={category}
              onChange={(e) => setCategory(e.target.value as "all" | UiReusableCategory)}
              className="w-full h-7 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filtered.map((c) => {
              const selected = activeComp?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(c.id);
                    setMobilePane("preview");
                  }}
                  className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                    selected
                      ? "bg-[#EFF6FF] border-[#BFDBFE]"
                      : "border-transparent hover:bg-[#F8FAFC]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold truncate ${
                        selected ? "text-[#1D4ED8]" : "text-[#0F172A]"
                      }`}
                    >
                      {c.name}
                    </span>
                    <span className="text-[10.5px] text-[#64748B] shrink-0">
                      {c.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] line-clamp-1 mt-0.5">
                    {c.description}
                  </p>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="p-4 text-center text-xs text-[#64748B]">
                Tidak ada komponen yang cocok.
              </div>
            )}
          </div>

          <div className="p-2.5 border-t border-[#E2E8F0] flex gap-1.5">
            <input
              type="text"
              value={newCompName}
              onChange={(e) => setNewCompName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddComponent()}
              placeholder="Komponen baru..."
              aria-label="Nama komponen reusable baru"
              className="flex-1 min-w-0 h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
            />
            <button
              type="button"
              onClick={handleAddComponent}
              aria-label="Tambah komponen reusable"
              className="h-8 px-2.5 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </aside>

        {/* Right: Active Component Preview / Docs / Templates */}
        <section
          className={`${
            mobilePane === "preview" ? "flex" : "hidden"
          } lg:flex flex-1 min-w-0 min-h-0 flex-col bg-[#F7F8FA]`}
        >
          {activeComp ? (
            <>
              <div className="px-3.5 sm:px-4 py-2.5 bg-white border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#0F172A]">
                    <span className="truncate">{activeComp.name}</span>
                    <span className="text-[#CBD5E1]">·</span>
                    <span className="text-xs font-normal text-[#64748B]">
                      {activeComp.props.length} props
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] truncate mt-0.5 max-w-md">
                    {activeComp.description}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-0.5 sm:pb-0">
                  <div className="flex items-center gap-0.5 p-0.5 bg-[#F1F5F9] rounded-md shrink-0">
                    {(
                      [
                        { id: "preview", label: t.studio.uiPreviewTab, icon: BookOpen },
                        { id: "docs", label: t.studio.uiDocsTab, icon: FileCode },
                        { id: "html", label: "HTML", icon: Code2 },
                        { id: "fwcode", label: frontendMeta.compTabLabel, icon: Code2 },
                        { id: "css", label: "CSS", icon: Palette },
                      ] as const
                    ).map((t) => {
                      const Icon = t.icon;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setDetailTab(t.id)}
                          className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1 whitespace-nowrap ${
                            detailTab === t.id
                              ? "bg-white text-[#0F172A] shadow-xs"
                              : "text-[#64748B] hover:text-[#0F172A]"
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>{t.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    aria-label={`Duplikat ${activeComp.name}`}
                    onClick={() => handleDuplicate(activeComp)}
                    className="h-8 w-8 rounded-md border border-[#E2E8F0] hover:bg-[#F8FAFC] flex items-center justify-center text-[#475569]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={components.length <= 1}
                    aria-label={`Hapus ${activeComp.name}`}
                    onClick={() => handleDelete(activeComp.id)}
                    className="h-8 w-8 rounded-md border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] flex items-center justify-center text-[#DC2626] disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-auto">
                {detailTab === "preview" && (
                  <div className="p-3.5 sm:p-5 2xl:p-7 space-y-5 max-w-5xl 2xl:max-w-6xl mx-auto">
                    <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                      <div className="px-4 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                        <span className="flex items-center gap-1.5 font-medium text-[#0F172A]">
                          <span
                            className="w-2 h-2 rounded-full inline-block shrink-0"
                            style={{ backgroundColor: frontendMeta.ecosystemAccent }}
                          />
                          <span>
                            Pratinjau: {frontendMeta.label} + {cssMeta.label}
                          </span>
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="hidden sm:inline">{frontendMeta.routingSyntax}</span>
                          <div className="flex items-center gap-0.5 p-0.5 bg-[#E2E8F0] rounded">
                            <button
                              type="button"
                              onClick={() => setPreviewModeOverride("light")}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                effectivePreviewTheme === "light"
                                  ? "bg-white text-[#0F172A]"
                                  : "text-[#64748B]"
                              }`}
                            >
                              Terang
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewModeOverride("dark")}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                effectivePreviewTheme === "dark"
                                  ? "bg-[#0F172A] text-white"
                                  : "text-[#64748B]"
                              }`}
                            >
                              Gelap
                            </button>
                          </div>
                        </div>
                      </div>
                      <iframe
                        title={`Pratinjau ${activeComp.name}`}
                        data-testid="component-doc-preview"
                        sandbox=""
                        srcDoc={previewDoc}
                        className="w-full h-[290px] border-0 bg-[#F8FAFC]"
                      />
                    </div>

                    <div className="bg-white border border-[#E2E8F0] rounded-xl p-5 space-y-3">
                      <h3 className="text-sm font-semibold text-[#0F172A]">
                        Dokumentasi &amp; Kontrak Props
                      </h3>
                      <p className="text-xs text-[#475569] leading-relaxed">
                        {activeComp.documentation}
                      </p>

                      <div className="pt-1 overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                              <th className="py-2 pr-4 font-semibold">Prop</th>
                              <th className="py-2 pr-4 font-semibold">Tipe</th>
                              <th className="py-2 pr-4 font-semibold">Wajib</th>
                              <th className="py-2 pr-4 font-semibold">Default</th>
                              <th className="py-2 font-semibold">Keterangan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F1F5F9]">
                            {activeComp.props.map((p) => (
                              <tr key={p.name}>
                                <td className="py-2 pr-4 font-mono text-[#0F172A]">
                                  {p.name}
                                </td>
                                <td className="py-2 pr-4 font-mono text-[#2563EB]">
                                  {p.type}
                                </td>
                                <td className="py-2 pr-4 text-[#475569]">
                                  {p.required ? "Ya" : "Opsional"}
                                </td>
                                <td className="py-2 pr-4 font-mono text-[#475569]">
                                  {p.defaultValue || "-"}
                                </td>
                                <td className="py-2 text-[#64748B]">
                                  {p.description || "-"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {detailTab === "docs" && (
                  <div className="h-full flex flex-col">
                    <div className="px-4 py-2 bg-[#0B1220] text-[#94A3B8] text-[11px] flex items-center justify-between border-b border-[#1E293B]">
                      <span className="font-mono">
                        docs/components/{activeComp.name}.md
                      </span>
                      <span>Diekspor otomatis ke Blueprint .zip</span>
                    </div>
                    <div className="flex-1 min-h-[360px]">
                      <StudioMonacoEditor
                        value={exportUiComponentDocMarkdown(activeComp)}
                        onChange={(val) => {
                          const match = val.match(/## Panduan Penggunaan\n([\s\S]*?)(\n## |$)/);
                          if (match?.[1]) {
                            updateActive({ documentation: match[1].trim() });
                          }
                        }}
                        language="markdown"
                        ariaLabel={`Dokumentasi ${activeComp.name}`}
                      />
                    </div>
                  </div>
                )}

                {detailTab === "html" && (
                  <div className="h-full flex flex-col">
                    <div className="px-4 py-2 bg-[#0B1220] text-[#94A3B8] text-[11px] flex items-center justify-between border-b border-[#1E293B]">
                      <span className="font-mono">
                        {activeComp.name}.{cssMeta.id}.html
                      </span>
                      <span>
                        Kelas otomatis menyesuaikan {cssMeta.label} · Gunakan {"{{propName}}"}
                      </span>
                    </div>
                    <div className="flex-1 min-h-[360px]">
                      <StudioMonacoEditor
                        value={adaptedHtmlCode}
                        onChange={(val) => updateActive({ baseHtml: val })}
                        language="html"
                        ariaLabel={`Base HTML ${activeComp.name}`}
                      />
                    </div>
                  </div>
                )}

                {detailTab === "fwcode" && (
                  <div className="h-full flex flex-col">
                    <div className="px-4 py-2 bg-[#0B1220] text-[#94A3B8] text-[11px] flex items-center justify-between border-b border-[#1E293B]">
                      <span className="font-mono">
                        {frontendMeta.compDir}/{activeComp.name}.{frontendMeta.compExt}
                      </span>
                      <span>
                        {frontendMeta.shortLabel} + {cssMeta.shortLabel} ·{" "}
                        {isReactFamily
                          ? "Bisa disunting langsung"
                          : `Dihasilkan otomatis dari template`}
                      </span>
                    </div>
                    <div className="flex-1 min-h-[360px]">
                      <StudioMonacoEditor
                        value={fwComponentCode}
                        readOnly={!isReactFamily}
                        onChange={(val) => {
                          if (isReactFamily) updateActive({ baseTsx: val });
                        }}
                        language={frontendMeta.monacoLang}
                        ariaLabel={`Kode ${frontendMeta.label} ${activeComp.name}`}
                      />
                    </div>
                  </div>
                )}

                {detailTab === "css" && (
                  <div className="h-full grid grid-cols-1 xl:grid-cols-2 min-h-[420px]">
                    <div className="flex flex-col border-r border-[#1E293B]">
                      <div className="px-4 py-2 bg-[#0B1220] text-[#94A3B8] text-[11px] border-b border-[#1E293B] font-mono">
                        {activeComp.name}.css (khusus komponen)
                      </div>
                      <div className="flex-1 min-h-[300px]">
                        <StudioMonacoEditor
                          value={activeComp.baseCss}
                          onChange={(val) => updateActive({ baseCss: val })}
                          language="css"
                          ariaLabel={`CSS komponen ${activeComp.name}`}
                        />
                      </div>
                    </div>
                    <div className="flex flex-col">
                      <div className="px-4 py-2 bg-[#0B1220] text-[#94A3B8] text-[11px] border-b border-[#1E293B] font-mono">
                        design-system-custom.css ({cssMeta.shortLabel} global)
                      </div>
                      <div className="flex-1 min-h-[300px]">
                        <StudioMonacoEditor
                          value={styleConfig.customCss || ""}
                          onChange={(val) =>
                            onChangeStyleConfig({ ...styleConfig, customCss: val })
                          }
                          language="css"
                          ariaLabel="CSS global custom proyek"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-xs text-[#64748B]">
              Pilih atau buat komponen reusable pertama untuk membangun landasan desain proyek.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
