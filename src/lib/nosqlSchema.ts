import type { DbmlColumn, DbmlRef, DbmlSchema, DbmlTable } from "../types/studio";

export interface NosqlFieldDef {
  type: string;
  maxLength?: number;
  required?: boolean;
  unique?: boolean;
  ref?: string;
  refCardinality?: ">" | "<" | "-" | "<>";
  refMode?: "reference" | "embed";
  default?: unknown;
  description?: string;
}

export interface NosqlCollectionDef {
  description?: string;
  fields: Record<string, NosqlFieldDef>;
  indexes?: Array<{ fields: Record<string, 1 | -1>; unique?: boolean }>;
  embedded?: string[];
}

export interface NosqlSchemaDoc {
  database: string;
  engine: "mongodb" | "firestore";
  collections: Record<string, NosqlCollectionDef>;
}

function sqlTypeToNosqlType(sqlType: string): string {
  const t = sqlType.toLowerCase();
  if (t.includes("int") || t.includes("serial")) return "int";
  if (t.includes("decimal") || t.includes("numeric") || t.includes("float") || t.includes("double")) {
    return "double";
  }
  if (t.includes("bool")) return "bool";
  if (t.includes("timestamp") || t.includes("datetime")) return "timestamp";
  if (t === "date") return "date";
  if (t.includes("json")) return "object";
  if (t.includes("uuid")) return "objectId";
  return "string";
}

function nosqlTypeToDbmlType(nType: string): string {
  const t = nType.toLowerCase();
  if (t === "int" || t === "int32" || t === "int64") return "int";
  if (t === "double" || t === "decimal" || t === "number") return "decimal(12,2)";
  if (t === "bool" || t === "boolean") return "boolean";
  if (t === "timestamp" || t === "datetime") return "timestamp";
  if (t === "date") return "date";
  if (t === "object" || t === "array") return "jsonb";
  if (t === "objectid" || t === "reference") return "varchar(64)";
  return "varchar(160)";
}

/** Convert relational DBML schema into a clean NoSQL JSON schema document */
export function dbmlToNosqlJson(schema: DbmlSchema, projectName = "rangka_app"): string {
  const collections: Record<string, NosqlCollectionDef> = {};
  const fkLookup = new Map<
    string,
    { target: string; relation: ">" | "<" | "-" | "<>" }
  >();
  for (const ref of schema.refs) {
    if (ref.relation === ">" || ref.relation === "-" || ref.relation === "<>") {
      fkLookup.set(`${ref.fromTable}.${ref.fromColumn}`, {
        target: `${ref.toTable}.${ref.toColumn}`,
        relation: ref.relation,
      });
    } else if (ref.relation === "<") {
      fkLookup.set(`${ref.toTable}.${ref.toColumn}`, {
        target: `${ref.fromTable}.${ref.fromColumn}`,
        relation: "<",
      });
    }
  }

  for (const table of schema.tables) {
    const fields: Record<string, NosqlFieldDef> = {};
    const indexes: Array<{ fields: Record<string, 1 | -1>; unique?: boolean }> = [];
    for (const col of table.columns) {
      const fName = col.name === "id" ? "_id" : col.name;
      const refInfo = fkLookup.get(`${table.name}.${col.name}`);
      const lenMatch = col.type.match(/\((\d+)\)/);
      const def: NosqlFieldDef = {
        type: col.pk && col.name === "id" ? "objectId" : sqlTypeToNosqlType(col.type),
      };
      if (lenMatch && def.type === "string") {
        def.maxLength = Number(lenMatch[1]);
      }
      if (col.notNull || col.pk) def.required = true;
      if (col.unique && !col.pk) {
        def.unique = true;
        indexes.push({ fields: { [fName]: 1 }, unique: true });
      }
      if (refInfo) {
        def.ref = refInfo.target.replace(/\.id$/, "._id");
        def.refCardinality = refInfo.relation;
        def.refMode = refInfo.relation === "-" ? "embed" : "reference";
      }
      if (col.defaultValue !== undefined) def.default = col.defaultValue;
      if (col.note) def.description = col.note;
      fields[fName] = def;
    }
    collections[table.name] = {
      description: table.note || `Koleksi dokumen ${table.name}`,
      fields,
      ...(indexes.length > 0 ? { indexes } : {}),
    };
  }

  const slug =
    projectName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "rangka_nosql";

  const doc: NosqlSchemaDoc = {
    database: slug,
    engine: "mongodb",
    collections,
  };
  return JSON.stringify(doc, null, 2);
}

