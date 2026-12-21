import { aggregate as mingoAggregate, find as mingoFind, updateMany as mingoUpdateMany, updateOne as mingoUpdateOne } from "mingo";
import type { AnyObject } from "mingo/types";
import type { MockDatasets, MockRow } from "../types/studio";
import type { QueryResult } from "./queryEngine";

function getCols(rows: MockRow[]): string[] {
  const set = new Set<string>();
  for (const r of rows) {
    for (const k of Object.keys(r)) set.add(k);
  }
  return Array.from(set);
}

/**
 * Safely parse relaxed MongoDB shell JSON (single quotes, unquoted keys,
 * trailing commas, ObjectId("..."), ISODate("..."), new Date(...)) without eval.
 */
export function parseMongoShellJson(raw: string): unknown {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  try {
    return JSON.parse(trimmed);
  } catch {
    const normalized = trimmed
      .replace(/ObjectId\(\s*(['"])(.*?)\1\s*\)/g, '"$2"')
      .replace(/ISODate\(\s*(['"])(.*?)\1\s*\)/g, '"$2"')
      .replace(/new\s+Date\(\s*(['"])(.*?)\1\s*\)/g, '"$2"')
      .replace(/new\s+Date\(\s*\)/g, `"${new Date().toISOString()}"`)
      .replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, (_m, s: string) => `"${s.replace(/"/g, '\\"')}"`)
      .replace(/([{,]\s*)([a-zA-Z_$][a-zA-Z0-9_$]*)(\s*:)/g, '$1"$2"$3')
      .replace(/,\s*([}\]])/g, "$1");
    return JSON.parse(normalized);
  }
}

function splitTopLevelArgs(raw: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let inQ = false;
  let qCh = "";
  let cur = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if ((ch === "'" || ch === '"') && raw[i - 1] !== "\\") {
      if (inQ && ch === qCh) inQ = false;
      else if (!inQ) {
        inQ = true;
        qCh = ch;
      }
      cur += ch;
      continue;
    }
    if (!inQ) {
      if (ch === "{" || ch === "[" || ch === "(") depth++;
      else if (ch === "}" || ch === "]" || ch === ")") depth--;
      else if (ch === "," && depth === 0) {
        args.push(cur.trim());
        cur = "";
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}

function normalizeMongoValue(v: unknown): string | number | boolean | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  return JSON.stringify(v);
}

function normalizeDocs(list: unknown[]): MockRow[] {
  return list.map((item) => {
    const out: MockRow = {};
    if (item && typeof item === "object") {
      for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
        out[k] = normalizeMongoValue(v);
      }
    }
    return out;
  });
}

function mapIdAliasFilter(filter: Record<string, unknown>, sampleDoc?: MockRow): Record<string, unknown> {
  if (!filter || typeof filter !== "object") return {};
  if ("_id" in filter && sampleDoc && !("_id" in sampleDoc) && "id" in sampleDoc) {
    const copy: Record<string, unknown> = { ...filter, id: filter._id };
    delete copy._id;
    return copy;
  }
  return filter;
}

/** Real MongoDB query, update & aggregation engine powered by mingo (zero eval). */
export function executeMongoWithDriver(
  rawQuery: string,
  datasets: MockDatasets
): QueryResult {
  const t0 = performance.now();
  const driver = "Mongo Engine (mingo)";
  const cleaned = rawQuery
    .replace(/\/\/[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*use\s*\([^)]*\)\s*;?\s*/i, "")
    .replace(/^\s*use\s+[a-zA-Z0-9_-]+\s*;?\s*/i, "")
    .trim()
    .replace(/;+$/, "")
    .trim();

  if (!cleaned) {
    return {
      ok: false,
      message: "Query NoSQL/Mongo masih kosong.",
      columns: [],
      rows: [],
      durationMs: 0,
      driver,
    };
  }

  // Helper commands: show collections / db.getCollectionNames()
  if (/^(show\s+collections|db\.getCollectionNames\(\))$/i.test(cleaned)) {
    const rows = Object.entries(datasets).map(([name, list]) => ({
      collection: name,
      documents: list.length,
    }));
    return {
      ok: true,
      message: `${rows.length} koleksi ditemukan di Mongo driver.`,
      columns: ["collection", "documents"],
      rows,
      durationMs: Number((performance.now() - t0).toFixed(2)),
      driver,
    };
  }

  // Support optional chained .sort(...).skip(...).limit(...) after find(...)
  const mainMatch = cleaned.match(
    /^db\.([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)\(([\s\S]*?)\)((?:\.[a-zA-Z0-9_]+\([\s\S]*?\))*)$/
  );
  if (!mainMatch) {
    return {
      ok: false,
      message:
        'Sintaks MongoDB belum sesuai. Contoh: db.orders.find({ status: "paid" }).sort({ id: -1 }).limit(5) atau db.orders.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])',
      columns: [],
      rows: [],
      durationMs: Number((performance.now() - t0).toFixed(2)),
      driver,
    };
  }

  const col = mainMatch[1];
  const method = mainMatch[2];
  const argsRaw = mainMatch[3].trim();
  const chainRaw = mainMatch[4].trim();

  if (!datasets[col] && method !== "insertOne" && method !== "insertMany") {
    return {
      ok: false,
      message: `Koleksi "${col}" tidak ditemukan. Tersedia: ${Object.keys(datasets).join(", ") || "(kosong)"}.`,
      columns: [],
      rows: [],
      durationMs: Number((performance.now() - t0).toFixed(2)),
      driver,
    };
  }

  try {
    const docs: AnyObject[] = (datasets[col] || []).map((r) => ({ ...r }));
    const args = splitTopLevelArgs(argsRaw);

    if (method === "find" || method === "findOne" || method === "countDocuments") {
      const rawFilter = args[0] ? (parseMongoShellJson(args[0]) as Record<string, unknown>) : {};
      const projection = args[1] ? (parseMongoShellJson(args[1]) as AnyObject) : undefined;
      const filter = mapIdAliasFilter(rawFilter, datasets[col]?.[0]);

      if (method === "countDocuments") {
        const count = mingoFind(docs, filter).all().length;
        return {
          ok: true,
          message: `countDocuments("${col}") selesai via mingo.`,
          columns: ["count"],
          rows: [{ count }],
          durationMs: Number((performance.now() - t0).toFixed(2)),
          driver,
        };
      }

      let cursor = mingoFind(docs, filter, projection);
      if (chainRaw) {
        const chainRegex = /\.([a-zA-Z0-9_]+)\(([\s\S]*?)\)/g;
        let cm: RegExpExecArray | null;
        while ((cm = chainRegex.exec(chainRaw)) !== null) {
          const cName = cm[1];
          const cArg = cm[2].trim();
          if (cName === "sort" && cArg) {
            cursor = cursor.sort(parseMongoShellJson(cArg) as AnyObject);
          } else if (cName === "skip" && cArg) {
            cursor = cursor.skip(Math.max(0, Number(cArg) || 0));
          } else if (cName === "limit" && cArg) {
            cursor = cursor.limit(Math.max(0, Number(cArg) || 0));
          }
        }
      }

      const rawOut = method === "findOne" ? cursor.limit(1).all() : cursor.all();
      const rows = normalizeDocs(rawOut);
      return {
        ok: true,
        message: `${rows.length} dokumen ditemukan di "${col}" via mingo.`,
        columns: getCols(rows.length > 0 ? rows : datasets[col] || []),
        rows,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        driver,
      };
    }

    if (method === "distinct") {
      const field = args[0] ? String(parseMongoShellJson(args[0])) : "id";
      const rawFilter = args[1] ? (parseMongoShellJson(args[1]) as Record<string, unknown>) : {};
      const matched = mingoFind(docs, mapIdAliasFilter(rawFilter, datasets[col]?.[0])).all();
      const uniqueVals = Array.from(new Set(matched.map((d) => normalizeMongoValue(d[field]))));
      return {
        ok: true,
        message: `${uniqueVals.length} nilai unik ditemukan untuk field "${field}".`,
        columns: [field],
        rows: uniqueVals.map((v) => ({ [field]: v })),
        durationMs: Number((performance.now() - t0).toFixed(2)),
        driver,
      };
    }

    if (method === "insertOne") {
      const newDoc = parseMongoShellJson(argsRaw) as Record<string, unknown>;
      if (!newDoc || typeof newDoc !== "object" || Array.isArray(newDoc)) {
        throw new Error("Argumen insertOne harus berupa objek dokumen JSON.");
      }
      const norm = normalizeDocs([newDoc])[0];
      const next = [...(datasets[col] || []), norm];
      return {
        ok: true,
        message: `1 dokumen ditambahkan ke koleksi "${col}".`,
        columns: Object.keys(norm),
        rows: [norm],
        affectedRows: 1,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        mutatedDatasets: { ...datasets, [col]: next },
        driver,
      };
    }

    if (method === "insertMany") {
      const arr = parseMongoShellJson(argsRaw);
      if (!Array.isArray(arr)) {
        throw new Error("Argumen insertMany harus berupa array dokumen [...].");
      }
      const norms = normalizeDocs(arr);
      const next = [...(datasets[col] || []), ...norms];
      return {
        ok: true,
        message: `${norms.length} dokumen ditambahkan ke koleksi "${col}".`,
        columns: getCols(norms),
        rows: norms,
        affectedRows: norms.length,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        mutatedDatasets: { ...datasets, [col]: next },
        driver,
      };
    }

    if (method === "updateOne" || method === "updateMany") {
      const rawFilter = args[0] ? (parseMongoShellJson(args[0]) as Record<string, unknown>) : {};
      const modifier = args[1] ? (parseMongoShellJson(args[1]) as AnyObject) : {};
      const filter = mapIdAliasFilter(rawFilter, datasets[col]?.[0]);

      let modifiedCount = 0;
      if (method === "updateOne") {
        const res = mingoUpdateOne(docs, filter, modifier);
        modifiedCount = res.modifiedCount;
      } else {
        const res = mingoUpdateMany(docs, filter, modifier);
        modifiedCount = res.modifiedCount;
      }
      const nextRows = normalizeDocs(docs);
      return {
        ok: true,
        message: `${modifiedCount} dokumen diperbarui di "${col}" via mingo.`,
        columns: ["collection", "modified"],
        rows: [{ collection: col, modified: modifiedCount }],
        affectedRows: modifiedCount,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        mutatedDatasets: modifiedCount > 0 ? { ...datasets, [col]: nextRows } : undefined,
        driver,
      };
    }

    if (method === "deleteOne" || method === "deleteMany") {
      const rawFilter = args[0] ? (parseMongoShellJson(args[0]) as Record<string, unknown>) : {};
      const filter = mapIdAliasFilter(rawFilter, datasets[col]?.[0]);
      const matchingIds = new Set(
        (method === "deleteOne"
          ? mingoFind(docs, filter).limit(1).all()
          : mingoFind(docs, filter).all()
        ).map((d) => docs.indexOf(d))
      );
      const kept = docs.filter((_d, i) => !matchingIds.has(i));
      const deletedCount = matchingIds.size;
      return {
        ok: true,
        message: `${deletedCount} dokumen dihapus dari "${col}".`,
        columns: ["collection", "deleted"],
        rows: [{ collection: col, deleted: deletedCount }],
        affectedRows: deletedCount,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        mutatedDatasets: deletedCount > 0 ? { ...datasets, [col]: normalizeDocs(kept) } : undefined,
        driver,
      };
    }

    if (method === "aggregate") {
      const pipeline = parseMongoShellJson(argsRaw) as AnyObject[];
      if (!Array.isArray(pipeline)) {
        throw new Error("Pipeline aggregate harus berupa array tahap [...].");
      }
      const rawOut = mingoAggregate(docs, pipeline);
      const rows = normalizeDocs(rawOut);
      return {
        ok: true,
        message: `Aggregation pipeline pada "${col}" menghasilkan ${rows.length} dokumen via mingo.`,
        columns: getCols(rows),
        rows,
        durationMs: Number((performance.now() - t0).toFixed(2)),
        driver,
      };
    }

    return {
      ok: false,
      message: `Metode "${method}" belum didukung (tersedia: find, findOne, countDocuments, distinct, insertOne, insertMany, updateOne, updateMany, deleteOne, deleteMany, aggregate).`,
      columns: [],
      rows: [],
      durationMs: Number((performance.now() - t0).toFixed(2)),
      driver,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Error Mongo Driver (mingo): ${(err as Error).message}`,
      columns: [],
      rows: [],
      durationMs: Number((performance.now() - t0).toFixed(2)),
      driver,
    };
  }
}

export function testMongoDriverConnection(datasets: MockDatasets): QueryResult {
  return executeMongoWithDriver("show collections", datasets);
}
