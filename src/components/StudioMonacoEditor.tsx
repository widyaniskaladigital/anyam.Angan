import React, { useEffect, useRef } from "react";
import Editor, { loader, type OnMount } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import editorWorker from "monaco-editor/editor/editor.worker.js?worker";
import jsonWorker from "monaco-editor/language/json/json.worker.js?worker";
import tsWorker from "monaco-editor/language/typescript/ts.worker.js?worker";
import htmlWorker from "monaco-editor/language/html/html.worker.js?worker";
import cssWorker from "monaco-editor/language/css/css.worker.js?worker";

// Configure local Vite-bundled Monaco workers so zero external CDN fetches are required
const globalScope = self as unknown as {
  MonacoEnvironment?: {
    getWorker: (_moduleId: string, label: string) => Worker;
  };
};

if (!globalScope.MonacoEnvironment) {
  globalScope.MonacoEnvironment = {
    getWorker(_moduleId: string, label: string) {
      if (label === "json") return new jsonWorker();
      if (label === "css" || label === "scss" || label === "less") return new cssWorker();
      if (label === "html" || label === "handlebars" || label === "razor") return new htmlWorker();
      if (label === "typescript" || label === "javascript") return new tsWorker();
      return new editorWorker();
    },
  };
  loader.config({ monaco });
}

let customLangsRegistered = false;

