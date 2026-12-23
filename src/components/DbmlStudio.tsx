import React, { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../lib/i18nContext";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Database,
  Download,
  KeyRound,
  LayoutGrid,
  Link2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import type {
  DatabaseEngine,
  DbProgrammableObject,
  DbmlColumn,
  DbmlRef,
  DbmlSchema,
} from "../types/studio";
import {
  addDbmlColumn,
  addStarterDbmlTable,
  dbmlToSql,
  deleteDbmlColumn,
  deleteDbmlRef,
  deleteDbmlTable,
  formatRelationCardinality,
  parseDbml,
  renameDbmlTable,
  splitDbmlColumnType,
  updateDbmlColumn,
  upsertDbmlRef,
  type RelationCardinality,
} from "../lib/dbmlParser";
import { exportDbObjectsAsNosql, exportDbObjectsAsSql } from "../lib/dbObjects";
import {
  addStarterNosqlCollection,
  deleteNosqlField,
  deleteNosqlRelation,
  nosqlToMongoValidatorJs,
  parseNosqlSchema,
  upsertNosqlField,
  upsertNosqlRelation,
} from "../lib/nosqlSchema";
import {
  StudioMonacoEditor,
  type StudioAutocompleteContext,
} from "./StudioMonacoEditor";
import { computeCleanErdRoutes } from "../lib/dbmlRouting";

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
  tourHighlightTable?: string | null;
  tourHighlightColumn?: string | null;
}

const CARD_W = 248;
const HEADER_H = 36;
const ROW_H = 26;
const FOOTER_H = 30;

const SQL_TYPES = [
  "int",
  "bigint",
  "varchar",
  "char",
  "text",
  "decimal",
  "numeric",
  "boolean",
  "date",
  "timestamp",
  "uuid",
  "jsonb",
];

const NOSQL_TYPES = [
  "objectId",
  "string",
  "int",
  "double",
  "bool",
  "date",
  "timestamp",
  "object",
  "array",
  "reference",
];

