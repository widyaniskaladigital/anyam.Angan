import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Database,
  Download,
  KeyRound,
  LayoutGrid,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import type {
  DatabaseEngine,
  DbProgrammableObject,
  DbmlSchema,
} from "../types/studio";
import {
  addStarterDbmlTable,
  dbmlToSql,
  deleteDbmlTable,
  parseDbml,
  renameDbmlTable,
} from "../lib/dbmlParser";
import { exportDbObjectsAsNosql, exportDbObjectsAsSql } from "../lib/dbObjects";
import {
  addStarterNosqlCollection,
  nosqlToMongoValidatorJs,
  parseNosqlSchema,
} from "../lib/nosqlSchema";
import {
  StudioMonacoEditor,
  type StudioAutocompleteContext,
} from "./StudioMonacoEditor";

interface DbmlStudioProps {
  engine: DatabaseEngine;
  dbml: string;
  nosqlSchema: string;
  dbObjects: DbProgrammableObject[];
  erdPositions: Record<string, { x: number; y: number }>;
  onChangeEngine: (next: DatabaseEngine) => void;
  onChangeDbml: (next: string) => void;
  onChangeNosqlSchema: (next: string) => void;
  onChangePositions: (next: Record<string, { x: number; y: number }>) => void;
  onSyncFromBpmn: () => void;
  onNextToMock: () => void;
  onOpenAi: (presetPrompt?: string) => void;
}

const CARD_W = 236;
const HEADER_H = 36;
const ROW_H = 26;