/** Parse NoSQL JSON schema into a unified DbmlSchema so ERD, Mock Data, and UI keep working seamlessly */
export function parseNosqlSchema(source: string): DbmlSchema {
  try {
    const raw = JSON.parse(source) as Partial<NosqlSchemaDoc>;
    if (!raw || typeof raw !== "object" || !raw.collections || typeof raw.collections !== "object") {
      return {
        tables: [],
        refs: [],
        enums: [],
        errors: [
          {
            line: 1,
            message: 'Struktur NoSQL harus memiliki properti "collections": { ... }.',
          },
        ],
      };
    }

    const tables: DbmlTable[] = [];
    const refs: DbmlRef[] = [];
    let refCounter = 1;

    for (const [colName, colDef] of Object.entries(raw.collections)) {
      if (!colDef || typeof colDef !== "object" || !colDef.fields) continue;
      const columns: DbmlColumn[] = [];
      for (const [fName, fDef] of Object.entries(colDef.fields)) {
        const mappedName = fName === "_id" ? "id" : fName;
        const fieldType = typeof fDef === "string" ? fDef : fDef?.type || "string";
        const isPk = fName === "_id" || fName === "id";
        const col: DbmlColumn = {
          name: mappedName,
          type: nosqlTypeToDbmlType(fieldType),
          pk: isPk,
          increment: isPk && fieldType.toLowerCase() !== "objectid",
          notNull: typeof fDef === "object" ? Boolean(fDef?.required || isPk) : isPk,
          unique: typeof fDef === "object" ? Boolean(fDef?.unique) : false,
          defaultValue:
            typeof fDef === "object" && fDef?.default !== undefined
              ? String(fDef.default)
              : undefined,
          note: typeof fDef === "object" ? fDef?.description : undefined,
        };
        columns.push(col);

        if (typeof fDef === "object" && typeof fDef?.ref === "string" && fDef.ref.includes(".")) {
          const [tTable, tCol] = fDef.ref.split(".");
          if (tTable && tCol) {
            const rel =
              fDef.refCardinality === "-" ||
              fDef.refCardinality === "<" ||
              fDef.refCardinality === "<>" ||
              fDef.refCardinality === ">"
                ? fDef.refCardinality
                : ">";
            refs.push({
              id: `nref_${refCounter++}`,
              fromTable: colName,
              fromColumn: mappedName,
              relation: rel,
              toTable: tTable,
              toColumn: tCol === "_id" ? "id" : tCol,
            });
          }
        }
      }

      tables.push({
        name: colName,
        note: colDef.description,
        columns,
      });
    }

    return { tables, refs, enums: [], errors: [] };
  } catch (err) {
    return {
      tables: [],
      refs: [],
      enums: [],
      errors: [
        {
          line: 1,
          message: `JSON NoSQL tidak valid: ${(err as Error).message}`,
        },
      ],
    };
  }
}

export function nosqlToMongoValidatorJs(source: string): string {
  try {
    const doc = JSON.parse(source) as NosqlSchemaDoc;
    const lines: string[] = [
      `// MongoDB Collections & $jsonSchema Validator (${doc.database || "app"})`,
      `use("${doc.database || "rangka_app"}");`,
      "",
    ];
    for (const [colName, colDef] of Object.entries(doc.collections || {})) {
      const required: string[] = [];
      const properties: Record<string, Record<string, unknown>> = {};
      for (const [fName, fDef] of Object.entries(colDef.fields || {})) {
        if (fDef.required) required.push(fName);
        const bsonType =
          fDef.type === "reference"
            ? "objectId"
            : fDef.type === "timestamp"
            ? "date"
            : fDef.type;
        properties[fName] = {
          bsonType,
          ...(fDef.description ? { description: fDef.description } : {}),
        };
      }
      lines.push(`db.createCollection("${colName}", {`);
      lines.push(`  validator: {`);
      lines.push(`    $jsonSchema: ${JSON.stringify({ bsonType: "object", required, properties }, null, 6).replace(/\n/g, "\n    ")}`);
      lines.push(`  }`);
      lines.push(`});`);
      for (const idx of colDef.indexes || []) {
        lines.push(
          `db.${colName}.createIndex(${JSON.stringify(idx.fields)}, ${JSON.stringify({ unique: Boolean(idx.unique) })});`
        );
      }
      lines.push("");
    }
    return lines.join("\n").trim() + "\n";
  } catch {
    return "// Perbaiki sintaks JSON NoSQL untuk menghasilkan validator MongoDB.\n";
  }
}

export function addStarterNosqlCollection(source: string, rawName: string): { json: string; collectionName: string } {
  const collectionName =
    rawName
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "") || "new_collection";
  try {
    const doc = JSON.parse(source) as NosqlSchemaDoc;
    if (!doc.collections) doc.collections = {};
    if (!doc.collections[collectionName]) {
      doc.collections[collectionName] = {
        description: `Koleksi dokumen ${collectionName}`,
        fields: {
          _id: { type: "objectId", required: true },
          name: { type: "string", required: true },
          status: { type: "string", default: "active" },
          metadata: { type: "object", description: "Data fleksibel embedded" },
          created_at: { type: "timestamp" },
        },
      };
    }
    return { json: JSON.stringify(doc, null, 2), collectionName };
  } catch {
    return { json: source, collectionName };
  }
}

