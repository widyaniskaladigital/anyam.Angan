import type {
  DbProgrammableObject,
  MockDatasets,
  MockRow,
} from "../types/studio";

import { executeMongoWithDriver } from "./mongoDriver";

export interface QueryResult {
  ok: boolean;
  message: string;
  columns: string[];
  rows: MockRow[];
  affectedRows?: number;
  durationMs: number;
  mutatedDatasets?: MockDatasets;
  driver?: string;
}

function unquote(val: string): string {
  const t = val.trim();
  if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) {
    return t.slice(1, -1).replace(/''/g, "'").replace(/\\"/g, '"');
  }
  return t;
}

function parseSqlLiteral(raw: string): string | number | boolean | null {
  const t = raw.trim();
  if (t.toLowerCase() === "null") return null;
  if (t.toLowerCase() === "true") return true;
  if (t.toLowerCase() === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  return unquote(t);
}

function splitCsvRespectQuotes(raw: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQ = false;
  let qCh = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if ((ch === "'" || ch === '"') && raw[i - 1] !== "\\") {
      if (inQ && ch === qCh) inQ = false;
      else if (!inQ) {
        inQ = true;
        qCh = ch;
      }
      cur += ch;
    } else if (ch === "," && !inQ) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim() || out.length > 0) out.push(cur.trim());
  return out;
}

function evaluateSqlCondition(row: MockRow, whereRaw: string): boolean {
  const clauses = whereRaw.split(/\s+AND\s+/i);
  return clauses.every((clause) => {
    const orParts = clause.split(/\s+OR\s+/i);
    return orParts.some((part) => {
      const trimmed = part.trim().replace(/^\(|\)$/g, "");
      const isNullMatch = trimmed.match(/^([a-zA-Z0-9_.]+)\s+IS\s+(NOT\s+)?NULL$/i);
      if (isNullMatch) {
        const key = isNullMatch[1].split(".").pop()!;
        const isNull = row[key] === null || row[key] === undefined || row[key] === "";
        return isNullMatch[2] ? !isNull : isNull;
      }
      const m = trimmed.match(/^([a-zA-Z0-9_.]+)\s*(=|!=|<>|>=|<=|>|<|ILIKE|LIKE)\s*(.+)$/i);
      if (!m) return true;
      const key = m[1].split(".").pop()!;
      const op = m[2].toUpperCase();
      const rhs = parseSqlLiteral(m[3]);
      const lhs = row[key];

      if (op === "LIKE" || op === "ILIKE") {
        const pattern = String(rhs ?? "")
          .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
          .replace(/%/g, ".*")
          .replace(/_/g, ".");
        return new RegExp(`^${pattern}$`, "i").test(String(lhs ?? ""));
      }
      if (op === "=") return String(lhs ?? "").toLowerCase() === String(rhs ?? "").toLowerCase();
      if (op === "!=" || op === "<>") return String(lhs ?? "").toLowerCase() !== String(rhs ?? "").toLowerCase();

      const ln = Number(lhs);
      const rn = Number(rhs);
      if (Number.isFinite(ln) && Number.isFinite(rn)) {
        if (op === ">") return ln > rn;
        if (op === "<") return ln < rn;
        if (op === ">=") return ln >= rn;
        if (op === "<=") return ln <= rn;
      }
      const ls = String(lhs ?? "");
      const rs = String(rhs ?? "");
      if (op === ">") return ls > rs;
      if (op === "<") return ls < rs;
      if (op === ">=") return ls >= rs;
      if (op === "<=") return ls <= rs;
      return false;
    });
  });
}

function getCols(rows: MockRow[]): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    for (const k of Object.keys(r)) set.add(k);
  }
  return Array.from(set);
}

