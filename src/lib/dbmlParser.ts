import type {
  BpmnDiagram,
  BpmnDiagramItem,
  DbmlColumn,
  DbmlEnum,
  DbmlParseError,
  DbmlRef,
  DbmlSchema,
  DbmlTable,
} from "../types/studio";

function parseColumnOptions(optionsRaw: string): Partial<DbmlColumn> {
  const result: Partial<DbmlColumn> = {};
  const parts: string[] = [];
  let current = "";
  let inQuotes = false;
  let quoteChar = "";

  for (let i = 0; i < optionsRaw.length; i++) {
    const ch = optionsRaw[i];
    if ((ch === "'" || ch === '"') && optionsRaw[i - 1] !== "\\") {
      if (inQuotes && ch === quoteChar) {
        inQuotes = false;
      } else if (!inQuotes) {
        inQuotes = true;
        quoteChar = ch;
      }
      current += ch;
    } else if (ch === "," && !inQuotes) {
      parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());

  for (const rawPart of parts) {
    const lower = rawPart.toLowerCase();
    if (lower === "pk" || lower === "primary key") result.pk = true;
    else if (lower === "increment") result.increment = true;
    else if (lower === "not null") result.notNull = true;
    else if (lower === "unique") result.unique = true;
    else if (lower.startsWith("default:")) {
      result.defaultValue = rawPart
        .slice(8)
        .trim()
        .replace(/^['"`]|['"`]$/g, "");
    } else if (lower.startsWith("note:")) {
      result.note = rawPart
        .slice(5)
        .trim()
        .replace(/^['"]|['"]$/g, "");
    } else if (lower.startsWith("ref:")) {
      const refStr = rawPart.slice(4).trim();
      const refMatch = refStr.match(/^([><-]{1,2})\s*([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)$/);
      if (refMatch) {
        result.inlineRef = {
          relation: refMatch[1] as ">" | "<" | "-" | "<>",
          targetTable: refMatch[2],
          targetColumn: refMatch[3],
        };
      }
    }
  }

  return result;
}

function stripInlineComment(line: string): string {
  let inQuotes = false;
  let quoteChar = "";
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if ((ch === "'" || ch === '"' || ch === "`") && line[i - 1] !== "\\") {
      if (inQuotes && ch === quoteChar) inQuotes = false;
      else if (!inQuotes) {
        inQuotes = true;
        quoteChar = ch;
      }
    } else if (!inQuotes && ch === "/" && line[i + 1] === "/") {
      return line.slice(0, i).trim();
    }
  }
  return line.trim();
}

export function parseDbml(source: string): DbmlSchema {
  const tables: DbmlTable[] = [];
  const refs: DbmlRef[] = [];
  const enums: DbmlEnum[] = [];
  const errors: DbmlParseError[] = [];

  const lines = source.split(/\r?\n/);
  let currentTable: DbmlTable | null = null;
  let currentEnum: DbmlEnum | null = null;
  let inSubBlock = false;
  let inTopIgnoredBlock = false;
  let refCounter = 1;

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    const rawLine = lines[idx];
    const stripped = stripInlineComment(rawLine);
    if (!stripped) continue;

    if (inTopIgnoredBlock) {
      if (stripped.includes("}")) inTopIgnoredBlock = false;
      continue;
    }

    if (currentTable) {
      if (inSubBlock) {
        if (stripped.includes("}")) inSubBlock = false;
        continue;
      }
      if (stripped === "}") {
        tables.push(currentTable);
        currentTable = null;
        continue;
      }
      if (/^indexes\s*\{?$/i.test(stripped)) {
        if (!stripped.includes("}")) inSubBlock = true;
        continue;
      }
      if (stripped.toLowerCase().startsWith("note:")) {
        currentTable.note = stripped
          .slice(5)
          .trim()
          .replace(/^['"]|['"]$/g, "");
        continue;
      }

      // Extract bracket options if present
      const bracketMatch = stripped.match(/\[(.*)\]\s*$/);
      const optionsRaw = bracketMatch ? bracketMatch[1] : "";
      const beforeBracket = bracketMatch
        ? stripped.slice(0, bracketMatch.index).trim()
        : stripped;

      const tokens = beforeBracket.split(/\s+/);
      if (tokens.length < 2) {
        errors.push({
          line: lineNum,
          message: `Definisi kolom tidak valid: "${stripped}"`,
        });
        continue;
      }

      const name = tokens[0].replace(/['"`]/g, "");
      const type = tokens.slice(1).join(" ");
      const opts = optionsRaw ? parseColumnOptions(optionsRaw) : {};
      const col: DbmlColumn = {
        name,
        type,
        ...opts,
      };
      currentTable.columns.push(col);

      if (opts.inlineRef) {
        refs.push({
          id: `ref_${refCounter++}`,
          fromTable: currentTable.name,
          fromColumn: name,
          relation: opts.inlineRef.relation,
          toTable: opts.inlineRef.targetTable,
          toColumn: opts.inlineRef.targetColumn,
        });
      }
      continue;
    }

    if (currentEnum) {
      if (stripped === "}") {
        enums.push(currentEnum);
        currentEnum = null;
        continue;
      }
      const val = stripped.replace(/\[.*\]$/, "").trim().replace(/^['"]|['"]$/g, "");
      if (val) currentEnum.values.push(val);
      continue;
    }

    const tableMatch = stripped.match(
      /^Table\s+([a-zA-Z0-9_]+)(?:\s+as\s+([a-zA-Z0-9_]+))?\s*\{$/i
    );
    if (tableMatch) {
      currentTable = {
        name: tableMatch[1],
        alias: tableMatch[2],
        columns: [],
      };
      continue;
    }

    const enumMatch = stripped.match(/^Enum\s+([a-zA-Z0-9_]+)\s*\{$/i);
    if (enumMatch) {
      currentEnum = {
        name: enumMatch[1],
        values: [],
      };
      continue;
    }

    const refMatch = stripped.match(
      /^Ref(?:\s+[a-zA-Z0-9_]+)?:\s*([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)\s*([><-]{1,2})\s*([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)$/i
    );
    if (refMatch) {
      refs.push({
        id: `ref_${refCounter++}`,
        fromTable: refMatch[1],
        fromColumn: refMatch[2],
        relation: refMatch[3] as ">" | "<" | "-" | "<>",
        toTable: refMatch[4],
        toColumn: refMatch[5],
      });
      continue;
    }

    // Handle multi-line Project or TableGroup metadata blocks gracefully
    if (/^(Project|TableGroup)\b/i.test(stripped)) {
      if (stripped.includes("{") && !stripped.includes("}")) {
        inTopIgnoredBlock = true;
      }
      continue;
    }
    errors.push({
      line: lineNum,
      message: `Sintaks DBML tidak dikenali: "${stripped}"`,
    });
  }

  if (currentTable) {
    errors.push({
      line: lines.length,
      message: `Blok Table "${currentTable.name}" belum ditutup dengan "}"`,
    });
    tables.push(currentTable);
  }
  if (currentEnum) {
    errors.push({
      line: lines.length,
      message: `Blok Enum "${currentEnum.name}" belum ditutup dengan "}"`,
    });
    enums.push(currentEnum);
  }

  return { tables, refs, enums, errors };
}

function mapDbmlTypeToSql(dbmlType: string): string {
  const lower = dbmlType.toLowerCase();
  if (lower === "int" || lower === "integer") return "INTEGER";
  if (lower === "bigint") return "BIGINT";
  if (lower === "boolean" || lower === "bool") return "BOOLEAN";
  if (lower === "text") return "TEXT";
  if (lower === "date") return "DATE";
  if (lower === "timestamp" || lower === "datetime") return "TIMESTAMPTZ";
  if (lower === "uuid") return "UUID";
  if (lower === "json" || lower === "jsonb") return "JSONB";
  if (lower.startsWith("varchar")) return dbmlType.toUpperCase();
  if (lower.startsWith("decimal") || lower.startsWith("numeric")) {
    return dbmlType.toUpperCase();
  }
  return "VARCHAR(100)";
}

export function dbmlToSql(schema: DbmlSchema): string {
  const out: string[] = [
    "-- Dihasilkan oleh Rangka (PostgreSQL DDL)",
    "",
  ];

  for (const en of schema.enums) {
    const vals = en.values.map((v) => `'${v.replace(/'/g, "''")}'`).join(", ");
    out.push(`CREATE TYPE ${en.name} AS ENUM (${vals});`);
  }
  if (schema.enums.length > 0) out.push("");

  for (const table of schema.tables) {
    out.push(`CREATE TABLE ${table.name} (`);
    const colLines = table.columns.map((col) => {
      let sqlType = mapDbmlTypeToSql(col.type);
      if (schema.enums.some((e) => e.name === col.type)) {
        sqlType = col.type;
      }
      if (col.pk && col.increment && sqlType === "INTEGER") {
        sqlType = "SERIAL";
      }
      const parts = [`  ${col.name} ${sqlType}`];
      if (col.pk) parts.push("PRIMARY KEY");
      if (col.notNull && !col.pk) parts.push("NOT NULL");
      if (col.unique && !col.pk) parts.push("UNIQUE");
      if (col.defaultValue !== undefined) {
        const isFunc = /^(now\(\)|true|false|\d+(\.\d+)?)$/i.test(col.defaultValue);
        parts.push(
          `DEFAULT ${isFunc ? col.defaultValue : `'${col.defaultValue.replace(/'/g, "''")}'`}`
        );
      }
      return parts.join(" ");
    });
    out.push(colLines.join(",\n"));
    out.push(");\n");
  }

  for (const ref of schema.refs) {
    if (ref.relation === ">" || ref.relation === "-") {
      out.push(
        `ALTER TABLE ${ref.fromTable} ADD CONSTRAINT fk_${ref.fromTable}_${ref.fromColumn} FOREIGN KEY (${ref.fromColumn}) REFERENCES ${ref.toTable} (${ref.toColumn});`
      );
    } else if (ref.relation === "<") {
      out.push(
        `ALTER TABLE ${ref.toTable} ADD CONSTRAINT fk_${ref.toTable}_${ref.toColumn} FOREIGN KEY (${ref.toColumn}) REFERENCES ${ref.fromTable} (${ref.fromColumn});`
      );
    }
  }

  return out.join("\n").trim() + "\n";
}

export function sanitizeDbmlIdentifier(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/^[0-9]+/, "") || "new_table"
  );
}

export function addStarterDbmlTable(source: string, rawName: string): { dbml: string; tableName: string } {
  const tableName = sanitizeDbmlIdentifier(rawName);
  const exists = new RegExp(`^\\s*Table\\s+${tableName}\\b`, "im").test(source);
  if (exists) {
    return { dbml: source, tableName };
  }
  const block = `\nTable ${tableName} {\n  id int [pk, increment]\n  name varchar(120) [not null]\n  status varchar(32) [not null, default: 'active']\n  created_at timestamp [default: 'now()']\n}\n`;
  return { dbml: source.trimEnd() + "\n" + block, tableName };
}

export function deleteDbmlTable(source: string, tableName: string): string {
  const safe = tableName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const lines = source.split(/\r?\n/);
  const kept: string[] = [];
  let skipping = false;
  let braceDepth = 0;

  for (const line of lines) {
    if (!skipping && new RegExp(`^\\s*Table\\s+${safe}(?:\\s+as\\s+\\w+)?\\s*\\{`, "i").test(line)) {
      skipping = true;
      braceDepth = (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
      if (braceDepth <= 0) skipping = false;
      continue;
    }
    if (skipping) {
      braceDepth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
      if (braceDepth <= 0) skipping = false;
      continue;
    }
    // Also remove standalone Ref lines referencing the deleted table
    const isRefForTable =
      /^\s*Ref\b/i.test(line) &&
      new RegExp(`\\b${safe}\\.[a-zA-Z0-9_]+`, "i").test(line);
    if (isRefForTable) continue;
    kept.push(line);
  }

  return kept.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export function renameDbmlTable(source: string, oldName: string, rawNewName: string): { dbml: string; newName: string } {
  const newName = sanitizeDbmlIdentifier(rawNewName);
  if (newName === oldName) return { dbml: source, newName };
  if (new RegExp(`^\\s*Table\\s+${newName}\\b`, "im").test(source)) {
    return { dbml: source, newName: oldName };
  }
  const safeOld = oldName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let next = source.replace(
    new RegExp(`(^\\s*Table\\s+)${safeOld}(\\b)`, "gim"),
    `$1${newName}$2`
  );
  next = next.replace(
    new RegExp(`(\\bRef\\b.*?)\\b${safeOld}\\.`, "gi"),
    `$1${newName}.`
  );
  // Handle case where both sides of a Ref mention the table
  next = next.replace(
    new RegExp(`([><-]{1,2}\\s*)${safeOld}\\.`, "gi"),
    `$1${newName}.`
  );
  return { dbml: next, newName };
}

export type RelationCardinality = ">" | "<" | "-" | "<>";

export interface DbmlColumnEditorInput {
  name: string;
  baseType: string;
  length?: string;
  pk?: boolean;
  increment?: boolean;
  notNull?: boolean;
  unique?: boolean;
  defaultValue?: string;
  note?: string;
  fkEnabled?: boolean;
  fkTable?: string;
  fkColumn?: string;
  fkRelation?: RelationCardinality;
}

export function formatDbmlColumnType(baseType: string, length?: string): string {
  const bt = baseType.trim() || "varchar";
  const cleanLen = (length || "").trim();
  if (!cleanLen) {
    // Keep types that already include parentheses
    if (bt.includes("(")) return bt;
    return bt;
  }
  const strippedBase = bt.replace(/\(.*\)$/, "").trim();
  return `${strippedBase}(${cleanLen})`;
}

export function splitDbmlColumnType(rawType: string): { baseType: string; length: string } {
  const m = rawType.trim().match(/^([a-zA-Z0-9_]+)\s*\(([^)]+)\)$/);
  if (m) return { baseType: m[1], length: m[2].trim() };
  return { baseType: rawType.trim(), length: "" };
}

export function formatRelationCardinality(
  relation: RelationCardinality,
  engine: "sql" | "nosql" = "sql",
  refMode?: "reference" | "embed"
): { short: string; label: string; routeNote: string } {
  if (relation === "-") {
    return engine === "nosql"
      ? {
          short: "1:1",
          label: "One to One",
          routeNote: refMode === "reference" ? "1:1 Ref" : "1:1 Embed",
        }
      : { short: "1:1", label: "One to One", routeNote: "FK Unique (1:1)" };
  }
  if (relation === "<>") {
    return engine === "nosql"
      ? { short: "N:M", label: "Many to Many", routeNote: "N:M Ref Array" }
      : { short: "N:M", label: "Many to Many", routeNote: "Junction / Pivot" };
  }
  if (relation === "<") {
    return engine === "nosql"
      ? {
          short: "1:N",
          label: "One to Many",
          routeNote: refMode === "embed" ? "1:N Embed Array" : "1:N Ref ($lookup)",
        }
      : { short: "1:N", label: "One to Many", routeNote: "1:N Parent → Child" };
  }
  return engine === "nosql"
    ? {
        short: "N:1",
        label: "One to Many",
        routeNote: refMode === "embed" ? "Embedded Doc" : "Ref → Parent ($lookup)",
      }
    : { short: "N:1", label: "One to Many", routeNote: "FK → Parent (1:N)" };
}

function buildDbmlColumnLine(input: DbmlColumnEditorInput): string {
  const colName = sanitizeDbmlIdentifier(input.name);
  const fullType = formatDbmlColumnType(input.baseType, input.length);
  const opts: string[] = [];
  if (input.pk) opts.push("pk");
  if (input.pk && input.increment) opts.push("increment");
  if (input.notNull && !input.pk) opts.push("not null");
  if (input.unique && !input.pk) opts.push("unique");
  if (input.defaultValue !== undefined && input.defaultValue.trim() !== "") {
    const dv = input.defaultValue.trim();
    const isFuncOrNum = /^(now\(\)|true|false|-?\d+(\.\d+)?)$/i.test(dv);
    opts.push(`default: ${isFuncOrNum ? dv : `'${dv.replace(/'/g, "\\'")}'`}`);
  }
  if (input.note && input.note.trim() !== "") {
    opts.push(`note: '${input.note.trim().replace(/'/g, "\\'")}'`);
  }
  const optStr = opts.length > 0 ? ` [${opts.join(", ")}]` : "";
  return `  ${colName} ${fullType}${optStr}`;
}

function findTableBlockRange(lines: string[], tableName: string): { start: number; end: number } | null {
  const safe = tableName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const startRe = new RegExp(`^\\s*Table\\s+${safe}(?:\\s+as\\s+\\w+)?\\s*\\{`, "i");
  let start = -1;
  let depth = 0;
  for (let i = 0; i < lines.length; i++) {
    if (start === -1) {
      if (startRe.test(lines[i])) {
        start = i;
        depth = (lines[i].match(/\{/g) || []).length - (lines[i].match(/\}/g) || []).length;
        if (depth <= 0) return { start, end: i };
      }
    } else {
      depth += (lines[i].match(/\{/g) || []).length - (lines[i].match(/\}/g) || []).length;
      if (depth <= 0) return { start, end: i };
    }
  }
  return null;
}

export function upsertDbmlRef(
  source: string,
  fromTable: string,
  fromColumn: string,
  relation: RelationCardinality,
  toTable: string,
  toColumn: string
): string {
  const refLine = `Ref: ${fromTable}.${fromColumn} ${relation} ${toTable}.${toColumn}`;
  const lines = source.split(/\r?\n/);
  const safeFT = fromTable.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const safeFC = fromColumn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const safeTT = toTable.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const safeTC = toColumn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matchSamePair = new RegExp(
    `^\\s*Ref(?:\\s+\\w+)?:\\s*(?:${safeFT}\\.${safeFC}\\s*[><-]{1,2}\\s*${safeTT}\\.${safeTC}|${safeTT}\\.${safeTC}\\s*[><-]{1,2}\\s*${safeFT}\\.${safeFC})\\s*$`,
    "i"
  );
  const idx = lines.findIndex((l) => matchSamePair.test(l));
  if (idx !== -1) {
    lines[idx] = refLine;
    return lines.join("\n");
  }
  return source.trimEnd() + "\n" + refLine + "\n";
}

export function deleteDbmlRef(
  source: string,
  fromTable: string,
  fromColumn: string,
  toTable?: string,
  toColumn?: string
): string {
  const lines = source.split(/\r?\n/);
  const safeFT = fromTable.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const safeFC = fromColumn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const filtered = lines.filter((line) => {
    if (!/^\s*Ref\b/i.test(line)) return true;
    if (toTable && toColumn) {
      const safeTT = toTable.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const safeTC = toColumn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(
        `(?:${safeFT}\\.${safeFC}\\s*[><-]{1,2}\\s*${safeTT}\\.${safeTC}|${safeTT}\\.${safeTC}\\s*[><-]{1,2}\\s*${safeFT}\\.${safeFC})`,
        "i"
      );
      return !re.test(line);
    }
    const reAny = new RegExp(`\\b${safeFT}\\.${safeFC}\\b`, "i");
    return !reAny.test(line);
  });
  return filtered.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

export function addDbmlColumn(
  source: string,
  tableName: string,
  input: DbmlColumnEditorInput
): string {
  const lines = source.split(/\r?\n/);
  const range = findTableBlockRange(lines, tableName);
  if (!range) return source;
  const colName = sanitizeDbmlIdentifier(input.name);
  const newLine = buildDbmlColumnLine({ ...input, name: colName });

  // Prevent duplicate column name
  const existsIdx = lines.findIndex(
    (l, i) =>
      i > range.start &&
      i < range.end &&
      new RegExp(`^\\s*${colName}\\s+`, "i").test(l)
  );
  if (existsIdx !== -1) {
    lines[existsIdx] = newLine;
  } else {
    // Insert right before Indexes block or closing brace
    let insertAt = range.end;
    for (let i = range.start + 1; i < range.end; i++) {
      if (/^\s*(indexes|note:)/i.test(lines[i])) {
        insertAt = i;
        break;
      }
    }
    lines.splice(insertAt, 0, newLine);
  }
  let next = lines.join("\n");
  if (input.fkEnabled && input.fkTable && input.fkColumn) {
    next = upsertDbmlRef(
      next,
      tableName,
      colName,
      input.fkRelation || ">",
      input.fkTable,
      input.fkColumn
    );
  }
  return next;
}

export function updateDbmlColumn(
  source: string,
  tableName: string,
  oldColName: string,
  input: DbmlColumnEditorInput
): string {
  const lines = source.split(/\r?\n/);
  const range = findTableBlockRange(lines, tableName);
  if (!range) return source;
  const newColName = sanitizeDbmlIdentifier(input.name);
  const safeOld = oldColName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const colIdx = lines.findIndex(
    (l, i) =>
      i > range.start &&
      i < range.end &&
      new RegExp(`^\\s*['"\`]?${safeOld}['"\`]?\\s+`, "i").test(l)
  );
  if (colIdx === -1) return addDbmlColumn(source, tableName, input);

  lines[colIdx] = buildDbmlColumnLine({ ...input, name: newColName });
  let next = lines.join("\n");

  // Update standalone Ref lines if column renamed
  if (newColName !== oldColName) {
    const safeT = tableName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    next = next.replace(
      new RegExp(`(\\bRef\\b[^\\n]*?\\b${safeT}\\.)${safeOld}(\\b)`, "gi"),
      `$1${newColName}$2`
    );
  }

  // Handle FK update / removal
  next = deleteDbmlRef(next, tableName, newColName);
  if (input.fkEnabled && input.fkTable && input.fkColumn) {
    next = upsertDbmlRef(
      next,
      tableName,
      newColName,
      input.fkRelation || ">",
      input.fkTable,
      input.fkColumn
    );
  }
  return next;
}

export function deleteDbmlColumn(
  source: string,
  tableName: string,
  colName: string
): string {
  const lines = source.split(/\r?\n/);
  const range = findTableBlockRange(lines, tableName);
  if (!range) return source;
  const safeCol = colName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const kept = lines.filter(
    (l, i) =>
      !(
        i > range.start &&
        i < range.end &&
        new RegExp(`^\\s*['"\`]?${safeCol}['"\`]?\\s+`, "i").test(l)
      )
  );
  return deleteDbmlRef(kept.join("\n"), tableName, colName);
}

function toSnakeCase(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 28) || "entity";
}

export function bpmnToDbml(bpmn: BpmnDiagram, projectName: string): string {
  const safeProject = projectName || "Sistem Bisnis";
  const lines: string[] = [
    `// Skema DBML dihasilkan otomatis dari BPMN: ${safeProject}`,
    "",
  ];

  const actorNames = Array.from(
    new Set(bpmn.lanes.map((l) => toSnakeCase(l)).filter(Boolean))
  );

  // Core users table from lanes/actors
  lines.push("Table users {");
  lines.push("  id int [pk, increment]");
  lines.push("  full_name varchar(120) [not null]");
  lines.push("  email varchar(160) [unique, not null]");
  lines.push(
    `  role varchar(40) [not null, note: 'Aktor: ${actorNames.join(", ") || "admin"}']`
  );
  lines.push("  phone varchar(24)");
  lines.push("  created_at timestamp [default: `now()`]");
  lines.push("}");
  lines.push("");

  // Derive entity tables from datastore nodes + db_action target tables
  const dataStores = bpmn.nodes.filter((n) => n.type === "datastore");
  const dbActionTables = bpmn.nodes
    .filter((n) => n.type === "db_action" && n.targetTable)
    .map((n) => ({
      name: sanitizeDbmlIdentifier(n.targetTable || ""),
      note: n.description || `${n.dbOperation || "DB"}: ${n.label}`,
    }));
  const tasks = bpmn.nodes.filter(
    (n) =>
      n.type === "task" ||
      n.type === "service" ||
      n.type === "db_action" ||
      n.type === "call_activity" ||
      n.type === "subprocess"
  );

  const createdTables = new Set<string>(["users"]);
  const refs: string[] = [];

  for (const ds of dataStores) {
    const tName = toSnakeCase(ds.label.replace(/^db\s*/i, ""));
    if (!tName || createdTables.has(tName)) continue;
    createdTables.add(tName);
    lines.push(`Table ${tName} {`);
    lines.push("  id int [pk, increment]");
    lines.push("  user_id int [not null]");
    lines.push("  reference_code varchar(40) [unique, not null]");
    lines.push(`  status varchar(32) [not null, default: 'draft']`);
    lines.push("  total_amount decimal(12,2) [default: 0]");
    lines.push(`  notes text [note: '${(ds.description || ds.label).replace(/'/g, "")}']`);
    lines.push("  created_at timestamp [default: `now()`]");
    lines.push("}");
    lines.push("");
    refs.push(`Ref: ${tName}.user_id > users.id`);
  }

  for (const act of dbActionTables) {
    if (!act.name || createdTables.has(act.name)) continue;
    createdTables.add(act.name);
    lines.push(`Table ${act.name} {`);
    lines.push("  id int [pk, increment]");
    lines.push("  user_id int [not null]");
    lines.push("  reference_code varchar(40) [unique, not null]");
    lines.push(`  status varchar(32) [not null, default: 'active']`);
    lines.push(`  notes text [note: '${act.note.replace(/'/g, "")}']`);
    lines.push("  created_at timestamp [default: `now()`]");
    lines.push("}");
    lines.push("");
    refs.push(`Ref: ${act.name}.user_id > users.id`);
  }

  // Ensure a process_logs table capturing BPMN task execution
  if (!createdTables.has("process_logs")) {
    createdTables.add("process_logs");
    const primaryTarget =
      dataStores.length > 0
        ? toSnakeCase(dataStores[0].label.replace(/^db\s*/i, ""))
        : dbActionTables[0]?.name || null;
    lines.push("Table process_logs {");
    lines.push("  id int [pk, increment]");
    lines.push("  actor_id int [not null]");
    if (primaryTarget && createdTables.has(primaryTarget)) {
      lines.push(`  ${primaryTarget}_id int`);
      refs.push(`Ref: process_logs.${primaryTarget}_id > ${primaryTarget}.id`);
    }
    lines.push(
      `  step_name varchar(120) [not null, note: 'Tahap: ${tasks
        .slice(0, 6)
        .map((t) => t.label.replace(/'/g, ""))
        .join(", ")}']`
    );
    lines.push("  status varchar(32) [not null, default: 'completed']");
    lines.push("  executed_at timestamp [default: `now()`]");
    lines.push("}");
    lines.push("");
    refs.push("Ref: process_logs.actor_id > users.id");
  }

  // If no data store or db_action existed, create a main domain record table
  if (dataStores.length === 0 && dbActionTables.length === 0) {
    lines.push("Table transactions {");
    lines.push("  id int [pk, increment]");
    lines.push("  user_id int [not null]");
    lines.push("  reference_code varchar(40) [unique, not null]");
    lines.push("  title varchar(160) [not null]");
    lines.push("  status varchar(32) [not null, default: 'pending']");
    lines.push("  amount decimal(12,2) [default: 0]");
    lines.push("  created_at timestamp [default: `now()`]");
    lines.push("}");
    lines.push("");
    refs.push("Ref: transactions.user_id > users.id");
  }

  lines.push(...refs);
  return lines.join("\n").trim() + "\n";
}

/** Merge multiple BPMN diagrams belonging to one project into a unified DBML schema */
export function bpmnListToDbml(diagrams: BpmnDiagramItem[], projectName: string): string {
  if (!diagrams || diagrams.length === 0) {
    return bpmnToDbml({ lanes: ["Utama"], nodes: [], edges: [] }, projectName);
  }
  if (diagrams.length === 1) {
    return bpmnToDbml(diagrams[0].diagram, projectName);
  }
  const mergedLanes = new Set<string>();
  const mergedNodes = [];
  const mergedEdges = [];
  for (const item of diagrams) {
    for (const lane of item.diagram.lanes) mergedLanes.add(lane);
    for (const n of item.diagram.nodes) {
      mergedNodes.push({ ...n, id: `${item.id}_${n.id}` });
    }
    for (const e of item.diagram.edges) {
      mergedEdges.push({ ...e, id: `${item.id}_${e.id}`, from: `${item.id}_${e.from}`, to: `${item.id}_${e.to}` });
    }
  }
  return bpmnToDbml(
    {
      lanes: Array.from(mergedLanes),
      nodes: mergedNodes,
      edges: mergedEdges,
    },
    `${projectName} (${diagrams.length} BPMN)`
  );
}