function downloadFile(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function DbmlStudio({
  engine,
  dbml,
  nosqlSchema,
  dbObjects,
  erdPositions,
  onChangeEngine,
  onChangeDbml,
  onChangeNosqlSchema,
  onChangePositions,
  onSyncFromBpmn,
  onNextToMock,
  onOpenAi,
}: DbmlStudioProps) {
  const [rightView, setRightView] = useState<"erd" | "ddl">("erd");
  const [copied, setCopied] = useState(false);
  const [newTableName, setNewTableName] = useState("");
  const [showAddTable, setShowAddTable] = useState(false);
  const [editingTable, setEditingTable] = useState<string | null>(null);
  const [editingTableDraft, setEditingTableDraft] = useState("");
  const [draggingTable, setDraggingTable] = useState<{
    name: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const schema: DbmlSchema = useMemo(
    () => (engine === "nosql" ? parseNosqlSchema(nosqlSchema) : parseDbml(dbml)),
    [engine, dbml, nosqlSchema]
  );

  const ddlOutput = useMemo(() => {
    if (engine === "nosql") {
      const validator = nosqlToMongoValidatorJs(nosqlSchema);
      const objs = exportDbObjectsAsNosql(dbObjects);
      return `${validator}\n\n${objs}`;
    }
    const base = dbmlToSql(schema);
    const objs = exportDbObjectsAsSql(dbObjects);
    return `${base}\n\n${objs}`;
  }, [engine, schema, nosqlSchema, dbObjects]);

  const autocompleteCtx: StudioAutocompleteContext = useMemo(() => {
    const columnsByTable: Record<string, string[]> = {};
    for (const t of schema.tables) {
      columnsByTable[t.name] = t.columns.map((c) => c.name);
    }
    return {
      kind: engine === "nosql" ? "nosql-schema" : "dbml",
      tables: schema.tables.map((t) => t.name),
      columnsByTable,
      objectNames: dbObjects.map((o) => o.name),
    };
  }, [engine, schema, dbObjects]);

  const nosqlFieldTypes = useMemo(() => {
    const map: Record<string, string> = {};
    if (engine !== "nosql") return map;
    try {
      const doc = JSON.parse(nosqlSchema) as {
        collections?: Record<string, { fields?: Record<string, { type?: string } | string> }>;
      };
      for (const [colName, colDef] of Object.entries(doc.collections || {})) {
        for (const [fName, fDef] of Object.entries(colDef?.fields || {})) {
          const key = `${colName}.${fName === "_id" ? "id" : fName}`;
          map[key] = typeof fDef === "string" ? fDef : fDef?.type || "string";
        }
      }
    } catch {
      // Ignore while user types invalid JSON
    }
    return map;
  }, [engine, nosqlSchema]);

  const getPos = (tableName: string, idx: number) => {
    if (erdPositions[tableName]) return erdPositions[tableName];
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    return { x: 40 + col * 278, y: 36 + row * 292 };
  };

  const autoArrange = () => {
    const next: Record<string, { x: number; y: number }> = {};
    schema.tables.forEach((t, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      next[t.name] = { x: 36 + col * 278, y: 36 + row * 292 };
    });
    onChangePositions(next);
  };

  const handleAddTable = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newTableName.trim();
    if (!raw) return;
    if (engine === "nosql") {
      const { json, collectionName } = addStarterNosqlCollection(nosqlSchema, raw);
      onChangeNosqlSchema(json);
      if (!erdPositions[collectionName]) {
        onChangePositions({
          ...erdPositions,
          [collectionName]: {
            x: 40 + (schema.tables.length % 3) * 278,
            y: 36 + Math.floor(schema.tables.length / 3) * 292,
          },
        });
      }
    } else {
      const { dbml: nextDbml, tableName } = addStarterDbmlTable(dbml, raw);
      onChangeDbml(nextDbml);
      if (!erdPositions[tableName]) {
        onChangePositions({
          ...erdPositions,
          [tableName]: {
            x: 40 + (schema.tables.length % 3) * 278,
            y: 36 + Math.floor(schema.tables.length / 3) * 292,
          },
        });
      }
    }
    setNewTableName("");
    setShowAddTable(false);
  };

  const handleRenameTable = (oldName: string) => {
    const raw = editingTableDraft.trim();
    if (!raw) return;
    if (engine === "nosql") {
      try {
        const doc = JSON.parse(nosqlSchema) as { collections?: Record<string, unknown> };
        const clean = raw.toLowerCase().replace(/[^a-z0-9_]/g, "_");
        if (doc.collections && clean && clean !== oldName && !doc.collections[clean]) {
          doc.collections[clean] = doc.collections[oldName];
          delete doc.collections[oldName];
          onChangeNosqlSchema(JSON.stringify(doc, null, 2));
          const nextPos = { ...erdPositions };
          if (nextPos[oldName]) {
            nextPos[clean] = nextPos[oldName];
            delete nextPos[oldName];
          }
          onChangePositions(nextPos);
        }
      } catch {
        // Ignore invalid JSON while editing
      }
    } else {
      const { dbml: nextDbml, newName } = renameDbmlTable(dbml, oldName, raw);
      if (newName !== oldName) {
        onChangeDbml(nextDbml);
        const nextPos = { ...erdPositions };
        if (nextPos[oldName]) {
          nextPos[newName] = nextPos[oldName];
          delete nextPos[oldName];
        }
        onChangePositions(nextPos);
      }
    }
    setEditingTable(null);
  };

  const handleDeleteTable = (tableName: string) => {
    if (engine === "nosql") {
      try {
        const doc = JSON.parse(nosqlSchema) as { collections?: Record<string, unknown> };
        if (doc.collections) {
          delete doc.collections[tableName];
          onChangeNosqlSchema(JSON.stringify(doc, null, 2));
        }
      } catch {
        // Ignore invalid JSON
      }
    } else {
      onChangeDbml(deleteDbmlTable(dbml, tableName));
    }
    const nextPos = { ...erdPositions };
    delete nextPos[tableName];
    onChangePositions(nextPos);
  };

  const handleCopyDdl = async () => {
    try {
      await navigator.clipboard.writeText(ddlOutput);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingTable || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const nx = Math.max(16, Math.round((e.clientX - rect.left - draggingTable.offsetX) / 8) * 8);
    const ny = Math.max(16, Math.round((e.clientY - rect.top - draggingTable.offsetY) / 8) * 8);
    onChangePositions({
      ...erdPositions,
      [draggingTable.name]: { x: nx, y: ny },
    });
  };

  const fkColumns = useMemo(() => {
    const map = new Set<string>();
    for (const ref of schema.refs) {
      if (ref.relation === ">" || ref.relation === "-") {
        map.add(`${ref.fromTable}.${ref.fromColumn}`);
      } else {
        map.add(`${ref.toTable}.${ref.toColumn}`);
      }
    }
    return map;
  }, [schema.refs]);

  const maxBoardWidth = useMemo(() => {
    let max = 880;
    schema.tables.forEach((t, i) => {
      const p = getPos(t.name, i);
      max = Math.max(max, p.x + CARD_W + 60);
    });
    return max;
  }, [schema.tables, erdPositions]);

  const maxBoardHeight = useMemo(() => {
    let max = 560;
    schema.tables.forEach((t, i) => {
      const p = getPos(t.name, i);
      const h = HEADER_H + t.columns.length * ROW_H + 40;
      max = Math.max(max, p.y + h + 40);
    });
    return max;
  }, [schema.tables, erdPositions]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#F7F8FA]">
      {/* Studio Sub-toolbar */}
      <div className="h-11 px-4 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-3 overflow-x-auto">
        <div className="flex items-center gap-3 text-xs text-[#64748B] tabular-nums whitespace-nowrap shrink-0">
          {/* SQL / NoSQL Engine Switcher */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#F1F5F9] rounded-md border border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => onChangeEngine("sql")}
              className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors ${
                engine === "sql"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              SQL (DBML)
            </button>
            <button
              type="button"
              onClick={() => onChangeEngine("nosql")}
              className={`px-2 py-0.5 text-[11px] font-semibold rounded transition-colors ${
                engine === "nosql"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              NoSQL (JSON)
            </button>
          </div>
          <span>
            {schema.tables.length} {engine === "nosql" ? "koleksi" : "tabel"}
          </span>
          <span aria-hidden="true">·</span>
          <span>{schema.refs.length} relasi</span>
          {schema.errors.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[#DC2626] font-medium inline-flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                {schema.errors.length} peringatan
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {showAddTable ? (
            <form onSubmit={handleAddTable} className="flex items-center gap-1.5">
              <input
                type="text"
                autoFocus
                aria-label={engine === "nosql" ? "Nama koleksi baru" : "Nama tabel baru"}
                value={newTableName}
                onChange={(e) => setNewTableName(e.target.value)}
                placeholder={engine === "nosql" ? "nama_koleksi..." : "nama_tabel..."}
                className="h-7 w-32 px-2 text-xs font-mono rounded-md border border-[#2563EB] bg-white text-[#0F172A]"
              />
              <button
                type="submit"
                aria-label="Simpan entitas baru"
                className="h-7 px-2 rounded-md bg-[#2563EB] text-white text-xs font-medium"
              >
                Buat
              </button>
              <button
                type="button"
                aria-label="Batal tambah entitas"
                onClick={() => {
                  setShowAddTable(false);
                  setNewTableName("");
                }}
                className="h-7 px-1.5 rounded-md border border-[#E2E8F0] text-[#475569]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setShowAddTable(true)}
              className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{engine === "nosql" ? "Tambah Koleksi" : "Tambah Tabel"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSyncFromBpmn}
            className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sinkron dari BPMN</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onOpenAi(
                engine === "nosql"
                  ? "Optimalkan skema koleksi NoSQL JSON ini: indeks, embedded vs reference, dan validasi dokumen."
                  : "Optimalkan skema DBML ini berdasarkan semua BPMN proyek: periksa foreign key, indeks, dan kolom audit."
              )
            }
            className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:border-[#2563EB]/40 text-xs font-medium text-[#2563EB] whitespace-nowrap"
          >
            Optimalkan AI
          </button>
          <button
            type="button"
            onClick={() =>
              engine === "nosql"
                ? downloadFile("nosql-schema.json", nosqlSchema, "application/json")
                : downloadFile("schema.dbml", dbml)
            }
            className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#475569] flex items-center gap-1 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{engine === "nosql" ? ".json" : ".dbml"}</span>
          </button>
          <button
            type="button"
            onClick={onNextToMock}
            className="h-7 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Lanjut ke Mock Data</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Split Pane */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Monaco Editor with Autocomplete */}
        <section className="lg:col-span-5 flex flex-col border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-[#0F172A] text-[#E2E8F0] min-h-[300px]">
          <div className="h-9 px-4 border-b border-[#1E293B] flex items-center justify-between text-xs text-[#94A3B8]">
            <span className="font-mono font-medium text-[#F8FAFC]">
              {engine === "nosql" ? "nosql-schema.json" : "schema.dbml"}
            </span>
            <span className="text-[11px]">Monaco · Autocomplete (Ctrl+Space)</span>
          </div>

          <div className="flex-1 min-h-0">
            <StudioMonacoEditor
              value={engine === "nosql" ? nosqlSchema : dbml}
              onChange={(val) =>
                engine === "nosql" ? onChangeNosqlSchema(val) : onChangeDbml(val)
              }
              language={engine === "nosql" ? "json" : "dbml"}
              ariaLabel={engine === "nosql" ? "Editor skema NoSQL Monaco" : "Editor kode DBML Monaco"}
              autocomplete={autocompleteCtx}
            />
          </div>

          {schema.errors.length > 0 && (
            <div className="p-3 bg-[#450A0A]/60 border-t border-[#7F1D1D] text-xs text-[#FECACA] space-y-1 max-h-24 overflow-y-auto">
              {schema.errors.map((err, i) => (
                <div key={i} className="font-mono">
                  Baris {err.line}: {err.message}
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Right: Visual ERD / Collection Map or SQL / MongoDB Output */}
        <section className="lg:col-span-7 flex flex-col min-h-[360px] min-w-0">
          <div className="h-9 px-4 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-0.5 bg-[#F1F5F9] rounded-md">
              <button
                type="button"
                onClick={() => setRightView("erd")}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  rightView === "erd"
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {engine === "nosql" ? "Peta Koleksi" : "Visual ERD"}
              </button>
              <button
                type="button"
                onClick={() => setRightView("ddl")}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  rightView === "ddl"
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {engine === "nosql" ? "Mongo Validator & Objects" : "SQL PostgreSQL & Objects"}
              </button>
            </div>

            {rightView === "erd" ? (
              <button
                type="button"
                onClick={autoArrange}
                className="text-xs font-medium text-[#475569] hover:text-[#0F172A] flex items-center gap-1 whitespace-nowrap"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Rapikan Posisi</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyDdl}
                  className="text-xs font-medium text-[#475569] hover:text-[#0F172A] flex items-center gap-1 whitespace-nowrap"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? "Tersalin" : "Salin"}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      engine === "nosql" ? "mongodb-schema.js" : "001_init_and_objects.sql",
                      ddlOutput
                    )
                  }
                  className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] flex items-center gap-1 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{engine === "nosql" ? "Unduh .js" : "Unduh .sql"}</span>
                </button>
              </div>
            )}
          </div>

          {rightView === "erd" ? (
            <div
              className="flex-1 overflow-auto dot-grid p-3"
              onPointerMove={handlePointerMove}
              onPointerUp={() => setDraggingTable(null)}
            >
              {schema.tables.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-8 text-sm text-[#64748B]">
                  <p className="mb-3">
                    Belum ada {engine === "nosql" ? "koleksi" : "tabel"} terdeteksi.
                  </p>
                  <button
                    type="button"
                    onClick={onSyncFromBpmn}
                    className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-medium"
                  >
                    Buat Skema dari BPMN
                  </button>
                </div>
              ) : (
                <div
                  ref={canvasRef}
                  data-testid="erd-canvas"
                  style={{ width: maxBoardWidth, height: maxBoardHeight }}
                  className="relative"
                >
                  <svg
                    width={maxBoardWidth}
                    height={maxBoardHeight}
                    className="absolute inset-0 pointer-events-none"
                  >
                    {schema.refs.map((ref) => {
                      const fIdx = schema.tables.findIndex((t) => t.name === ref.fromTable);
                      const tIdx = schema.tables.findIndex((t) => t.name === ref.toTable);
                      if (fIdx === -1 || tIdx === -1) return null;
                      const fTable = schema.tables[fIdx];
                      const tTable = schema.tables[tIdx];
                      const fPos = getPos(fTable.name, fIdx);
                      const tPos = getPos(tTable.name, tIdx);
                      const fcIdx = Math.max(
                        0,
                        fTable.columns.findIndex((c) => c.name === ref.fromColumn)
                      );
                      const tcIdx = Math.max(
                        0,
                        tTable.columns.findIndex((c) => c.name === ref.toColumn)
                      );

                      const fy = fPos.y + HEADER_H + fcIdx * ROW_H + ROW_H / 2;
                      const ty = tPos.y + HEADER_H + tcIdx * ROW_H + ROW_H / 2;

                      const fRight = fPos.x <= tPos.x;
                      const sx = fRight ? fPos.x + CARD_W : fPos.x;
                      const ex = fRight ? tPos.x : tPos.x + CARD_W;
                      const mx = (sx + ex) / 2;

                      return (
                        <g key={ref.id}>
                          <path
                            d={`M ${sx} ${fy} C ${mx} ${fy}, ${mx} ${ty}, ${ex} ${ty}`}
                            fill="none"
                            stroke="#64748B"
                            strokeWidth={1.5}
                            strokeDasharray={engine === "nosql" ? "5 4" : undefined}
                          />
                          <circle cx={sx} cy={fy} r={3.5} fill="#2563EB" />
                          <circle
                            cx={ex}
                            cy={ty}
                            r={3.5}
                            fill="#FFFFFF"
                            stroke="#2563EB"
                            strokeWidth={1.5}
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {schema.tables.map((table, idx) => {
                    const pos = getPos(table.name, idx);
                    const isEditing = editingTable === table.name;
                    return (
                      <div
                        key={table.name}
                        style={{ left: pos.x, top: pos.y, width: CARD_W }}
                        className="group absolute rounded-lg border border-[#CBD5E1] bg-white shadow-xs overflow-hidden select-none"
                      >
                        <div
                          onPointerDown={(e) => {
                            if (isEditing || (e.target as HTMLElement).closest("button,input")) {
                              return;
                            }
                            if (!canvasRef.current) return;
                            const rect = canvasRef.current.getBoundingClientRect();
                            setDraggingTable({
                              name: table.name,
                              offsetX: e.clientX - rect.left - pos.x,
                              offsetY: e.clientY - rect.top - pos.y,
                            });
                          }}
                          className={`h-[36px] px-2.5 border-b border-[#E2E8F0] flex items-center justify-between gap-1 cursor-move ${
                            engine === "nosql" ? "bg-[#F0FDF4]" : "bg-[#F8FAFC]"
                          }`}
                        >
                          {isEditing ? (
                            <div className="flex items-center gap-1 w-full">
                              <input
                                type="text"
                                autoFocus
                                aria-label={`Ubah nama ${table.name}`}
                                value={editingTableDraft}
                                onChange={(e) => setEditingTableDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") handleRenameTable(table.name);
                                  if (e.key === "Escape") setEditingTable(null);
                                }}
                                className="flex-1 min-w-0 h-6 px-1.5 text-xs font-mono rounded border border-[#2563EB] bg-white"
                              />
                              <button
                                type="button"
                                aria-label="Simpan nama"
                                onClick={() => handleRenameTable(table.name)}
                                className="w-6 h-6 rounded hover:bg-[#DCFCE7] text-[#15803D] flex items-center justify-center"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <span className="flex items-center gap-1.5 min-w-0">
                                <Database
                                  className={`w-3 h-3 shrink-0 ${
                                    engine === "nosql" ? "text-[#15803D]" : "text-[#2563EB]"
                                  }`}
                                />
                                <span className="text-xs font-semibold font-mono text-[#0F172A] truncate">
                                  {table.name}
                                </span>
                              </span>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <span className="text-[10px] text-[#64748B] tabular-nums mr-1 group-hover:hidden">
                                  {table.columns.length} {engine === "nosql" ? "fld" : "col"}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Edit nama ${table.name}`}
                                  onClick={() => {
                                    setEditingTable(table.name);
                                    setEditingTableDraft(table.name);
                                  }}
                                  className="hidden group-hover:flex w-6 h-6 rounded hover:bg-white text-[#2563EB] items-center justify-center"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Hapus ${table.name}`}
                                  onClick={() => handleDeleteTable(table.name)}
                                  className="hidden group-hover:flex w-6 h-6 rounded hover:bg-[#FEE2E2] text-[#DC2626] items-center justify-center"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                        <div className="divide-y divide-[#F1F5F9]">
                          {table.columns.map((col) => {
                            const isFk = fkColumns.has(`${table.name}.${col.name}`);
                            return (
                              <div
                                key={col.name}
                                className="h-[26px] px-3 flex items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="flex items-center gap-1.5 min-w-0 font-mono text-[#0F172A]">
                                  {col.pk ? (
                                    <KeyRound className="w-3 h-3 text-[#D97706] shrink-0" />
                                  ) : isFk ? (
                                    <span className="text-[9px] font-bold text-[#2563EB] shrink-0">
                                      {engine === "nosql" ? "REF" : "FK"}
                                    </span>
                                  ) : null}
                                  <span className="truncate">
                                    {engine === "nosql" && col.pk && col.name === "id"
                                      ? "_id"
                                      : col.name}
                                  </span>
                                </span>
                                <span className="text-[10px] font-mono text-[#64748B] shrink-0">
                                  {engine === "nosql"
                                    ? nosqlFieldTypes[`${table.name}.${col.name}`] || col.type
                                    : col.type}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 min-h-0">
              <StudioMonacoEditor
                value={ddlOutput}
                readOnly
                language={engine === "nosql" ? "javascript" : "sql"}
                ariaLabel={engine === "nosql" ? "Output validator NoSQL" : "Output SQL PostgreSQL"}
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