/** Safe, eval-free SQL query executor over in-memory MockDatasets */
export function runSqlQuery(
  rawSql: string,
  datasets: MockDatasets,
  objects: DbProgrammableObject[] = []
): QueryResult {
  const t0 = performance.now();
  const sql = rawSql
    .replace(/--[^\n]*/g, "")
    .trim()
    .replace(/;+$/, "")
    .trim();

  if (!sql) {
    return {
      ok: false,
      message: "Query SQL masih kosong.",
      columns: [],
      rows: [],
      durationMs: 0,
    };
  }

  // CALL stored procedure support
  const callMatch = sql.match(/^CALL\s+([a-zA-Z0-9_]+)\s*\((.*)\)$/i);
  if (callMatch) {
    const procName = callMatch[1];
    const args = callMatch[2].trim() ? splitCsvRespectQuotes(callMatch[2]).map(parseSqlLiteral) : [];
    const obj = objects.find((o) => o.type === "procedure" && o.name.toLowerCase() === procName.toLowerCase());
    if (!obj) {
      return {
        ok: false,
        message: `Procedure "${procName}" tidak ditemukan di daftar Objek DB.`,
        columns: [],
        rows: [],
        durationMs: Number((performance.now() - t0).toFixed(2)),
      };
    }
    // Check simple UPDATE inside procedure body if targeting a table with p_id & p_status
    if (obj.targetTable && datasets[obj.targetTable] && args.length >= 2) {
      const targetId = args[0];
      const targetStatus = args[1];
      let affected = 0;
      const updated = datasets[obj.targetTable].map((r) => {
        if (String(r.id) === String(targetId)) {
          affected++;
          return { ...r, status: targetStatus };
        }
        return r;
      });
      return {
        ok: true,
        message: `Procedure "${obj.name}" dijalankan. ${affected} baris diperbarui.`,
        columns: ["procedure", "target_table", "affected_rows"],
        rows: [{ procedure: obj.name, target_table: obj.targetTable, affected_rows: affected }],
        affectedRows: affected,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        mutatedDatasets: affected > 0 ? { ...datasets, [obj.targetTable]: updated } : undefined,
      };
    }
    return {
      ok: true,
      message: `Procedure "${obj.name}" disimulasikan (${args.length} argumen).`,
      columns: ["procedure", "status"],
      rows: [{ procedure: obj.name, status: "executed" }],
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
  }

  // INSERT INTO table (cols) VALUES (vals)
  const insertMatch = sql.match(/^INSERT\s+INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*\(([\s\S]+)\)$/i);
  if (insertMatch) {
    const table = insertMatch[1];
    const cols = splitCsvRespectQuotes(insertMatch[2]).map((c) => c.replace(/[`"]/g, ""));
    const vals = splitCsvRespectQuotes(insertMatch[3]).map(parseSqlLiteral);
    if (cols.length !== vals.length) {
      return {
        ok: false,
        message: `Jumlah kolom (${cols.length}) tidak cocok dengan jumlah nilai (${vals.length}).`,
        columns: [],
        rows: [],
        durationMs: Number((performance.now() - t0).toFixed(2)),
      };
    }
    const newRow: MockRow = {};
    cols.forEach((c, idx) => {
      newRow[c] = vals[idx];
    });
    const nextRows = [...(datasets[table] || []), newRow];
    return {
      ok: true,
      message: `1 baris berhasil ditambahkan ke "${table}".`,
      columns: cols,
      rows: [newRow],
      affectedRows: 1,
      durationMs: Number((performance.now() - t0).toFixed(2)),
      mutatedDatasets: { ...datasets, [table]: nextRows },
    };
  }

  // UPDATE table SET col = val, ... [WHERE ...]
  const updateMatch = sql.match(/^UPDATE\s+([a-zA-Z0-9_]+)\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i);
  if (updateMatch) {
    const table = updateMatch[1];
    if (!datasets[table]) {
      return {
        ok: false,
        message: `Tabel "${table}" tidak ditemukan.`,
        columns: [],
        rows: [],
        durationMs: Number((performance.now() - t0).toFixed(2)),
      };
    }
    const assignments = splitCsvRespectQuotes(updateMatch[2]).map((pair) => {
      const idx = pair.indexOf("=");
      if (idx === -1) return null;
      return {
        col: pair.slice(0, idx).trim(),
        val: parseSqlLiteral(pair.slice(idx + 1)),
      };
    }).filter(Boolean) as Array<{ col: string; val: string | number | boolean | null }>;

    const whereClause = updateMatch[3];
    let affected = 0;
    const nextRows = datasets[table].map((row) => {
      if (!whereClause || evaluateSqlCondition(row, whereClause)) {
        affected++;
        const copy = { ...row };
        for (const a of assignments) copy[a.col] = a.val;
        return copy;
      }
      return row;
    });
    return {
      ok: true,
      message: `${affected} baris di "${table}" berhasil diperbarui.`,
      columns: ["table", "affected_rows"],
      rows: [{ table, affected_rows: affected }],
      affectedRows: affected,
      durationMs: Number((performance.now() - t0).toFixed(2)),
      mutatedDatasets: { ...datasets, [table]: nextRows },
    };
  }

  // DELETE FROM table [WHERE ...]
  const deleteMatch = sql.match(/^DELETE\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+([\s\S]+))?$/i);
  if (deleteMatch) {
    const table = deleteMatch[1];
    if (!datasets[table]) {
      return {
        ok: false,
        message: `Tabel "${table}" tidak ditemukan.`,
        columns: [],
        rows: [],
        durationMs: Number((performance.now() - t0).toFixed(2)),
      };
    }
    const whereClause = deleteMatch[2];
    const kept = whereClause
      ? datasets[table].filter((row) => !evaluateSqlCondition(row, whereClause))
      : [];
    const affected = datasets[table].length - kept.length;
    return {
      ok: true,
      message: `${affected} baris dihapus dari "${table}".`,
      columns: ["table", "deleted_rows"],
      rows: [{ table, deleted_rows: affected }],
      affectedRows: affected,
      durationMs: Number((performance.now() - t0).toFixed(2)),
      mutatedDatasets: { ...datasets, [table]: kept },
    };
  }

  // SELECT ... FROM table_or_view [JOIN ...] [WHERE ...] [ORDER BY ...] [LIMIT n]
  const selectMatch = sql.match(
    /^SELECT\s+([\s\S]+?)\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+(?:AS\s+)?[a-zA-Z0-9_]+)?(?:\s+(?:INNER\s+|LEFT\s+)?JOIN\s+([a-zA-Z0-9_]+)(?:\s+(?:AS\s+)?[a-zA-Z0-9_]+)?\s+ON\s+([a-zA-Z0-9_.]+)\s*=\s*([a-zA-Z0-9_.]+))?(?:\s+WHERE\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([a-zA-Z0-9_.]+)(?:\s+(ASC|DESC))?)?(?:\s+LIMIT\s+(\d+))?$/i
  );

  if (!selectMatch) {
    return {
      ok: false,
      message:
        "Sintaks belum didukung. Coba SELECT ... FROM tabel [WHERE ...] [ORDER BY ...] [LIMIT ...], INSERT, UPDATE, DELETE, atau CALL.",
      columns: [],
      rows: [],
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
  }

  const selectColsRaw = selectMatch[1].trim();
  const sourceName = selectMatch[2];
  const joinTable = selectMatch[3];
  const joinLeft = selectMatch[4];
  const joinRight = selectMatch[5];
  const whereClause = selectMatch[6];
  const orderColRaw = selectMatch[7];
  const orderDir = (selectMatch[8] || "ASC").toUpperCase();
  const limitNum = selectMatch[9] ? Number(selectMatch[9]) : undefined;

  // Support selecting from a saved SQL View recursively (one hop)
  const matchedView = objects.find(
    (o) => o.type === "view" && o.name.toLowerCase() === sourceName.toLowerCase()
  );
  if (matchedView && !datasets[sourceName]) {
    const asIdx = matchedView.code.search(/\bAS\s+SELECT\b/i);
    if (asIdx !== -1) {
      const innerSql = matchedView.code.slice(asIdx + 2).trim();
      return runSqlQuery(innerSql, datasets, []);
    }
  }

  let workingRows: MockRow[] = datasets[sourceName]
    ? datasets[sourceName].map((r) => ({ ...r }))
    : [];

  if (!datasets[sourceName]) {
    return {
      ok: false,
      message: `Tabel atau view "${sourceName}" tidak ditemukan.`,
      columns: [],
      rows: [],
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
  }

  // Optional JOIN
  if (joinTable && datasets[joinTable] && joinLeft && joinRight) {
    const lKey = joinLeft.split(".").pop()!;
    const rKey = joinRight.split(".").pop()!;
    const rightRows = datasets[joinTable];
    const joined: MockRow[] = [];
    for (const lr of workingRows) {
      const match = rightRows.find(
        (rr) => String(rr[rKey]) === String(lr[lKey]) || String(rr[lKey]) === String(lr[rKey])
      );
      if (match) {
        const merged: MockRow = { ...lr };
        for (const [k, v] of Object.entries(match)) {
          merged[k in merged ? `${joinTable}_${k}` : k] = v;
        }
        joined.push(merged);
      }
    }
    workingRows = joined;
  }

  if (whereClause) {
    workingRows = workingRows.filter((r) => evaluateSqlCondition(r, whereClause));
  }

  // Handle simple aggregate SELECT (COUNT, SUM, AVG)
  const aggMatch = selectColsRaw.match(/^(COUNT|SUM|AVG)\s*\(\s*(\*|[a-zA-Z0-9_]+)\s*\)(?:\s+AS\s+([a-zA-Z0-9_]+))?$/i);
  if (aggMatch) {
    const fn = aggMatch[1].toUpperCase();
    const target = aggMatch[2];
    const alias = aggMatch[3] || `${fn.toLowerCase()}_${target === "*" ? "all" : target}`;
    let val = 0;
    if (fn === "COUNT") {
      val = target === "*" ? workingRows.length : workingRows.filter((r) => r[target] !== null && r[target] !== undefined).length;
    } else {
      const nums = workingRows.map((r) => Number(r[target])).filter((n) => Number.isFinite(n));
      const sum = nums.reduce((a, b) => a + b, 0);
      val = fn === "SUM" ? sum : nums.length > 0 ? Number((sum / nums.length).toFixed(2)) : 0;
    }
    return {
      ok: true,
      message: `${fn} selesai dihitung dari "${sourceName}".`,
      columns: [alias],
      rows: [{ [alias]: val }],
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
  }

  if (orderColRaw) {
    const oc = orderColRaw.split(".").pop()!;
    workingRows.sort((a, b) => {
      const av = a[oc];
      const bv = b[oc];
      const an = Number(av);
      const bn = Number(bv);
      const cmp =
        Number.isFinite(an) && Number.isFinite(bn)
          ? an - bn
          : String(av ?? "").localeCompare(String(bv ?? ""));
      return orderDir === "DESC" ? -cmp : cmp;
    });
  }

  if (limitNum !== undefined && Number.isFinite(limitNum)) {
    workingRows = workingRows.slice(0, Math.max(0, limitNum));
  }

  let columns: string[];
  if (selectColsRaw === "*") {
    columns = getCols(workingRows.length > 0 ? workingRows : datasets[sourceName]);
  } else {
    const proj = splitCsvRespectQuotes(selectColsRaw).map((c) => {
      const asParts = c.split(/\s+AS\s+/i);
      const expr = asParts[0].trim().split(".").pop()!;
      const alias = asParts[1]?.trim() || expr;
      return { expr, alias };
    });
    columns = proj.map((p) => p.alias);
    workingRows = workingRows.map((r) => {
      const out: MockRow = {};
      for (const p of proj) out[p.alias] = r[p.expr] ?? null;
      return out;
    });
  }

  return {
    ok: true,
    message: `${workingRows.length} baris dikembalikan dari "${sourceName}".`,
    columns,
    rows: workingRows,
    durationMs: Number((performance.now() - t0).toFixed(2)),
  };
}

/** Parse relaxed JSON (supports unquoted keys & single quotes) safely without eval */
function parseRelaxedJson(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  try {
    return JSON.parse(trimmed);
  } catch {
    // Safely normalize unquoted JS object keys and single-quoted strings
    const normalized = trimmed
      .replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, (_m, s: string) => `"${s.replace(/"/g, '\\"')}"`)
      .replace(/([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)(\s*:)/g, '$1"$2"$3');
    return JSON.parse(normalized);
  }
}

function matchesMongoFilter(doc: MockRow, filter: Record<string, unknown>): boolean {
  for (const [k, cond] of Object.entries(filter)) {
    const val = doc[k === "_id" ? "id" : k];
    if (cond && typeof cond === "object" && !Array.isArray(cond)) {
      const ops = cond as Record<string, unknown>;
      if ("$eq" in ops && val !== ops.$eq) return false;
      if ("$ne" in ops && String(val) === String(ops.$ne)) return false;
      if ("$gt" in ops && !(Number(val) > Number(ops.$gt))) return false;
      if ("$gte" in ops && !(Number(val) >= Number(ops.$gte))) return false;
      if ("$lt" in ops && !(Number(val) < Number(ops.$lt))) return false;
      if ("$lte" in ops && !(Number(val) <= Number(ops.$lte))) return false;
      if ("$in" in ops && Array.isArray(ops.$in) && !ops.$in.includes(val)) return false;
      if ("$regex" in ops) {
        const re = new RegExp(String(ops.$regex), "i");
        if (!re.test(String(val ?? ""))) return false;
      }
    } else if (String(val ?? "").toLowerCase() !== String(cond ?? "").toLowerCase()) {
      return false;
    }
  }
  return true;
}

/** Real MongoDB query executor delegated to mingo driver (zero eval) */
export function runNosqlQuery(rawQuery: string, datasets: MockDatasets): QueryResult {
  return executeMongoWithDriver(rawQuery, datasets);
}

/** Legacy helper kept for reference only */
function _unusedLegacyNosql(rawQuery: string, datasets: MockDatasets): QueryResult {
  const t0 = performance.now();
  const q = rawQuery.replace(/\/\/[^\n]*/g, "").trim().replace(/;+$/, "").trim();
  const m = q.match(/^db\.([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)\(([\s\S]*)\)$/);
  if (!m) {
    return {
      ok: false,
      message:
        'Sintaks NoSQL tidak dikenali. Contoh: db.orders.find({ "status": "paid" }) atau db.products.aggregate([{ "$limit": 5 }])',
      columns: [],
      rows: [],
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
  }

  const col = m[1];
  const method = m[2];
  const argsRaw = m[3].trim();
  if (!datasets[col]) {
    return {
      ok: false,
      message: `Koleksi "${col}" tidak ditemukan.`,
      columns: [],
      rows: [],
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
  }

  try {
    const docs = datasets[col].map((r) => ({ ...r }));

    if (method === "find" || method === "findOne" || method === "countDocuments") {
      const filter = (argsRaw ? parseRelaxedJson(argsRaw) : {}) as Record<string, unknown>;
      const matched = docs.filter((d) => matchesMongoFilter(d, filter));
      if (method === "countDocuments") {
        return {
          ok: true,
          message: `countDocuments("${col}") selesai.`,
          columns: ["count"],
          rows: [{ count: matched.length }],
          durationMs: Number((performance.now() - t0).toFixed(2)),
        };
      }
      const resRows = method === "findOne" ? matched.slice(0, 1) : matched;
      return {
        ok: true,
        message: `${resRows.length} dokumen ditemukan di koleksi "${col}".`,
        columns: getCols(resRows.length > 0 ? resRows : docs),
        rows: resRows,
        durationMs: Number((performance.now() - t0).toFixed(2)),
      };
    }

    if (method === "insertOne") {
      const newDoc = parseRelaxedJson(argsRaw) as MockRow;
      if (!newDoc || typeof newDoc !== "object" || Array.isArray(newDoc)) {
        throw new Error("Argumen insertOne harus berupa objek dokumen JSON.");
      }
      const next = [...docs, newDoc];
      return {
        ok: true,
        message: `1 dokumen ditambahkan ke koleksi "${col}".`,
        columns: Object.keys(newDoc),
        rows: [newDoc],
        affectedRows: 1,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        mutatedDatasets: { ...datasets, [col]: next },
      };
    }

    if (method === "updateOne") {
      const parsedArgs = parseRelaxedJson(`[${argsRaw}]`) as [Record<string, unknown>, Record<string, unknown>];
      const [filter, update] = parsedArgs;
      const setObj = (update?.$set || update || {}) as MockRow;
      let done = false;
      const next = docs.map((d) => {
        if (!done && matchesMongoFilter(d, filter || {})) {
          done = true;
          return { ...d, ...setObj };
        }
        return d;
      });
      return {
        ok: true,
        message: `${done ? 1 : 0} dokumen diperbarui di "${col}".`,
        columns: ["collection", "modified"],
        rows: [{ collection: col, modified: done ? 1 : 0 }],
        affectedRows: done ? 1 : 0,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        mutatedDatasets: done ? { ...datasets, [col]: next } : undefined,
      };
    }

    if (method === "deleteOne") {
      const filter = (argsRaw ? parseRelaxedJson(argsRaw) : {}) as Record<string, unknown>;
      let removed = false;
      const next = docs.filter((d) => {
        if (!removed && matchesMongoFilter(d, filter)) {
          removed = true;
          return false;
        }
        return true;
      });
      return {
        ok: true,
        message: `${removed ? 1 : 0} dokumen dihapus dari "${col}".`,
        columns: ["collection", "deleted"],
        rows: [{ collection: col, deleted: removed ? 1 : 0 }],
        affectedRows: removed ? 1 : 0,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        mutatedDatasets: removed ? { ...datasets, [col]: next } : undefined,
      };
    }

    if (method === "aggregate") {
      const pipeline = parseRelaxedJson(argsRaw) as Array<Record<string, unknown>>;
      if (!Array.isArray(pipeline)) {
        throw new Error("Pipeline aggregate harus berupa array tahap [...].");
      }
      let cur = docs;
      for (const stage of pipeline) {
        if (stage.$match && typeof stage.$match === "object") {
          cur = cur.filter((d) => matchesMongoFilter(d, stage.$match as Record<string, unknown>));
        } else if (stage.$sort && typeof stage.$sort === "object") {
          const [sk, dir] = Object.entries(stage.$sort as Record<string, number>)[0] || [];
          if (sk) {
            cur.sort((a, b) => {
              const cmp =
                Number.isFinite(Number(a[sk])) && Number.isFinite(Number(b[sk]))
                  ? Number(a[sk]) - Number(b[sk])
                  : String(a[sk] ?? "").localeCompare(String(b[sk] ?? ""));
              return dir < 0 ? -cmp : cmp;
            });
          }
        } else if (typeof stage.$limit === "number") {
          cur = cur.slice(0, Math.max(0, stage.$limit));
        } else if (stage.$group && typeof stage.$group === "object") {
          const g = stage.$group as Record<string, unknown>;
          const keyField = typeof g._id === "string" ? g._id.replace(/^\$/, "") : "_all";
          const groups = new Map<string, MockRow[]>();
          for (const d of cur) {
            const k = keyField === "_all" ? "all" : String(d[keyField] ?? "null");
            const arr = groups.get(k) || [];
            arr.push(d);
            groups.set(k, arr);
          }
          cur = Array.from(groups.entries()).map(([k, list]) => {
            const out: MockRow = { [keyField === "_all" ? "_id" : keyField]: k, count: list.length };
            return out;
          });
        }
      }
      return {
        ok: true,
        message: `Aggregation pipeline pada "${col}" menghasilkan ${cur.length} dokumen.`,
        columns: getCols(cur),
        rows: cur,
        durationMs: Number((performance.now() - t0).toFixed(2)),
      };
    }

    return {
      ok: false,
      message: `Metode "${method}" belum didukung (gunakan find, findOne, countDocuments, insertOne, updateOne, deleteOne, atau aggregate).`,
      columns: [],
      rows: [],
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
  } catch (err) {
    return {
      ok: false,
      message: `Error parsing query NoSQL: ${(err as Error).message}`,
      columns: [],
      rows: [],
      durationMs: Number((performance.now() - t0).toFixed(2)),
    };
  }
}

/** Export MockDatasets as MongoDB insertMany JS script */
export function datasetsToNosqlJs(datasets: MockDatasets, dbName = "rangka_app"): string {
  const lines: string[] = [`// Seed Data NoSQL MongoDB (${dbName})`, `use("${dbName}");`, ""];
  for (const [col, rows] of Object.entries(datasets)) {
    if (rows.length === 0) continue;
    lines.push(`db.${col}.insertMany(${JSON.stringify(rows, null, 2)});`);
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}

/** Parse imported SQL INSERT statements into MockDatasets */
export function parseSqlInsertsToDatasets(sqlText: string): { datasets: MockDatasets; rowCount: number } {
  const datasets: MockDatasets = {};
  let rowCount = 0;
  const regex = /INSERT\s+INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*\(([^;]+)\);?/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(sqlText)) !== null) {
    const table = match[1];
    const cols = splitCsvRespectQuotes(match[2]).map((c) => c.replace(/[`"]/g, "").trim());
    const vals = splitCsvRespectQuotes(match[3]).map(parseSqlLiteral);
    if (cols.length === 0 || cols.length !== vals.length) continue;
    const row: MockRow = {};
    cols.forEach((c, i) => {
      row[c] = vals[i];
    });
    if (!datasets[table]) datasets[table] = [];
    datasets[table].push(row);
    rowCount++;
  }
  return { datasets, rowCount };
}

/** Parse imported JSON or MongoDB insertMany JS into MockDatasets */
export function parseNosqlImportToDatasets(rawText: string): { datasets: MockDatasets; rowCount: number } {
  const trimmed = rawText.trim();
  const datasets: MockDatasets = {};
  let rowCount = 0;

  // First try direct JSON bundle { table: [ ... ] }
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>;
      // Handle wrapped { datasets: { ... } } format too
      const source =
        obj.datasets && typeof obj.datasets === "object" && !Array.isArray(obj.datasets)
          ? (obj.datasets as Record<string, unknown>)
          : obj;
      for (const [k, v] of Object.entries(source)) {
        if (Array.isArray(v)) {
          datasets[k] = v.filter((item): item is MockRow => Boolean(item) && typeof item === "object");
          rowCount += datasets[k].length;
        }
      }
      if (rowCount > 0) return { datasets, rowCount };
    }
  } catch {
    // Try Mongo insertMany pattern below
  }

  const insertManyRegex = /db\.([a-zA-Z0-9_]+)\.insertMany\s*\(\s*(\[[\s\S]*?\])\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = insertManyRegex.exec(trimmed)) !== null) {
    try {
      const arr = parseRelaxedJson(m[2]);
      if (Array.isArray(arr)) {
        const col = m[1];
        datasets[col] = (datasets[col] || []).concat(arr as MockRow[]);
        rowCount += arr.length;
      }
    } catch {
      // Skip malformed insertMany block
    }
  }

  return { datasets, rowCount };
}
