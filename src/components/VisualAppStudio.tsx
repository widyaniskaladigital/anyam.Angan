import React, { useEffect, useMemo, useState } from "react";
import { useI18n } from "../lib/i18nContext";
import {
  ArrowRight,
  BookOpen,
  Check,
  Code2,
  Copy,
  LayoutGrid,
  Monitor,
  Pencil,
  Play,
  Plus,
  Search,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  X,
} from "lucide-react";
import type {
  CssFramework,
  DbmlSchema,
  FrontendFramework,
  MockDatasets,
  UiPage,
  UiReusableComponent,
  UiStyleConfig,
} from "../types/studio";
import {
  StudioMonacoEditor,
  type StudioAutocompleteContext,
} from "./StudioMonacoEditor";
import { UiComponentFoundation } from "./UiComponentFoundation";
import { GrapesVisualEditor } from "./GrapesVisualEditor";
import {
  buildFrameworkStylesheet,
  CSS_FRAMEWORKS,
} from "../lib/uiFrameworkStyles";
import {
  buildPageCodeForFramework,
  buildStackPreviewStripHtml,
  buildStackPreviewStylesheet,
  FRONTEND_FRAMEWORKS,
  resolveFrontendFramework,
} from "../lib/frontendFrameworks";
import { buildPageInitialHtml } from "../lib/uiComponentLibrary";

export type VisualAppViewMode = "foundation" | "grapes" | "code";

export interface VisualAppTourDirective {
  viewMode?: VisualAppViewMode;
  pageId?: string;
  componentId?: string;
  actionTrigger?: "highlight" | "click" | "open_modal" | "submit_form" | "navigate" | "run_query";
  nonce?: number;
}

interface VisualAppStudioProps {
  projectKey: string;
  pages: UiPage[];
  schema: DbmlSchema;
  mockData: MockDatasets;
  uiComponents: UiReusableComponent[];
  styleConfig: UiStyleConfig;
  previewTheme?: "light" | "dark";
  onChangePages: (next: UiPage[]) => void;
  onChangeUiComponents: (next: UiReusableComponent[]) => void;
  onChangeStyleConfig: (next: UiStyleConfig) => void;
  onAddLiveRow?: (table: string, row: Record<string, string | number | boolean | null>) => void;
  onNextToProject: () => void;
  onOpenAi: (presetPrompt?: string) => void;
  tourPageId?: string | null;
  tourDirective?: VisualAppTourDirective | null;
}

