import React, { useEffect, useRef, useState } from "react";
import grapesjs, { type Editor } from "grapesjs";
import "grapesjs/dist/css/grapes.min.css";
import {
  Layers,
  LayoutGrid,
  Monitor,
  Paintbrush,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Tablet,
  Trash2,
  Undo2,
} from "lucide-react";
import type {
  DbmlSchema,
  MockDatasets,
  UiPage,
  UiReusableComponent,
  UiStyleConfig,
} from "../types/studio";
import {
  buildMockTableBlockHtml,
  buildPageInitialHtml,
  renderComponentTemplate,
} from "../lib/uiComponentLibrary";
import {
  adaptMarkupForCssFramework,
  CSS_FRAMEWORKS,
} from "../lib/uiFrameworkStyles";
import {
  buildStackPreviewStylesheet,
  FRONTEND_FRAMEWORKS,
  resolveFrontendFramework,
} from "../lib/frontendFrameworks";

interface GrapesVisualEditorProps {
  page: UiPage;
  schema: DbmlSchema;
  mockData: MockDatasets;
  uiComponents: UiReusableComponent[];
  styleConfig: UiStyleConfig;
  previewTheme?: "light" | "dark";
  device: "desktop" | "tablet" | "mobile";
  onChangeDevice: (next: "desktop" | "tablet" | "mobile") => void;
  onSyncCode: (payload: { html: string; css: string; gjsJson: string }) => void;
}

type GjsPanelTab = "blocks" | "styles" | "layers" | "traits";

const BASIC_BLOCKS = [
  {
    id: "rk_basic_section",
    label: "Section",
    content: `<section class="rk-container"><h2 class="rk-title">Judul Section</h2><p class="rk-subtitle">Tuliskan penjelasan atau letakkan komponen di sini.</p></section>`,
  },
  {
    id: "rk_basic_2col",
    label: "Grid 2 Kolom",
    content: `<div class="rk-grid"><div class="rk-col-6 rk-card"><h3 class="rk-title">Kolom Kiri</h3><p class="rk-subtitle">Isi konten kiri</p></div><div class="rk-col-6 rk-card"><h3 class="rk-title">Kolom Kanan</h3><p class="rk-subtitle">Isi konten kanan</p></div></div>`,
  },
  {
    id: "rk_basic_3col",
    label: "Grid 3 Kolom",
    content: `<div class="rk-grid"><div class="rk-col-4 rk-card"><div class="rk-meta-label">Kartu 1</div><div class="rk-kpi-value">120</div></div><div class="rk-col-4 rk-card"><div class="rk-meta-label">Kartu 2</div><div class="rk-kpi-value">84</div></div><div class="rk-col-4 rk-card"><div class="rk-meta-label">Kartu 3</div><div class="rk-kpi-value">96%</div></div></div>`,
  },
  {
    id: "rk_basic_card",
    label: "Kartu Konten",
    content: `<article class="rk-card"><h3 class="rk-title">Judul Kartu</h3><p class="rk-subtitle">Ringkasan informasi singkat di dalam kartu.</p></article>`,
  },
  {
    id: "rk_basic_heading",
    label: "Judul (H2)",
    content: `<h2 style="font-size:24px; font-weight:700; margin:0 0 8px;">Judul Halaman</h2>`,
  },
  {
    id: "rk_basic_text",
    label: "Paragraf",
    content: `<p class="rk-subtitle" style="font-size:14px;">Paragraf teks yang dapat disunting langsung dengan klik ganda.</p>`,
  },
  {
    id: "rk_basic_btn",
    label: "Tombol Utama",
    content: `<button type="button" class="rk-btn rk-btn-primary">Aksi Utama</button>`,
  },
  {
    id: "rk_basic_input",
    label: "Input Field",
    content: `<div style="margin-bottom:10px;"><label class="rk-label">Label Input</label><input type="text" class="rk-input" placeholder="Masukkan nilai..." /></div>`,
  },
  {
    id: "rk_basic_hero",
    label: "Hero Banner",
    content: `<section class="rk-card" style="padding:36px 28px;"><h1 style="font-size:28px; font-weight:700; margin:0 0 8px;">Bangun Sistem Lebih Cepat</h1><p class="rk-subtitle" style="max-width:520px; margin-bottom:18px;">Susun halaman dengan drag-and-drop komponen reusable yang langsung terhubung ke backend &amp; database Anda.</p><button type="button" class="rk-btn rk-btn-primary">Mulai Sekarang</button></section>`,
  },
];

