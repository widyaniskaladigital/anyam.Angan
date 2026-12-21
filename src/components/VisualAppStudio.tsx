import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Check,
  Code2,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  FormInput,
  Inbox,
  LayoutGrid,
  Monitor,
  MousePointerClick,
  PanelTop,
  Pencil,
  Play,
  Plus,
  Search,
  Smartphone,
  Tablet,
  Table2,
  Trash2,
  X,
} from "lucide-react";
import type {
  DbmlSchema,
  MockDatasets,
  UiActionType,
  UiComponent,
  UiComponentType,
  UiPage,
} from "../types/studio";
import {
  StudioMonacoEditor,
  type StudioAutocompleteContext,
} from "./StudioMonacoEditor";

interface VisualAppStudioProps {
  projectKey: string;
  pages: UiPage[];
  schema: DbmlSchema;
  mockData: MockDatasets;
  onChangePages: (next: UiPage[]) => void;
  onAddLiveRow: (table: string, row: Record<string, string | number | boolean | null>) => void;
  onNextToProject: () => void;
  onOpenAi: (presetPrompt?: string) => void;
  tourPageId?: string | null;
}

const COMP_LIBRARY: Array<{
  type: UiComponentType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  defaultTitle: string;
}> = [
  { type: "navbar", label: "Navbar", icon: PanelTop, defaultTitle: "Nama Aplikasi" },
  { type: "hero", label: "Hero Banner", icon: LayoutGrid, defaultTitle: "Ringkasan Sistem" },
  { type: "stats", label: "KPI Stats", icon: BarChart3, defaultTitle: "Metrik Utama" },
  { type: "table", label: "Tabel Data", icon: Table2, defaultTitle: "Daftar Rekaman" },
  { type: "card_grid", label: "Grid Kartu", icon: LayoutGrid, defaultTitle: "Katalog Item" },
  { type: "chart", label: "Grafik Batang", icon: BarChart3, defaultTitle: "Tren Transaksi" },
  { type: "form", label: "Form Input", icon: FormInput, defaultTitle: "Form Entri Baru" },
  { type: "search", label: "Search Bar", icon: Search, defaultTitle: "Cari data..." },
  { type: "button", label: "Tombol CTA", icon: MousePointerClick, defaultTitle: "Simpan Perubahan" },
  { type: "empty", label: "Empty State", icon: Inbox, defaultTitle: "Belum ada data" },
];

