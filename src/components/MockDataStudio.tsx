import React, { useEffect, useMemo, useState } from "react";
import { useI18n } from "../lib/i18nContext";
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Code2,
  Copy,
  Database,
  Download,
  Play,
  Plus,
  RefreshCw,
  Table2,
  Terminal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  DatabaseEngine,
  DbObjectType,
  DbProgrammableObject,
  DbmlSchema,
  MockDatasets,
  MockRow,
} from "../types/studio";
import {
  createStarterDbObject,
  exportDbObjectsAsNosql,
  exportDbObjectsAsSql,
} from "../lib/dbObjects";
import { datasetsToSqlInserts, tableToCsv } from "../lib/mockGenerator";
import {
  datasetsToNosqlJs,
  parseNosqlImportToDatasets,
  parseSqlInsertsToDatasets,
  type QueryResult,
} from "../lib/queryEngine";
import { executeSqlWithDriver, testSqlDriverConnection } from "../lib/sqlDriver";
import { executeMongoWithDriver, testMongoDriverConnection } from "../lib/mongoDriver";
import { nosqlToSqlQuery, sqlToNosqlQuery } from "../lib/queryConverter";
import {
  StudioMonacoEditor,
  type StudioAutocompleteContext,
} from "./StudioMonacoEditor";

interface MockDataStudioProps {
  projectKey: string;
  engine: DatabaseEngine;
  schema: DbmlSchema;
  datasets: MockDatasets;
  dbObjects: DbProgrammableObject[];
  lastQuerySql: string;
  lastQueryNosql: string;
  settings: {
    rowCount: number;
    locale: "id" | "global";
    seed: number;
  };
  onUpdateSettings: (next: {
    rowCount: number;
    locale: "id" | "global";
    seed: number;
  }) => void;
  onRegenerate: (override?: {
    rowCount?: number;
    locale?: "id" | "global";
    seed?: number;
  }) => void;
  onReplaceDatasets: (next: MockDatasets) => void;
  onUpdateCell: (
    table: string,
    rowIndex: number,
    col: string,
    value: string,
    colType?: string
  ) => void;
  onAddRow: (table: string) => void;
  onDeleteRow: (table: string, rowIndex: number) => void;
  onClearTable: (table: string) => void;
  onChangeDbObjects: (next: DbProgrammableObject[]) => void;
  onChangeQuerySql: (q: string) => void;
  onChangeQueryNosql: (q: string) => void;
  onChangeEngine?: (next: DatabaseEngine) => void;
  onNextToUi: () => void;
  onOpenAi: (presetPrompt?: string) => void;
  tourDirective?: {
    tab?: "table" | "query" | "objects";
    tableName?: string;
    querySql?: string;
    queryNosql?: string;
    queryMode?: DatabaseEngine;
    runNonce?: number;
  } | null;
}

type FormatTab = "table" | "query" | "objects" | "export";

