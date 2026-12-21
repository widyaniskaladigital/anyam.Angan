import type {
  DatabaseEngine,
  DbObjectType,
  DbProgrammableObject,
  DbmlSchema,
} from "../types/studio";

export function createStarterDbObject(
  type: DbObjectType,
  engine: DatabaseEngine,
  targetTable = "orders",
  nameOverride?: string
): DbProgrammableObject {
  const cleanTable = targetTable || "records";
  const prefix =
    type === "view"
      ? "v_"
      : type === "function"
      ? "fn_"
      : type === "procedure"
      ? "sp_"
      : "trg_";
  const defaultName =
    nameOverride?.trim().replace(/[^a-zA-Z0-9_]/g, "_").toLowerCase() ||
    `${prefix}${cleanTable}_${type === "view" ? "summary" : "handler"}`;

  let code = "";
  let description = "";

  if (engine === "sql") {
    if (type === "view") {
      description = `Ringkasan data terfilter dari tabel ${cleanTable}.`;
      code = `CREATE OR REPLACE VIEW ${defaultName} AS\nSELECT *\nFROM ${cleanTable}\nWHERE id IS NOT NULL\nORDER BY id DESC;\n`;
    } else if (type === "function") {
      description = `Menghitung total baris pada tabel ${cleanTable}.`;
      code = `CREATE OR REPLACE FUNCTION ${defaultName}()\nRETURNS INTEGER AS $$\nDECLARE\n  total_rows INTEGER;\nBEGIN\n  SELECT COUNT(*) INTO total_rows FROM ${cleanTable};\n  RETURN total_rows;\nEND;\n$$ LANGUAGE plpgsql;\n`;
    } else if (type === "procedure") {
      description = `Memperbarui status baris secara aman pada tabel ${cleanTable}.`;
      code = `CREATE OR REPLACE PROCEDURE ${defaultName}(p_id INT, p_status VARCHAR)\nLANGUAGE plpgsql AS $$\nBEGIN\n  UPDATE ${cleanTable}\n  SET status = p_status\n  WHERE id = p_id;\nEND;\n$$;\n`;
    } else {
      description = `Trigger audit otomatis saat terjadi perubahan di ${cleanTable}.`;
      code = `CREATE OR REPLACE FUNCTION fn_audit_${cleanTable}()\nRETURNS TRIGGER AS $$\nBEGIN\n  -- Catat perubahan baris ke tabel audit/log\n  NEW.updated_at := NOW();\n  RETURN NEW;\nEND;\n$$ LANGUAGE plpgsql;\n\nCREATE TRIGGER ${defaultName}\nBEFORE UPDATE ON ${cleanTable}\nFOR EACH ROW\nEXECUTE FUNCTION fn_audit_${cleanTable}();\n`;
    }
  } else {
    if (type === "view") {
      description = `Aggregation View MongoDB untuk koleksi ${cleanTable}.`;
      code = `db.createView(\n  "${defaultName}",\n  "${cleanTable}",\n  [\n    { $match: { status: { $ne: "cancelled" } } },\n    { $sort: { _id: -1 } },\n    { $limit: 50 }\n  ]\n);\n`;
    } else if (type === "function") {
      description = `Server/Cloud Function agregasi koleksi ${cleanTable}.`;
      code = `export async function ${defaultName}(db) {\n  return db.collection("${cleanTable}").countDocuments();\n}\n`;
    } else if (type === "procedure") {
      description = `Pipeline prosedur batch untuk koleksi ${cleanTable}.`;
      code = `export async function ${defaultName}(db, id, status) {\n  return db.collection("${cleanTable}").updateOne(\n    { _id: id },\n    { $set: { status, updated_at: new Date().toISOString() } }\n  );\n}\n`;
    } else {
      description = `Change Stream / Firestore Trigger saat dokumen ${cleanTable} berubah.`;
      code = `// Change Stream / Cloud Trigger pada koleksi ${cleanTable}\nexport function ${defaultName}(change) {\n  if (change.operationType === "insert" || change.operationType === "update") {\n    console.log("Audit ${cleanTable}:", change.documentKey);\n  }\n}\n`;
    }
  }

  return {
    id: `obj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    name: defaultName,
    type,
    engine,
    targetTable: cleanTable,
    description,
    code,
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultDbObjects(
  schema: DbmlSchema,
  engine: DatabaseEngine = "sql"
): DbProgrammableObject[] {
  const mainTable =
    schema.tables.find((t) => /order|visit|transaction|record/i.test(t.name))?.name ||
    schema.tables[0]?.name ||
    "records";

  return [
    createStarterDbObject("view", engine, mainTable, `v_${mainTable}_active`),
    createStarterDbObject("function", engine, mainTable, `fn_count_${mainTable}`),
    createStarterDbObject("procedure", engine, mainTable, `sp_update_${mainTable}_status`),
    createStarterDbObject("trigger", engine, mainTable, `trg_audit_${mainTable}`),
  ];
}

export function exportDbObjectsAsSql(objects: DbProgrammableObject[]): string {
  const sqlObjs = objects.filter((o) => o.engine === "sql");
  if (sqlObjs.length === 0) {
    return "-- Belum ada View, Function, Procedure, atau Trigger SQL.\n";
  }
  const lines = ["-- Objek Database SQL: Views, Functions, Procedures, Triggers (Rangka)", ""];
  for (const obj of sqlObjs) {
    lines.push(`-- [${obj.type.toUpperCase()}] ${obj.name}: ${obj.description}`);
    lines.push(obj.code.trim());
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}

export function exportDbObjectsAsNosql(objects: DbProgrammableObject[]): string {
  const nosqlObjs = objects.filter((o) => o.engine === "nosql");
  if (nosqlObjs.length === 0) {
    return "// Belum ada View, Function, Procedure, atau Trigger NoSQL.\n";
  }
  const lines = ["// Objek NoSQL: Aggregation Views, Functions, Procedures, Triggers (Rangka)", ""];
  for (const obj of nosqlObjs) {
    lines.push(`// [${obj.type.toUpperCase()}] ${obj.name}: ${obj.description}`);
    lines.push(obj.code.trim());
    lines.push("");
  }
  return lines.join("\n").trim() + "\n";
}
