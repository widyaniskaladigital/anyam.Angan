import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import type {
  DbmlSchema,
  DbProgrammableObject,
  MockDatasets,
  MockRow,
} from "../types/studio";
import type { QueryResult } from "./queryEngine";

let sqlPromise: Promise<SqlJsStatic> | null = null;

export function getSqlDriver(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    const isBrowser = typeof window !== "undefined";
    sqlPromise = initSqlJs(
      isBrowser
        ? {
            locateFile: (file: string) => `/${file}`,
          }
        : undefined
    );
  }
  return sqlPromise;
}

export function resetSqlDriverCache() {
  sqlPromise = null;
}

function inferSqliteType(values: unknown[], schemaType?: string): "INTEGER" | "REAL" | "TEXT" {
  const st = (schemaType || "").toLowerCase();
  if (st.includes("int") || st.includes("serial") || st.includes("bool")) return "INTEGER";
  if (st.includes("decimal") || st.includes("numeric") || st.includes("float") || st.includes("double")) {
    return "REAL";
  }
  const sample = values.find((v) => v !== null && v !== undefined && v !== "");
  if (typeof sample === "boolean") return "INTEGER";
  if (typeof sample === "number") return Number.isInteger(sample) ? "INTEGER" : "REAL";
  return "TEXT";
}

function sanitizeIdent(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_]/g, "");
}

function coerceParam(v: unknown): string | number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/**
 * Load current MockDatasets (and optional schema + saved Views) into a fresh
 * in-memory SQLite 3 WASM database instance.
 */
function hydrateDatabase(
  SQL: SqlJsStatic,
  datasets: MockDatasets,
  schema?: DbmlSchema,
  objects: DbProgrammableObject[] = []
): Database {
  const db = new SQL.Database();
  const tableSet = new Set<string>([
    ...Object.keys(datasets),
    ...(schema?.tables.map((t) => t.name) || []),
  ]);

  for (const rawTable of tableSet) {
    const table = sanitizeIdent(rawTable);
    if (!table) continue;
    const rows = datasets[rawTable] || [];
    const schemaTable = schema?.tables.find((t) => t.name === rawTable);
    const colOrder: string[] = [];
    const colSet = new Set<string>();

    for (const c of schemaTable?.columns || []) {
      const clean = sanitizeIdent(c.name);
      if (clean && !colSet.has(clean)) {
        colSet.add(clean);
        colOrder.push(clean);
      }
    }
    for (const r of rows) {
      for (const k of Object.keys(r)) {
        const clean = sanitizeIdent(k);
        if (clean && !colSet.has(clean)) {
          colSet.add(clean);
          colOrder.push(clean);
        }
      }
    }
    if (colOrder.length === 0) continue;

    const colDefs = colOrder.map((col) => {
      const sCol = schemaTable?.columns.find((c) => sanitizeIdent(c.name) === col);
      const vals = rows.map((r) => r[col]);
      const t = inferSqliteType(vals, sCol?.type);
      const pk = sCol?.pk ? " PRIMARY KEY" : "";
      return `"${col}" ${t}${pk}`;
    });
    db.run(`CREATE TABLE IF NOT EXISTS "${table}" (${colDefs.join(", ")});`);

    if (rows.length > 0) {
      const placeholders = colOrder.map(() => "?").join(", ");
      const colList = colOrder.map((c) => `"${c}"`).join(", ");
      const stmt = db.prepare(`INSERT INTO "${table}" (${colList}) VALUES (${placeholders});`);
      for (const r of rows) {
        stmt.run(colOrder.map((c) => coerceParam(r[c])));
      }
      stmt.free();
    }
  }

  // Register SQL Views into SQLite so queries can SELECT from saved views natively
  for (const obj of objects) {
    if (obj.engine !== "sql") continue;
    if (obj.type === "view") {
      try {
        const normalizedView = obj.code
          .replace(/CREATE\s+OR\s+REPLACE\s+VIEW/gi, "CREATE VIEW IF NOT EXISTS")
          .replace(/\bILIKE\b/gi, "LIKE")
          .trim();
        db.run(normalizedView);
      } catch {
        // Skip incompatible view dialect silently during hydration
      }
    }
  }

  return db;
}

function readAllTables(db: Database): MockDatasets {
  const out: MockDatasets = {};
  const listRes = db.exec(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;"
  );
  const tableNames = (listRes[0]?.values || []).map((v) => String(v[0]));
  for (const name of tableNames) {
    const res = db.exec(`SELECT * FROM "${name}";`);
    if (res.length === 0) {
      out[name] = [];
      continue;
    }
    const cols = res[0].columns;
    out[name] = res[0].values.map((vals) => {
      const row: MockRow = {};
      cols.forEach((c, i) => {
        const val = vals[i];
        row[c] =
          val === null || val === undefined
            ? null
            : typeof val === "number" || typeof val === "string"
            ? val
            : String(val);
      });
      return row;
    });
  }
  return out;
}

function normalizeSqlForSqlite(rawSql: string): string {
  return rawSql
    .replace(/\bILIKE\b/gi, "LIKE")
    .replace(/\bCREATE\s+OR\s+REPLACE\s+VIEW\b/gi, "CREATE VIEW IF NOT EXISTS")
    .replace(/\bSERIAL\s+PRIMARY\s+KEY\b/gi, "INTEGER PRIMARY KEY AUTOINCREMENT")
    .replace(/\bNOW\(\)/gi, "CURRENT_TIMESTAMP")
    .replace(/\bTRUE\b/gi, "1")
    .replace(/\bFALSE\b/gi, "0")
    .trim();
}

function isMutatingSql(sql: string): boolean {
  return /\b(INSERT|UPDATE|DELETE|REPLACE|CREATE|ALTER|DROP)\b/i.test(
    sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "")
  );
}