export function VisualAppStudio({
  projectKey,
  pages,
  schema,
  mockData,
  onChangePages,
  onAddLiveRow,
  onNextToProject,
  onOpenAi,
  tourPageId,
}: VisualAppStudioProps) {
  const [activePageId, setActivePageId] = useState<string>(pages[0]?.id ?? "");
  const [selectedCompId, setSelectedCompId] = useState<string | null>(
    pages[0]?.components[0]?.id ?? null
  );
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [viewMode, setViewMode] = useState<"visual" | "split" | "code">("visual");
  const [codeLangTab, setCodeLangTab] = useState<"json" | "tsx">("json");
  const [jsonError, setJsonError] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewHistory, setPreviewHistory] = useState<string[]>([]);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);
  const [previewSearch, setPreviewSearch] = useState("");
  const [liveFormValues, setLiveFormValues] = useState<Record<string, string>>({});
  const [newPageName, setNewPageName] = useState("");
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [editingPageName, setEditingPageName] = useState("");
  const [editingPageRoute, setEditingPageRoute] = useState("");

  useEffect(() => {
    setActivePageId(pages[0]?.id ?? "");
    setSelectedCompId(pages[0]?.components[0]?.id ?? null);
    setJsonError(null);
    setPreviewOpen(false);
    setPreviewHistory([]);
    setPreviewSearch("");
    setLiveFormValues({});
  }, [projectKey]);

  useEffect(() => {
    if (!tourPageId) return;
    const match = pages.find((p) => p.id === tourPageId);
    if (match) {
      setActivePageId(match.id);
      setSelectedCompId(match.components[0]?.id ?? null);
      setViewMode("visual");
    }
  }, [tourPageId, pages]);

  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0];
  const selectedComp =
    activePage?.components.find((c) => c.id === selectedCompId) ?? null;
  const tableNames = schema.tables.map((t) => t.name);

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

  const tsxAutocomplete: StudioAutocompleteContext = useMemo(
    () => ({
      kind: "ui-tsx",
      tables: tableNames,
      columnsByTable,
      routes: pages.map((p) => p.route),
    }),
    [tableNames, columnsByTable, pages]
  );

  const generatedTsx = useMemo(() => {
    if (!activePage) return "";
    if (activePage.customCode) return activePage.customCode;
    const compName =
      activePage.name
        .split(/[^a-zA-Z0-9]+/)
        .filter(Boolean)
        .map((s) => s[0].toUpperCase() + s.slice(1).toLowerCase())
        .join("") || "CustomPage";
    const primaryTable =
      activePage.components.find((c) => c.tableBinding)?.tableBinding ||
      tableNames[0] ||
      "records";
    return `// Halaman: ${activePage.name} (${activePage.route})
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
    <main className="space-y-4 p-6">
      <h1 className="text-xl font-semibold">${activePage.name}</h1>
      <p className="text-sm text-slate-600">Total rekaman ${primaryTable}: {rows.length}</p>
      <div className="flex flex-wrap gap-2">
${pages
  .filter((p) => p.id !== activePage.id)
  .map(
    (p) =>
      `        <button onClick={() => navigate("${p.route}")} className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs">Ke ${p.name}</button>`
  )
  .join("\n")}
      </div>
    </main>
  );
}
`;
  }, [activePage, pages, tableNames]);

  const updatePage = (pageId: string, updater: (p: UiPage) => UiPage) => {
    onChangePages(pages.map((p) => (p.id === pageId ? updater(p) : p)));
  };

  const handleJsonChange = (raw: string) => {
    if (!activePage) return;
    try {
      const parsed = JSON.parse(raw) as Partial<UiPage>;
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.components)) {
        setJsonError('Blueprint JSON harus memiliki array "components".');
        return;
      }
      setJsonError(null);
      updatePage(activePage.id, (p) => ({
        ...p,
        name: typeof parsed.name === "string" ? parsed.name : p.name,
        route: typeof parsed.route === "string" ? parsed.route : p.route,
        components: parsed.components as UiComponent[],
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
    setSelectedCompId(nextPage.components[0].id);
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
    const route = editingPageRoute.trim().startsWith("/")
      ? editingPageRoute.trim()
      : "/" + editingPageRoute.trim();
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
    setSelectedCompId(copy.components[0]?.id ?? null);
  };

  const deletePage = (pageId: string) => {
    if (pages.length <= 1) return;
    const remaining = pages.filter((p) => p.id !== pageId);
    onChangePages(remaining);
    if (activePageId === pageId) {
      setActivePageId(remaining[0].id);
      setSelectedCompId(remaining[0].components[0]?.id ?? null);
    }
    if (editingPageId === pageId) setEditingPageId(null);
  };

  const addComponent = (type: UiComponentType) => {
    if (!activePage) return;
    const meta = COMP_LIBRARY.find((c) => c.type === type)!;
    const newComp: UiComponent = {
      id: `cmp_${Date.now().toString(36)}`,
      type,
      title: meta.defaultTitle,
      subtitle:
        type === "table" || type === "card_grid" || type === "form"
          ? `Terhubung ke ${tableNames[0] || "data"}`
          : "",
      tableBinding:
        type === "table" ||
        type === "card_grid" ||
        type === "stats" ||
        type === "chart" ||
        type === "form"
          ? tableNames[0]
          : undefined,
      width: type === "chart" || type === "card_grid" ? "half" : "full",
      accent: "#2563EB",
      actionType: type === "button" ? "navigate" : "none",
      actionTarget: type === "button" ? pages[0]?.route : undefined,
      visible: true,
    };
    updatePage(activePage.id, (p) => ({
      ...p,
      components: [...p.components, newComp],
    }));
    setSelectedCompId(newComp.id);
  };

  const updateComponent = (compId: string, patch: Partial<UiComponent>) => {
    if (!activePage) return;
    updatePage(activePage.id, (p) => ({
      ...p,
      components: p.components.map((c) => (c.id === compId ? { ...c, ...patch } : c)),
    }));
  };

  const moveComponent = (compId: string, dir: -1 | 1) => {
    if (!activePage) return;
    const idx = activePage.components.findIndex((c) => c.id === compId);
    const nextIdx = idx + dir;
    if (idx === -1 || nextIdx < 0 || nextIdx >= activePage.components.length) return;
    const copy = [...activePage.components];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    updatePage(activePage.id, (p) => ({ ...p, components: copy }));
  };

  const duplicateComponent = (compId: string) => {
    if (!activePage) return;
    const src = activePage.components.find((c) => c.id === compId);
    if (!src) return;
    const copy: UiComponent = {
      ...src,
      id: `cmp_${Date.now().toString(36)}`,
      title: `${src.title} (Salinan)`,
    };
    updatePage(activePage.id, (p) => ({
      ...p,
      components: [...p.components, copy],
    }));
    setSelectedCompId(copy.id);
  };

  const deleteComponent = (compId: string) => {
    if (!activePage) return;
    updatePage(activePage.id, (p) => ({
      ...p,
      components: p.components.filter((c) => c.id !== compId),
    }));
    if (selectedCompId === compId) setSelectedCompId(null);
  };

  const frameWidth =
    device === "mobile" ? 390 : device === "tablet" ? 768 : 1040;

  const showPreviewToast = (msg: string) => {
    setPreviewNotice(msg);
    setTimeout(() => setPreviewNotice((prev) => (prev === msg ? null : prev)), 2600);
  };

  const triggerComponentAction = (comp: UiComponent) => {
    const action = comp.actionType || "none";
    if (action === "navigate" && comp.actionTarget) {
      const targetPage = pages.find(
        (p) => p.route === comp.actionTarget || p.id === comp.actionTarget
      );
      if (targetPage) {
        if (activePage) setPreviewHistory((h) => [...h, activePage.id]);
        setActivePageId(targetPage.id);
        showPreviewToast(`Redirect ke ${targetPage.name} (${targetPage.route})`);
      } else {
        showPreviewToast(`Route "${comp.actionTarget}" tidak ditemukan.`);
      }
      return;
    }

    if (action === "submit_form") {
      const targetTable =
        comp.actionTarget && tableNames.includes(comp.actionTarget)
          ? comp.actionTarget
          : activePage?.components.find((c) => c.type === "form")?.tableBinding || tableNames[0];
      if (targetTable) {
        const existing = mockData[targetTable] || [];
        const nextId =
          existing.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
        const payload: Record<string, string | number | boolean | null> = {
          id: nextId,
          ...liveFormValues,
        };
        if (!payload.status) payload.status = "pending";
        onAddLiveRow(targetTable, payload);
        setLiveFormValues({});
        showPreviewToast(`1 data baru disimpan ke Mock Data "${targetTable}" (#${nextId})`);
      }
      return;
    }

    showPreviewToast(`Simulasi aksi: "${comp.title}"`);
  };

  const renderBlock = (comp: UiComponent, interactive = false) => {
    const boundMissing =
      Boolean(comp.tableBinding) && !tableNames.includes(comp.tableBinding!);
    const boundTable = !boundMissing
      ? comp.tableBinding || tableNames[0]
      : undefined;
    const rawRows = boundTable ? mockData[boundTable] || [] : [];
    const rows =
      interactive && previewSearch.trim()
        ? rawRows.filter((r) =>
            Object.values(r).some((v) =>
              String(v ?? "").toLowerCase().includes(previewSearch.toLowerCase())
            )
          )
        : rawRows;
    const cols = rawRows[0] ? Object.keys(rawRows[0]).slice(0, 5) : ["id", "name", "status"];
    const accent = comp.accent || "#2563EB";
    const extraCls = comp.customClass || "";

    switch (comp.type) {
      case "navbar":
        return (
          <div className={`h-12 px-5 bg-white border-b border-[#E2E8F0] flex items-center justify-between gap-4 ${extraCls}`}>
            <span className="font-semibold text-sm text-[#0F172A] truncate">
              {comp.title}
            </span>
            <span className="text-xs text-[#64748B] truncate hidden sm:inline">
              {comp.subtitle || "Beranda · Data · Pengaturan"}
            </span>
            <button
              type="button"
              onClick={interactive ? () => triggerComponentAction(comp) : undefined}
              style={{ backgroundColor: accent }}
              className="px-3 py-1.5 rounded-md text-[11px] font-medium text-white whitespace-nowrap shrink-0"
            >
              {comp.actionType === "navigate" && comp.actionTarget
                ? `→ ${pages.find((p) => p.route === comp.actionTarget)?.name || comp.actionTarget}`
                : "Aksi Utama"}
            </button>
          </div>
        );

      case "hero":
        return (
          <div className={`p-6 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg ${extraCls}`}>
            <h3 className="text-lg font-semibold text-[#0F172A]">{comp.title}</h3>
            <p className="text-xs text-[#64748B] mt-1 max-w-md">
              {comp.subtitle || "Kelola proses operasional, data, dan laporan secara terpusat."}
            </p>
            <button
              type="button"
              onClick={interactive ? () => triggerComponentAction(comp) : undefined}
              style={{ backgroundColor: accent }}
              className="mt-4 px-3.5 py-2 rounded-md text-xs font-medium text-white"
            >
              Mulai Kelola
            </button>
          </div>
        );

      case "stats":
        return (
          <div className={`grid grid-cols-2 sm:grid-cols-3 gap-3 ${extraCls}`}>
            {[
              { label: `Total ${boundTable || "Rekaman"}`, value: `${rawRows.length || 0}` },
              {
                label: "Status Aktif",
                value: `${
                  rawRows.filter((r) => String(r.status || "").toLowerCase() !== "cancelled")
                    .length || Math.max(0, rawRows.length)
                }`,
              },
              {
                label: "Tabel DBML",
                value: `${schema.tables.length}`,
              },
            ].map((item) => (
              <div
                key={item.label}
                className="p-4 bg-white border border-[#E2E8F0] rounded-lg"
              >
                <div className="text-[11px] text-[#64748B] truncate">{item.label}</div>
                <div className="text-xl font-semibold text-[#0F172A] tabular-nums mt-1">
                  {item.value}
                </div>
              </div>
            ))}
          </div>
        );

      case "chart": {
        const vals =
          rawRows.length > 0
            ? rawRows.slice(0, 7).map((r, i) => {
                const num = Object.values(r).find(
                  (v) => typeof v === "number" && v > 0
                ) as number | undefined;
                return num ? num : 20 + ((i * 17) % 60);
              })
            : [35, 58, 42, 75, 62, 88, 54];
        const maxV = Math.max(...vals, 1);
        return (
          <div className={`p-4 bg-white border border-[#E2E8F0] rounded-lg ${extraCls}`}>
            <div className="flex items-center justify-between mb-3">
              <div className="text-xs font-semibold text-[#0F172A]">{comp.title}</div>
              {boundTable && (
                <span className="text-[10px] font-mono text-[#64748B]">
                  {boundTable}
                </span>
              )}
            </div>
            <div className="h-32 flex items-end gap-2">
              {vals.map((v, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                  <div
                    style={{
                      height: `${Math.max(12, Math.round((v / maxV) * 100))}%`,
                      backgroundColor: accent,
                    }}
                    className="w-full rounded-t-sm opacity-90"
                  />
                  <span className="text-[9px] font-mono text-[#94A3B8] tabular-nums">
                    #{i + 1}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      }

      case "card_grid":
        return (
          <div className={`space-y-2.5 ${extraCls}`}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0F172A]">{comp.title}</span>
              {boundTable && (
                <span className="text-[10px] font-mono text-[#64748B]">
                  {boundTable} ({rows.length})
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(rows.length > 0 ? rows.slice(0, 4) : [{ name: "Contoh Item", price: 25000 }]).map(
                (r, idx) => {
                  const titleVal =
                    r.name ?? r.full_name ?? r.title ?? r.order_code ?? `Item #${idx + 1}`;
                  const subVal =
                    r.price ?? r.total_amount ?? r.status ?? r.email ?? r.category_id ?? "";
                  return (
                    <button
                      type="button"
                      key={idx}
                      onClick={interactive ? () => triggerComponentAction(comp) : undefined}
                      className="text-left p-3 bg-white border border-[#E2E8F0] hover:border-[#2563EB]/40 rounded-lg flex flex-col gap-1 transition-colors"
                    >
                      <span className="text-xs font-semibold text-[#0F172A] truncate">
                        {String(titleVal)}
                      </span>
                      <span className="text-[11px] font-mono text-[#64748B] tabular-nums truncate">
                        {String(subVal)}
                      </span>
                    </button>
                  );
                }
              )}
            </div>
          </div>
        );

      case "table":
        return (
          <div className={`bg-white border border-[#E2E8F0] rounded-lg overflow-hidden ${extraCls}`}>
            <div className="px-4 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0F172A]">{comp.title}</span>
              <span className="text-[10px] font-mono text-[#64748B]">
                {boundMissing
                  ? `Tabel "${comp.tableBinding}" tidak ditemukan`
                  : boundTable
                  ? `${boundTable} · ${rows.length} baris`
                  : "Data statis"}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                  <tr>
                    {cols.map((col) => (
                      <th key={col} className="py-2 px-3 font-mono font-medium whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {rows.slice(0, 6).map((r, ri) => (
                    <tr key={ri}>
                      {cols.map((col) => (
                        <td
                          key={col}
                          className="py-2 px-3 font-mono text-[#0F172A] whitespace-nowrap tabular-nums"
                        >
                          {String(r[col] ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={cols.length} className="py-4 px-3 text-center text-[#94A3B8]">
                        Tidak ada baris mockup untuk tabel ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );

      case "form": {
        const schemaTable = schema.tables.find((t) => t.name === boundTable);
        const fields = schemaTable?.columns.filter((c) => !c.pk).slice(0, 6) || [];
        return (
          <div className={`p-4 bg-white border border-[#E2E8F0] rounded-lg space-y-3 ${extraCls}`}>
            <div>
              <div className="text-xs font-semibold text-[#0F172A]">{comp.title}</div>
              {comp.subtitle && (
                <div className="text-[11px] text-[#64748B]">{comp.subtitle}</div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(fields.length > 0 ? fields : [{ name: "nama", type: "varchar" }]).map(
                (f) => (
                  <div key={f.name}>
                    <label className="block text-[11px] font-medium text-[#475569] mb-1">
                      {f.name}
                    </label>
                    <input
                      type="text"
                      readOnly={!interactive}
                      value={interactive ? liveFormValues[f.name] || "" : ""}
                      onChange={
                        interactive
                          ? (e) =>
                              setLiveFormValues((prev) => ({
                                ...prev,
                                [f.name]: e.target.value,
                              }))
                          : undefined
                      }
                      placeholder={`Masukkan ${f.name} (${f.type})`}
                      className="w-full h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
                    />
                  </div>
                )
              )}
            </div>
          </div>
        );
      }

      case "search":
        return (
          <div className={`flex items-center gap-2 px-3 h-10 bg-white border border-[#E2E8F0] rounded-lg text-xs text-[#64748B] ${extraCls}`}>
            <Search className="w-3.5 h-3.5 shrink-0" />
            {interactive ? (
              <input
                type="search"
                value={previewSearch}
                onChange={(e) => setPreviewSearch(e.target.value)}
                placeholder={comp.title}
                className="flex-1 bg-transparent text-[#0F172A] focus:outline-none"
              />
            ) : (
              <span className="truncate">{comp.title}</span>
            )}
          </div>
        );

      case "button":
        return (
          <div className={`flex justify-end ${extraCls}`}>
            <button
              type="button"
              onClick={interactive ? () => triggerComponentAction(comp) : undefined}
              style={{ backgroundColor: accent }}
              className="px-4 py-2 rounded-lg text-xs font-medium text-white flex items-center gap-1.5"
            >
              <span>{comp.title}</span>
              {comp.actionType === "navigate" && comp.actionTarget && (
                <ArrowRight className="w-3 h-3 opacity-80" />
              )}
            </button>
          </div>
        );

      case "empty":
        return (
          <div className={`p-8 bg-white border border-dashed border-[#CBD5E1] rounded-lg text-center ${extraCls}`}>
            <div className="text-xs font-semibold text-[#0F172A]">{comp.title}</div>
            <div className="text-[11px] text-[#64748B] mt-1">
              {comp.subtitle || "Tambahkan data pertama untuk melihat ringkasan di sini."}
            </div>
          </div>
        );
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row bg-[#F7F8FA]">
      {/* Left: Pages CRUD + Component Library + Layers */}
      <aside className="w-full lg:w-[254px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-white flex flex-col overflow-y-auto">
        <div className="p-3.5 border-b border-[#E2E8F0]">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-semibold text-[#0F172A]">Halaman</h2>
            <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
              {pages.length}
            </span>
          </div>
          <div className="space-y-1.5">
            {pages.map((p) => {
              const isEditing = editingPageId === p.id;
              return (
                <div
                  key={p.id}
                  className={`rounded-md border px-2 py-1.5 transition-colors ${
                    activePage?.id === p.id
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
                          setSelectedCompId(p.components[0]?.id ?? null);
                          setJsonError(null);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div
                          className={`text-xs truncate ${
                            activePage?.id === p.id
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
                          className="w-6 h-6 rounded hover:bg-white text-[#2563EB] flex items-center justify-center"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Duplikat halaman ${p.name}`}
                          onClick={() => duplicatePage(p)}
                          className="w-6 h-6 rounded hover:bg-white text-[#475569] flex items-center justify-center"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={pages.length <= 1}
                          aria-label={`Hapus halaman ${p.name}`}
                          onClick={() => deletePage(p.id)}
                          className="w-6 h-6 rounded hover:bg-[#FEE2E2] text-[#DC2626] disabled:opacity-30 flex items-center justify-center"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex gap-1.5 mt-2">
            <input
              type="text"
              value={newPageName}
              onChange={(e) => setNewPageName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && addPage()}
              placeholder="Halaman baru..."
              aria-label="Nama halaman baru"
              className="flex-1 min-w-0 h-7 px-2 text-xs rounded border border-[#E2E8F0] bg-[#F8FAFC]"
            />
            <button
              type="button"
              onClick={addPage}
              aria-label="Tambah halaman"
              className="h-7 px-2 rounded border border-[#E2E8F0] hover:bg-[#F1F5F9]"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="p-3.5 border-b border-[#E2E8F0]">
          <h2 className="text-xs font-semibold text-[#0F172A] mb-2">Komponen UI</h2>
          <div className="grid grid-cols-2 gap-1.5">
            {COMP_LIBRARY.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.type}
                  type="button"
                  onClick={() => addComponent(item.type)}
                  className="flex items-center gap-1.5 px-2 py-1.5 rounded-md border border-[#E2E8F0] hover:border-[#2563EB]/40 hover:bg-[#F8FAFC] text-[11px] font-medium text-[#334155] text-left"
                >
                  <Icon className="w-3 h-3 shrink-0 text-[#64748B]" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3.5">
          <h2 className="text-xs font-semibold text-[#0F172A] mb-2">
            Layer ({activePage?.components.length || 0})
          </h2>
          <div className="space-y-1">
            {activePage?.components.map((c) => (
              <div
                key={c.id}
                className={`flex items-center justify-between gap-1 px-2 py-1 rounded text-[11px] ${
                  selectedCompId === c.id
                    ? "bg-[#EFF6FF] text-[#1D4ED8] font-medium"
                    : "text-[#475569] hover:bg-[#F8FAFC]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedCompId(c.id)}
                  className="truncate flex-1 text-left"
                >
                  {c.title}
                </button>
                <button
                  type="button"
                  aria-label={`${c.visible ? "Sembunyikan" : "Tampilkan"} ${c.title}`}
                  onClick={() => updateComponent(c.id, { visible: !c.visible })}
                  className="p-0.5 text-[#94A3B8] hover:text-[#0F172A]"
                >
                  {c.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  aria-label={`Hapus layer ${c.title}`}
                  onClick={() => deleteComponent(c.id)}
                  className="p-0.5 text-[#94A3B8] hover:text-[#DC2626]"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Center Artboard / Split / Monaco Code Editor */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="h-11 px-4 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-3 overflow-x-auto">
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-0.5 p-0.5 bg-[#F1F5F9] rounded-md">
              <button
                type="button"
                onClick={() => setViewMode("visual")}
                className={`px-2 py-1 rounded text-xs font-medium ${
                  viewMode === "visual" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"
                }`}
              >
                Visual
              </button>
              <button
                type="button"
                onClick={() => setViewMode("split")}
                className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 ${
                  viewMode === "split" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"
                }`}
              >
                <Columns2 className="w-3 h-3" />
                <span>Split</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("code")}
                className={`px-2 py-1 rounded text-xs font-medium flex items-center gap-1 ${
                  viewMode === "code" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"
                }`}
              >
                <Code2 className="w-3 h-3" />
                <span>Monaco</span>
              </button>
            </div>

            {viewMode !== "code" && (
              <div className="hidden sm:flex items-center gap-0.5 p-0.5 bg-[#F1F5F9] rounded-md">
                <button
                  type="button"
                  onClick={() => setDevice("desktop")}
                  aria-label="Mode Desktop"
                  className={`p-1 rounded ${
                    device === "desktop" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDevice("tablet")}
                  aria-label="Mode Tablet"
                  className={`p-1 rounded ${
                    device === "tablet" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"
                  }`}
                >
                  <Tablet className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDevice("mobile")}
                  aria-label="Mode Mobile"
                  className={`p-1 rounded ${
                    device === "mobile" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B]"
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                onOpenAi(
                  `Rancang ulang tata letak visual & tombol redirect untuk halaman "${activePage?.name || "Utama"}" agar terhubung ke tabel mockup dan halaman lain.`
                )
              }
              className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:border-[#2563EB]/40 text-xs font-medium text-[#2563EB] whitespace-nowrap"
            >
              Susun UI AI
            </button>
            <button
              type="button"
              onClick={() => {
                setPreviewHistory([]);
                setPreviewNotice(null);
                setPreviewSearch("");
                setPreviewOpen(true);
              }}
              className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] flex items-center gap-1 whitespace-nowrap"
            >
              <Play className="w-3 h-3" />
              <span>Preview Live</span>
            </button>
            <button
              type="button"
              onClick={onNextToProject}
              className="h-7 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Proyek</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col xl:flex-row">
          {viewMode !== "code" && (
            <div className="flex-1 overflow-auto dot-grid p-5 flex justify-center items-start">
              <div
                data-testid="ui-artboard"
                style={{ width: "100%", maxWidth: frameWidth }}
                className={`bg-[#F8FAFC] border rounded-xl overflow-hidden transition-all duration-300 ${
                  tourPageId && activePage?.id === tourPageId
                    ? "border-[#10B981] ring-4 ring-[#10B981] tour-spotlight"
                    : "border-[#CBD5E1] shadow-sm"
                }`}
              >
                <div className="h-7 px-3 bg-white border-b border-[#E2E8F0] flex items-center justify-between text-[10px] font-mono text-[#64748B] tabular-nums">
                  <span>
                    {activePage?.name} · {activePage?.route}
                  </span>
                  <span>{frameWidth}px</span>
                </div>

                <div className="p-4 grid grid-cols-12 gap-3.5">
                  {activePage?.components
                    .filter((c) => c.visible)
                    .map((comp) => {
                      const isSelected = selectedCompId === comp.id;
                      const spanClass =
                        device === "mobile"
                          ? "col-span-12"
                          : comp.width === "half"
                          ? "col-span-12 md:col-span-6"
                          : comp.width === "third"
                          ? "col-span-12 md:col-span-4"
                          : "col-span-12";
                      return (
                        <div
                          key={comp.id}
                          onClick={() => setSelectedCompId(comp.id)}
                          className={`${spanClass} relative rounded-lg transition-all cursor-pointer ${
                            isSelected
                              ? "ring-2 ring-[#2563EB] ring-offset-2"
                              : "hover:ring-1 hover:ring-[#2563EB]/40"
                          }`}
                        >
                          {renderBlock(comp, false)}
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          )}

          {viewMode !== "visual" && activePage && (
            <div
              className={`${
                viewMode === "split"
                  ? "xl:w-[46%] border-t xl:border-t-0 xl:border-l border-[#E2E8F0] min-h-[260px]"
                  : "flex-1"
              } flex flex-col bg-[#0F172A] min-h-0`}
            >
              <div className="h-9 px-3 bg-[#0B1220] border-b border-[#1E293B] flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCodeLangTab("json")}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                      codeLangTab === "json"
                        ? "bg-[#2563EB] text-white"
                        : "text-[#94A3B8] hover:text-white"
                    }`}
                  >
                    blueprint.json
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeLangTab("tsx")}
                    className={`px-2 py-0.5 rounded text-[11px] font-mono ${
                      codeLangTab === "tsx"
                        ? "bg-[#2563EB] text-white"
                        : "text-[#94A3B8] hover:text-white"
                    }`}
                  >
                    Page.tsx
                  </button>
                </div>
                <span className="text-[10px] text-[#64748B]">
                  Autocomplete aktif (Ctrl+Space)
                </span>
              </div>
              <div className="flex-1 min-h-0">
                {codeLangTab === "json" ? (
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
                    ariaLabel="Editor Blueprint JSON Monaco"
                    autocomplete={jsonAutocomplete}
                  />
                ) : (
                  <StudioMonacoEditor
                    value={generatedTsx}
                    onChange={(code) =>
                      updatePage(activePage.id, (p) => ({ ...p, customCode: code }))
                    }
                    language="typescript"
                    ariaLabel="Editor Kode Halaman TSX Monaco"
                    autocomplete={tsxAutocomplete}
                  />
                )}
              </div>
              {jsonError && codeLangTab === "json" && (
                <div className="px-3 py-2 bg-[#450A0A]/80 border-t border-[#7F1D1D] text-[11px] font-mono text-[#FECACA]">
                  JSON Error: {jsonError}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Inspector */}
      <aside className="w-full lg:w-[272px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#E2E8F0] bg-white p-4 overflow-y-auto">
        <h2 className="text-sm font-semibold text-[#0F172A] mb-3">Inspektor UI</h2>

        {selectedComp ? (
          <div className="space-y-3.5">
            <div>
              <label
                htmlFor="ui-comp-title"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Judul / Label
              </label>
              <input
                id="ui-comp-title"
                type="text"
                value={selectedComp.title}
                onChange={(e) =>
                  updateComponent(selectedComp.id, { title: e.target.value })
                }
                className="w-full h-9 px-3 text-sm rounded-md border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="ui-comp-subtitle"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Subjudul / Teks Sekunder
              </label>
              <input
                id="ui-comp-subtitle"
                type="text"
                value={selectedComp.subtitle || ""}
                onChange={(e) =>
                  updateComponent(selectedComp.id, { subtitle: e.target.value })
                }
                className="w-full h-9 px-3 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white"
              />
            </div>

            <div>
              <label
                htmlFor="ui-comp-binding"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Binding Tabel Mockup
              </label>
              <select
                id="ui-comp-binding"
                value={selectedComp.tableBinding || ""}
                onChange={(e) =>
                  updateComponent(selectedComp.id, {
                    tableBinding: e.target.value || undefined,
                  })
                }
                className="w-full h-9 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] font-mono"
              >
                <option value="">Tidak terhubung</option>
                {tableNames.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
                {selectedComp.tableBinding &&
                  !tableNames.includes(selectedComp.tableBinding) && (
                    <option value={selectedComp.tableBinding}>
                      {selectedComp.tableBinding} (tidak ditemukan)
                    </option>
                  )}
              </select>
            </div>

            {/* Action / Redirect Binding */}
            <div className="pt-3 border-t border-[#E2E8F0] space-y-2.5">
              <div className="text-xs font-semibold text-[#0F172A]">
                Aksi & Redirect Halaman
              </div>
              <div>
                <label
                  htmlFor="ui-comp-action-type"
                  className="block text-[11px] font-medium text-[#475569] mb-1"
                >
                  Aksi Saat Diklik
                </label>
                <select
                  id="ui-comp-action-type"
                  value={selectedComp.actionType || "none"}
                  onChange={(e) =>
                    updateComponent(selectedComp.id, {
                      actionType: e.target.value as UiActionType,
                    })
                  }
                  className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
                >
                  <option value="none">Tidak ada aksi</option>
                  <option value="navigate">Redirect ke Halaman</option>
                  <option value="submit_form">Simpan Form ke Mock Data</option>
                  <option value="open_modal">Notifikasi / Modal Info</option>
                </select>
              </div>

              {selectedComp.actionType === "navigate" && (
                <div>
                  <label
                    htmlFor="ui-comp-action-target"
                    className="block text-[11px] font-medium text-[#475569] mb-1"
                  >
                    Halaman Tujuan
                  </label>
                  <select
                    id="ui-comp-action-target"
                    value={selectedComp.actionTarget || ""}
                    onChange={(e) =>
                      updateComponent(selectedComp.id, {
                        actionTarget: e.target.value,
                      })
                    }
                    className="w-full h-8 px-2 text-xs font-mono rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
                  >
                    <option value="">Pilih route tujuan...</option>
                    {pages.map((p) => (
                      <option key={p.id} value={p.route}>
                        {p.name} ({p.route})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {selectedComp.actionType === "submit_form" && (
                <div>
                  <label
                    htmlFor="ui-comp-submit-target"
                    className="block text-[11px] font-medium text-[#475569] mb-1"
                  >
                    Tabel Tujuan Mock Data
                  </label>
                  <select
                    id="ui-comp-submit-target"
                    value={selectedComp.actionTarget || ""}
                    onChange={(e) =>
                      updateComponent(selectedComp.id, {
                        actionTarget: e.target.value,
                      })
                    }
                    className="w-full h-8 px-2 text-xs font-mono rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
                  >
                    {tableNames.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <span className="block text-xs font-medium text-[#475569] mb-1">
                Lebar Grid
              </span>
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-[#F1F5F9] rounded-md">
                {(["full", "half", "third"] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => updateComponent(selectedComp.id, { width: w })}
                    className={`py-1.5 text-[11px] font-medium rounded ${
                      selectedComp.width === w
                        ? "bg-white text-[#0F172A] shadow-xs"
                        : "text-[#64748B]"
                    }`}
                  >
                    {w === "full" ? "100%" : w === "half" ? "50%" : "33%"}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="ui-comp-custom-class"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Custom Class (Tailwind)
              </label>
              <input
                id="ui-comp-custom-class"
                type="text"
                value={selectedComp.customClass || ""}
                onChange={(e) =>
                  updateComponent(selectedComp.id, { customClass: e.target.value })
                }
                placeholder="shadow-md border-blue-200..."
                className="w-full h-8 px-2.5 text-[11px] font-mono rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
              />
            </div>

            <div>
              <label
                htmlFor="ui-comp-accent-custom"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Warna Aksen
              </label>
              <div className="flex items-center gap-2">
                {["#2563EB", "#0F172A", "#16A34A", "#D97706", "#DC2626"].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Pilih warna ${hex}`}
                    onClick={() => updateComponent(selectedComp.id, { accent: hex })}
                    style={{ backgroundColor: hex }}
                    className={`w-6 h-6 rounded-full border-2 ${
                      (selectedComp.accent || "#2563EB") === hex
                        ? "border-[#0F172A] scale-110"
                        : "border-white"
                    }`}
                  />
                ))}
                <input
                  id="ui-comp-accent-custom"
                  type="color"
                  aria-label="Pilih warna kustom"
                  value={selectedComp.accent || "#2563EB"}
                  onChange={(e) =>
                    updateComponent(selectedComp.id, { accent: e.target.value })
                  }
                  className="w-7 h-7 p-0 border border-[#E2E8F0] rounded cursor-pointer bg-transparent"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-[#E2E8F0] grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => moveComponent(selectedComp.id, -1)}
                className="h-8 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs flex items-center justify-center gap-1 text-[#334155]"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span>Naik</span>
              </button>
              <button
                type="button"
                onClick={() => moveComponent(selectedComp.id, 1)}
                className="h-8 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs flex items-center justify-center gap-1 text-[#334155]"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span>Turun</span>
              </button>
              <button
                type="button"
                onClick={() => duplicateComponent(selectedComp.id)}
                className="h-8 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs flex items-center justify-center gap-1 text-[#334155]"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplikat</span>
              </button>
              <button
                type="button"
                onClick={() => deleteComponent(selectedComp.id)}
                className="h-8 rounded-md border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs flex items-center justify-center gap-1 text-[#DC2626]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="py-6 text-xs text-[#64748B] leading-relaxed">
            Pilih komponen pada artboard untuk mengubah label, aksi redirect halaman,
            binding tabel mockup, atau beralih ke mode <strong>Split / Monaco</strong>.
          </div>
        )}
      </aside>

      {/* Interactive Live Preview Modal with Working Redirects & Live Form Submission */}
      {previewOpen && activePage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Preview Interaktif Aplikasi"
          className="fixed inset-0 z-50 bg-[#0F172A]/60 backdrop-blur-xs p-4 md:p-8 flex items-center justify-center"
        >
          <div className="bg-white rounded-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="h-12 px-5 border-b border-[#E2E8F0] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 overflow-x-auto">
                {previewHistory.length > 0 && (
                  <button
                    type="button"
                    aria-label="Kembali ke halaman sebelumnya"
                    onClick={() => {
                      const prevId = previewHistory[previewHistory.length - 1];
                      setPreviewHistory((h) => h.slice(0, -1));
                      setActivePageId(prevId);
                    }}
                    className="px-2 py-1 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs text-[#334155] flex items-center gap-1 shrink-0"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>Kembali</span>
                  </button>
                )}
                <span className="text-xs font-mono text-[#64748B] shrink-0">
                  {activePage.route}
                </span>
                <span className="text-[#CBD5E1]">|</span>
                {pages.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActivePageId(p.id)}
                    className={`px-2.5 py-1 text-xs rounded-md whitespace-nowrap ${
                      p.id === activePage.id
                        ? "bg-[#EFF6FF] text-[#1D4ED8] font-medium"
                        : "text-[#64748B] hover:text-[#0F172A]"
                    }`}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {previewNotice && (
                  <span className="text-xs font-medium text-[#15803D] whitespace-nowrap">
                    {previewNotice}
                  </span>
                )}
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
            <div className="flex-1 overflow-auto p-6 bg-[#F8FAFC] grid grid-cols-12 gap-4">
              {activePage.components
                .filter((c) => c.visible)
                .map((comp) => (
                  <div
                    key={comp.id}
                    className={
                      comp.width === "half"
                        ? "col-span-12 md:col-span-6"
                        : comp.width === "third"
                        ? "col-span-12 md:col-span-4"
                        : "col-span-12"
                    }
                  >
                    {renderBlock(comp, true)}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