export function VisualAppStudio({
  projectKey,
  pages,
  schema,
  mockData,
  uiComponents,
  styleConfig,
  previewTheme = "light",
  onChangePages,
  onChangeUiComponents,
  onChangeStyleConfig,
  onNextToProject,
  onOpenAi,
  tourPageId,
  tourDirective,
}: VisualAppStudioProps) {
  const { t } = useI18n();
  const [activePageId, setActivePageId] = useState<string>(pages[0]?.id ?? "");
  const [routeSearch, setRouteSearch] = useState("");
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [viewMode, setViewMode] = useState<VisualAppViewMode>("foundation");
  const [mobilePane, setMobilePane] = useState<"routes" | "editor">("editor");
  const [codeLangTab, setCodeLangTab] = useState<"html" | "css" | "page" | "json">("html");
  const [tourBanner, setTourBanner] = useState<string | null>(null);
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [modalPreviewTheme, setModalPreviewTheme] = useState<"light" | "dark" | null>(null);
  const [newPageName, setNewPageName] = useState("");
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [editingPageName, setEditingPageName] = useState("");
  const [editingPageRoute, setEditingPageRoute] = useState("");
  const effectiveModalTheme = modalPreviewTheme ?? previewTheme;

  useEffect(() => {
    setModalPreviewTheme(null);
  }, [previewTheme]);

  const frontendFwId = resolveFrontendFramework(styleConfig);
  const frontendMeta = FRONTEND_FRAMEWORKS[frontendFwId];
  const cssMeta = CSS_FRAMEWORKS[styleConfig.framework];

  useEffect(() => {
    setActivePageId(pages[0]?.id ?? "");
    setRouteSearch("");
    setJsonError(null);
    setPreviewOpen(false);
    setTourBanner(null);
  }, [projectKey]);

  // Execute live tour navigation across the 3 streamlined modes (Komponen & Docs, GrapesJS, Monaco)
  useEffect(() => {
    if (!tourDirective && !tourPageId) {
      setTourBanner(null);
      return;
    }

    if (tourDirective?.viewMode) {
      setViewMode(tourDirective.viewMode);
      if (tourDirective.viewMode === "code") {
        setCodeLangTab("page");
      }
    }

    const targetPageId = tourDirective?.pageId || tourPageId;
    if (targetPageId) {
      const match = pages.find((p) => p.id === targetPageId);
      if (match) {
        setActivePageId(match.id);
        const trigger = tourDirective?.actionTrigger || "highlight";
        if (tourDirective?.viewMode === "foundation") {
          setTourBanner(
            `Tour: Landasan Komponen Reusable & Dokumentasi (${frontendMeta.shortLabel} + ${cssMeta.shortLabel}).`
          );
        } else if (tourDirective?.viewMode === "code") {
          setTourBanner(
            `Tour: Kode ${frontendMeta.pageTabLabel} halaman "${match.name}" (${match.route}) siap disunting di Monaco.`
          );
        } else if (trigger === "open_modal") {
          setPreviewOpen(true);
          setTourBanner(`Tour: Membuka pratinjau live untuk "${match.name}" (${match.route}).`);
        } else if (trigger === "navigate" || trigger === "click" || trigger === "submit_form" || trigger === "run_query") {
          setTourBanner(`Tour: Fokus route "${match.name}" (${match.route}) di kanvas GrapesJS.`);
        } else {
          setTourBanner(null);
        }
        window.setTimeout(() => {
          const el = document.querySelector(`[data-tour-route="${match.id}"]`) as HTMLElement | null;
          el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        }, 80);
      }
    } else if (tourDirective?.viewMode === "foundation") {
      setTourBanner(
        `Tour: Landasan Komponen Reusable & Dokumentasi (${frontendMeta.shortLabel} + ${cssMeta.shortLabel}).`
      );
    } else if (tourDirective?.viewMode === "code") {
      setTourBanner(`Tour: Editor Kode Monaco (${frontendMeta.label}).`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    tourPageId,
    tourDirective?.pageId,
    tourDirective?.viewMode,
    tourDirective?.actionTrigger,
    tourDirective?.nonce,
  ]);

  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0];
  const tableNames = useMemo(() => schema.tables.map((t) => t.name), [schema.tables]);

  const filteredPages = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    if (!q) return pages;
    return pages.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.route.toLowerCase().includes(q)
    );
  }, [pages, routeSearch]);

  const columnsByTable = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const t of schema.tables) map[t.name] = t.columns.map((c) => c.name);
    return map;
  }, [schema.tables]);

  const jsonAutocomplete: StudioAutocompleteContext = useMemo(
    () => ({
      kind: "ui-json",
      tables: tableNames,
      columnsByTable,
      routes: pages.map((p) => p.route),
    }),
    [tableNames, columnsByTable, pages]
  );

  const pageCodeAutocomplete: StudioAutocompleteContext = useMemo(
    () => ({
      kind: "ui-tsx",
      tables: tableNames,
      columnsByTable,
      routes: pages.map((p) => p.route),
    }),
    [tableNames, columnsByTable, pages]
  );

  const frameworkStylesheet = useMemo(
    () => buildFrameworkStylesheet(styleConfig, effectiveModalTheme),
    [styleConfig, effectiveModalTheme]
  );

  const stackPreviewStylesheet = useMemo(
    () => buildStackPreviewStylesheet(styleConfig, effectiveModalTheme),
    [styleConfig, effectiveModalTheme]
  );

  const activeHtml = useMemo(() => {
    if (!activePage) return "";
    return buildPageInitialHtml(activePage, mockData, schema, styleConfig);
  }, [activePage, mockData, schema, styleConfig]);

  const activeCss = useMemo(() => {
    if (!activePage) return frameworkStylesheet;
    if (typeof activePage.customCss === "string" && activePage.customCss.trim()) {
      return activePage.customCss;
    }
    return frameworkStylesheet;
  }, [activePage, frameworkStylesheet]);

  const activeFrameworkPageCode = useMemo(() => {
    if (!activePage) return "";
    return buildPageCodeForFramework(
      activePage,
      pages,
      tableNames,
      frontendFwId,
      styleConfig.framework
    );
  }, [activePage, pages, tableNames, frontendFwId, styleConfig.framework]);

  const sandboxPreviewDoc = useMemo(() => {
    const strip = buildStackPreviewStripHtml(styleConfig, activePage?.route || "/");
    return `<!doctype html><html lang="id"><head><meta charset="utf-8"><style>${stackPreviewStylesheet.replace(
      /<\/style/gi,
      "<\\/style"
    )}\n${(activePage?.customCss || "").replace(
      /<\/style/gi,
      "<\\/style"
    )}</style></head><body>${strip}${activeHtml}</body></html>`;
  }, [stackPreviewStylesheet, activePage?.customCss, activePage?.route, activeHtml, styleConfig]);

  const updatePage = (pageId: string, updater: (p: UiPage) => UiPage) => {
    onChangePages(pages.map((p) => (p.id === pageId ? updater(p) : p)));
  };

  const handleJsonChange = (raw: string) => {
    if (!activePage) return;
    try {
      const parsed = JSON.parse(raw) as Partial<UiPage>;
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.components)) {
        setJsonError('Route JSON harus memiliki array "components".');
        return;
      }
      setJsonError(null);
      updatePage(activePage.id, (p) => ({
        ...p,
        name: typeof parsed.name === "string" ? parsed.name : p.name,
        route: typeof parsed.route === "string" ? parsed.route : p.route,
        components: parsed.components!,
      }));
    } catch (err) {
      setJsonError((err as Error).message);
    }
  };

  const addPage = () => {
    const trimmed = newPageName.trim();
    if (!trimmed) return;
    const slug =
      "/" +
      trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    const nextPage: UiPage = {
      id: `page_${Date.now().toString(36)}`,
      name: trimmed,
      route: slug || "/halaman",
      components: [
        {
          id: `c_${Date.now().toString(36)}`,
          type: "navbar",
          title: trimmed,
          subtitle: "Navigasi",
          width: "full",
          actionType: "navigate",
          actionTarget: pages[0]?.route || "/",
          visible: true,
        },
        {
          id: `c2_${Date.now().toString(36)}`,
          type: "table",
          title: `Data ${trimmed}`,
          tableBinding: tableNames[0],
          width: "full",
          visible: true,
        },
      ],
    };
    onChangePages([...pages, nextPage]);
    setActivePageId(nextPage.id);
    setNewPageName("");
  };

  const startEditPage = (p: UiPage) => {
    setEditingPageId(p.id);
    setEditingPageName(p.name);
    setEditingPageRoute(p.route);
  };

  const saveEditPage = () => {
    if (!editingPageId) return;
    const name = editingPageName.trim();
    if (!name) return;
    const rawRoute = editingPageRoute.trim() || "/";
    const route = rawRoute.startsWith("/") ? rawRoute : "/" + rawRoute;
    updatePage(editingPageId, (p) => ({
      ...p,
      name,
      route: route === "/" ? "/" : route.replace(/\/+$/, ""),
    }));
    setEditingPageId(null);
  };

  const duplicatePage = (p: UiPage) => {
    const copy: UiPage = {
      ...p,
      id: `page_${Date.now().toString(36)}`,
      name: `${p.name} (Salinan)`,
      route: `${p.route === "/" ? "" : p.route}-copy`,
      components: p.components.map((c, idx) => ({
        ...c,
        id: `cmp_${Date.now().toString(36)}_${idx}`,
      })),
    };
    onChangePages([...pages, copy]);
    setActivePageId(copy.id);
  };

  const deletePage = (pageId: string) => {
    if (pages.length <= 1) return;
    const remaining = pages.filter((p) => p.id !== pageId);
    onChangePages(remaining);
    if (activePageId === pageId) {
      setActivePageId(remaining[0].id);
    }
    if (editingPageId === pageId) setEditingPageId(null);
  };

  const previewWidth =
    device === "mobile" ? 390 : device === "tablet" ? 768 : 1040;

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row bg-[#F7F8FA]">
      {/* Mobile Pane Switcher — full-height focused pane on phones/tablets */}
      <div
        role="tablist"
        aria-label="Panel Visual App Mobile"
        className="lg:hidden h-10 shrink-0 px-2 border-b border-[#E2E8F0] bg-white grid grid-cols-2 items-center gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "routes"}
          onClick={() => setMobilePane("routes")}
          className={`h-7 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
            mobilePane === "routes"
              ? "bg-[#EFF6FF] text-[#1D4ED8] font-semibold"
              : "text-[#64748B] hover:text-[#0F172A]"
          }`}
        >
          Route ({pages.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "editor"}
          onClick={() => setMobilePane("editor")}
          className={`h-7 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
            mobilePane === "editor"
              ? "bg-[#EFF6FF] text-[#1D4ED8] font-semibold"
              : "text-[#64748B] hover:text-[#0F172A]"
          }`}
        >
          Editor Visual
        </button>
      </div>

      {/* Left: Single Clean Route Halaman Directory (no duplicate components/layers) */}
      <aside
        className={`${
          mobilePane === "routes" ? "flex flex-1 min-h-0" : "hidden"
        } lg:flex lg:flex-none w-full lg:w-[232px] xl:w-[244px] 2xl:w-[272px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-white flex-col`}
      >
        <div className="p-3 border-b border-[#E2E8F0] space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#0F172A]">{t.studio.uiRoutesTitle}</h2>
            <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
              {pages.length}
            </span>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2 top-1.5" />
            <input
              type="search"
              value={routeSearch}
              onChange={(e) => setRouteSearch(e.target.value)}
              placeholder="Cari route..."
              aria-label="Cari route halaman"
              className="w-full h-7 pl-7 pr-2 text-[11px] rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredPages.map((p) => {
            const isEditing = editingPageId === p.id;
            const isActive = activePage?.id === p.id;
            const isTourRoute = tourPageId === p.id || tourDirective?.pageId === p.id;
            return (
              <div
                key={p.id}
                data-tour-route={p.id}
                className={`rounded-md border px-2 py-1.5 transition-colors ${
                  isTourRoute
                    ? "bg-[#ECFDF5] border-[#10B981] ring-2 ring-[#10B981]/30"
                    : isActive
                    ? "bg-[#EFF6FF] border-[#BFDBFE]"
                    : "border-transparent hover:bg-[#F8FAFC]"
                }`}
              >
                {isEditing ? (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      autoFocus
                      aria-label="Nama halaman"
                      value={editingPageName}
                      onChange={(e) => setEditingPageName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveEditPage();
                        if (e.key === "Escape") setEditingPageId(null);
                      }}
                      className="w-full h-7 px-2 text-xs rounded border border-[#2563EB] bg-white"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        aria-label="Route halaman"
                        value={editingPageRoute}
                        onChange={(e) => setEditingPageRoute(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveEditPage();
                          if (e.key === "Escape") setEditingPageId(null);
                        }}
                        className="flex-1 min-w-0 h-7 px-2 text-[11px] font-mono rounded border border-[#E2E8F0] bg-white"
                      />
                      <button
                        type="button"
                        aria-label="Simpan perubahan halaman"
                        onClick={saveEditPage}
                        className="w-7 h-7 rounded bg-[#2563EB] text-white flex items-center justify-center shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActivePageId(p.id);
                        setJsonError(null);
                        setMobilePane("editor");
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div
                        className={`text-xs truncate ${
                          isActive
                            ? "text-[#1D4ED8] font-semibold"
                            : "text-[#334155]"
                        }`}
                      >
                        {p.name}
                      </div>
                      <div className="text-[10px] font-mono text-[#94A3B8] truncate">
                        {p.route}
                      </div>
                    </button>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        aria-label={`Edit halaman ${p.name}`}
                        onClick={() => startEditPage(p)}
                        className="w-5 h-5 rounded hover:bg-white text-[#2563EB] flex items-center justify-center"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Duplikat halaman ${p.name}`}
                        onClick={() => duplicatePage(p)}
                        className="w-5 h-5 rounded hover:bg-white text-[#475569] flex items-center justify-center"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={pages.length <= 1}
                        aria-label={`Hapus halaman ${p.name}`}
                        onClick={() => deletePage(p.id)}
                        className="w-5 h-5 rounded hover:bg-[#FEE2E2] text-[#DC2626] disabled:opacity-30 flex items-center justify-center"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {filteredPages.length === 0 && (
            <div className="p-3 text-center text-[11px] text-[#94A3B8]">
              Route tidak ditemukan.
            </div>
          )}
        </div>

        <div className="p-2.5 border-t border-[#E2E8F0] flex gap-1.5">
          <input
            type="text"
            value={newPageName}
            onChange={(e) => setNewPageName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && addPage()}
            placeholder="Route baru..."
            aria-label="Nama route halaman baru"
            className="flex-1 min-w-0 h-7 px-2 text-xs rounded border border-[#E2E8F0] bg-[#F8FAFC]"
          />
          <button
            type="button"
            onClick={addPage}
            aria-label="Tambah halaman"
            className="h-7 px-2 rounded bg-[#0F172A] hover:bg-[#1E293B] text-white flex items-center justify-center shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>

      {/* Main Workspace: Single Clean Bar + 3 Focused Modes */}
      <div
        className={`${
          mobilePane === "editor" ? "flex" : "hidden"
        } lg:flex flex-1 min-w-0 min-h-0 flex-col`}
      >
        <div className="h-11 px-3 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-2 shrink-0">
            {/* Exactly 3 streamlined tabs: Komponen & Docs | GrapesJS | Monaco Editor */}
            <div
              role="tablist"
              aria-label="Mode Visual App"
              className="flex items-center gap-0.5 p-0.5 bg-[#F1F5F9] rounded-md"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "foundation"}
                onClick={() => setViewMode("foundation")}
                className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  viewMode === "foundation"
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                <BookOpen className="w-3 h-3" />
                <span>{t.studio.uiComponentsTab}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "grapes"}
                onClick={() => setViewMode("grapes")}
                className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  viewMode === "grapes"
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                <LayoutGrid className="w-3 h-3" />
                <span>{t.studio.uiGrapesTab}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "code"}
                onClick={() => setViewMode("code")}
                className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                  viewMode === "code"
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                <Code2 className="w-3 h-3" />
                <span>{t.studio.uiMonacoTab}</span>
              </button>
            </div>

            <div className="h-5 w-px bg-[#E2E8F0] hidden sm:block" />

            {/* Single Source of Truth: Frontend Framework & CSS Framework */}
            <select
              aria-label="Pilih Frontend Framework"
              data-testid="frontend-framework-select"
              value={frontendFwId}
              onChange={(e) =>
                onChangeStyleConfig({
                  ...styleConfig,
                  frontendFramework: e.target.value as FrontendFramework,
                })
              }
              className="h-7 px-2 text-xs font-medium rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
            >
              {(Object.keys(FRONTEND_FRAMEWORKS) as FrontendFramework[]).map((k) => (
                <option key={k} value={k}>
                  {FRONTEND_FRAMEWORKS[k].label}
                </option>
              ))}
            </select>

            <select
              aria-label="Pilih CSS Framework"
              data-testid="css-framework-select"
              value={styleConfig.framework}
              onChange={(e) =>
                onChangeStyleConfig({
                  ...styleConfig,
                  framework: e.target.value as CssFramework,
                })
              }
              className="h-7 px-2 text-xs font-medium rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
            >
              {(Object.keys(CSS_FRAMEWORKS) as CssFramework[]).map((k) => (
                <option key={k} value={k}>
                  {CSS_FRAMEWORKS[k].shortLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onOpenAi(
                  viewMode === "foundation"
                    ? `Buatkan 3 komponen UI reusable baru lengkap dengan dokumentasi, props, baseHtml, baseCss, dan kode ${frontendMeta.label} yang selaras dengan ${cssMeta.label}.`
                    : `Rancang ulang layout & interaksi halaman "${activePage?.name || "Utama"}" (${activePage?.route || "/"}) menggunakan ${frontendMeta.label} + ${cssMeta.label}.`
                )
              }
              className="h-7 px-2.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-xs font-medium text-[#1D4ED8] flex items-center gap-1 whitespace-nowrap"
            >
              <Sparkles className="w-3 h-3" />
              <span>AI UI</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] flex items-center gap-1 whitespace-nowrap"
            >
              <Play className="w-3 h-3" />
              <span>{t.studio.uiPreviewBtn}</span>
            </button>
            <button
              type="button"
              onClick={onNextToProject}
              className="h-7 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1 whitespace-nowrap"
            >
              <span>{t.studio.uiNextProject}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Non-blocking Tour status banner */}
        {tourBanner && (
          <div
            role="status"
            className="px-4 py-1.5 bg-[#ECFDF5] border-b border-[#10B981]/40 text-[#065F46] text-xs font-medium flex items-center justify-between gap-2 shrink-0"
          >
            <span className="truncate">{tourBanner}</span>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="px-2 py-0.5 rounded bg-[#059669] text-white text-[10.5px] font-semibold whitespace-nowrap shrink-0"
            >
              Preview Live
            </button>
          </div>
        )}

        {/* Active View Area */}
        {viewMode === "foundation" ? (
          <UiComponentFoundation
            components={uiComponents}
            styleConfig={styleConfig}
            previewTheme={previewTheme}
            onChangeComponents={onChangeUiComponents}
            onChangeStyleConfig={onChangeStyleConfig}
          />
        ) : viewMode === "grapes" && activePage ? (
          <GrapesVisualEditor
            page={activePage}
            schema={schema}
            mockData={mockData}
            uiComponents={uiComponents}
            styleConfig={styleConfig}
            previewTheme={previewTheme}
            device={device}
            onChangeDevice={setDevice}
            onSyncCode={({ html, css, gjsJson }) =>
              updatePage(activePage.id, (p) => ({
                ...p,
                customHtml: html,
                customCss: css,
                gjsComponentsJson: gjsJson,
              }))
            }
          />
        ) : activePage ? (
          <div className="flex-1 min-h-0 flex flex-col bg-[#0F172A]">
            <div className="h-9 px-3 bg-[#0B1220] border-b border-[#1E293B] flex items-center justify-between gap-2 text-xs overflow-x-auto">
              <div className="flex items-center gap-1 shrink-0">
                {(
                  [
                    { id: "html", label: "layout.html" },
                    { id: "css", label: "styles.css" },
                    { id: "page", label: frontendMeta.pageTabLabel },
                    { id: "json", label: "route.json" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCodeLangTab(t.id)}
                    className={`px-2.5 py-0.5 rounded text-[11px] font-mono whitespace-nowrap ${
                      codeLangTab === t.id
                        ? "bg-[#2563EB] text-white"
                        : "text-[#94A3B8] hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-mono text-[#64748B] whitespace-nowrap">
                {activePage.route} · {frontendMeta.shortLabel} + {cssMeta.shortLabel}
              </span>
            </div>

            <div className="flex-1 min-h-0">
              {codeLangTab === "html" ? (
                <StudioMonacoEditor
                  value={activeHtml}
                  onChange={(code) =>
                    updatePage(activePage.id, (p) => ({ ...p, customHtml: code }))
                  }
                  language="html"
                  ariaLabel="Editor HTML Route Monaco"
                />
              ) : codeLangTab === "css" ? (
                <StudioMonacoEditor
                  value={activeCss}
                  onChange={(code) =>
                    updatePage(activePage.id, (p) => ({ ...p, customCss: code }))
                  }
                  language="css"
                  ariaLabel="Editor CSS Route Monaco"
                />
              ) : codeLangTab === "page" ? (
                <StudioMonacoEditor
                  value={activeFrameworkPageCode}
                  readOnly={frontendFwId !== "react-vite" && frontendFwId !== "vanilla"}
                  onChange={(code) => {
                    if (frontendFwId === "react-vite") {
                      updatePage(activePage.id, (p) => ({ ...p, customCode: code }));
                    } else if (frontendFwId === "vanilla") {
                      updatePage(activePage.id, (p) => ({ ...p, customHtml: code }));
                    }
                  }}
                  language={frontendMeta.monacoLang}
                  ariaLabel={`Editor Kode Halaman ${frontendMeta.label}`}
                  autocomplete={pageCodeAutocomplete}
                />
              ) : (
                <StudioMonacoEditor
                  value={JSON.stringify(
                    {
                      name: activePage.name,
                      route: activePage.route,
                      components: activePage.components,
                    },
                    null,
                    2
                  )}
                  onChange={handleJsonChange}
                  language="json"
                  ariaLabel="Editor Route JSON Monaco"
                  autocomplete={jsonAutocomplete}
                />
              )}
            </div>

            {jsonError && codeLangTab === "json" && (
              <div className="px-3 py-2 bg-[#450A0A]/80 border-t border-[#7F1D1D] text-[11px] font-mono text-[#FECACA]">
                JSON Error: {jsonError}
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-8 text-xs text-[#64748B]">
            Tambahkan route halaman pertama dari panel kiri.
          </div>
        )}
      </div>

      {/* Live Sandboxed Preview Modal (renders real GrapesJS / Monaco HTML + Framework CSS) */}
      {previewOpen && activePage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Preview Live Aplikasi"
          className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs p-4 md:p-6 flex items-center justify-center"
        >
          <div className="bg-white rounded-xl w-full max-w-6xl h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="h-12 px-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3 overflow-x-auto">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <span className="text-xs font-mono text-[#0F172A] font-semibold px-2 py-0.5 rounded bg-[#F1F5F9] shrink-0">
                  {activePage.route}
                </span>
                {pages.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActivePageId(p.id)}
                    className={`px-2.5 py-1 text-xs rounded-md whitespace-nowrap ${
                      p.id === activePage.id
                        ? "bg-[#EFF6FF] text-[#1D4ED8] font-semibold"
                        : "text-[#64748B] hover:text-[#0F172A]"
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="hidden sm:flex items-center gap-0.5 p-0.5 bg-[#F1F5F9] rounded-md">
                  <button
                    type="button"
                    aria-label="Preview Desktop"
                    onClick={() => setDevice("desktop")}
                    className={`p-1 rounded ${device === "desktop" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"}`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Preview Tablet"
                    onClick={() => setDevice("tablet")}
                    className={`p-1 rounded ${device === "tablet" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"}`}
                  >
                    <Tablet className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Preview Mobile"
                    onClick={() => setDevice("mobile")}
                    className={`p-1 rounded ${device === "mobile" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"}`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-0.5 p-0.5 bg-[#F1F5F9] rounded-md">
                  <button
                    type="button"
                    onClick={() => setModalPreviewTheme("light")}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      effectiveModalTheme === "light" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"
                    }`}
                  >
                    Terang
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalPreviewTheme("dark")}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      effectiveModalTheme === "dark" ? "bg-[#0F172A] text-white shadow-xs" : "text-[#64748B]"
                    }`}
                  >
                    Gelap
                  </button>
                </div>
                <span className="text-[11px] text-[#64748B] hidden md:flex items-center gap-1.5 whitespace-nowrap">
                  <span
                    className="w-2 h-2 rounded-full inline-block shrink-0"
                    style={{ backgroundColor: frontendMeta.ecosystemAccent }}
                  />
                  <span>{frontendMeta.shortLabel} + {cssMeta.shortLabel}</span>
                </span>
                <button
                  type="button"
                  aria-label="Tutup preview"
                  onClick={() => setPreviewOpen(false)}
                  className="w-8 h-8 rounded-md hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0 overflow-auto bg-[#E2E8F0]/60 p-4 flex justify-center">
              <div
                style={{ width: "100%", maxWidth: previewWidth }}
                className="bg-white rounded-lg border border-[#CBD5E1] shadow-sm overflow-hidden h-full min-h-[480px]"
              >
                <iframe
                  title={`Preview Live ${activePage.name}`}
                  data-testid="ui-html-sandbox"
                  sandbox=""
                  srcDoc={sandboxPreviewDoc}
                  className="w-full h-full border-0 bg-transparent"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