function applyCanvasFrameworkCss(editor: Editor, cssText: string, isDark: boolean) {
  try {
    const doc = editor.Canvas.getDocument();
    if (!doc?.head) return;
    let el = doc.getElementById("rk-framework-style") as HTMLStyleElement | null;
    if (!el) {
      el = doc.createElement("style");
      el.id = "rk-framework-style";
    }
    el.textContent = cssText;
    // Keep last in <head> so framework & theme overrides always win GrapesJS base styles
    doc.head.appendChild(el);
    doc.documentElement.style.colorScheme = isDark ? "dark" : "light";
    doc.documentElement.style.backgroundColor = isDark ? "#0b1120" : "#f8fafc";
    if (doc.body) {
      doc.body.style.backgroundColor = isDark ? "#0b1120" : "";
    }
  } catch {
    // Canvas iframe may not be ready yet during mount
  }
}

function adaptEditorComponentClasses(editor: Editor, cssFramework: UiStyleConfig["framework"]) {
  try {
    const walk = (comp: any) => {
      const attrs = typeof comp.getAttributes === "function" ? comp.getAttributes() : null;
      if (attrs && typeof attrs.class === "string" && attrs.class.trim()) {
        const fake = `<div class="${attrs.class}"></div>`;
        const adapted = adaptMarkupForCssFramework(fake, cssFramework, "html");
        const m = adapted.match(/class="([^"]*)"/);
        if (m && m[1] !== attrs.class) {
          comp.setAttributes({ ...attrs, class: m[1] });
        }
      }
      const children = typeof comp.components === "function" ? comp.components() : null;
      if (children && typeof children.forEach === "function") {
        children.forEach((child: any) => walk(child));
      }
    };
    walk(editor.getWrapper());
  } catch {
    // Ignore transient wrapper errors during unmount
  }
}

