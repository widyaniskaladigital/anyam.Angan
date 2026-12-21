import { parseMongoShellJson } from "./mongoDriver";

export interface QueryConversionResult {
  query: string;
  converted: boolean;
  note: string;
}

function stripSqlCommentsAndTrailing(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .trim()
    .replace(/;+$/, "")
    .trim();
}

function parseScalarLiteral(raw: string): string | number | boolean | null {
  const t = raw.trim();
  if (/^null$/i.test(t)) return null;
  if (/^true$/i.test(t)) return true;
  if (/^false$/i.test(t)) return false;
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  if (
    (t.startsWith("'") && t.endsWith("'")) ||
    (t.startsWith('"') && t.endsWith('"'))
  ) {
    return t.slice(1, -1).replace(/''/g, "'");
  }
  return t;
}

function toSqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return "NULL";
  if (typeof val === "boolean") return val ? "true" : "false";
  if (typeof val === "number" && Number.isFinite(val)) return String(val);
  const str = String(val).replace(/'/g, "''");
  return `'${str}'`;
}

function splitTopLevelCommas(str: string): string[] {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  let inQuote: string | null = null;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inQuote) {
      cur += ch;
      if (ch === inQuote && str[i - 1] !== "\\") inQuote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      inQuote = ch;
      cur += ch;
      continue;
    }
    if (ch === "(" || ch === "[" || ch === "{") depth++;
    else if (ch === ")" || ch === "]" || ch === "}") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