/** Execute SQL queries via the embedded SQLite 3 WASM driver (sql.js). */
export async function executeSqlWithDriver(
  rawSql: string,
  datasets: MockDatasets,
  schema?: DbmlSchema,
  objects: DbProgrammableObject[] = []
): Promise<QueryResult> {
  const t0 = performance.now();
  const trimmed = rawSql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "").trim();

  if (!trimmed) {
    return {
      ok: false,
      message: "Query SQL masih kosong.",
      columns: [],
      rows: [],
      durationMs: 0,
      driver: "SQLite 3 WASM (sql.js)",
    };
  }

  let db: Database | null = null;
  try {
    const SQL = await getSqlDriver();
    db = hydrateDatabase(SQL, datasets, schema, objects);

    // Friendly MySQL/Postgres helper commands mapped to SQLite
    const cleanNoSemi = trimmed.replace(/;+$/, "").trim();
    if (/^SHOW\s+TABLES$/i.test(cleanNoSemi)) {
      const res = db.exec(
        "SELECT name AS table_name, type FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name;"
      );
      const cols = res[0]?.columns || ["table_name", "type"];
      const rows: MockRow[] = (res[0]?.values || []).map((v) => ({
        table_name: String(v[0]),
        type: String(v[1]),
      }));
      return {
        ok: true,
        message: `${rows.length} tabel/view terdaftar di SQLite driver.`,
        columns: cols,
        rows,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        driver: "SQLite 3 WASM (sql.js)",
      };
    }

    // Stored Procedure shim: CALL proc_name(arg1, arg2, ...)
    const callMatch = cleanNoSemi.match(/^CALL\s+([a-zA-Z0-9_]+)\s*\((.*)\)$/i);
    if (callMatch) {
      const procName = callMatch[1];
      const obj = objects.find(
        (o) => o.type === "procedure" && o.name.toLowerCase() === procName.toLowerCase()
      );
      if (!obj) {
        return {
          ok: false,
          message: `Procedure "${procName}" tidak ditemukan di daftar Objek DB.`,
          columns: [],
          rows: [],
          durationMs: Number((performance.now() - t0).toFixed(2)),
          driver: "SQLite 3 WASM (sql.js)",
        };
      }
      const argsRaw = callMatch[2].trim();
      const args = argsRaw
        ? argsRaw.split(",").map((s) => s.trim().replace(/^'|'$/g, ""))
        : [];
      if (obj.targetTable && datasets[obj.targetTable] && args.length >= 2) {
        const tbl = sanitizeIdent(obj.targetTable);
        db.run(`UPDATE "${tbl}" SET status = ? WHERE id = ?;`, [args[1], args[0]]);
        const modified = db.getRowsModified();
        return {
          ok: true,
          message: `Procedure "${obj.name}" dieksekusi di SQLite. ${modified} baris diperbarui.`,
          columns: ["procedure", "target_table", "affected_rows"],
          rows: [{ procedure: obj.name, target_table: obj.targetTable, affected_rows: modified }],
          affectedRows: modified,
          durationMs: Number((performance.now() - t0).toFixed(2)),
          mutatedDatasets: modified > 0 ? readAllTables(db) : undefined,
          driver: "SQLite 3 WASM (sql.js)",
        };
      }
      return {
        ok: true,
        message: `Procedure "${obj.name}" berhasil diverifikasi (${args.length} parameter).`,
        columns: ["procedure", "status"],
        rows: [{ procedure: obj.name, status: "ok" }],
        durationMs: Number((performance.now() - t0).toFixed(2)),
        driver: "SQLite 3 WASM (sql.js)",
      };
    }

    const sqlToRun = normalizeSqlForSqlite(rawSql);
    const execResults = db.exec(sqlToRun);
    const mutated = isMutatingSql(sqlToRun);
    const affected = mutated ? db.getRowsModified() : undefined;
    const mutatedDatasets = mutated ? readAllTables(db) : undefined;

    if (execResults.length > 0) {
      const last = execResults[execResults.length - 1];
      const rows: MockRow[] = last.values.map((vals) => {
        const row: MockRow = {};
        last.columns.forEach((col, i) => {
          const val = vals[i];
          row[col] =
            val === null || val === undefined
              ? null
              : typeof val === "number" || typeof val === "string"
              ? val
              : String(val);
        });
        return row;
      });
      return {
        ok: true,
        message: `${rows.length} baris dikembalikan via SQLite 3 WASM.`,
        columns: last.columns,
        rows,
        affectedRows: affected,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        mutatedDatasets,
        driver: "SQLite 3 WASM (sql.js)",
      };
    }

    return {
      ok: true,
      message: mutated
        ? `Perintah berhasil dijalankan. ${affected ?? 0} baris terpengaruh.`
        : "Query selesai dijalankan (0 baris dikembalikan).",
      columns: mutated ? ["status", "affected_rows"] : [],
      rows: mutated ? [{ status: "OK", affected_rows: affected ?? 0 }] : [],
      affectedRows: affected,
      durationMs: Number((performance.now() - t0).toFixed(2)),
      mutatedDatasets,
      driver: "SQLite 3 WASM (sql.js)",
    };
  } catch (err) {
    return {
      ok: false,
      message: `Error SQLite Driver: ${(err as Error).message}`,
      columns: [],
      rows: [],
      durationMs: Number((performance.now() - t0).toFixed(2)),
      driver: "SQLite 3 WASM (sql.js)",
    };
  } finally {
    db?.close();
  }
}

export async function testSqlDriverConnection(datasets: MockDatasets): Promise<QueryResult> {
  return executeSqlWithDriver(
    "SELECT sqlite_version() AS driver_version, (SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%') AS total_tables;",
    datasets
  );
}