export function GrapesVisualEditor({
  page,
  schema,
  mockData,
  uiComponents,
  styleConfig,
  previewTheme = "light",
  device,
  onChangeDevice,
  onSyncCode,
}: GrapesVisualEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const blocksRef = useRef<HTMLDivElement | null>(null);
  const stylesRef = useRef<HTMLDivElement | null>(null);
  const layersRef = useRef<HTMLDivElement | null>(null);
  const traitsRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const syncingRef = useRef(false);
  const activePageIdRef = useRef(page.id);
  const prevCssFrameworkRef = useRef(styleConfig.framework);
  const onSyncRef = useRef(onSyncCode);
  const debounceTimerRef = useRef<number | null>(null);
  const [panelTab, setPanelTab] = useState<GjsPanelTab>("blocks");
  const [canvasThemeOverride, setCanvasThemeOverride] = useState<"light" | "dark" | null>(null);
  const effectivePreviewTheme = canvasThemeOverride ?? previewTheme;
  const effectiveThemeRef = useRef(effectivePreviewTheme);
  effectiveThemeRef.current = effectivePreviewTheme;

  useEffect(() => {
    setCanvasThemeOverride(null);
  }, [previewTheme]);

  const frontendFwId = resolveFrontendFramework(styleConfig);
  const frontendMeta = FRONTEND_FRAMEWORKS[frontendFwId];
  const cssMeta = CSS_FRAMEWORKS[styleConfig.framework];

  onSyncRef.current = onSyncCode;

  const populateBlocks = (editor: Editor) => {
    const bm = editor.BlockManager;
    bm.getAll().reset();
    const cssFw = styleConfig.framework;

    // 1. Project Reusable UI Components (adapted to active CSS Framework)
    for (const comp of uiComponents) {
      bm.add(`uic_${comp.id}`, {
        label: comp.name,
        category: `Komponen Reusable (${CSS_FRAMEWORKS[cssFw].shortLabel})`,
        attributes: { title: `${comp.description} · ${frontendMeta.label}` },
        content: renderComponentTemplate(comp, {}, cssFw),
      });
    }

    // 2. Basic Layout Blocks styled for selected CSS framework
    for (const b of BASIC_BLOCKS) {
      bm.add(b.id, {
        label: b.label,
        category: "Blok Dasar Layout",
        content: adaptMarkupForCssFramework(b.content, cssFw, "html"),
      });
    }

    // 3. Ready-to-drop Mock Data tables from active DBML schema
    const tables = schema.tables.slice(0, 8);
    for (const t of tables) {
      const rows = mockData[t.name] || [];
      bm.add(`tbl_${t.name}`, {
        label: `Tabel: ${t.name}`,
        category: "Tabel Mock Data",
        content: buildMockTableBlockHtml(t.name, rows, cssFw),
      });
    }
  };

  const emitSnapshot = (editor: Editor) => {
    if (syncingRef.current) return;
    if (debounceTimerRef.current) {
      window.clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = window.setTimeout(() => {
      try {
        const html = editor.getHtml() || "";
        const css = editor.getCss() || "";
        const gjsJson = JSON.stringify(editor.getComponents());
        onSyncRef.current({ html, css, gjsJson });
      } catch {
        // Ignore transient teardown errors
      }
    }, 260);
  };

  useEffect(() => {
    if (!hostRef.current || !blocksRef.current || !stylesRef.current || !layersRef.current || !traitsRef.current) {
      return;
    }

    const editor = grapesjs.init({
      container: hostRef.current,
      height: "100%",
      width: "auto",
      fromElement: false,
      storageManager: false,
      noticeOnUnload: false,
      panels: { defaults: [] },
      blockManager: { appendTo: blocksRef.current },
      styleManager: {
        appendTo: stylesRef.current,
        sectors: [
          {
            name: "Layout & Spacing",
            open: true,
            buildProps: ["display", "flex-direction", "justify-content", "align-items", "gap", "padding", "margin"],
          },
          {
            name: "Tipografi",
            open: false,
            buildProps: ["font-family", "font-size", "font-weight", "line-height", "color", "text-align"],
          },
          {
            name: "Dekorasi & Warna",
            open: false,
            buildProps: ["background-color", "border", "border-radius", "box-shadow"],
          },
        ],
      },
      layerManager: { appendTo: layersRef.current },
      traitManager: { appendTo: traitsRef.current },
      deviceManager: {
        devices: [
          { name: "Desktop", width: "" },
          { name: "Tablet", width: "768px", widthMedia: "992px" },
          { name: "Mobile", width: "390px", widthMedia: "480px" },
        ],
      },
      canvas: { styles: [] },
    });

    editorRef.current = editor;
    populateBlocks(editor);

    const loadInitial = () => {
      syncingRef.current = true;
      try {
        if (page.gjsComponentsJson) {
          const parsed = JSON.parse(page.gjsComponentsJson);
          editor.setComponents(parsed);
        } else {
          editor.setComponents(buildPageInitialHtml(page, mockData, schema, styleConfig));
        }
        if (page.customCss) {
          editor.setStyle(page.customCss);
        }
      } catch {
        editor.setComponents(buildPageInitialHtml(page, mockData, schema, styleConfig));
      } finally {
        syncingRef.current = false;
      }
      applyCanvasFrameworkCss(
        editor,
        buildStackPreviewStylesheet(styleConfig, effectiveThemeRef.current),
        effectiveThemeRef.current === "dark"
      );
    };

    editor.on("load", () => {
      loadInitial();
      editor.setDevice(
        device === "mobile" ? "Mobile" : device === "tablet" ? "Tablet" : "Desktop"
      );
    });

    // Also run immediately in case load already fired synchronously
    window.setTimeout(() => {
      applyCanvasFrameworkCss(
        editor,
        buildStackPreviewStylesheet(styleConfig, effectiveThemeRef.current),
        effectiveThemeRef.current === "dark"
      );
    }, 120);

    editor.on("component:add", () => emitSnapshot(editor));
    editor.on("component:remove", () => emitSnapshot(editor));
    editor.on("component:update", () => emitSnapshot(editor));
    editor.on("style:change", () => emitSnapshot(editor));
    editor.on("update", () => emitSnapshot(editor));

    return () => {
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      editorRef.current = null;
      editor.destroy();
    };
    // Mount GrapesJS once per studio mount; page & style changes are synced below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch page content cleanly when user selects another page
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || activePageIdRef.current === page.id) return;
    activePageIdRef.current = page.id;
    syncingRef.current = true;
    try {
      if (page.gjsComponentsJson) {
        editor.setComponents(JSON.parse(page.gjsComponentsJson));
      } else {
        editor.setComponents(buildPageInitialHtml(page, mockData, schema, styleConfig));
      }
      editor.setStyle(page.customCss || "");
    } catch {
      editor.setComponents(buildPageInitialHtml(page, mockData, schema, styleConfig));
    } finally {
      window.setTimeout(() => {
        syncingRef.current = false;
      }, 60);
    }
    applyCanvasFrameworkCss(
      editor,
      buildStackPreviewStylesheet(styleConfig, effectiveThemeRef.current),
      effectiveThemeRef.current === "dark"
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page.id]);

  // Re-inject CSS + Frontend stack stylesheet live & re-adapt canvas classes when user changes either select or theme
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    applyCanvasFrameworkCss(
      editor,
      buildStackPreviewStylesheet(styleConfig, effectivePreviewTheme),
      effectivePreviewTheme === "dark"
    );
    if (prevCssFrameworkRef.current !== styleConfig.framework) {
      prevCssFrameworkRef.current = styleConfig.framework;
      syncingRef.current = true;
      adaptEditorComponentClasses(editor, styleConfig.framework);
      window.setTimeout(() => {
        syncingRef.current = false;
      }, 60);
    }
  }, [styleConfig, effectivePreviewTheme]);

  // Refresh Block Manager when reusable UI components, DBML tables, or either framework select changes
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    populateBlocks(editor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uiComponents, schema.tables, styleConfig.framework, styleConfig.frontendFramework]);

  // Sync device viewport
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.setDevice(
      device === "mobile" ? "Mobile" : device === "tablet" ? "Tablet" : "Desktop"
    );
  }, [device]);

  const handleResetFromBlueprint = () => {
    const editor = editorRef.current;
    if (!editor) return;
    syncingRef.current = true;
    const html = buildPageInitialHtml({ ...page, customHtml: undefined }, mockData, schema, styleConfig);
    editor.setComponents(html);
    editor.setStyle("");
    syncingRef.current = false;
    onSyncCode({
      html: editor.getHtml() || html,
      css: "",
      gjsJson: JSON.stringify(editor.getComponents()),
    });
  };

  const handleClearCanvas = () => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.setComponents(`<main class="rk-container"><section class="rk-card"><h2 class="rk-title">Halaman Kosong</h2><p class="rk-subtitle">Tarik komponen dari panel kanan ke area ini.</p></section></main>`);
    emitSnapshot(editor);
  };

  return (
    <div
      data-testid="grapesjs-studio"
      className="rk-gjs-root flex-1 min-h-0 flex flex-col lg:flex-row bg-[#F1F5F9] overflow-hidden"
    >
      {/* Center Drag-and-Drop Canvas */}
      <div className="flex-1 min-w-0 flex flex-col min-h-[380px]">
        <div className="h-9 px-3 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-2 text-[11px] text-[#475569] shrink-0">
            <span
              className="w-2 h-2 rounded-full inline-block shrink-0"
              style={{ backgroundColor: frontendMeta.ecosystemAccent }}
            />
            <span className="font-semibold text-[#0F172A]">
              {frontendMeta.shortLabel} + {cssMeta.shortLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[10.5px]">{frontendMeta.routingSyntax}</span>
            <span aria-hidden="true" className="hidden md:inline">·</span>
            <span className="tabular-nums hidden md:inline">
              {uiComponents.length} komponen reusable
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <div className="hidden sm:flex items-center gap-0.5 p-0.5 bg-[#F1F5F9] rounded-md mr-1">
              <button
                type="button"
                aria-label="Kanvas Desktop"
                onClick={() => onChangeDevice("desktop")}
                className={`p-1 rounded ${device === "desktop" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"}`}
              >
                <Monitor className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Kanvas Tablet"
                onClick={() => onChangeDevice("tablet")}
                className={`p-1 rounded ${device === "tablet" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"}`}
              >
                <Tablet className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Kanvas Mobile"
                onClick={() => onChangeDevice("mobile")}
                className={`p-1 rounded ${device === "mobile" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"}`}
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              aria-label="Undo perubahan kanvas"
              onClick={() => editorRef.current?.UndoManager.undo()}
              className="w-7 h-7 rounded border border-[#E2E8F0] hover:bg-[#F8FAFC] flex items-center justify-center text-[#334155]"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Redo perubahan kanvas"
              onClick={() => editorRef.current?.UndoManager.redo()}
              className="w-7 h-7 rounded border border-[#E2E8F0] hover:bg-[#F8FAFC] flex items-center justify-center text-[#334155]"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Muat ulang dari blueprint halaman"
              onClick={handleResetFromBlueprint}
              className="h-7 px-2 rounded border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[11px] font-medium text-[#334155] flex items-center gap-1 whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              aria-label="Kosongkan kanvas GrapesJS"
              onClick={handleClearCanvas}
              className="w-7 h-7 rounded border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] flex items-center justify-center text-[#DC2626]"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-1 bg-[#F8FAFC] border-b border-[#E2E8F0] text-[10.5px] font-mono text-[#64748B]">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: frontendMeta.ecosystemAccent }}
            />
            <span className="text-[#0F172A] font-semibold truncate">
              Kanvas: {page.route} ({frontendMeta.label} + {cssMeta.label})
            </span>
            <span className="hidden xl:inline text-[#94A3B8]">
              · Link: {frontendMeta.linkTagLabel}
            </span>
          </div>
          <div className="flex items-center gap-0.5 p-0.5 bg-[#E2E8F0] rounded shrink-0">
            <button
              type="button"
              onClick={() => setCanvasThemeOverride("light")}
              className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-medium ${
                effectivePreviewTheme === "light" ? "bg-white text-[#0F172A]" : "text-[#64748B]"
              }`}
            >
              Terang
            </button>
            <button
              type="button"
              onClick={() => setCanvasThemeOverride("dark")}
              className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-medium ${
                effectivePreviewTheme === "dark" ? "bg-[#0F172A] text-white" : "text-[#64748B]"
              }`}
            >
              Gelap
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 relative">
          <div ref={hostRef} className="w-full h-full" />
        </div>
      </div>

      {/* Right GrapesJS Manager Sidebar: Blocks / Style / Layers / Traits */}
      <aside className="w-full lg:w-[272px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#E2E8F0] bg-white flex flex-col min-h-[220px] max-h-[340px] lg:max-h-none">
        <div className="grid grid-cols-4 gap-0.5 p-1 border-b border-[#E2E8F0] bg-[#F8FAFC]">
          {(
            [
              { id: "blocks", label: "Blok", icon: LayoutGrid },
              { id: "styles", label: "Style", icon: Paintbrush },
              { id: "layers", label: "Layer", icon: Layers },
              { id: "traits", label: "Atribut", icon: SlidersHorizontal },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = panelTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setPanelTab(t.id)}
                className={`py-1.5 px-1 rounded text-[11px] font-medium flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                  active
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto rk-gjs-panels">
          <div ref={blocksRef} className={panelTab === "blocks" ? "block p-2" : "hidden"} />
          <div ref={stylesRef} className={panelTab === "styles" ? "block p-2" : "hidden"} />
          <div ref={layersRef} className={panelTab === "layers" ? "block p-2" : "hidden"} />
          <div ref={traitsRef} className={panelTab === "traits" ? "block p-2" : "hidden"} />
        </div>
      </aside>
    </div>
  );
}