function registerStudioLanguages() {
  if (customLangsRegistered) return;
  customLangsRegistered = true;

  monaco.languages.register({ id: "dbml" });
  monaco.languages.setMonarchTokensProvider("dbml", {
    keywords: [
      "Table",
      "Enum",
      "Ref",
      "Indexes",
      "Project",
      "TableGroup",
      "Note",
      "as",
      "pk",
      "primary key",
      "increment",
      "not null",
      "unique",
      "default",
      "ref",
      "note",
    ],
    typeKeywords: [
      "int",
      "integer",
      "bigint",
      "varchar",
      "text",
      "decimal",
      "numeric",
      "boolean",
      "bool",
      "date",
      "timestamp",
      "datetime",
      "uuid",
      "json",
      "jsonb",
    ],
    tokenizer: {
      root: [
        [/\/\/.*$/, "comment"],
        [/'[^']*'/, "string"],
        [/"[^"]*"/, "string"],
        [/`[^`]*`/, "string"],
        [/\b\d+(\.\d+)?\b/, "number"],
        [/[><-]+/, "operator"],
        [/[{}[\]():.,]/, "delimiter"],
        [
          /[a-zA-Z_][a-zA-Z0-9_]*/,
          {
            cases: {
              "@keywords": "keyword",
              "@typeKeywords": "type",
              "@default": "identifier",
            },
          },
        ],
      ],
    },
  });

  monaco.editor.defineTheme("rangka-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "64748B", fontStyle: "italic" },
      { token: "keyword", foreground: "60A5FA", fontStyle: "bold" },
      { token: "type", foreground: "34D399" },
      { token: "string", foreground: "FBBF24" },
      { token: "number", foreground: "C084FC" },
      { token: "operator", foreground: "F472B6" },
    ],
    colors: {
      "editor.background": "#0F172A",
      "editor.foreground": "#E2E8F0",
      "editorLineNumber.foreground": "#475569",
      "editorLineNumber.activeForeground": "#94A3B8",
      "editor.lineHighlightBackground": "#1E293B66",
      "editorCursor.foreground": "#60A5FA",
      "editorSuggestWidget.background": "#0B1220",
      "editorSuggestWidget.border": "#334155",
      "editorSuggestWidget.selectedBackground": "#1E3A8A",
    },
  });
}

export interface StudioAutocompleteContext {
  kind: "dbml" | "nosql-schema" | "sql-query" | "nosql-query" | "sql-object" | "nosql-object" | "ui-json" | "ui-tsx" | "project";
  tables?: string[];
  columnsByTable?: Record<string, string[]>;
  objectNames?: string[];
  routes?: string[];
  filePaths?: string[];
  bpmnNames?: string[];
}

interface StudioMonacoEditorProps {
  value: string;
  onChange?: (next: string) => void;
  language: string;
  readOnly?: boolean;
  height?: string | number;
  ariaLabel?: string;
  autocomplete?: StudioAutocompleteContext;
  onCtrlEnter?: () => void;
}

export function mapExtToMonacoLanguage(extOrLang: string): string {
  const lower = extOrLang.toLowerCase().replace(/^\./, "");
  if (lower === "dbml") return "dbml";
  if (lower === "sql") return "sql";
  if (lower === "json" || lower === "env") return lower === "json" ? "json" : "ini";
  if (lower === "ts" || lower === "tsx" || lower === "dart") return "typescript";
  if (lower === "js" || lower === "jsx") return "javascript";
  if (lower === "md" || lower === "markdown") return "markdown";
  if (lower === "yml" || lower === "yaml") return "yaml";
  return "plaintext";
}

function buildSuggestions(
  ctx: StudioAutocompleteContext,
  range: monaco.IRange
): monaco.languages.CompletionItem[] {
  const items: monaco.languages.CompletionItem[] = [];
  const push = (
    label: string,
    insertText: string,
    detail: string,
    kind: monaco.languages.CompletionItemKind = monaco.languages.CompletionItemKind.Keyword,
    asSnippet = false
  ) => {
    items.push({
      label,
      insertText,
      detail,
      kind,
      range,
      insertTextRules: asSnippet
        ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet
        : undefined,
    });
  };

  const tables = ctx.tables || [];
  const colsMap = ctx.columnsByTable || {};
  const allCols = Array.from(new Set(Object.values(colsMap).flat()));

  if (ctx.kind === "dbml") {
    push(
      "Table snippet",
      "Table ${1:nama_tabel} {\n  id int [pk, increment]\n  name varchar(120) [not null]\n  status varchar(32) [not null, default: 'active']\n  created_at timestamp [default: 'now()']\n}\n",
      "Template tabel DBML",
      monaco.languages.CompletionItemKind.Snippet,
      true
    );
    push(
      "Enum snippet",
      "Enum ${1:status_type} {\n  draft\n  active\n  completed\n}\n",
      "Template Enum DBML",
      monaco.languages.CompletionItemKind.Snippet,
      true
    );
    push(
      "Ref foreign key",
      "Ref: ${1:child_table}.${2:parent_id} > ${3:parent_table}.id",
      "Relasi Many-to-One",
      monaco.languages.CompletionItemKind.Snippet,
      true
    );
    push("Indexes block", "Indexes {\n  (${1:column_name}) [name: 'idx_${1:column_name}']\n}", "Blok indeks DBML", monaco.languages.CompletionItemKind.Snippet, true);
    for (const kw of ["Table", "Enum", "Ref:", "Indexes", "Project", "Note:"]) {
      push(kw, kw, "Keyword DBML", monaco.languages.CompletionItemKind.Keyword);
    }
    for (const t of ["int [pk, increment]", "varchar(120) [not null]", "text", "decimal(12,2) [not null]", "boolean [default: true]", "timestamp [default: 'now()']", "date", "uuid [pk]", "jsonb"]) {
      push(t.split(" ")[0], t, "Tipe data SQL", monaco.languages.CompletionItemKind.TypeParameter);
    }
    for (const c of ["pk", "increment", "not null", "unique", "default: 'active'", "note: 'keterangan'"]) {
      push(c, c, "Constraint DBML", monaco.languages.CompletionItemKind.Property);
    }
    for (const tbl of tables) {
      push(tbl, tbl, "Tabel saat ini", monaco.languages.CompletionItemKind.Struct);
    }
  } else if (ctx.kind === "nosql-schema") {
    push(
      "collection snippet",
      '"${1:nama_koleksi}": {\n  "description": "${2:Deskripsi koleksi}",\n  "fields": {\n    "_id": { "type": "objectId", "required": true },\n    "name": { "type": "string", "required": true },\n    "status": { "type": "string", "default": "active" },\n    "metadata": { "type": "object" },\n    "created_at": { "type": "timestamp" }\n  },\n  "indexes": [\n    { "fields": { "name": 1 }, "unique": false }\n  ]\n}',
      "Koleksi dokumen NoSQL",
      monaco.languages.CompletionItemKind.Snippet,
      true
    );
    for (const t of ["objectId", "string", "int", "double", "bool", "date", "timestamp", "array", "object", "reference"]) {
      push(t, `"${t}"`, "Tipe BSON/NoSQL", monaco.languages.CompletionItemKind.TypeParameter);
    }
    for (const tbl of tables) {
      push(`ref:${tbl}._id`, `"ref": "${tbl}._id"`, "Referensi koleksi", monaco.languages.CompletionItemKind.Reference);
    }
  } else if (ctx.kind === "sql-query" || ctx.kind === "sql-object") {
    const kws = [
      "SELECT", "FROM", "WHERE", "AND", "OR", "ORDER BY", "ASC", "DESC", "LIMIT",
      "JOIN", "INNER JOIN", "LEFT JOIN", "ON", "AS", "COUNT(*)", "SUM(", "AVG(",
      "INSERT INTO", "VALUES", "UPDATE", "SET", "DELETE FROM", "IS NULL", "IS NOT NULL",
      "LIKE", "ILIKE", "CALL", "CREATE OR REPLACE VIEW", "CREATE OR REPLACE FUNCTION",
      "CREATE OR REPLACE PROCEDURE", "CREATE TRIGGER", "RETURNS", "BEGIN", "END", "LANGUAGE plpgsql",
    ];
    for (const k of kws) {
      push(k, k, "SQL Keyword", monaco.languages.CompletionItemKind.Keyword);
    }
    push("SELECT * template", "SELECT * FROM ${1:" + (tables[0] || "orders") + "} WHERE ${2:status} = '${3:paid}' LIMIT 10;", "Query baca cepat", monaco.languages.CompletionItemKind.Snippet, true);
    push("INSERT template", "INSERT INTO ${1:" + (tables[0] || "orders") + "} (${2:col1, col2}) VALUES (${3:'val1', 'val2'});", "Tambah baris SQL", monaco.languages.CompletionItemKind.Snippet, true);
    push("UPDATE template", "UPDATE ${1:" + (tables[0] || "orders") + "} SET ${2:status} = '${3:completed}' WHERE id = ${4:1};", "Ubah baris SQL", monaco.languages.CompletionItemKind.Snippet, true);
    push("CREATE VIEW", "CREATE OR REPLACE VIEW v_${1:summary} AS\nSELECT * FROM ${2:" + (tables[0] || "orders") + "}\nORDER BY id DESC;", "Template SQL View", monaco.languages.CompletionItemKind.Snippet, true);
    push("CREATE PROCEDURE", "CREATE OR REPLACE PROCEDURE sp_${1:update_status}(p_id INT, p_status VARCHAR)\nLANGUAGE plpgsql AS $$\nBEGIN\n  UPDATE ${2:" + (tables[0] || "orders") + "} SET status = p_status WHERE id = p_id;\nEND;\n$$;", "Template Procedure", monaco.languages.CompletionItemKind.Snippet, true);
    for (const tbl of tables) {
      push(tbl, tbl, "Tabel", monaco.languages.CompletionItemKind.Struct);
    }
    for (const col of allCols) {
      push(col, col, "Kolom", monaco.languages.CompletionItemKind.Field);
    }
    for (const obj of ctx.objectNames || []) {
      push(obj, obj, "Objek DB", monaco.languages.CompletionItemKind.Function);
    }
  } else if (ctx.kind === "nosql-query" || ctx.kind === "nosql-object") {
    for (const tbl of tables) {
      push(`db.${tbl}.find()`, `db.${tbl}.find({ })`, `Baca koleksi ${tbl}`, monaco.languages.CompletionItemKind.Snippet);
      push(`db.${tbl}.aggregate()`, `db.${tbl}.aggregate([\n  { "$match": { "status": "paid" } },\n  { "$sort": { "id": -1 } },\n  { "$limit": 5 }\n])`, `Pipeline agregasi ${tbl}`, monaco.languages.CompletionItemKind.Snippet);
      push(`db.${tbl}.insertOne()`, `db.${tbl}.insertOne({ "name": "Baru", "status": "active" })`, `Tambah dokumen ${tbl}`, monaco.languages.CompletionItemKind.Snippet);
      push(`db.${tbl}.updateOne()`, `db.${tbl}.updateOne({ "id": 1 }, { "$set": { "status": "completed" } })`, `Ubah dokumen ${tbl}`, monaco.languages.CompletionItemKind.Snippet);
      push(`db.${tbl}.countDocuments()`, `db.${tbl}.countDocuments({ })`, `Hitung dokumen ${tbl}`, monaco.languages.CompletionItemKind.Snippet);
    }
    for (const op of ["$match", "$sort", "$limit", "$group", "$set", "$ne", "$gt", "$gte", "$lt", "$lte", "$in", "$regex"]) {
      push(op, `"${op}"`, "Operator MongoDB", monaco.languages.CompletionItemKind.Operator);
    }
    for (const col of allCols) {
      push(col, `"${col}"`, "Field dokumen", monaco.languages.CompletionItemKind.Field);
    }
  } else if (ctx.kind === "ui-json") {
    for (const ct of ["navbar", "hero", "stats", "table", "form", "card_grid", "chart", "search", "button", "empty"]) {
      push(ct, `"${ct}"`, "Tipe komponen UI", monaco.languages.CompletionItemKind.EnumMember);
    }
    for (const at of ["none", "navigate", "submit_form", "run_query", "open_modal"]) {
      push(`action:${at}`, `"actionType": "${at}"`, "Tipe aksi tombol", monaco.languages.CompletionItemKind.Property);
    }
    for (const r of ctx.routes || []) {
      push(`route:${r}`, `"actionTarget": "${r}"`, "Redirect ke halaman", monaco.languages.CompletionItemKind.Reference);
    }
    for (const tbl of tables) {
      push(`bind:${tbl}`, `"tableBinding": "${tbl}"`, "Hubungkan ke tabel mockData", monaco.languages.CompletionItemKind.Struct);
    }
    push(
      "button redirect snippet",
      '{\n  "id": "btn_${1:go}",\n  "type": "button",\n  "title": "${2:Buka Halaman}",\n  "width": "full",\n  "accent": "#2563EB",\n  "actionType": "navigate",\n  "actionTarget": "${3:/menu}",\n  "visible": true\n}',
      "Komponen tombol dengan redirect",
      monaco.languages.CompletionItemKind.Snippet,
      true
    );
  } else if (ctx.kind === "ui-tsx" || ctx.kind === "project") {
    for (const tbl of tables) {
      push(`mockData.${tbl}`, `mockData.${tbl}`, "Live dataset Mock Data", monaco.languages.CompletionItemKind.Variable);
    }
    for (const r of ctx.routes || []) {
      push(`navigate("${r}")`, `navigate("${r}")`, "Redirect halaman aplikasi", monaco.languages.CompletionItemKind.Function);
    }
    for (const fp of ctx.filePaths || []) {
      push(fp, fp, "Path file proyek", monaco.languages.CompletionItemKind.File);
    }
    for (const b of ctx.bpmnNames || []) {
      push(b, b, "Diagram BPMN proyek", monaco.languages.CompletionItemKind.Class);
    }
    for (const obj of ctx.objectNames || []) {
      push(obj, obj, "Objek DB (View/Proc/Func/Trigger)", monaco.languages.CompletionItemKind.Function);
    }
    push(
      "React Page snippet",
      'export function ${1:CustomPage}({ mockData, navigate }: { mockData: Record<string, any[]>; navigate: (route: string) => void }) {\n  const rows = mockData.${2:' + (tables[0] || "orders") + '} || [];\n  return (\n    <section className="space-y-4">\n      <h1 className="text-lg font-semibold">${3:Judul Halaman}</h1>\n      <button onClick={() => navigate("${4:/dashboard}")}>Kembali</button>\n    </section>\n  );\n}\n',
      "Template komponen halaman React",
      monaco.languages.CompletionItemKind.Snippet,
      true
    );
  }

  return items;
}

export function StudioMonacoEditor({
  value,
  onChange,
  language,
  readOnly = false,
  height = "100%",
  ariaLabel = "Editor Kode",
  autocomplete,
  onCtrlEnter,
}: StudioMonacoEditorProps) {
  const ctxRef = useRef<StudioAutocompleteContext | undefined>(autocomplete);
  const ctrlEnterRef = useRef<(() => void) | undefined>(onCtrlEnter);
  const providerRef = useRef<monaco.IDisposable | null>(null);

  const monacoRef = useRef<typeof monaco | null>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);

  useEffect(() => {
    ctxRef.current = autocomplete;
  }, [autocomplete]);

  useEffect(() => {
    ctrlEnterRef.current = onCtrlEnter;
  }, [onCtrlEnter]);

  const registerProvider = (monacoInstance: typeof monaco, lang: string) => {
    providerRef.current?.dispose();
    providerRef.current = null;
    if (!ctxRef.current) return;
    const targetLang = lang === "ini" ? "plaintext" : lang;
    providerRef.current = monacoInstance.languages.registerCompletionItemProvider(
      targetLang,
      {
        triggerCharacters: [".", ":", '"', "$", "/", " "],
        provideCompletionItems(model: monaco.editor.ITextModel, position: monaco.Position) {
          if (editorRef.current && editorRef.current.getModel() !== model) {
            return { suggestions: [] };
          }
          const activeCtx = ctxRef.current;
          if (!activeCtx) return { suggestions: [] };
          const word = model.getWordUntilPosition(position);
          const range: monaco.IRange = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn,
          };
          return { suggestions: buildSuggestions(activeCtx, range) };
        },
      }
    );
  };

  useEffect(() => {
    if (monacoRef.current) {
      registerProvider(monacoRef.current, language);
    }
    return () => {
      providerRef.current?.dispose();
      providerRef.current = null;
    };
  }, [language, Boolean(autocomplete)]);

  const handleMount: OnMount = (editor, monacoInstance) => {
    editorRef.current = editor;
    monacoRef.current = monacoInstance;
    registerStudioLanguages();
    monacoInstance.editor.setTheme("rangka-dark");

    // Ctrl+Enter / Cmd+Enter runner hook (e.g., execute SQL/NoSQL query)
    editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.Enter, () => {
      ctrlEnterRef.current?.();
    });

    registerProvider(monacoInstance, language);
  };

  return (
    <div
      className="w-full h-full min-h-[120px] bg-[#0F172A] overflow-hidden"
      aria-label={ariaLabel}
    >
      <Editor
        height={height}
        language={language}
        theme="rangka-dark"
        value={value}
        onChange={(v) => onChange?.(v ?? "")}
        onMount={handleMount}
        beforeMount={() => registerStudioLanguages()}
        loading={
          <div className="h-full w-full flex items-center justify-center bg-[#0F172A] text-xs font-mono text-[#64748B]">
            Memuat Monaco Editor...
          </div>
        }
        options={{
          readOnly,
          fontSize: 12.5,
          lineHeight: 20,
          fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          automaticLayout: true,
          wordWrap: "on",
          tabSize: 2,
          padding: { top: 10, bottom: 10 },
          quickSuggestions: { other: true, comments: false, strings: true },
          suggestOnTriggerCharacters: true,
          smoothScrolling: true,
          renderLineHighlight: "line",
          ariaLabel,
        }}
      />
    </div>
  );
}