export interface NosqlFieldEditorInput {
  name: string;
  type: string;
  maxLength?: number;
  required?: boolean;
  unique?: boolean;
  defaultValue?: string;
  description?: string;
  fkEnabled?: boolean;
  fkTable?: string;
  fkColumn?: string;
  fkRelation?: ">" | "<" | "-" | "<>";
  fkMode?: "reference" | "embed";
}

function sanitizeFieldKey(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .replace(/_+/g, "_");
  return cleaned || "field";
}

export function upsertNosqlField(
  source: string,
  collectionName: string,
  oldFieldName: string | null,
  input: NosqlFieldEditorInput
): string {
  try {
    const doc = JSON.parse(source) as NosqlSchemaDoc;
    const col = doc.collections?.[collectionName];
    if (!col) return source;
    if (!col.fields) col.fields = {};

    const nextKey = sanitizeFieldKey(input.name);
    const def: NosqlFieldDef = {
      type: input.type || "string",
    };
    if (input.maxLength && input.maxLength > 0) def.maxLength = input.maxLength;
    if (input.required) def.required = true;
    if (input.unique) def.unique = true;
    if (input.defaultValue !== undefined && input.defaultValue.trim() !== "") {
      def.default = input.defaultValue.trim();
    }
    if (input.description && input.description.trim() !== "") {
      def.description = input.description.trim();
    }
    if (input.fkEnabled && input.fkTable && input.fkColumn) {
      const targetCol = input.fkColumn === "id" ? "_id" : input.fkColumn;
      def.ref = `${input.fkTable}.${targetCol}`;
      def.refCardinality = input.fkRelation || ">";
      def.refMode = input.fkMode || (def.refCardinality === "-" ? "embed" : "reference");
    }

    if (oldFieldName && oldFieldName !== nextKey) {
      const rebuilt: Record<string, NosqlFieldDef> = {};
      for (const [k, v] of Object.entries(col.fields)) {
        if (k === oldFieldName || (oldFieldName === "id" && k === "_id")) {
          rebuilt[nextKey] = def;
        } else {
          rebuilt[k] = v;
        }
      }
      col.fields = rebuilt;
    } else {
      const actualKey =
        oldFieldName === "id" && col.fields._id && !col.fields.id ? "_id" : nextKey;
      col.fields[actualKey] = def;
    }

    if (def.unique) {
      const indexes = col.indexes || [];
      const hasIdx = indexes.some((idx) => nextKey in idx.fields);
      if (!hasIdx) {
        col.indexes = [...indexes, { fields: { [nextKey]: 1 }, unique: true }];
      }
    }
    return JSON.stringify(doc, null, 2);
  } catch {
    return source;
  }
}

export function deleteNosqlField(
  source: string,
  collectionName: string,
  fieldName: string
): string {
  try {
    const doc = JSON.parse(source) as NosqlSchemaDoc;
    const col = doc.collections?.[collectionName];
    if (!col?.fields) return source;
    const actualKey =
      fieldName === "id" && col.fields._id && !col.fields.id ? "_id" : fieldName;
    delete col.fields[actualKey];
    if (col.indexes) {
      col.indexes = col.indexes.filter((idx) => !(actualKey in idx.fields));
    }
    return JSON.stringify(doc, null, 2);
  } catch {
    return source;
  }
}

export function upsertNosqlRelation(
  source: string,
  fromCollection: string,
  fromField: string,
  relation: ">" | "<" | "-" | "<>",
  toCollection: string,
  toField: string,
  refMode: "reference" | "embed" = relation === "-" ? "embed" : "reference"
): string {
  try {
    const doc = JSON.parse(source) as NosqlSchemaDoc;
    const col = doc.collections?.[fromCollection];
    if (!col?.fields) return source;
    const actualKey =
      fromField === "id" && col.fields._id && !col.fields.id ? "_id" : fromField;
    const existing = col.fields[actualKey] || { type: "objectId" };
    const targetCol = toField === "id" ? "_id" : toField;
    col.fields[actualKey] = {
      ...existing,
      ref: `${toCollection}.${targetCol}`,
      refCardinality: relation,
      refMode,
    };
    return JSON.stringify(doc, null, 2);
  } catch {
    return source;
  }
}

export function deleteNosqlRelation(
  source: string,
  fromCollection: string,
  fromField: string
): string {
  try {
    const doc = JSON.parse(source) as NosqlSchemaDoc;
    const col = doc.collections?.[fromCollection];
    if (!col?.fields) return source;
    const actualKey =
      fromField === "id" && col.fields._id && !col.fields.id ? "_id" : fromField;
    if (col.fields[actualKey]) {
      const next = { ...col.fields[actualKey] };
      delete next.ref;
      delete next.refCardinality;
      delete next.refMode;
      col.fields[actualKey] = next;
    }
    return JSON.stringify(doc, null, 2);
  } catch {
    return source;
  }
}