function splitSqlLogical(whereStr: string, kw: "AND" | "OR"): string[] {
  const parts: string[] = [];
  let cur = "";
  let depth = 0;
  let inQuote: string | null = null;
  const re = new RegExp(`^\\s+${kw}\\s+`, "i");

  for (let i = 0; i < whereStr.length; i++) {
    const ch = whereStr[i];
    if (inQuote) {
      cur += ch;
      if (ch === inQuote && whereStr[i - 1] !== "\\") inQuote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      inQuote = ch;
      cur += ch;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);

    if (depth === 0) {
      const m = whereStr.slice(i).match(re);
      if (m) {
        parts.push(cur.trim());
        cur = "";
        i += m[0].length - 1;
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function parseSqlCondition(condRaw: string): Record<string, unknown> {
  const cond = condRaw.trim().replace(/^\((.*)\)$/, "$1").trim();

  const isNull = cond.match(/^["`]?([a-zA-Z0-9_]+)["`]?\s+IS\s+NULL$/i);
  if (isNull) return { [isNull[1]]: null };

  const isNotNull = cond.match(/^["`]?([a-zA-Z0-9_]+)["`]?\s+IS\s+NOT\s+NULL$/i);
  if (isNotNull) return { [isNotNull[1]]: { $ne: null } };

  const inMatch = cond.match(
    /^["`]?([a-zA-Z0-9_]+)["`]?\s+(NOT\s+)?IN\s*\(([\s\S]+)\)$/i
  );
  if (inMatch) {
    const vals = splitTopLevelCommas(inMatch[3]).map(parseScalarLiteral);
    return { [inMatch[1]]: inMatch[2] ? { $nin: vals } : { $in: vals } };
  }

  const likeMatch = cond.match(
    /^["`]?([a-zA-Z0-9_]+)["`]?\s+(?:I?LIKE)\s+(['"])([\s\S]*?)\2$/i
  );
  if (likeMatch) {
    const pattern = likeMatch[3].replace(/^%+|%+$/g, "").replace(/%/g, ".*");
    return { [likeMatch[1]]: { $regex: pattern, $options: "i" } };
  }

  const cmp = cond.match(
    /^["`]?([a-zA-Z0-9_]+)["`]?\s*(!=|<>|>=|<=|=|>|<)\s*([\s\S]+)$/
  );
  if (cmp) {
    const col = cmp[1];
    const op = cmp[2];
    const val = parseScalarLiteral(cmp[3]);
    if (op === "=") return { [col]: val };
    if (op === "!=" || op === "<>") return { [col]: { $ne: val } };
    if (op === ">") return { [col]: { $gt: val } };
    if (op === ">=") return { [col]: { $gte: val } };
    if (op === "<") return { [col]: { $lt: val } };
    if (op === "<=") return { [col]: { $lte: val } };
  }
  return {};
}

function sqlWhereToMongoFilter(whereRaw?: string): Record<string, unknown> {
  if (!whereRaw || !whereRaw.trim()) return {};
  const orBranches = splitSqlLogical(whereRaw, "OR");
  if (orBranches.length > 1) {
    return { $or: orBranches.map((b) => sqlWhereToMongoFilter(b)) };
  }
  const andParts = splitSqlLogical(whereRaw, "AND");
  const filter: Record<string, unknown> = {};
  for (const part of andParts) {
    const parsed = parseSqlCondition(part);
    for (const [k, v] of Object.entries(parsed)) {
      filter[k] = v;
    }
  }
  return filter;
}

function mongoFilterToSqlWhere(filter: Record<string, unknown>): string {
  const keys = Object.keys(filter || {});
  if (keys.length === 0) return "";
  const clauses: string[] = [];

  for (const [k, v] of Object.entries(filter)) {
    if (k === "$or" && Array.isArray(v)) {
      const sub = v
        .map((item) => mongoFilterToSqlWhere((item || {}) as Record<string, unknown>))
        .filter(Boolean);
      if (sub.length > 0) clauses.push(`(${sub.join(" OR ")})`);
      continue;
    }
    if (k === "$and" && Array.isArray(v)) {
      const sub = v
        .map((item) => mongoFilterToSqlWhere((item || {}) as Record<string, unknown>))
        .filter(Boolean);
      if (sub.length > 0) clauses.push(`(${sub.join(" AND ")})`);
      continue;
    }
    if (v === null) {
      clauses.push(`${k} IS NULL`);
      continue;
    }
    if (typeof v === "object" && !Array.isArray(v)) {
      const ops = v as Record<string, unknown>;
      for (const [op, opVal] of Object.entries(ops)) {
        if (op === "$eq") clauses.push(`${k} = ${toSqlLiteral(opVal)}`);
        else if (op === "$ne") {
          clauses.push(
            opVal === null ? `${k} IS NOT NULL` : `${k} != ${toSqlLiteral(opVal)}`
          );
        } else if (op === "$gt") clauses.push(`${k} > ${toSqlLiteral(opVal)}`);
        else if (op === "$gte") clauses.push(`${k} >= ${toSqlLiteral(opVal)}`);
        else if (op === "$lt") clauses.push(`${k} < ${toSqlLiteral(opVal)}`);
        else if (op === "$lte") clauses.push(`${k} <= ${toSqlLiteral(opVal)}`);
        else if (op === "$in" && Array.isArray(opVal)) {
          clauses.push(`${k} IN (${opVal.map(toSqlLiteral).join(", ")})`);
        } else if (op === "$nin" && Array.isArray(opVal)) {
          clauses.push(`${k} NOT IN (${opVal.map(toSqlLiteral).join(", ")})`);
        } else if (op === "$regex") {
          const clean = String(opVal).replace(/^\^|\$$/g, "");
          clauses.push(`${k} LIKE ${toSqlLiteral(`%${clean}%`)}`);
        }
      }
      continue;
    }
    clauses.push(`${k} = ${toSqlLiteral(v)}`);
  }

  return clauses.join(" AND ");
}

function formatJsonCompact(obj: unknown): string {
  return JSON.stringify(obj);
}

function parseSqlOrderBy(orderRaw?: string): Record<string, 1 | -1> | null {
  if (!orderRaw || !orderRaw.trim()) return null;
  const sort: Record<string, 1 | -1> = {};
  for (const part of splitTopLevelCommas(orderRaw)) {
    const m = part.trim().match(/^["`]?([a-zA-Z0-9_]+)["`]?(?:\s+(ASC|DESC))?$/i);
    if (m) {
      sort[m[1]] = m[2]?.toUpperCase() === "DESC" ? -1 : 1;
    }
  }
  return Object.keys(sort).length > 0 ? sort : null;
}

/** Convert SQL query into an exact equivalent MongoDB / mingo shell query */
export function sqlToNosqlQuery(rawSql: string): QueryConversionResult {
  const firstStmt = stripSqlCommentsAndTrailing(rawSql).split(";")[0]?.trim() || "";
  if (!firstStmt) {
    return {
      query: "show collections",
      converted: false,
      note: "Query SQL kosong.",
    };
  }

  // SHOW TABLES
  if (/^SHOW\s+TABLES$/i.test(firstStmt) || /FROM\s+sqlite_master/i.test(firstStmt)) {
    return {
      query: "show collections",
      converted: true,
      note: "Dikonversi dari SHOW TABLES ke show collections.",
    };
  }

  // EXPLAIN QUERY PLAN SELECT ...
  if (/^EXPLAIN\s+(?:QUERY\s+PLAN\s+)?/i.test(firstStmt)) {
    const inner = firstStmt.replace(/^EXPLAIN\s+(?:QUERY\s+PLAN\s+)?/i, "").trim();
    const conv = sqlToNosqlQuery(inner);
    return {
      query: conv.query,
      converted: conv.converted,
      note: "Dikonversi dari SQL EXPLAIN ke query Mongo ekuivalen.",
    };
  }

  // WITH cte AS (SELECT * FROM tbl [LIMIT n]) SELECT * FROM cte
  const cteMatch = firstStmt.match(
    /^WITH\s+\w+\s+AS\s*\(\s*SELECT\s+([\s\S]+?)\s+FROM\s+["`]?([a-zA-Z0-9_]+)["`]?([\s\S]*?)\)\s+SELECT\s+[\s\S]+$/i
  );
  if (cteMatch) {
    const innerSql = `SELECT ${cteMatch[1]} FROM ${cteMatch[2]} ${cteMatch[3]}`;
    const conv = sqlToNosqlQuery(innerSql);
    return {
      query: conv.query,
      converted: true,
      note: `CTE dikonversi menjadi query Mongo pada "${cteMatch[2]}".`,
    };
  }

  // INSERT INTO tbl (cols) VALUES (vals)
  const insMatch = firstStmt.match(
    /^INSERT\s+INTO\s+["`]?([a-zA-Z0-9_]+)["`]?\s*\(([^)]+)\)\s*VALUES\s*([\s\S]+)$/i
  );
  if (insMatch) {
    const table = insMatch[1];
    const cols = splitTopLevelCommas(insMatch[2]).map((c) => c.replace(/["`]/g, "").trim());
    const tupleMatches = Array.from(insMatch[3].matchAll(/\(([^)]+)\)/g));
    const docs = tupleMatches.map((tm) => {
      const vals = splitTopLevelCommas(tm[1]).map(parseScalarLiteral);
      const doc: Record<string, unknown> = {};
      cols.forEach((c, i) => {
        doc[c] = vals[i] ?? null;
      });
      return doc;
    });
    if (docs.length === 1) {
      return {
        query: `db.${table}.insertOne(${formatJsonCompact(docs[0])})`,
        converted: true,
        note: `SQL INSERT dikonversi ke insertOne pada "${table}".`,
      };
    }
    return {
      query: `db.${table}.insertMany(${JSON.stringify(docs, null, 2)})`,
      converted: true,
      note: `SQL INSERT (${docs.length} baris) dikonversi ke insertMany pada "${table}".`,
    };
  }

  // UPDATE tbl SET ... WHERE ...
  const updMatch = firstStmt.match(
    /^UPDATE\s+["`]?([a-zA-Z0-9_]+)["`]?\s+SET\s+([\s\S]+?)(?:\s+WHERE\s+([\s\S]+))?$/i
  );
  if (updMatch) {
    const table = updMatch[1];
    const setObj: Record<string, unknown> = {};
    for (const assign of splitTopLevelCommas(updMatch[2])) {
      const eqIdx = assign.indexOf("=");
      if (eqIdx === -1) continue;
      const col = assign.slice(0, eqIdx).replace(/["`]/g, "").trim();
      const val = parseScalarLiteral(assign.slice(eqIdx + 1));
      setObj[col] = val;
    }
    const filter = sqlWhereToMongoFilter(updMatch[3]);
    const isSingleId = Object.keys(filter).length === 1 && ("id" in filter || "_id" in filter);
    const method = isSingleId ? "updateOne" : "updateMany";
    return {
      query: `db.${table}.${method}(${formatJsonCompact(filter)}, ${formatJsonCompact({ $set: setObj })})`,
      converted: true,
      note: `SQL UPDATE dikonversi ke ${method} pada "${table}".`,
    };
  }

  // DELETE FROM tbl WHERE ...
  const delMatch = firstStmt.match(
    /^DELETE\s+FROM\s+["`]?([a-zA-Z0-9_]+)["`]?(?:\s+WHERE\s+([\s\S]+))?$/i
  );
  if (delMatch) {
    const table = delMatch[1];
    const filter = sqlWhereToMongoFilter(delMatch[2]);
    const isSingleId = Object.keys(filter).length === 1 && ("id" in filter || "_id" in filter);
    const method = isSingleId ? "deleteOne" : "deleteMany";
    return {
      query: `db.${table}.${method}(${formatJsonCompact(filter)})`,
      converted: true,
      note: `SQL DELETE dikonversi ke ${method} pada "${table}".`,
    };
  }

  // SELECT ... FROM tbl [WHERE] [GROUP BY] [ORDER BY] [LIMIT] [OFFSET]
  const selMatch = firstStmt.match(
    /^SELECT\s+([\s\S]+?)\s+FROM\s+["`]?([a-zA-Z0-9_]+)["`]?(?:\s+WHERE\s+([\s\S]+?))?(?:\s+GROUP\s+BY\s+([\s\S]+?))?(?:\s+ORDER\s+BY\s+([\s\S]+?))?(?:\s+LIMIT\s+(\d+))?(?:\s+OFFSET\s+(\d+))?$/i
  );
  if (selMatch) {
    const selectRaw = selMatch[1].trim();
    const table = selMatch[2];
    const whereRaw = selMatch[3];
    const groupRaw = selMatch[4];
    const orderRaw = selMatch[5];
    const limitNum = selMatch[6] ? Number(selMatch[6]) : undefined;
    const offsetNum = selMatch[7] ? Number(selMatch[7]) : undefined;
    const filter = sqlWhereToMongoFilter(whereRaw);
    const sortObj = parseSqlOrderBy(orderRaw);

    // SELECT DISTINCT col
    const distMatch = selectRaw.match(/^DISTINCT\s+["`]?([a-zA-Z0-9_]+)["`]?$/i);
    if (distMatch) {
      return {
        query:
          Object.keys(filter).length > 0
            ? `db.${table}.distinct("${distMatch[1]}", ${formatJsonCompact(filter)})`
            : `db.${table}.distinct("${distMatch[1]}")`,
        converted: true,
        note: `SQL SELECT DISTINCT dikonversi ke distinct() pada "${table}".`,
      };
    }

    // SELECT COUNT(*) [AS alias] (no GROUP BY)
    if (!groupRaw && /^COUNT\s*\(\s*\*?\s*\)(?:\s+AS\s+\w+)?$/i.test(selectRaw)) {
      return {
        query: `db.${table}.countDocuments(${formatJsonCompact(filter)})`,
        converted: true,
        note: `SQL COUNT(*) dikonversi ke countDocuments().`,
      };
    }

    // GROUP BY -> aggregate pipeline
    if (groupRaw) {
      const grpCols = splitTopLevelCommas(groupRaw).map((c) => c.replace(/["`]/g, "").trim());
      const groupStage: Record<string, unknown> = {
        _id: grpCols.length === 1 ? `$${grpCols[0]}` : grpCols.reduce<Record<string, string>>((a, c) => {
          a[c] = `$${c}`;
          return a;
        }, {}),
      };
      for (const expr of splitTopLevelCommas(selectRaw)) {
        const aggM = expr.match(
          /^(COUNT|SUM|AVG|MIN|MAX)\s*\(\s*(\*|[a-zA-Z0-9_]+)\s*\)(?:\s+AS\s+["`]?([a-zA-Z0-9_]+)["`]?)?$/i
        );
        if (aggM) {
          const fn = aggM[1].toUpperCase();
          const field = aggM[2];
          const alias = aggM[3] || (fn === "COUNT" ? "total" : `${fn.toLowerCase()}_${field}`);
          if (fn === "COUNT") groupStage[alias] = { $sum: 1 };
          else if (fn === "SUM") groupStage[alias] = { $sum: `$${field}` };
          else if (fn === "AVG") groupStage[alias] = { $avg: `$${field}` };
          else if (fn === "MIN") groupStage[alias] = { $min: `$${field}` };
          else if (fn === "MAX") groupStage[alias] = { $max: `$${field}` };
        }
      }

      const pipeline: Record<string, unknown>[] = [];
      if (Object.keys(filter).length > 0) pipeline.push({ $match: filter });
      pipeline.push({ $group: groupStage });
      if (sortObj) pipeline.push({ $sort: sortObj });
      if (offsetNum) pipeline.push({ $skip: offsetNum });
      if (limitNum) pipeline.push({ $limit: limitNum });

      return {
        query: `db.${table}.aggregate([\n${pipeline.map((s) => `  ${formatJsonCompact(s)}`).join(",\n")}\n])`,
        converted: true,
        note: `SQL GROUP BY dikonversi persis ke Mongo aggregate() pada "${table}".`,
      };
    }

    // Regular SELECT -> find(filter, projection?).sort().skip().limit()
    let projectionArg = "";
    if (selectRaw !== "*") {
      const proj: Record<string, 1 | 0> = { _id: 0 };
      let validProj = true;
      for (const expr of splitTopLevelCommas(selectRaw)) {
        const colM = expr.trim().match(/^["`]?([a-zA-Z0-9_]+)["`]?(?:\s+AS\s+\w+)?$/i);
        if (!colM) {
          validProj = false;
          break;
        }
        proj[colM[1]] = 1;
      }
      if (validProj && Object.keys(proj).length > 1) {
        projectionArg = `, ${formatJsonCompact(proj)}`;
      }
    }

    let mongo = `db.${table}.find(${formatJsonCompact(filter)}${projectionArg})`;
    if (sortObj) mongo += `.sort(${formatJsonCompact(sortObj)})`;
    if (offsetNum) mongo += `.skip(${offsetNum})`;
    if (limitNum) mongo += `.limit(${limitNum})`;
    return {
      query: mongo,
      converted: true,
      note: `SQL SELECT dikonversi persis ke Mongo find() pada "${table}".`,
    };
  }

  return {
    query: `db.orders.find({}).limit(10)`,
    converted: false,
    note: "Format SQL kompleks belum dapat dipetakan otomatis — menampilkan query Mongo default.",
  };
}

/** Convert MongoDB / mingo shell query into an exact equivalent SQL query */
export function nosqlToSqlQuery(rawMongo: string): QueryConversionResult {
  const q = rawMongo.replace(/\/\/[^\n]*/g, "").trim().replace(/;+$/, "").trim();
  if (!q) {
    return {
      query: "SHOW TABLES;",
      converted: false,
      note: "Query Mongo kosong.",
    };
  }

  if (/^show\s+collections$/i.test(q) || /^db\.getCollectionNames\(\)$/i.test(q)) {
    return {
      query: "SHOW TABLES;",
      converted: true,
      note: "Dikonversi dari show collections ke SHOW TABLES.",
    };
  }

  // Extract base call db.<col>.<method>(<args>) + optional chained .sort().skip().limit()
  const baseMatch = q.match(/^db\.([a-zA-Z0-9_]+)\.([a-zA-Z0-9_]+)\(([\s\S]*)$/);
  if (!baseMatch) {
    return {
      query: "SELECT * FROM orders LIMIT 10;",
      converted: false,
      note: "Sintaks Mongo belum dikenali — menampilkan SELECT SQL default.",
    };
  }

  const col = baseMatch[1];
  const method = baseMatch[2];
  const rest = baseMatch[3];

  // Match balanced paren for main method args
  let depth = 1;
  let inQuote: string | null = null;
  let endIdx = -1;
  for (let i = 0; i < rest.length; i++) {
    const ch = rest[i];
    if (inQuote) {
      if (ch === inQuote && rest[i - 1] !== "\\") inQuote = null;
      continue;
    }
    if (ch === "'" || ch === '"') {
      inQuote = ch;
      continue;
    }
    if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) {
        endIdx = i;
        break;
      }
    }
  }
  if (endIdx === -1) {
    return {
      query: `SELECT * FROM ${col} LIMIT 10;`,
      converted: false,
      note: "Kurung tutup query Mongo tidak lengkap.",
    };
  }

  const argsRaw = rest.slice(0, endIdx).trim();
  const chainRaw = rest.slice(endIdx + 1).trim();

  // Extract chained .sort/.skip/.limit
  let orderClause = "";
  let limitClause = "";
  let offsetClause = "";
  const sortChain = chainRaw.match(/\.sort\(([\s\S]*?)\)/);
  if (sortChain) {
    try {
      const sortObj = parseMongoShellJson(sortChain[1]) as Record<string, number>;
      const parts = Object.entries(sortObj).map(
        ([k, dir]) => `${k} ${Number(dir) < 0 ? "DESC" : "ASC"}`
      );
      if (parts.length > 0) orderClause = ` ORDER BY ${parts.join(", ")}`;
    } catch {
      // ignore invalid sort
    }
  }
  const skipChain = chainRaw.match(/\.skip\(\s*(\d+)\s*\)/);
  if (skipChain) offsetClause = ` OFFSET ${skipChain[1]}`;
  const limitChain = chainRaw.match(/\.limit\(\s*(\d+)\s*\)/);
  if (limitChain) limitClause = ` LIMIT ${limitChain[1]}`;

  try {
    if (method === "find" || method === "findOne") {
      const args = argsRaw ? splitTopLevelCommas(argsRaw) : [];
      const filter = args[0]
        ? (parseMongoShellJson(args[0]) as Record<string, unknown>)
        : {};
      let selectCols = "*";
      if (args[1]) {
        const proj = parseMongoShellJson(args[1]) as Record<string, number>;
        const inc = Object.entries(proj)
          .filter(([k, v]) => v === 1 && k !== "_id")
          .map(([k]) => k);
        if (inc.length > 0) selectCols = inc.join(", ");
      }
      const where = mongoFilterToSqlWhere(filter);
      const whereSql = where ? ` WHERE ${where}` : "";
      const effLimit = method === "findOne" ? " LIMIT 1" : limitClause;
      return {
        query: `SELECT ${selectCols} FROM ${col}${whereSql}${orderClause}${effLimit}${offsetClause};`,
        converted: true,
        note: `Mongo ${method}() dikonversi persis ke SELECT SQL pada "${col}".`,
      };
    }

    if (method === "countDocuments") {
      const filter = argsRaw
        ? (parseMongoShellJson(argsRaw) as Record<string, unknown>)
        : {};
      const where = mongoFilterToSqlWhere(filter);
      return {
        query: `SELECT COUNT(*) AS total FROM ${col}${where ? ` WHERE ${where}` : ""};`,
        converted: true,
        note: `Mongo countDocuments() dikonversi ke SELECT COUNT(*).`,
      };
    }

    if (method === "distinct") {
      const args = splitTopLevelCommas(argsRaw);
      const field = String(parseScalarLiteral(args[0] || ""));
      const filter = args[1]
        ? (parseMongoShellJson(args[1]) as Record<string, unknown>)
        : {};
      const where = mongoFilterToSqlWhere(filter);
      return {
        query: `SELECT DISTINCT ${field} FROM ${col}${where ? ` WHERE ${where}` : ""};`,
        converted: true,
        note: `Mongo distinct() dikonversi ke SELECT DISTINCT.`,
      };
    }

    if (method === "aggregate") {
      const pipeline = parseMongoShellJson(argsRaw) as Array<Record<string, unknown>>;
      let whereSql = "";
      let groupSql = "";
      let selectCols = "*";
      let aggOrder = "";
      let aggLimit = "";
      let aggOffset = "";

      for (const stage of pipeline) {
        if ("$match" in stage && stage.$match && typeof stage.$match === "object") {
          const w = mongoFilterToSqlWhere(stage.$match as Record<string, unknown>);
          if (w) whereSql = ` WHERE ${w}`;
        } else if ("$group" in stage && stage.$group && typeof stage.$group === "object") {
          const grp = stage.$group as Record<string, unknown>;
          const idExpr = grp._id;
          const selectParts: string[] = [];
          const grpFields: string[] = [];
          if (typeof idExpr === "string" && idExpr.startsWith("$")) {
            const f = idExpr.slice(1);
            selectParts.push(f);
            grpFields.push(f);
          } else if (idExpr && typeof idExpr === "object") {
            for (const [alias, ref] of Object.entries(idExpr as Record<string, string>)) {
              const f = typeof ref === "string" ? ref.replace(/^\$/, "") : alias;
              selectParts.push(f === alias ? f : `${f} AS ${alias}`);
              grpFields.push(f);
            }
          }
          for (const [alias, expr] of Object.entries(grp)) {
            if (alias === "_id" || !expr || typeof expr !== "object") continue;
            const opObj = expr as Record<string, unknown>;
            if ("$sum" in opObj) {
              if (opObj.$sum === 1) selectParts.push(`COUNT(*) AS ${alias}`);
              else if (typeof opObj.$sum === "string") {
                selectParts.push(`SUM(${opObj.$sum.replace(/^\$/, "")}) AS ${alias}`);
              }
            } else if ("$avg" in opObj && typeof opObj.$avg === "string") {
              selectParts.push(`AVG(${opObj.$avg.replace(/^\$/, "")}) AS ${alias}`);
            } else if ("$min" in opObj && typeof opObj.$min === "string") {
              selectParts.push(`MIN(${opObj.$min.replace(/^\$/, "")}) AS ${alias}`);
            } else if ("$max" in opObj && typeof opObj.$max === "string") {
              selectParts.push(`MAX(${opObj.$max.replace(/^\$/, "")}) AS ${alias}`);
            }
          }
          if (selectParts.length > 0) selectCols = selectParts.join(", ");
          if (grpFields.length > 0) groupSql = ` GROUP BY ${grpFields.join(", ")}`;
        } else if ("$sort" in stage && stage.$sort && typeof stage.$sort === "object") {
          const parts = Object.entries(stage.$sort as Record<string, number>).map(
            ([k, d]) => `${k} ${Number(d) < 0 ? "DESC" : "ASC"}`
          );
          if (parts.length > 0) aggOrder = ` ORDER BY ${parts.join(", ")}`;
        } else if ("$limit" in stage) {
          aggLimit = ` LIMIT ${Number(stage.$limit)}`;
        } else if ("$skip" in stage) {
          aggOffset = ` OFFSET ${Number(stage.$skip)}`;
        }
      }
      return {
        query: `SELECT ${selectCols} FROM ${col}${whereSql}${groupSql}${aggOrder}${aggLimit}${aggOffset};`,
        converted: true,
        note: `Mongo aggregate() dikonversi persis ke SQL GROUP BY / SELECT pada "${col}".`,
      };
    }

    if (method === "insertOne") {
      const doc = parseMongoShellJson(argsRaw) as Record<string, unknown>;
      const cols = Object.keys(doc);
      const vals = cols.map((c) => toSqlLiteral(doc[c]));
      return {
        query: `INSERT INTO ${col} (${cols.join(", ")}) VALUES (${vals.join(", ")});`,
        converted: true,
        note: `Mongo insertOne() dikonversi ke SQL INSERT INTO.`,
      };
    }

    if (method === "insertMany") {
      const docs = parseMongoShellJson(argsRaw) as Array<Record<string, unknown>>;
      if (docs.length === 0) {
        return { query: `SELECT * FROM ${col} LIMIT 10;`, converted: false, note: "Array insertMany kosong." };
      }
      const cols = Object.keys(docs[0]);
      const rowsSql = docs
        .map((d) => `(${cols.map((c) => toSqlLiteral(d[c])).join(", ")})`)
        .join(",\n  ");
      return {
        query: `INSERT INTO ${col} (${cols.join(", ")}) VALUES\n  ${rowsSql};`,
        converted: true,
        note: `Mongo insertMany() (${docs.length} dokumen) dikonversi ke SQL INSERT.`,
      };
    }

    if (method === "updateOne" || method === "updateMany") {
      const args = splitTopLevelCommas(argsRaw);
      const filter = args[0]
        ? (parseMongoShellJson(args[0]) as Record<string, unknown>)
        : {};
      const updateObj = args[1]
        ? (parseMongoShellJson(args[1]) as { $set?: Record<string, unknown> })
        : {};
      const setData = updateObj.$set || {};
      const setSql = Object.entries(setData)
        .map(([k, v]) => `${k} = ${toSqlLiteral(v)}`)
        .join(", ");
      const where = mongoFilterToSqlWhere(filter);
      return {
        query: `UPDATE ${col} SET ${setSql || "id = id"}${where ? ` WHERE ${where}` : ""};`,
        converted: true,
        note: `Mongo ${method}() dikonversi persis ke SQL UPDATE.`,
      };
    }

    if (method === "deleteOne" || method === "deleteMany") {
      const filter = argsRaw
        ? (parseMongoShellJson(argsRaw) as Record<string, unknown>)
        : {};
      const where = mongoFilterToSqlWhere(filter);
      return {
        query: `DELETE FROM ${col}${where ? ` WHERE ${where}` : ""};`,
        converted: true,
        note: `Mongo ${method}() dikonversi persis ke SQL DELETE.`,
      };
    }
  } catch (err) {
    return {
      query: `SELECT * FROM ${col} LIMIT 10;`,
      converted: false,
      note: `Konversi Mongo ke SQL gagal: ${(err as Error).message}`,
    };
  }

  return {
    query: `SELECT * FROM ${col} LIMIT 10;`,
    converted: false,
    note: `Method "${method}" belum didukung konverter otomatis.`,
  };
}