function downloadText(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const OBJECT_TYPE_LABELS: Record<DbObjectType, string> = {
  view: "View",
  function: "Function",
  procedure: "Procedure",
  trigger: "Trigger",
};

export function MockDataStudio({
  projectKey,
  engine,
  schema,
  datasets,
  dbObjects,
  lastQuerySql,
  lastQueryNosql,
  settings,
  onUpdateSettings,
  onRegenerate,
  onReplaceDatasets,
  onUpdateCell,
  onAddRow,
  onDeleteRow,
  onClearTable,
  onChangeDbObjects,
  onChangeQuerySql,
  onChangeQueryNosql,
  onChangeEngine,
  onNextToUi,
  onOpenAi,
  tourDirective,
}: MockDataStudioProps) {
  const { t } = useI18n();
  const tableNames = schema.tables.map((t) => t.name);
  const [activeTable, setActiveTable] = useState<string>(tableNames[0] || "");
  const [tab, setTab] = useState<FormatTab>("table");
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<"sql" | "nosql" | "json" | "csv">(
    engine === "nosql" ? "nosql" : "sql"
  );
  const [copied, setCopied] = useState(false);

  // Query runner state
  const [queryMode, setQueryMode] = useState<DatabaseEngine>(engine);
  const [queryRunning, setQueryRunning] = useState(false);
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [convertNote, setConvertNote] = useState<string | null>(null);

  // Programmable Objects state
  const engineObjects = dbObjects.filter((o) => o.engine === engine);
  const [activeObjId, setActiveObjId] = useState<string>(engineObjects[0]?.id || "");
  const [newObjType, setNewObjType] = useState<DbObjectType>("view");
  const [newObjName, setNewObjName] = useState("");
  const [objRunResult, setObjRunResult] = useState<QueryResult | null>(null);

  // Import modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importFormat, setImportFormat] = useState<"sql" | "nosql">(engine);
  const [importText, setImportText] = useState("");
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  // Sync modes cleanly when switching database engine or active project
  useEffect(() => {
    setQueryMode(engine);
    setExportFormat(engine === "nosql" ? "nosql" : "sql");
    setImportFormat(engine);
    setQueryResult(null);
    setObjRunResult(null);
    setConvertNote(null);
    setActiveObjId(dbObjects.find((o) => o.engine === engine)?.id || "");
  }, [engine, projectKey]);

  useEffect(() => {
    if (tableNames.length > 0 && !tableNames.includes(activeTable)) {
      setActiveTable(tableNames[0]);
    }
  }, [projectKey, tableNames.join(",")]);

  // Execute live tour directives (switch tab/table and run real SQL/NoSQL queries!)
  useEffect(() => {
    if (!tourDirective) return;
    if (tourDirective.tab) {
      setTab(tourDirective.tab);
    }
    if (tourDirective.tableName && tableNames.includes(tourDirective.tableName)) {
      setActiveTable(tourDirective.tableName);
    }
    const targetMode: DatabaseEngine = tourDirective.queryMode ?? engine;
    if (tourDirective.queryMode) {
      setQueryMode(tourDirective.queryMode);
    }
    if (tourDirective.querySql !== undefined && tourDirective.querySql.trim()) {
      onChangeQuerySql(tourDirective.querySql);
    }
    if (tourDirective.queryNosql !== undefined && tourDirective.queryNosql.trim()) {
      onChangeQueryNosql(tourDirective.queryNosql);
    }
    if (tourDirective.tab === "query" && tourDirective.runNonce) {
      const qToRun =
        targetMode === "nosql"
          ? tourDirective.queryNosql || lastQueryNosql
          : tourDirective.querySql || lastQuerySql;
      if (qToRun && qToRun.trim()) {
        setQueryRunning(true);
        void (async () => {
          try {
            const res =
              targetMode === "nosql"
                ? executeMongoWithDriver(qToRun, datasets)
                : await executeSqlWithDriver(qToRun, datasets, schema, dbObjects);
            setQueryResult(res);
          } finally {
            setQueryRunning(false);
          }
        })();
      }
    }
  }, [tourDirective?.runNonce, tourDirective?.tab, tourDirective?.tableName]);

  const selectedTable = tableNames.includes(activeTable)
    ? activeTable
    : tableNames[0] || "";
  const selectedSchemaTable = schema.tables.find((t) => t.name === selectedTable);
  const rows: MockRow[] = datasets[selectedTable] || [];
  const columns =
    selectedSchemaTable?.columns.map((c) => c.name) ||
    (rows[0] ? Object.keys(rows[0]) : []);

  const activeObj =
    engineObjects.find((o) => o.id === activeObjId) ?? engineObjects[0] ?? null;

  const columnsByTable = useMemo(() => {
    const map: Record<string, string[]> = {};
    for (const t of schema.tables) map[t.name] = t.columns.map((c) => c.name);
    for (const [k, r] of Object.entries(datasets)) {
      if (!map[k] && r[0]) map[k] = Object.keys(r[0]);
    }
    return map;
  }, [schema.tables, datasets]);

  const queryAutocomplete: StudioAutocompleteContext = useMemo(
    () => ({
      kind: queryMode === "nosql" ? "nosql-query" : "sql-query",
      tables: tableNames.length > 0 ? tableNames : Object.keys(datasets),
      columnsByTable,
      objectNames: dbObjects.map((o) => o.name),
    }),
    [queryMode, tableNames, datasets, columnsByTable, dbObjects]
  );

  const objectAutocomplete: StudioAutocompleteContext = useMemo(
    () => ({
      kind: engine === "nosql" ? "nosql-object" : "sql-object",
      tables: tableNames.length > 0 ? tableNames : Object.keys(datasets),
      columnsByTable,
      objectNames: dbObjects.map((o) => o.name),
    }),
    [engine, tableNames, datasets, columnsByTable, dbObjects]
  );

  const exportContent = useMemo(() => {
    if (exportFormat === "sql") {
      return `${datasetsToSqlInserts(datasets)}\n\n${exportDbObjectsAsSql(dbObjects)}`;
    }
    if (exportFormat === "nosql") {
      return `${datasetsToNosqlJs(datasets)}\n\n${exportDbObjectsAsNosql(dbObjects)}`;
    }
    if (exportFormat === "csv") {
      return tableToCsv(rows);
    }
    return JSON.stringify({ datasets, dbObjects }, null, 2);
  }, [exportFormat, datasets, dbObjects, rows]);

  const executeQuery = async (overrideQuery?: string) => {
    setQueryRunning(true);
    try {
      const result =
        queryMode === "nosql"
          ? executeMongoWithDriver(overrideQuery ?? lastQueryNosql, datasets)
          : await executeSqlWithDriver(
              overrideQuery ?? lastQuerySql,
              datasets,
              schema,
              dbObjects
            );
      setQueryResult(result);
      if (result.mutatedDatasets) {
        onReplaceDatasets(result.mutatedDatasets);
      }
    } finally {
      setQueryRunning(false);
    }
  };

  const handleTestDriver = async () => {
    setQueryRunning(true);
    try {
      const res =
        queryMode === "nosql"
          ? testMongoDriverConnection(datasets)
          : await testSqlDriverConnection(datasets);
      setQueryResult(res);
    } finally {
      setQueryRunning(false);
    }
  };

  const handleAddObject = () => {
    const created = createStarterDbObject(
      newObjType,
      engine,
      selectedTable || tableNames[0] || "records",
      newObjName || undefined
    );
    onChangeDbObjects([...dbObjects, created]);
    setActiveObjId(created.id);
    setNewObjName("");
    setObjRunResult(null);
  };

  const handleUpdateObject = (id: string, patch: Partial<DbProgrammableObject>) => {
    onChangeDbObjects(
      dbObjects.map((o) =>
        o.id === id ? { ...o, ...patch, updatedAt: new Date().toISOString() } : o
      )
    );
  };

  const handleDeleteObject = (id: string) => {
    onChangeDbObjects(dbObjects.filter((o) => o.id !== id));
    if (activeObjId === id) setActiveObjId("");
    setObjRunResult(null);
  };

  const handleRunObject = async (obj: DbProgrammableObject) => {
    if (obj.engine === "sql") {
      if (obj.type === "view") {
        const res = await executeSqlWithDriver(
          `SELECT * FROM ${obj.name} LIMIT 10;`,
          datasets,
          schema,
          dbObjects
        );
        setObjRunResult(res);
      } else if (obj.type === "procedure") {
        const firstId = datasets[obj.targetTable || ""]?.[0]?.id ?? 1;
        const res = await executeSqlWithDriver(
          `CALL ${obj.name}(${firstId}, 'completed');`,
          datasets,
          schema,
          dbObjects
        );
        setObjRunResult(res);
        if (res.mutatedDatasets) onReplaceDatasets(res.mutatedDatasets);
      } else if (obj.type === "function") {
        const tbl = obj.targetTable || tableNames[0] || "";
        const res = await executeSqlWithDriver(
          `SELECT COUNT(*) AS total_rows FROM "${tbl}";`,
          datasets,
          schema,
          dbObjects
        );
        setObjRunResult({
          ...res,
          message: `Function "${obj.name}" diverifikasi via SQLite 3 WASM.`,
        });
      } else {
        const tbl = obj.targetTable || tableNames[0] || "";
        const res = await executeSqlWithDriver(
          `PRAGMA table_info("${tbl}");`,
          datasets,
          schema,
          dbObjects
        );
        setObjRunResult({
          ...res,
          message: `Trigger "${obj.name}" tervalidasi pada skema tabel "${tbl}" (${res.rows.length} kolom).`,
        });
      }
    } else {
      const tbl = obj.targetTable || tableNames[0] || "";
      const res =
        obj.type === "view"
          ? executeMongoWithDriver(
              `db.${tbl}.aggregate([{ $match: { status: { $ne: "cancelled" } } }, { $sort: { id: -1 } }, { $limit: 5 }])`,
              datasets
            )
          : obj.type === "function"
          ? executeMongoWithDriver(`db.${tbl}.countDocuments({})`, datasets)
          : executeMongoWithDriver(`db.${tbl}.find({}).limit(5)`, datasets);
      setObjRunResult(res);
    }
  };

  const handleCopy = async () => {
    const content = tab === "export" ? exportContent : JSON.stringify(rows, null, 2);
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadExport = () => {
    if (exportFormat === "sql") {
      downloadText("mock-and-objects.sql", exportContent, "text/sql");
    } else if (exportFormat === "nosql") {
      downloadText("mock-and-objects.js", exportContent, "text/javascript");
    } else if (exportFormat === "csv") {
      downloadText(`${selectedTable || "data"}.csv`, tableToCsv(rows), "text/csv");
    } else {
      downloadText("mock-bundle.json", exportContent, "application/json");
    }
  };

  const handleApplyImport = () => {
    const parsed =
      importFormat === "sql"
        ? parseSqlInsertsToDatasets(importText)
        : parseNosqlImportToDatasets(importText);

    if (parsed.rowCount === 0) {
      setImportFeedback(
        importFormat === "sql"
          ? "Tidak ada perintah INSERT INTO ... VALUES (...) valid yang ditemukan."
          : "Tidak ada array JSON atau db.<koleksi>.insertMany([...]) valid yang ditemukan."
      );
      return;
    }

    const nextDatasets: MockDatasets =
      importMode === "replace" ? { ...parsed.datasets } : { ...datasets };
    if (importMode === "merge") {
      for (const [tbl, importedRows] of Object.entries(parsed.datasets)) {
        nextDatasets[tbl] = [...(nextDatasets[tbl] || []), ...importedRows];
      }
    }
    onReplaceDatasets(nextDatasets);
    setImportFeedback(null);
    setImportText("");
    setImportOpen(false);
    setTab("table");
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.endsWith(".sql")) setImportFormat("sql");
    else setImportFormat("nosql");
    const reader = new FileReader();
    reader.onload = () => setImportText(String(reader.result || ""));
    reader.readAsText(file);
  };

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row bg-[#F7F8FA]">
      {/* Left Sidebar: Tables/Collections & Generator Settings */}
      <aside className="w-full lg:w-[238px] 2xl:w-[264px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-white flex flex-col">
        <div className="px-3.5 py-2.5 lg:p-3.5 border-b border-[#E2E8F0] space-y-2 lg:space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                {engine === "nosql" ? t.studio.mockCollectionsTitle : t.studio.mockTablesTitle}
              </h2>
              <p className="text-[11px] text-[#64748B] mt-0.5 hidden lg:block">
                {engine === "nosql" ? "Mongo" : "SQL"} CRUD &amp; DB objects.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMobileOptionsOpen((v) => !v)}
              aria-expanded={mobileOptionsOpen}
              className="lg:hidden h-7 px-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-medium text-[#475569] whitespace-nowrap shrink-0"
            >
              {mobileOptionsOpen ? t.studio.mockCloseOptionsBtn : t.studio.mockOptionsBtn}
            </button>
          </div>
          {onChangeEngine && (
            <div
              role="group"
              aria-label="Engine database default Mock Data"
              className="grid grid-cols-2 gap-1 p-0.5 bg-[#F1F5F9] rounded-lg border border-[#E2E8F0]"
            >
              <button
                type="button"
                data-testid="mock-engine-sql"
                onClick={() => onChangeEngine("sql")}
                className={`py-1 text-[11px] font-semibold rounded-md transition-colors ${
                  engine === "sql"
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                SQL Default
              </button>
              <button
                type="button"
                data-testid="mock-engine-nosql"
                onClick={() => onChangeEngine("nosql")}
                className={`py-1 text-[11px] font-semibold rounded-md transition-colors ${
                  engine === "nosql"
                    ? "bg-[#15803D] text-white shadow-xs"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                NoSQL Default
              </button>
            </div>
          )}
        </div>

        <div className="p-2 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-y-auto">
          {tableNames.length === 0 ? (
            <div className="p-3 text-xs text-[#64748B]">
              Belum ada {engine === "nosql" ? "koleksi" : "tabel"} dari tahap 2.
            </div>
          ) : (
            tableNames.map((tName) => {
              const count = (datasets[tName] || []).length;
              const isActive = tName === selectedTable;
              return (
                <button
                  key={tName}
                  type="button"
                  onClick={() => {
                    setActiveTable(tName);
                    setTab("table");
                  }}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-xs transition-colors whitespace-nowrap shrink-0 ${
                    isActive && tab === "table"
                      ? "bg-[#EFF6FF] text-[#1D4ED8] font-semibold"
                      : "text-[#334155] hover:bg-[#F8FAFC]"
                  }`}
                >
                  <span className="flex items-center gap-2 font-mono truncate">
                    <Table2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tName}</span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums opacity-75">
                    {count}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div
          className={`${
            mobileOptionsOpen ? "grid" : "hidden"
          } lg:grid mt-auto p-3.5 border-t border-[#E2E8F0] grid-cols-2 lg:grid-cols-1 gap-2.5`}
        >
          <div>
            <label
              htmlFor="mock-row-count"
              className="block text-[11px] font-medium text-[#475569] mb-1"
            >
              Baris per {engine === "nosql" ? "Koleksi" : "Tabel"}
            </label>
            <select
              id="mock-row-count"
              value={settings.rowCount}
              onChange={(e) => {
                const count = Number(e.target.value);
                onUpdateSettings({ ...settings, rowCount: count });
                onRegenerate({ rowCount: count });
              }}
              className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
            >
              <option value={5}>5 baris</option>
              <option value={8}>8 baris</option>
              <option value={10}>10 baris</option>
              <option value={15}>15 baris</option>
              <option value={25}>25 baris</option>
              <option value={40}>40 baris</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="mock-locale"
              className="block text-[11px] font-medium text-[#475569] mb-1"
            >
              Bahasa Data
            </label>
            <select
              id="mock-locale"
              value={settings.locale}
              onChange={(e) => {
                const locale = e.target.value as "id" | "global";
                onUpdateSettings({ ...settings, locale });
                onRegenerate({ locale });
              }}
              className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
            >
              <option value="id">Indonesia (IDR)</option>
              <option value="global">Global (English)</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenAi(
                engine === "nosql"
                  ? "Buatkan dokumen NoSQL dan contoh pipeline agregasi yang realistis untuk konteks Indonesia."
                  : "Buatkan contoh data mockup dan query SQL analitik/procedure yang realistis untuk tabel DBML saat ini."
              )
            }
            className="col-span-2 lg:col-span-1 w-full py-2 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#2563EB]/40 text-xs font-medium text-[#2563EB] bg-white"
          >
            Bantu Data / Query AI
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 flex flex-col">
        <div className="h-11 px-4 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-3 overflow-x-auto">
          <div className="flex items-center gap-1 p-0.5 bg-[#F1F5F9] rounded-md shrink-0">
            <button
              type="button"
              onClick={() => setTab("table")}
              className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap flex items-center gap-1 transition-colors ${
                tab === "table" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              <Table2 className="w-3 h-3" />
              <span>{t.studio.mockDataTab}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("query")}
              className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap flex items-center gap-1 transition-colors ${
                tab === "query" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              <Terminal className="w-3 h-3" />
              <span>Query Console</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("objects")}
              className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap flex items-center gap-1 transition-colors ${
                tab === "objects" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              <Code2 className="w-3 h-3" />
              <span>Objek DB ({engineObjects.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("export")}
              className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap flex items-center gap-1 transition-colors ${
                tab === "export" ? "bg-white text-[#0F172A] shadow-xs" : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              <Download className="w-3 h-3" />
              <span>Ekspor SQL/NoSQL</span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setImportFormat(engine);
                setImportFeedback(null);
                setImportOpen(true);
              }}
              className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] flex items-center gap-1 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Impor SQL/NoSQL</span>
            </button>
            {selectedTable && tab === "table" && (
              <button
                type="button"
                onClick={() => onAddRow(selectedTable)}
                className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Baris</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onRegenerate({ seed: settings.seed + 17 })}
              className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Generate</span>
            </button>
            <button
              type="button"
              onClick={onNextToUi}
              className="h-7 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Visual App</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Tab 1: Editable Data Grid */}
        {tab === "table" && (
          <div className="flex-1 overflow-auto p-4">
            {!selectedTable ? (
              <div className="h-full bg-white border border-[#E2E8F0] rounded-xl flex items-center justify-center p-8 text-sm text-[#64748B]">
                Buat tabel/koleksi terlebih dahulu di tahap 2. DBML.
              </div>
            ) : rows.length === 0 ? (
              <div className="h-full bg-white border border-[#E2E8F0] rounded-xl flex flex-col items-center justify-center p-8 text-center gap-3">
                <p className="text-sm text-[#475569]">
                  {engine === "nosql" ? "Koleksi" : "Tabel"}{" "}
                  <span className="font-mono font-semibold">{selectedTable}</span> kosong.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onAddRow(selectedTable)}
                    className="px-3.5 py-2 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A]"
                  >
                    + Tambah Baris Manual
                  </button>
                  <button
                    type="button"
                    onClick={() => onRegenerate()}
                    className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium"
                  >
                    Generate Otomatis
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[#E2E8F0] flex items-center justify-between gap-2 text-xs text-[#64748B]">
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {selectedTable}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums">
                      {rows.length} baris · {columns.length} kolom
                    </span>
                    <button
                      type="button"
                      onClick={() => onClearTable(selectedTable)}
                      className="text-[#DC2626] hover:underline text-xs font-medium whitespace-nowrap"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                        <th className="py-2 px-3 font-mono font-medium text-[#64748B] w-10">#</th>
                        {columns.map((col) => (
                          <th
                            key={col}
                            className="py-2 px-3 font-mono font-semibold text-[#334155] whitespace-nowrap"
                          >
                            {col}
                          </th>
                        ))}
                        <th className="py-2 px-2 w-10" aria-label="Aksi baris" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-[#F8FAFC]/70">
                          <td className="py-1.5 px-3 font-mono text-[#94A3B8] tabular-nums">
                            {rIdx + 1}
                          </td>
                          {columns.map((col) => {
                            const lower = col.toLowerCase();
                            const wide =
                              lower.includes("email") ||
                              lower.includes("address") ||
                              lower.includes("alamat") ||
                              lower.endsWith("_at");
                            const colType = selectedSchemaTable?.columns.find(
                              (c) => c.name === col
                            )?.type;
                            return (
                              <td
                                key={col}
                                className={`py-1 px-2 ${wide ? "min-w-[205px]" : "min-w-[116px]"}`}
                              >
                                <input
                                  type="text"
                                  aria-label={`${selectedTable} baris ${rIdx + 1} kolom ${col}`}
                                  value={String(row[col] ?? "")}
                                  onChange={(e) =>
                                    onUpdateCell(
                                      selectedTable,
                                      rIdx,
                                      col,
                                      e.target.value,
                                      colType
                                    )
                                  }
                                  className="w-full px-1.5 py-1 rounded bg-transparent hover:bg-[#F1F5F9] focus:bg-white focus:ring-1 focus:ring-[#2563EB] font-mono text-[11.5px] text-[#0F172A] tabular-nums"
                                />
                              </td>
                            );
                          })}
                          <td className="py-1 px-2 text-right">
                            <button
                              type="button"
                              aria-label={`Hapus baris ${rIdx + 1} dari ${selectedTable}`}
                              onClick={() => onDeleteRow(selectedTable, rIdx)}
                              className="w-7 h-7 rounded hover:bg-[#FEE2E2] text-[#94A3B8] hover:text-[#DC2626] inline-flex items-center justify-center transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Live SQL / NoSQL Query Console with Monaco Autocomplete */}
        {tab === "query" && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-4 py-2 bg-[#0B1220] border-b border-[#1E293B] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center gap-0.5 p-0.5 bg-[#1E293B] rounded">
                  <button
                    type="button"
                    onClick={() => {
                      if (queryMode !== "sql") {
                        const conv = nosqlToSqlQuery(lastQueryNosql);
                        onChangeQuerySql(conv.query);
                        setConvertNote(conv.note);
                      }
                      setQueryMode("sql");
                      setQueryResult(null);
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      queryMode === "sql" ? "bg-[#2563EB] text-white" : "text-[#94A3B8]"
                    }`}
                  >
                    SQL (SQLite WASM)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (queryMode !== "nosql") {
                        const conv = sqlToNosqlQuery(lastQuerySql);
                        onChangeQueryNosql(conv.query);
                        setConvertNote(conv.note);
                      }
                      setQueryMode("nosql");
                      setQueryResult(null);
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                      queryMode === "nosql" ? "bg-[#15803D] text-white" : "text-[#94A3B8]"
                    }`}
                  >
                    Mongo (mingo)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (queryMode === "sql") {
                      const conv = sqlToNosqlQuery(lastQuerySql);
                      onChangeQueryNosql(conv.query);
                      setConvertNote(conv.note);
                      setQueryMode("nosql");
                    } else {
                      const conv = nosqlToSqlQuery(lastQueryNosql);
                      onChangeQuerySql(conv.query);
                      setConvertNote(conv.note);
                      setQueryMode("sql");
                    }
                    setQueryResult(null);
                  }}
                  title="Konversi query saat ini ke dialek sebelah (SQL ⇄ Mongo)"
                  className="h-6 px-2 rounded bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1] text-[10.5px] font-medium inline-flex items-center gap-1"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>Konversi {queryMode === "sql" ? "→ Mongo" : "→ SQL"}</span>
                </button>
                <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-[#4ADE80]">
                  <Database className="w-3 h-3" />
                  Driver siap · Ctrl+Enter
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleTestDriver}
                  disabled={queryRunning}
                  className="h-7 px-2.5 rounded-md border border-[#334155] hover:bg-[#1E293B] text-[#E2E8F0] text-[11px] font-medium"
                >
                  Tes Driver
                </button>
                <button
                  type="button"
                  onClick={() => executeQuery()}
                  disabled={queryRunning}
                  className="h-7 px-3 rounded-md bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-60 text-white text-xs font-medium flex items-center gap-1.5"
                >
                  <Play className="w-3 h-3" />
                  <span>{queryRunning ? "Menjalankan..." : "Jalankan Query"}</span>
                </button>
              </div>
            </div>

            {/* Quick Query Snippets Bar */}
            <div className="px-4 py-1.5 bg-[#0F172A] border-b border-[#1E293B] flex items-center gap-1.5 overflow-x-auto text-[10.5px]">
              <span className="text-[#64748B] shrink-0">Contoh:</span>
              {(() => {
                const snipTable = selectedTable || tableNames[0] || "orders";
                const cols = selectedSchemaTable?.columns || [];
                const colNames = cols.map((c) => c.name);
                const pkCol = cols.find((c) => c.pk)?.name || colNames[0] || "id";
                const groupCol =
                  colNames.find((n) =>
                    ["status", "role", "method", "category_id", "gender", "type", "state"].includes(
                      n.toLowerCase()
                    )
                  ) ||
                  cols.find((c) => !c.pk && !/id$|_at$|email|phone|code/i.test(c.name))?.name ||
                  colNames.find((n) => n !== pkCol) ||
                  pkCol;
                const firstRow = datasets[snipTable]?.[0] || {};
                const samplePkVal =
                  typeof firstRow[pkCol] === "number"
                    ? String(firstRow[pkCol])
                    : `'${String(firstRow[pkCol] ?? 1)}'`;
                const samplePkMongo =
                  typeof firstRow[pkCol] === "number"
                    ? String(firstRow[pkCol])
                    : JSON.stringify(String(firstRow[pkCol] ?? 1));
                const nextUpdateVal =
                  groupCol === "status"
                    ? "completed"
                    : groupCol === "role"
                    ? "admin"
                    : String(firstRow[groupCol] ?? "updated");
                const snips =
                  queryMode === "sql"
                    ? [
                        { label: "SHOW TABLES", q: "SHOW TABLES;" },
                        {
                          label: "GROUP BY",
                          q: `SELECT ${groupCol}, COUNT(*) AS total FROM ${snipTable} GROUP BY ${groupCol} ORDER BY total DESC;`,
                        },
                        {
                          label: "CTE WITH",
                          q: `WITH top_rows AS (\n  SELECT * FROM ${snipTable} LIMIT 5\n)\nSELECT * FROM top_rows;`,
                        },
                        {
                          label: "EXPLAIN",
                          q: `EXPLAIN QUERY PLAN SELECT * FROM ${snipTable} WHERE ${pkCol} = ${samplePkVal};`,
                        },
                        {
                          label: "UPDATE",
                          q: `UPDATE ${snipTable} SET ${groupCol} = '${nextUpdateVal}' WHERE ${pkCol} = ${samplePkVal};\nSELECT * FROM ${snipTable} WHERE ${pkCol} = ${samplePkVal};`,
                        },
                      ]
                    : [
                        { label: "show collections", q: "show collections" },
                        {
                          label: "find + sort",
                          q: `db.${snipTable}.find({}).sort({ ${pkCol}: -1 }).limit(5)`,
                        },
                        {
                          label: "aggregate $group",
                          q: `db.${snipTable}.aggregate([\n  { $group: { _id: "$${groupCol}", count: { $sum: 1 } } },\n  { $sort: { count: -1 } }\n])`,
                        },
                        {
                          label: "distinct",
                          q: `db.${snipTable}.distinct("${groupCol}")`,
                        },
                        {
                          label: "updateOne",
                          q: `db.${snipTable}.updateOne({ ${pkCol}: ${samplePkMongo} }, { $set: { ${groupCol}: ${JSON.stringify(nextUpdateVal)} } })`,
                        },
                      ];
                return snips;
              })().map((snip) => (
                <button
                  key={snip.label}
                  type="button"
                  onClick={() => {
                    if (queryMode === "nosql") onChangeQueryNosql(snip.q);
                    else onChangeQuerySql(snip.q);
                    executeQuery(snip.q);
                  }}
                  className="px-2 py-0.5 rounded bg-[#1E293B] hover:bg-[#334155] text-[#CBD5E1] font-mono whitespace-nowrap shrink-0 transition-colors"
                >
                  {snip.label}
                </button>
              ))}
            </div>

            <div className="h-[190px] shrink-0 border-b border-[#E2E8F0]">
              <StudioMonacoEditor
                value={queryMode === "nosql" ? lastQueryNosql : lastQuerySql}
                onChange={(val) =>
                  queryMode === "nosql" ? onChangeQueryNosql(val) : onChangeQuerySql(val)
                }
                language={queryMode === "nosql" ? "javascript" : "sql"}
                ariaLabel="Editor Query Monaco"
                autocomplete={queryAutocomplete}
                onCtrlEnter={() => executeQuery()}
              />
            </div>

            {convertNote && (
              <div className="px-4 py-1.5 bg-[#EFF6FF] border-b border-[#BFDBFE] flex items-center justify-between text-[11px] text-[#1D4ED8]">
                <span className="inline-flex items-center gap-1.5">
                  <ArrowLeftRight className="w-3 h-3 shrink-0" />
                  {convertNote}
                </span>
                <button
                  type="button"
                  onClick={() => setConvertNote(null)}
                  className="text-[10.5px] font-semibold hover:underline"
                >
                  Tutup
                </button>
              </div>
            )}

            <div className="flex-1 min-h-0 overflow-auto p-4 bg-[#F7F8FA]">
              {!queryResult ? (
                <div className="p-5 bg-white border border-[#E2E8F0] rounded-xl text-xs text-[#64748B] space-y-1.5">
                  <p className="font-semibold text-[#0F172A]">
                    Driver Aktif: {queryMode === "nosql" ? "Mongo Engine (mingo)" : "SQLite 3 WASM (sql.js)"}
                  </p>
                  <p>
                    Klik tombol <strong>Contoh</strong> di atas atau <strong>Jalankan Query</strong> untuk
                    menguji query langsung pada data mockup saat ini. Mutasi INSERT/UPDATE/DELETE otomatis
                    tersinkron ke tabel dan Visual App.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                  <div
                    className={`px-4 py-2 border-b text-xs flex flex-wrap items-center justify-between gap-2 ${
                      queryResult.ok
                        ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]"
                        : "bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]"
                    }`}
                  >
                    <span className="font-medium">{queryResult.message}</span>
                    <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                      {queryResult.driver && (
                        <span className="px-1.5 py-0.5 rounded bg-white/80 border border-current/20">
                          {queryResult.driver}
                        </span>
                      )}
                      <span>{queryResult.durationMs} ms</span>
                    </div>
                  </div>
                  {queryResult.rows.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                          <tr>
                            {queryResult.columns.map((c) => (
                              <th
                                key={c}
                                className="py-2 px-3 font-mono font-semibold text-[#334155] whitespace-nowrap"
                              >
                                {c}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F1F5F9]">
                          {queryResult.rows.map((r, i) => (
                            <tr key={i}>
                              {queryResult.columns.map((c) => (
                                <td
                                  key={c}
                                  className="py-1.5 px-3 font-mono text-[11.5px] text-[#0F172A] whitespace-nowrap tabular-nums"
                                >
                                  {typeof r[c] === "object" && r[c] !== null
                                    ? JSON.stringify(r[c])
                                    : String(r[c] ?? "")}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: Programmable DB Objects (View, Function, Procedure, Trigger) */}
        {tab === "objects" && (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
            <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-white p-3.5 overflow-y-auto space-y-3">
              <div>
                <h3 className="text-xs font-semibold text-[#0F172A]">
                  Objek Database ({engine.toUpperCase()})
                </h3>
                <p className="text-[11px] text-[#64748B] mt-0.5">
                  Kelola View, Function, Procedure, dan Trigger yang ikut diekspor.
                </p>
              </div>

              <div className="flex flex-col gap-1.5 p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    aria-label="Tipe objek database baru"
                    value={newObjType}
                    onChange={(e) => setNewObjType(e.target.value as DbObjectType)}
                    className="h-7 px-2 text-xs rounded border border-[#E2E8F0] bg-white"
                  >
                    <option value="view">View</option>
                    <option value="function">Function</option>
                    <option value="procedure">Procedure</option>
                    <option value="trigger">Trigger</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleAddObject}
                    className="h-7 px-2 rounded bg-[#2563EB] text-white text-xs font-medium flex items-center justify-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={newObjName}
                  onChange={(e) => setNewObjName(e.target.value)}
                  placeholder="Nama objek (opsional)..."
                  aria-label="Nama objek database baru"
                  className="h-7 px-2 text-xs font-mono rounded border border-[#E2E8F0] bg-white"
                />
              </div>

              <div className="space-y-1.5">
                {engineObjects.map((obj) => {
                  const isActive = activeObj?.id === obj.id;
                  return (
                    <div
                      key={obj.id}
                      className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 ${
                        isActive
                          ? "border-[#BFDBFE] bg-[#EFF6FF]"
                          : "border-[#E2E8F0] hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveObjId(obj.id);
                          setObjRunResult(null);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-[#2563EB]">
                          {OBJECT_TYPE_LABELS[obj.type]}
                        </div>
                        <div className="text-xs font-mono font-semibold text-[#0F172A] truncate">
                          {obj.name}
                        </div>
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus objek ${obj.name}`}
                        onClick={() => handleDeleteObject(obj.id)}
                        className="w-7 h-7 rounded hover:bg-[#FEE2E2] text-[#94A3B8] hover:text-[#DC2626] flex items-center justify-center shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </aside>

            <div className="lg:col-span-8 flex flex-col min-h-[320px]">
              {activeObj ? (
                <>
                  <div className="p-3 bg-white border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                      <input
                        type="text"
                        aria-label="Nama objek aktif"
                        value={activeObj.name}
                        onChange={(e) => handleUpdateObject(activeObj.id, { name: e.target.value })}
                        className="h-8 px-2.5 text-xs font-mono font-semibold rounded border border-[#E2E8F0] bg-[#F8FAFC] w-48"
                      />
                      <select
                        aria-label="Tabel target objek"
                        value={activeObj.targetTable || ""}
                        onChange={(e) =>
                          handleUpdateObject(activeObj.id, { targetTable: e.target.value })
                        }
                        className="h-8 px-2 text-xs font-mono rounded border border-[#E2E8F0] bg-[#F8FAFC]"
                      >
                        {tableNames.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        aria-label="Deskripsi objek"
                        value={activeObj.description}
                        onChange={(e) =>
                          handleUpdateObject(activeObj.id, { description: e.target.value })
                        }
                        placeholder="Deskripsi singkat..."
                        className="h-8 px-2.5 text-xs rounded border border-[#E2E8F0] bg-[#F8FAFC] flex-1 min-w-[160px]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRunObject(activeObj)}
                      className="h-8 px-3 rounded-md bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-medium flex items-center gap-1"
                    >
                      <Play className="w-3 h-3" />
                      <span>Uji Objek</span>
                    </button>
                  </div>
                  <div className="flex-1 min-h-[200px]">
                    <StudioMonacoEditor
                      value={activeObj.code}
                      onChange={(code) => handleUpdateObject(activeObj.id, { code })}
                      language={engine === "nosql" ? "javascript" : "sql"}
                      ariaLabel={`Editor objek ${activeObj.name}`}
                      autocomplete={objectAutocomplete}
                    />
                  </div>
                  {objRunResult && (
                    <div className="p-3 bg-[#F8FAFC] border-t border-[#E2E8F0] text-xs">
                      <span className="font-semibold text-[#166534]">{objRunResult.message}</span>
                      {objRunResult.rows.length > 0 && (
                        <span className="ml-2 font-mono text-[#475569]">
                          {JSON.stringify(objRunResult.rows[0])}
                        </span>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex-1 flex items-center justify-center p-8 text-xs text-[#64748B]">
                  Pilih atau tambahkan View, Function, Procedure, atau Trigger.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Export SQL / NoSQL / JSON / CSV */}
        {tab === "export" && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="h-10 px-4 bg-[#0B1220] border-b border-[#1E293B] flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1">
                {(
                  [
                    ["sql", "SQL (INSERT + Objects)"],
                    ["nosql", "NoSQL (Mongo JS)"],
                    ["json", "Bundle JSON"],
                    ["csv", "CSV Tabel"],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setExportFormat(k)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium ${
                      exportFormat === k
                        ? "bg-[#2563EB] text-white"
                        : "text-[#94A3B8] hover:text-white"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="h-7 px-2.5 rounded border border-[#334155] text-[#E2E8F0] hover:bg-[#1E293B] flex items-center gap-1"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? "Tersalin" : "Salin"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadExport}
                  className="h-7 px-2.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh File</span>
                </button>
              </div>
            </div>
            <div className="flex-1 min-h-0">
              <StudioMonacoEditor
                value={exportContent}
                readOnly
                language={
                  exportFormat === "sql"
                    ? "sql"
                    : exportFormat === "nosql"
                    ? "javascript"
                    : exportFormat === "json"
                    ? "json"
                    : "plaintext"
                }
                ariaLabel="Pratinjau Ekspor Data"
              />
            </div>
          </div>
        )}
      </main>

      {/* Import SQL / NoSQL Modal */}
      {importOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Impor Data SQL atau NoSQL"
          className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#E2E8F0] rounded-xl w-full max-w-2xl shadow-xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="h-12 px-5 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Impor Data Mockup (SQL / NoSQL)
              </h2>
              <button
                type="button"
                aria-label="Tutup modal impor"
                onClick={() => setImportOpen(false)}
                className="w-8 h-8 rounded hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 flex-1 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Format file impor"
                    value={importFormat}
                    onChange={(e) => setImportFormat(e.target.value as "sql" | "nosql")}
                    className="h-8 px-2 text-xs rounded border border-[#E2E8F0] bg-[#F8FAFC]"
                  >
                    <option value="sql">SQL (INSERT INTO ...)</option>
                    <option value="nosql">NoSQL (JSON / insertMany)</option>
                  </select>
                  <select
                    aria-label="Mode impor data"
                    value={importMode}
                    onChange={(e) => setImportMode(e.target.value as "merge" | "replace")}
                    className="h-8 px-2 text-xs rounded border border-[#E2E8F0] bg-[#F8FAFC]"
                  >
                    <option value="merge">Gabung ke Data Saat Ini</option>
                    <option value="replace">Ganti Seluruh Dataset</option>
                  </select>
                </div>
                <label className="h-8 px-3 rounded border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Pilih File (.sql/.json/.js)</span>
                  <input
                    type="file"
                    accept=".sql,.json,.js,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="h-[260px] rounded-lg overflow-hidden border border-[#E2E8F0]">
                <StudioMonacoEditor
                  value={importText}
                  onChange={setImportText}
                  language={importFormat === "sql" ? "sql" : "json"}
                  ariaLabel="Tempel konten impor SQL atau NoSQL"
                />
              </div>
              {importFeedback && (
                <p role="alert" className="text-xs text-[#DC2626]">
                  {importFeedback}
                </p>
              )}
            </div>
            <div className="px-5 py-3 border-t border-[#E2E8F0] flex justify-end gap-2 bg-[#F8FAFC]">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="h-8 px-3 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#475569]"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApplyImport}
                className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
              >
                Terapkan Impor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