interface FieldDraft {
  tableName: string;
  oldColName: string | null;
  name: string;
  baseType: string;
  length: string;
  pk: boolean;
  increment: boolean;
  notNull: boolean;
  unique: boolean;
  defaultValue: string;
  note: string;
  fkEnabled: boolean;
  fkTable: string;
  fkColumn: string;
  fkRelation: RelationCardinality;
  fkMode: "reference" | "embed";
}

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
  tourHighlightTable,
  tourHighlightColumn,
}: DbmlStudioProps) {
  const { t } = useI18n();
  const [rightView, setRightView] = useState<"erd" | "ddl">("erd");
  const [mobilePane, setMobilePane] = useState<"code" | "erd">("erd");
  const [copied, setCopied] = useState(false);
  const [newTableName, setNewTableName] = useState("");
  const [showAddTable, setShowAddTable] = useState(false);
  const [editingTable, setEditingTable] = useState<string | null>(null);
  const [editingTableDraft, setEditingTableDraft] = useState("");
  const [fieldDraft, setFieldDraft] = useState<FieldDraft | null>(null);
  const [editingRef, setEditingRef] = useState<{
    ref: DbmlRef;
    relation: RelationCardinality;
    refMode: "reference" | "embed";
  } | null>(null);
  const [showRouteBar, setShowRouteBar] = useState(true);
  const [draggingTable, setDraggingTable] = useState<{
    name: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const erdScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!tourHighlightTable) return;
    setRightView("erd");
    const timer = window.setTimeout(() => {
      const colEl = tourHighlightColumn
        ? (canvasRef.current?.querySelector(
            `[data-table-col="${tourHighlightTable}.${tourHighlightColumn}"]`
          ) as HTMLElement | null)
        : null;
      const card = canvasRef.current?.querySelector(
        `[data-table-card="${tourHighlightTable}"]`
      ) as HTMLElement | null;
      const container = erdScrollRef.current;
      if (!card || !container) return;
      const overlayReserve = 250;
      const visibleH = Math.max(200, container.clientHeight - overlayReserve);
      const targetOffsetTop = colEl
        ? card.offsetTop + colEl.offsetTop + colEl.offsetHeight / 2
        : card.offsetTop + card.offsetHeight / 2;
      const centerX = card.offsetLeft + card.offsetWidth / 2;
      const top = Math.max(0, targetOffsetTop - visibleH / 2);
      const left = Math.max(0, centerX - container.clientWidth / 2);
      container.scrollTo({ top, left, behavior: "smooth" });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [tourHighlightTable, tourHighlightColumn]);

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

  const nosqlFieldMeta = useMemo(() => {
    const map: Record<
      string,
      { type: string; maxLength?: number; refMode?: "reference" | "embed" }
    > = {};
    if (engine !== "nosql") return map;
    try {
      const doc = JSON.parse(nosqlSchema) as {
        collections?: Record<
          string,
          {
            fields?: Record<
              string,
              | {
                  type?: string;
                  maxLength?: number;
                  refMode?: "reference" | "embed";
                }
              | string
            >;
          }
        >;
      };
      for (const [colName, colDef] of Object.entries(doc.collections || {})) {
        for (const [fName, fDef] of Object.entries(colDef?.fields || {})) {
          const key = `${colName}.${fName === "_id" ? "id" : fName}`;
          if (typeof fDef === "string") {
            map[key] = { type: fDef };
          } else {
            map[key] = {
              type: fDef?.type || "string",
              maxLength: fDef?.maxLength,
              refMode: fDef?.refMode,
            };
          }
        }
      }
    } catch {
      // Ignore while user types invalid JSON
    }
    return map;
  }, [engine, nosqlSchema]);

  const getCardHeight = (colCount: number) => HEADER_H + colCount * ROW_H + FOOTER_H;

  const getPos = (tableName: string, idx: number) => {
    if (erdPositions[tableName]) return erdPositions[tableName];
    const colsPerRow = schema.tables.length >= 8 ? 4 : 3;
    const col = idx % colsPerRow;
    const row = Math.floor(idx / colsPerRow);
    return { x: 48 + col * 412, y: 44 + row * 372 };
  };

  const autoArrange = () => {
    const colsPerRow = schema.tables.length >= 8 ? 4 : 3;
    const next: Record<string, { x: number; y: number }> = {};
    let currentY = 44;
    for (let r = 0; r < schema.tables.length; r += colsPerRow) {
      const slice = schema.tables.slice(r, r + colsPerRow);
      let maxH = 190;
      slice.forEach((t, cIdx) => {
        next[t.name] = { x: 48 + cIdx * 412, y: currentY };
        maxH = Math.max(maxH, getCardHeight(t.columns.length));
      });
      currentY += maxH + 84;
    }
    onChangePositions(next);
  };

  const cleanRoutes = useMemo(() => {
    const boxes: Record<string, { x: number; y: number; w: number; h: number }> = {};
    schema.tables.forEach((t, idx) => {
      const p = getPos(t.name, idx);
      boxes[t.name] = { x: p.x, y: p.y, w: CARD_W, h: getCardHeight(t.columns.length) };
    });
    return computeCleanErdRoutes({
      refs: schema.refs,
      boxes,
      laneStep: 11,
      stubLength: 26,
      columnAnchorY: (tableName, columnName) => {
        const idx = schema.tables.findIndex((t) => t.name === tableName);
        if (idx === -1) return null;
        const table = schema.tables[idx];
        const pos = getPos(tableName, idx);
        const cIdx = Math.max(
          0,
          table.columns.findIndex((c) => c.name === columnName)
        );
        return pos.y + HEADER_H + cIdx * ROW_H + ROW_H / 2;
      },
    });
  }, [schema, erdPositions]);

  const openAddField = (tableName: string) => {
    const fallbackTarget =
      schema.tables.find((t) => t.name !== tableName)?.name || "";
    const fallbackCol =
      schema.tables.find((t) => t.name === fallbackTarget)?.columns[0]?.name || "id";
    setFieldDraft({
      tableName,
      oldColName: null,
      name: "",
      baseType: engine === "nosql" ? "string" : "varchar",
      length: engine === "nosql" ? "" : "120",
      pk: false,
      increment: false,
      notNull: false,
      unique: false,
      defaultValue: "",
      note: "",
      fkEnabled: false,
      fkTable: fallbackTarget,
      fkColumn: fallbackCol,
      fkRelation: ">",
      fkMode: "reference",
    });
  };

  const openEditField = (tableName: string, col: DbmlColumn) => {
    const existingRef = schema.refs.find(
      (r) =>
        (r.fromTable === tableName && r.fromColumn === col.name) ||
        (r.toTable === tableName && r.toColumn === col.name && r.relation === "<")
    );
    const meta = nosqlFieldMeta[`${tableName}.${col.name}`];
    const parsedType =
      engine === "nosql"
        ? {
            baseType: meta?.type || "string",
            length: meta?.maxLength ? String(meta.maxLength) : "",
          }
        : splitDbmlColumnType(col.type);

    const isFromSide = existingRef?.fromTable === tableName && existingRef?.fromColumn === col.name;
    const fkTable = existingRef
      ? isFromSide
        ? existingRef.toTable
        : existingRef.fromTable
      : schema.tables.find((t) => t.name !== tableName)?.name || "";
    const fkColumn = existingRef
      ? isFromSide
        ? existingRef.toColumn
        : existingRef.fromColumn
      : schema.tables.find((t) => t.name === fkTable)?.columns[0]?.name || "id";

    setFieldDraft({
      tableName,
      oldColName: col.name,
      name: engine === "nosql" && col.pk && col.name === "id" ? "_id" : col.name,
      baseType: parsedType.baseType,
      length: parsedType.length,
      pk: Boolean(col.pk),
      increment: Boolean(col.increment),
      notNull: Boolean(col.notNull),
      unique: Boolean(col.unique),
      defaultValue: col.defaultValue || "",
      note: col.note || "",
      fkEnabled: Boolean(existingRef),
      fkTable,
      fkColumn,
      fkRelation: existingRef?.relation || ">",
      fkMode: meta?.refMode || (existingRef?.relation === "-" ? "embed" : "reference"),
    });
  };

  const handleSaveField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fieldDraft || !fieldDraft.name.trim()) return;

    if (engine === "nosql") {
      const nextJson = upsertNosqlField(nosqlSchema, fieldDraft.tableName, fieldDraft.oldColName, {
        name: fieldDraft.name,
        type: fieldDraft.baseType,
        maxLength:
          fieldDraft.length.trim() && /^\d+$/.test(fieldDraft.length.trim())
            ? Number(fieldDraft.length.trim())
            : undefined,
        required: fieldDraft.notNull || fieldDraft.pk,
        unique: fieldDraft.unique,
        defaultValue: fieldDraft.defaultValue,
        description: fieldDraft.note,
        fkEnabled: fieldDraft.fkEnabled,
        fkTable: fieldDraft.fkTable,
        fkColumn: fieldDraft.fkColumn,
        fkRelation: fieldDraft.fkRelation,
        fkMode: fieldDraft.fkMode,
      });
      onChangeNosqlSchema(nextJson);
    } else {
      const input = {
        name: fieldDraft.name,
        baseType: fieldDraft.baseType,
        length: fieldDraft.length,
        pk: fieldDraft.pk,
        increment: fieldDraft.increment,
        notNull: fieldDraft.notNull,
        unique: fieldDraft.unique,
        defaultValue: fieldDraft.defaultValue,
        note: fieldDraft.note,
        fkEnabled: fieldDraft.fkEnabled,
        fkTable: fieldDraft.fkTable,
        fkColumn: fieldDraft.fkColumn,
        fkRelation: fieldDraft.fkRelation,
      };
      const nextDbml = fieldDraft.oldColName
        ? updateDbmlColumn(dbml, fieldDraft.tableName, fieldDraft.oldColName, input)
        : addDbmlColumn(dbml, fieldDraft.tableName, input);
      onChangeDbml(nextDbml);
    }
    setFieldDraft(null);
  };

  const handleDeleteField = () => {
    if (!fieldDraft || !fieldDraft.oldColName) return;
    if (engine === "nosql") {
      onChangeNosqlSchema(
        deleteNosqlField(nosqlSchema, fieldDraft.tableName, fieldDraft.oldColName)
      );
    } else {
      onChangeDbml(deleteDbmlColumn(dbml, fieldDraft.tableName, fieldDraft.oldColName));
    }
    setFieldDraft(null);
  };

  const handleSaveRef = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRef) return;
    const { ref, relation, refMode } = editingRef;
    if (engine === "nosql") {
      onChangeNosqlSchema(
        upsertNosqlRelation(
          nosqlSchema,
          ref.fromTable,
          ref.fromColumn,
          relation,
          ref.toTable,
          ref.toColumn,
          refMode
        )
      );
    } else {
      onChangeDbml(
        upsertDbmlRef(dbml, ref.fromTable, ref.fromColumn, relation, ref.toTable, ref.toColumn)
      );
    }
    setEditingRef(null);
  };

  const handleDeleteRef = () => {
    if (!editingRef) return;
    const { ref } = editingRef;
    if (engine === "nosql") {
      onChangeNosqlSchema(deleteNosqlRelation(nosqlSchema, ref.fromTable, ref.fromColumn));
    } else {
      onChangeDbml(
        deleteDbmlRef(dbml, ref.fromTable, ref.fromColumn, ref.toTable, ref.toColumn)
      );
    }
    setEditingRef(null);
  };

  const handleAddTable = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newTableName.trim();
    if (!raw) return;
    const colsPerRow = schema.tables.length >= 8 ? 4 : 3;
    if (engine === "nosql") {
      const { json, collectionName } = addStarterNosqlCollection(nosqlSchema, raw);
      onChangeNosqlSchema(json);
      if (!erdPositions[collectionName]) {
        onChangePositions({
          ...erdPositions,
          [collectionName]: {
            x: 40 + (schema.tables.length % colsPerRow) * 320,
            y: 36 + Math.floor(schema.tables.length / colsPerRow) * 340,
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
            x: 40 + (schema.tables.length % colsPerRow) * 320,
            y: 36 + Math.floor(schema.tables.length / colsPerRow) * 340,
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
      if (ref.relation === ">" || ref.relation === "-" || ref.relation === "<>") {
        map.add(`${ref.fromTable}.${ref.fromColumn}`);
      } else {
        map.add(`${ref.toTable}.${ref.toColumn}`);
      }
    }
    return map;
  }, [schema.refs]);

  const maxBoardWidth = useMemo(() => {
    let max = 960;
    schema.tables.forEach((t, i) => {
      const p = getPos(t.name, i);
      max = Math.max(max, p.x + CARD_W + 80);
    });
    return max;
  }, [schema.tables, erdPositions]);

  const maxBoardHeight = useMemo(() => {
    let max = 600;
    schema.tables.forEach((t, i) => {
      const p = getPos(t.name, i);
      max = Math.max(max, p.y + getCardHeight(t.columns.length) + 60);
    });
    return max;
  }, [schema.tables, erdPositions]);

  const typeOptions =
    engine === "nosql"
      ? NOSQL_TYPES
      : [...SQL_TYPES, ...schema.enums.map((e) => e.name)];

  const availableFkTargetCols =
    fieldDraft && fieldDraft.fkTable
      ? schema.tables.find((t) => t.name === fieldDraft.fkTable)?.columns.map((c) => c.name) || []
      : [];

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#F7F8FA]">
      {/* Studio Sub-toolbar */}
      <div className="h-11 px-4 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-3 overflow-x-auto">
        <div className="flex items-center gap-3 text-xs text-[#64748B] tabular-nums whitespace-nowrap shrink-0">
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
              <span>{engine === "nosql" ? t.studio.dbmlAddCollection : t.studio.dbmlAddTable}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSyncFromBpmn}
            className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{t.studio.dbmlSyncFromBpmn}</span>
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
            {t.studio.dbmlOptimizeAi}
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
            <span>{t.studio.dbmlNextToMock}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Mobile Pane Switcher — full-height focused pane on phones/tablets */}
      <div
        role="tablist"
        aria-label="Panel DBML Mobile"
        className="lg:hidden h-10 shrink-0 px-2 border-b border-[#E2E8F0] bg-white grid grid-cols-2 items-center gap-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "code"}
          onClick={() => setMobilePane("code")}
          className={`h-7 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
            mobilePane === "code"
              ? "bg-[#EFF6FF] text-[#1D4ED8] font-semibold"
              : "text-[#64748B] hover:text-[#0F172A]"
          }`}
        >
          {t.studio.dbmlCodeTab} {engine === "nosql" ? "NoSQL" : "DBML"}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === "erd"}
          onClick={() => setMobilePane("erd")}
          className={`h-7 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
            mobilePane === "erd"
              ? "bg-[#EFF6FF] text-[#1D4ED8] font-semibold"
              : "text-[#64748B] hover:text-[#0F172A]"
          }`}
        >
          {engine === "nosql" ? t.studio.dbmlCollectionTab : t.studio.dbmlErdTab}
        </button>
      </div>

      {/* Split Pane */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Monaco Editor with Autocomplete */}
        <section
          className={`${
            mobilePane === "code" ? "flex" : "hidden"
          } lg:flex lg:col-span-5 flex-col border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-[#0F172A] text-[#E2E8F0] min-h-0`}
        >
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
        <section
          className={`${
            mobilePane === "erd" ? "flex" : "hidden"
          } lg:flex lg:col-span-7 flex-col min-h-0 min-w-0`}
        >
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
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowRouteBar((v) => !v)}
                  className="text-xs font-medium text-[#2563EB] hover:text-[#1D4ED8] flex items-center gap-1 whitespace-nowrap"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>
                    Rute ({schema.refs.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={autoArrange}
                  className="text-xs font-medium text-[#475569] hover:text-[#0F172A] flex items-center gap-1 whitespace-nowrap"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Rapikan Posisi</span>
                </button>
              </div>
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

          {/* Collapsible Route Summary Bar (SQL vs NoSQL) */}
          {rightView === "erd" && showRouteBar && schema.refs.length > 0 && (
            <div className="px-3 py-1.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center gap-1.5 overflow-x-auto text-[10.5px]">
              <span className="font-semibold text-[#475569] shrink-0">
                {engine === "nosql" ? "Rute NoSQL:" : "Rute SQL:"}
              </span>
              {schema.refs.map((ref) => {
                const refMeta = nosqlFieldMeta[`${ref.fromTable}.${ref.fromColumn}`];
                const info = formatRelationCardinality(
                  ref.relation,
                  engine,
                  refMeta?.refMode
                );
                return (
                  <button
                    key={ref.id}
                    type="button"
                    onClick={() =>
                      setEditingRef({
                        ref,
                        relation: ref.relation,
                        refMode:
                          refMeta?.refMode || (ref.relation === "-" ? "embed" : "reference"),
                      })
                    }
                    className={`px-2 py-0.5 rounded border whitespace-nowrap shrink-0 font-mono transition-colors ${
                      ref.relation === "-"
                        ? "bg-[#FEF3C7]/70 border-[#F59E0B]/40 text-[#92400E] hover:bg-[#FEF3C7]"
                        : ref.relation === "<>"
                        ? "bg-[#F3E8FF]/80 border-[#A855F7]/40 text-[#6B21A8] hover:bg-[#F3E8FF]"
                        : engine === "nosql"
                        ? "bg-[#F0FDF4] border-[#22C55E]/40 text-[#166534] hover:bg-[#DCFCE7]"
                        : "bg-white border-[#CBD5E1] text-[#334155] hover:border-[#2563EB]"
                    }`}
                  >
                    {ref.fromTable}.{ref.fromColumn} → {ref.toTable}.
                    {engine === "nosql" && ref.toColumn === "id" ? "_id" : ref.toColumn}{" "}
                    <span className="font-sans font-semibold">
                      ({info.label} · {info.routeNote})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {rightView === "erd" ? (
            <div
              ref={erdScrollRef}
              className={`flex-1 overflow-auto dot-grid p-3 transition-all ${
                tourHighlightTable ? "pb-[290px]" : ""
              }`}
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
                    {cleanRoutes.map((route) => {
                      const ref = schema.refs.find((r) => r.id === route.refId);
                      if (!ref) return null;

                      const isTourConn = Boolean(
                        tourHighlightTable &&
                          (tourHighlightColumn
                            ? (ref.fromTable === tourHighlightTable &&
                                ref.fromColumn === tourHighlightColumn) ||
                              (ref.toTable === tourHighlightTable &&
                                ref.toColumn === tourHighlightColumn)
                            : ref.fromTable === tourHighlightTable ||
                              ref.toTable === tourHighlightTable)
                      );
                      const strokeColor = isTourConn
                        ? "#10B981"
                        : ref.relation === "-"
                        ? "#D97706"
                        : ref.relation === "<>"
                        ? "#7C3AED"
                        : engine === "nosql"
                        ? "#15803D"
                        : "#2563EB";

                      return (
                        <g
                          key={ref.id}
                          data-erd-route={ref.id}
                          style={{
                            opacity:
                              tourHighlightTable && !isTourConn ? 0.14 : 1,
                            transition: "opacity 0.2s ease",
                          }}
                        >
                          <path
                            d={route.d}
                            fill="none"
                            stroke={strokeColor}
                            strokeWidth={isTourConn ? 2.8 : 1.5}
                            strokeOpacity={isTourConn ? 1 : 0.78}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            strokeDasharray={
                              ref.relation === "<>"
                                ? "4 3"
                                : engine === "nosql"
                                ? "6 4"
                                : undefined
                            }
                          />
                          {/* Clean cardinality endpoint indicators */}
                          <circle cx={route.startX} cy={route.startY} r={3.5} fill={strokeColor} />
                          <circle
                            cx={route.endX}
                            cy={route.endY}
                            r={3.5}
                            className="fill-white dark:fill-[#111827]"
                            stroke={strokeColor}
                            strokeWidth={1.6}
                          />
                        </g>
                      );
                    })}
                  </svg>

                  {/* Clickable Non-Overlapping Cardinality Labels */}
                  {cleanRoutes.map((route) => {
                    const ref = schema.refs.find((r) => r.id === route.refId);
                    if (!ref) return null;
                    const isTourConn = Boolean(
                      tourHighlightTable &&
                        (tourHighlightColumn
                          ? (ref.fromTable === tourHighlightTable &&
                              ref.fromColumn === tourHighlightColumn) ||
                            (ref.toTable === tourHighlightTable &&
                              ref.toColumn === tourHighlightColumn)
                          : ref.fromTable === tourHighlightTable ||
                            ref.toTable === tourHighlightTable)
                    );
                    const refMeta = nosqlFieldMeta[`${ref.fromTable}.${ref.fromColumn}`];
                    const info = formatRelationCardinality(
                      ref.relation,
                      engine,
                      refMeta?.refMode
                    );
                    const labelColor = isTourConn
                      ? "border-[#059669] bg-[#ECFDF5] text-[#047857] z-40"
                      : ref.relation === "-"
                      ? "border-[#F59E0B] bg-[#FFFBEB] text-[#92400E] z-30"
                      : ref.relation === "<>"
                      ? "border-[#9333EA] bg-[#FAF5FF] text-[#6B21A8] z-30"
                      : engine === "nosql"
                      ? "border-[#16A34A] bg-[#F0FDF4] text-[#166534] z-30"
                      : "border-[#2563EB]/60 bg-white text-[#1D4ED8] z-30";

                    return (
                      <button
                        key={`lbl_${ref.id}`}
                        type="button"
                        data-erd-label={ref.id}
                        onClick={() =>
                          setEditingRef({
                            ref,
                            relation: ref.relation,
                            refMode:
                              refMeta?.refMode ||
                              (ref.relation === "-" ? "embed" : "reference"),
                          })
                        }
                        title={`${ref.fromTable}.${ref.fromColumn} → ${ref.toTable}.${ref.toColumn} (${info.label} · ${info.routeNote}). Klik untuk ubah.`}
                        style={{
                          left: route.labelX,
                          top: route.labelY,
                          transform: "translate(-50%, -50%)",
                          opacity: tourHighlightTable && !isTourConn ? 0.16 : 1,
                        }}
                        className={`absolute px-1.5 py-0.5 rounded-full border shadow-sm text-[9px] font-semibold whitespace-nowrap leading-none hover:scale-105 transition-transform ${labelColor}`}
                      >
                        {engine === "nosql"
                          ? ref.relation === "-"
                            ? `1:1 · ${refMeta?.refMode === "reference" ? "Ref" : "Embed"}`
                            : ref.relation === "<>"
                            ? "N:M · Ref[]"
                            : `1:N · ${refMeta?.refMode === "embed" ? "Embed" : "$lookup"}`
                          : info.label}
                      </button>
                    );
                  })}

                  {schema.tables.map((table, idx) => {
                    const pos = getPos(table.name, idx);
                    const isEditing = editingTable === table.name;
                    const isTourTarget = tourHighlightTable === table.name;
                    return (
                      <div
                        key={table.name}
                        data-table-card={table.name}
                        style={{ left: pos.x, top: pos.y, width: CARD_W }}
                        className={`group absolute rounded-lg border bg-white select-none transition-all duration-300 ${
                          isTourTarget
                            ? "z-40 opacity-100 scale-[1.03] border-[#10B981] ring-4 ring-[#10B981] tour-spotlight"
                            : tourHighlightTable
                            ? "z-20 opacity-28 saturate-50 border-[#CBD5E1] shadow-xs"
                            : "z-20 border-[#CBD5E1] shadow-xs"
                        }`}
                      >
                        {isTourTarget && (
                          <span className="absolute -top-6 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#059669] text-white text-[9px] font-bold tracking-wider uppercase shadow-md whitespace-nowrap pointer-events-none z-50">
                            Fokus Tour
                          </span>
                        )}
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
                            const meta = nosqlFieldMeta[`${table.name}.${col.name}`];
                            const isTourCol =
                              isTourTarget &&
                              Boolean(tourHighlightColumn) &&
                              col.name === tourHighlightColumn;
                            const typeDisplay =
                              engine === "nosql"
                                ? `${meta?.type || col.type}${
                                    meta?.maxLength ? `(${meta.maxLength})` : ""
                                  }`
                                : col.type;
                            return (
                              <button
                                key={col.name}
                                type="button"
                                data-table-col={`${table.name}.${col.name}`}
                                onClick={() => openEditField(table.name, col)}
                                title="Klik untuk edit tipe, panjang, PK, FK, atau hapus field"
                                className={`w-full h-[26px] px-3 flex items-center justify-between gap-2 text-[11px] text-left transition-colors ${
                                  isTourCol
                                    ? "bg-[#D1FAE5] ring-2 ring-inset ring-[#059669] text-[#064E3B] font-semibold"
                                    : "hover:bg-[#EFF6FF]"
                                }`}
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
                                  {isTourCol && (
                                    <span className="px-1 py-0 rounded bg-[#059669] text-white text-[8px] font-sans font-bold uppercase shrink-0">
                                      {col.pk ? "PK" : isFk ? "FK" : "Fokus"}
                                    </span>
                                  )}
                                </span>
                                <span
                                  className={`text-[10px] font-mono shrink-0 ${
                                    isTourCol ? "text-[#065F46] font-bold" : "text-[#64748B]"
                                  }`}
                                >
                                  {typeDisplay}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => openAddField(table.name)}
                          className={`w-full h-[30px] px-3 border-t border-[#E2E8F0] flex items-center justify-center gap-1 text-[10.5px] font-medium transition-colors ${
                            engine === "nosql"
                              ? "text-[#15803D] hover:bg-[#F0FDF4]"
                              : "text-[#2563EB] hover:bg-[#EFF6FF]"
                          }`}
                        >
                          <Plus className="w-3 h-3" />
                          <span>Tambah Field</span>
                        </button>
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

      {/* Visual Field Editor Modal (Add / Edit / Delete Field) */}
      {fieldDraft && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Editor Field Database"
        >
          <form
            onSubmit={handleSaveField}
            className="w-full max-w-md rounded-xl bg-white border border-[#E2E8F0] shadow-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  {fieldDraft.oldColName ? "Edit Field" : "Tambah Field Baru"}
                </h3>
                <p className="text-[11px] font-mono text-[#64748B]">
                  {engine === "nosql" ? "Koleksi" : "Tabel"}: {fieldDraft.tableName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup editor field"
                onClick={() => setFieldDraft(null)}
                className="w-7 h-7 rounded hover:bg-[#F1F5F9] flex items-center justify-center text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#334155] mb-1">
                  Nama Field
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={fieldDraft.name}
                  onChange={(e) => setFieldDraft({ ...fieldDraft, name: e.target.value })}
                  placeholder={engine === "nosql" ? "mis. total_harga" : "mis. phone_number"}
                  className="w-full h-8 px-2.5 font-mono rounded-md border border-[#CBD5E1] focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium text-[#334155] mb-1">
                    Tipe Data ({engine === "nosql" ? "BSON" : "SQL"})
                  </label>
                  <select
                    value={fieldDraft.baseType}
                    onChange={(e) =>
                      setFieldDraft({ ...fieldDraft, baseType: e.target.value })
                    }
                    className="w-full h-8 px-2 font-mono rounded-md border border-[#CBD5E1] bg-white"
                  >
                    {typeOptions.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#334155] mb-1">
                    Length / Precision
                  </label>
                  <input
                    type="text"
                    value={fieldDraft.length}
                    onChange={(e) =>
                      setFieldDraft({ ...fieldDraft, length: e.target.value })
                    }
                    placeholder={
                      fieldDraft.baseType === "decimal" ? "12,2" : "120 (opsional)"
                    }
                    className="w-full h-8 px-2.5 font-mono rounded-md border border-[#CBD5E1]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <label className="flex items-center gap-2 cursor-pointer text-[#334155]">
                  <input
                    type="checkbox"
                    checked={fieldDraft.pk}
                    onChange={(e) =>
                      setFieldDraft({ ...fieldDraft, pk: e.target.checked })
                    }
                  />
                  <span>Primary Key (PK)</span>
                </label>
                {engine === "sql" && (
                  <label className="flex items-center gap-2 cursor-pointer text-[#334155]">
                    <input
                      type="checkbox"
                      checked={fieldDraft.increment}
                      disabled={!fieldDraft.pk}
                      onChange={(e) =>
                        setFieldDraft({ ...fieldDraft, increment: e.target.checked })
                      }
                    />
                    <span className={!fieldDraft.pk ? "text-[#94A3B8]" : ""}>
                      Auto Increment
                    </span>
                  </label>
                )}
                <label className="flex items-center gap-2 cursor-pointer text-[#334155]">
                  <input
                    type="checkbox"
                    checked={fieldDraft.notNull}
                    onChange={(e) =>
                      setFieldDraft({ ...fieldDraft, notNull: e.target.checked })
                    }
                  />
                  <span>{engine === "nosql" ? "Required" : "Not Null"}</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-[#334155]">
                  <input
                    type="checkbox"
                    checked={fieldDraft.unique}
                    onChange={(e) =>
                      setFieldDraft({ ...fieldDraft, unique: e.target.checked })
                    }
                  />
                  <span>Unique</span>
                </label>
              </div>

              <div>
                <label className="block font-medium text-[#334155] mb-1">
                  Default Value (opsional)
                </label>
                <input
                  type="text"
                  value={fieldDraft.defaultValue}
                  onChange={(e) =>
                    setFieldDraft({ ...fieldDraft, defaultValue: e.target.value })
                  }
                  placeholder="mis. active, 0, now()"
                  className="w-full h-8 px-2.5 font-mono rounded-md border border-[#CBD5E1]"
                />
              </div>

              {/* Foreign Key / Relation Section */}
              <div className="pt-2 border-t border-[#E2E8F0] space-y-2.5">
                <label className="flex items-center gap-2 cursor-pointer font-semibold text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={fieldDraft.fkEnabled}
                    onChange={(e) =>
                      setFieldDraft({ ...fieldDraft, fkEnabled: e.target.checked })
                    }
                  />
                  <span>
                    {engine === "nosql"
                      ? "Relasi / Referensi Koleksi (REF)"
                      : "Foreign Key / Relasi Tabel (FK)"}
                  </span>
                </label>

                {fieldDraft.fkEnabled && (
                  <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">
                          {engine === "nosql" ? "Koleksi Tujuan" : "Tabel Tujuan"}
                        </label>
                        <select
                          value={fieldDraft.fkTable}
                          onChange={(e) => {
                            const nextTbl = e.target.value;
                            const firstCol =
                              schema.tables.find((t) => t.name === nextTbl)?.columns[0]
                                ?.name || "id";
                            setFieldDraft({
                              ...fieldDraft,
                              fkTable: nextTbl,
                              fkColumn: firstCol,
                            });
                          }}
                          className="w-full h-8 px-2 font-mono rounded border border-[#CBD5E1] bg-white"
                        >
                          {schema.tables.map((t) => (
                            <option key={t.name} value={t.name}>
                              {t.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">
                          Kolom Tujuan
                        </label>
                        <select
                          value={fieldDraft.fkColumn}
                          onChange={(e) =>
                            setFieldDraft({ ...fieldDraft, fkColumn: e.target.value })
                          }
                          className="w-full h-8 px-2 font-mono rounded border border-[#CBD5E1] bg-white"
                        >
                          {availableFkTargetCols.map((cn) => (
                            <option key={cn} value={cn}>
                              {engine === "nosql" && cn === "id" ? "_id" : cn}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-[#64748B] mb-1">
                          Kardinalitas Panah
                        </label>
                        <select
                          value={fieldDraft.fkRelation}
                          onChange={(e) =>
                            setFieldDraft({
                              ...fieldDraft,
                              fkRelation: e.target.value as RelationCardinality,
                            })
                          }
                          className="w-full h-8 px-2 rounded border border-[#CBD5E1] bg-white"
                        >
                          <option value=">">One to Many (Many → One)</option>
                          <option value="<">One to Many (1:N)</option>
                          <option value="-">One to One (1:1)</option>
                          <option value="<>">Many to Many (N:M)</option>
                        </select>
                      </div>
                      {engine === "nosql" && (
                        <div>
                          <label className="block text-[11px] text-[#64748B] mb-1">
                            Strategi NoSQL
                          </label>
                          <select
                            value={fieldDraft.fkMode}
                            onChange={(e) =>
                              setFieldDraft({
                                ...fieldDraft,
                                fkMode: e.target.value as "reference" | "embed",
                              })
                            }
                            className="w-full h-8 px-2 rounded border border-[#CBD5E1] bg-white"
                          >
                            <option value="reference">Reference ($lookup)</option>
                            <option value="embed">Embedded Document</option>
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between">
              {fieldDraft.oldColName ? (
                <button
                  type="button"
                  onClick={handleDeleteField}
                  className="h-8 px-3 rounded-md border border-[#FECACA] bg-white text-[#DC2626] hover:bg-[#FEF2F2] text-xs font-medium flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Field</span>
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFieldDraft(null)}
                  className="h-8 px-3 rounded-md border border-[#E2E8F0] bg-white text-xs font-medium text-[#475569]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
                >
                  Simpan Field
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Relation Arrow Editor Modal */}
      {editingRef && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Editor Relasi ERD"
        >
          <form
            onSubmit={handleSaveRef}
            className="w-full max-w-sm rounded-xl bg-white border border-[#E2E8F0] shadow-xl overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Atur Kardinalitas & Rute Relasi
              </h3>
              <button
                type="button"
                aria-label="Tutup editor relasi"
                onClick={() => setEditingRef(null)}
                className="w-7 h-7 rounded hover:bg-[#F1F5F9] flex items-center justify-center text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div className="p-2.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[11px] text-[#0F172A]">
                {editingRef.ref.fromTable}.{editingRef.ref.fromColumn} →{" "}
                {editingRef.ref.toTable}.
                {engine === "nosql" && editingRef.ref.toColumn === "id"
                  ? "_id"
                  : editingRef.ref.toColumn}
              </div>
              <div>
                <label className="block font-medium text-[#334155] mb-1">
                  Jenis Hubungan
                </label>
                <select
                  value={editingRef.relation}
                  onChange={(e) =>
                    setEditingRef({
                      ...editingRef,
                      relation: e.target.value as RelationCardinality,
                    })
                  }
                  className="w-full h-8 px-2 rounded-md border border-[#CBD5E1] bg-white"
                >
                  <option value=">">One to Many (Many → One)</option>
                  <option value="<">One to Many (1:N)</option>
                  <option value="-">One to One (1:1)</option>
                  <option value="<>">Many to Many (N:M)</option>
                </select>
              </div>
              {engine === "nosql" && (
                <div>
                  <label className="block font-medium text-[#334155] mb-1">
                    Rute Penyimpanan NoSQL
                  </label>
                  <select
                    value={editingRef.refMode}
                    onChange={(e) =>
                      setEditingRef({
                        ...editingRef,
                        refMode: e.target.value as "reference" | "embed",
                      })
                    }
                    className="w-full h-8 px-2 rounded-md border border-[#CBD5E1] bg-white"
                  >
                    <option value="reference">Reference ID ($lookup)</option>
                    <option value="embed">Embedded Sub-document</option>
                  </select>
                </div>
              )}
            </div>
            <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-between">
              <button
                type="button"
                onClick={handleDeleteRef}
                className="h-8 px-3 rounded-md border border-[#FECACA] bg-white text-[#DC2626] hover:bg-[#FEF2F2] text-xs font-medium"
              >
                Hapus Relasi
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRef(null)}
                  className="h-8 px-3 rounded-md border border-[#E2E8F0] bg-white text-xs text-[#475569]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 rounded-md bg-[#2563EB] text-white text-xs font-medium"
                >
                  Simpan
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
