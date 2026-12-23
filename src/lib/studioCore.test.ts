import test from "node:test";
import assert from "node:assert/strict";
import {
  addStarterDbmlTable,
  bpmnToDbml,
  dbmlToSql,
  deleteDbmlTable,
  parseDbml,
  renameDbmlTable,
} from "./dbmlParser";
import {
  addBpmnLane,
  deleteBpmnLane,
  duplicateBpmnNode,
  moveBpmnLane,
  renameBpmnLane,
} from "./bpmnUtils";
import {
  coerceMockCellValue,
  createBlankMockRow,
  datasetsToSqlInserts,
  generateMockData,
  tableToCsv,
} from "./mockGenerator";
import { generateProjectScaffold } from "./projectScaffold";
import { createSeedProjects } from "./seedProjects";
import {
  buildFullSystemTourSteps,
  buildStageTourSteps,
  buildTourQueryPresets,
  exportStudioTourMarkdown,
  STAGE_ORDER,
} from "./studioTour";

test("parseDbml parses tables, columns, enums, and refs cleanly", () => {
  const source = `
Enum order_status {
  pending
  paid
}

Table users {
  id int [pk, increment]
  email varchar(120) [unique, not null]
}

Table orders {
  id int [pk, increment]
  user_id int [not null]
  status order_status [default: 'pending']
}

Ref: orders.user_id > users.id
`;
  const schema = parseDbml(source);
  assert.equal(schema.errors.length, 0);
  assert.equal(schema.enums.length, 1);
  assert.equal(schema.tables.length, 2);
  assert.equal(schema.refs.length, 1);
  assert.equal(schema.tables[0].columns[0].pk, true);
  assert.equal(schema.tables[1].columns[1].name, "user_id");
});

test("parseDbml handles quoted URLs, Indexes blocks, and Project blocks without false errors", () => {
  const source = `
Project Rangka {
  database_type: 'PostgreSQL'
}

Table sites {
  id int [pk, increment]
  url varchar(200) [default: 'https://contoh.id']
  Indexes {
    (url) [unique]
  }
}
`;
  const schema = parseDbml(source);
  assert.equal(schema.errors.length, 0);
  assert.equal(schema.tables.length, 1);
  assert.equal(schema.tables[0].columns[1].defaultValue, "https://contoh.id");
});

test("parseDbml reports syntax error on invalid line", () => {
  const schema = parseDbml("Table broken {\n  onlyoneword\n}");
  assert.equal(schema.errors.length, 1);
  assert.equal(schema.errors[0].line, 2);
});

test("dbmlToSql emits CREATE TABLE and FOREIGN KEY constraints including 1:1 (-)", () => {
  const schema = parseDbml(`
Table parents {
  id int [pk, increment]
  name varchar(80) [not null]
}
Table children {
  id int [pk, increment]
  parent_id int [not null]
}
Ref: children.parent_id - parents.id
`);
  const sql = dbmlToSql(schema);
  assert.match(sql, /CREATE TABLE parents/);
  assert.match(sql, /SERIAL PRIMARY KEY/);
  assert.match(sql, /FOREIGN KEY \(parent_id\) REFERENCES parents \(id\)/);
});

test("addStarterDbmlTable, renameDbmlTable, and deleteDbmlTable keep DBML valid", () => {
  const base = `Table users {\n  id int [pk, increment]\n}\n`;
  const added = addStarterDbmlTable(base, "Catatan Audit");
  assert.equal(added.tableName, "catatan_audit");
  const withRef = added.dbml + "\nRef: catatan_audit.id > users.id\n";
  const renamed = renameDbmlTable(withRef, "catatan_audit", "audit_logs");
  assert.equal(renamed.newName, "audit_logs");
  assert.match(renamed.dbml, /Table audit_logs/);
  assert.match(renamed.dbml, /Ref: audit_logs\.id > users\.id/);
  const deleted = deleteDbmlTable(renamed.dbml, "audit_logs");
  const parsed = parseDbml(deleted);
  assert.equal(parsed.tables.length, 1);
  assert.equal(parsed.refs.length, 0);
});

test("bpmnToDbml generates valid DBML containing users and datastore tables", () => {
  const dbml = bpmnToDbml(
    {
      lanes: ["Pelanggan", "Kasir"],
      nodes: [
        { id: "1", type: "start", label: "Mulai", lane: "Pelanggan", x: 0, y: 0 },
        { id: "2", type: "task", label: "Buat Pesanan", lane: "Pelanggan", x: 100, y: 0 },
        { id: "3", type: "datastore", label: "DB Invoices", lane: "Kasir", x: 200, y: 0 },
      ],
      edges: [{ id: "e1", from: "1", to: "2" }],
    },
    "Tes Kafe"
  );
  const parsed = parseDbml(dbml);
  assert.equal(parsed.errors.length, 0);
  assert.ok(parsed.tables.some((t) => t.name === "users"));
  assert.ok(parsed.tables.some((t) => t.name === "invoices"));
});

test("BPMN swimlane CRUD helpers rename, reorder, delete, and guard last lane", () => {
  const initial = {
    lanes: ["Pelanggan", "Kasir", "Dapur"],
    nodes: [
      { id: "a", type: "task" as const, label: "Pesan", lane: "Pelanggan", x: 80, y: 70 },
      { id: "b", type: "task" as const, label: "Bayar", lane: "Kasir", x: 240, y: 218 },
      { id: "c", type: "task" as const, label: "Masak", lane: "Dapur", x: 400, y: 366 },
    ],
    edges: [],
  };
  const added = addBpmnLane(initial, "Kurir");
  assert.equal(added.lanes.length, 4);

  const renamed = renameBpmnLane(added, "Kasir", "Admin Kasir");
  assert.ok(renamed.lanes.includes("Admin Kasir"));
  assert.equal(renamed.nodes.find((n) => n.id === "b")?.lane, "Admin Kasir");

  const moved = moveBpmnLane(renamed, 1, -1, 148);
  assert.equal(moved.lanes[0], "Admin Kasir");
  assert.equal(moved.lanes[1], "Pelanggan");

  const deleted = deleteBpmnLane(moved, "Admin Kasir", 148);
  assert.equal(deleted.lanes.length, 3);
  assert.ok(!deleted.nodes.some((n) => n.lane === "Admin Kasir"));

  const dup = duplicateBpmnNode(deleted, "a");
  assert.equal(dup.diagram.nodes.length, 4);
  assert.ok(dup.newNodeId);

  const oneLane = { lanes: ["Utama"], nodes: [], edges: [] };
  assert.equal(deleteBpmnLane(oneLane, "Utama").lanes.length, 1);
});

test("generateMockData maintains FK integrity and preserves orders.id on 1:1 ref", () => {
  const schema = parseDbml(`
Table users {
  id int [pk, increment]
  full_name varchar(120)
}
Table orders {
  id int [pk, increment]
  user_id int [not null]
}
Table payments {
  id int [pk, increment]
  order_id int [unique, not null]
}
Ref: orders.user_id > users.id
Ref: payments.order_id - orders.id
`);
  const data = generateMockData(schema, { rowCount: 4, locale: "id", seed: 108 });
  assert.deepEqual(data.orders.map((o) => o.id), [1, 2, 3, 4]);
  assert.deepEqual(data.payments.map((p) => p.order_id), [1, 2, 3, 4]);
  assert.match(datasetsToSqlInserts(data), /INSERT INTO orders/);
  assert.match(tableToCsv(data.users), /^id,full_name/m);
});

test("coerceMockCellValue and createBlankMockRow preserve DBML types", () => {
  assert.equal(coerceMockCellValue("25000", "decimal(12,2)"), 25000);
  assert.equal(coerceMockCellValue("true", "boolean"), true);
  assert.equal(coerceMockCellValue("false", "boolean"), false);
  assert.equal(coerceMockCellValue("null", "varchar(40)"), null);
  const blank = createBlankMockRow(
    [
      { name: "id", type: "int", pk: true },
      { name: "price", type: "decimal(12,2)" },
      { name: "is_active", type: "boolean", defaultValue: "true" },
    ],
    [{ id: 3, price: 10000, is_active: true }]
  );
  assert.equal(blank.id, 4);
  assert.equal(blank.price, 0);
  assert.equal(blank.is_active, true);
});

test("generateProjectScaffold reflects config options and merges customFiles", () => {
  const [seed] = createSeedProjects();
  const schema = parseDbml(seed.dbml);
  const files = generateProjectScaffold(
    {
      ...seed,
      projectConfig: {
        ...seed.projectConfig,
        folderPattern: "clean-architecture",
        testing: ["unit", "e2e"],
        security: ["jwt", "validation"],
        cicd: "docker-compose",
      },
      customFiles: [
        { path: "src/config/custom.ts", language: "ts", content: "export const OK = true;\n" },
        { path: "README.md", language: "md", content: "# Custom README\n" },
      ],
    },
    schema
  );
  const paths = files.map((f) => f.path);
  assert.ok(paths.some((p) => p.includes("domain/entities/")));
  assert.ok(paths.includes("tests/e2e/main-flow.spec.ts"));
  assert.ok(paths.includes("src/shared/validation.ts"));
  assert.ok(paths.includes("docker-compose.yml"));
  assert.ok(paths.includes("src/config/custom.ts"));
  assert.equal(files.find((f) => f.path === "README.md")?.content, "# Custom README\n");
});

import { bpmnListToDbml } from "./dbmlParser";
import { createDefaultDbObjects, exportDbObjectsAsNosql, exportDbObjectsAsSql } from "./dbObjects";
import { addStarterNosqlCollection, dbmlToNosqlJson, nosqlToMongoValidatorJs, parseNosqlSchema } from "./nosqlSchema";
import {
  datasetsToNosqlJs,
  parseNosqlImportToDatasets,
  parseSqlInsertsToDatasets,
  runNosqlQuery,
  runSqlQuery,
} from "./queryEngine";

test("bpmnListToDbml merges entities across multiple BPMN diagrams", () => {
  const [seed] = createSeedProjects();
  const dbml = bpmnListToDbml(seed.bpmnDiagrams || [], seed.name);
  const parsed = parseDbml(dbml);
  assert.equal(parsed.errors.length, 0);
  assert.ok(parsed.tables.some((t) => t.name === "orders"));
  assert.ok(parsed.tables.some((t) => t.name === "purchase_orders"));
  assert.ok(parsed.tables.some((t) => t.name === "products"));
});

test("NoSQL schema conversion, parsing, collection add, and validator generation work cleanly", () => {
  const [seed] = createSeedProjects();
  const sqlSchema = parseDbml(seed.dbml);
  const nosqlJson = dbmlToNosqlJson(sqlSchema, "kafe");
  const added = addStarterNosqlCollection(nosqlJson, "Audit Trail");
  assert.equal(added.collectionName, "audit_trail");
  const parsedNosql = parseNosqlSchema(added.json);
  assert.equal(parsedNosql.errors.length, 0);
  assert.ok(parsedNosql.tables.some((t) => t.name === "audit_trail"));
  assert.ok(parsedNosql.refs.length > 0);
  assert.match(nosqlToMongoValidatorJs(added.json), /db\.createCollection\("audit_trail"/);
});

test("SQL and NoSQL query engines execute read/write/aggregate queries safely", () => {
  const [seed] = createSeedProjects();
  const sqlSchema = parseDbml(seed.dbml);
  const objs = createDefaultDbObjects(sqlSchema, "sql");

  const sel = runSqlQuery("SELECT id, status FROM orders ORDER BY id DESC LIMIT 3", seed.mockData, objs);
  assert.equal(sel.ok, true);
  assert.equal(sel.rows.length, 3);

  const cnt = runSqlQuery("SELECT COUNT(*) AS total FROM orders", seed.mockData, objs);
  assert.equal(cnt.rows[0].total, seed.mockData.orders.length);

  const upd = runSqlQuery("UPDATE orders SET status = 'completed' WHERE id = 1", seed.mockData, objs);
  assert.equal(upd.ok, true);
  assert.equal(upd.affectedRows, 1);

  const viewRes = runSqlQuery(`SELECT * FROM ${objs.find((o) => o.type === "view")!.name}`, seed.mockData, objs);
  assert.equal(viewRes.ok, true);
  assert.ok(viewRes.rows.length > 0);

  const procRes = runSqlQuery(`CALL ${objs.find((o) => o.type === "procedure")!.name}(1, 'paid')`, seed.mockData, objs);
  assert.equal(procRes.ok, true);

  const mq = runNosqlQuery('db.orders.aggregate([{ "$limit": 2 }])', seed.mockData);
  assert.equal(mq.ok, true);
  assert.equal(mq.rows.length, 2);

  const mIns = runNosqlQuery('db.orders.insertOne({ "id": 99, "status": "pending" })', seed.mockData);
  assert.equal(mIns.ok, true);
  assert.equal(mIns.affectedRows, 1);
});

test("SQL INSERT and NoSQL insertMany import/export roundtrip cleanly", () => {
  const sqlSample = `INSERT INTO users (id, full_name, email) VALUES (1, 'Budi', 'budi@contoh.id');\nINSERT INTO users (id, full_name, email) VALUES (2, 'Siti', 'siti@contoh.id');`;
  const parsedSql = parseSqlInsertsToDatasets(sqlSample);
  assert.equal(parsedSql.rowCount, 2);
  assert.equal(parsedSql.datasets.users[1].full_name, "Siti");

  const mongoJs = datasetsToNosqlJs(parsedSql.datasets, "demo");
  assert.match(mongoJs, /db\.users\.insertMany/);
  const parsedMongo = parseNosqlImportToDatasets(mongoJs);
  assert.equal(parsedMongo.rowCount, 2);
});

test("generateProjectScaffold emits multi-BPMN, SQL objects, NoSQL bundle, and TSX pages", () => {
  const [seed] = createSeedProjects();
  const sqlSchema = parseDbml(seed.dbml);
  const sqlFiles = generateProjectScaffold(seed, sqlSchema);
  assert.ok(sqlFiles.some((f) => f.path.startsWith("docs/bpmn/")));
  assert.ok(sqlFiles.some((f) => f.path === "database/migrations/003_programmable_objects.sql"));
  assert.ok(sqlFiles.some((f) => f.path.startsWith("src/pages/")));
  assert.match(exportDbObjectsAsSql(seed.dbObjects || []), /CREATE OR REPLACE VIEW/);
  assert.match(exportDbObjectsAsNosql(seed.dbObjects || []), /db\.createView/);

  const nosqlFiles = generateProjectScaffold({ ...seed, dbEngine: "nosql" }, sqlSchema);
  assert.ok(nosqlFiles.some((f) => f.path === "database/nosql-schema.json"));
  assert.ok(nosqlFiles.some((f) => f.path === "database/nosql-objects.js"));
  assert.ok(nosqlFiles.some((f) => f.path === "docs/bpmn/expanded-flows.md"));
});

import { createDefaultReusableComponents, expandBpmnDiagramFlow } from "./bpmnUtils";
import { executeSqlWithDriver, testSqlDriverConnection } from "./sqlDriver";
import { executeMongoWithDriver, testMongoDriverConnection } from "./mongoDriver";

test("expandBpmnDiagramFlow expands reusable DB actions, cross-diagram links, and guards circular loops", () => {
  const diagrams = [
    {
      id: "d1",
      name: "Alur Utama",
      diagram: {
        lanes: ["User", "Sistem"],
        nodes: [
          { id: "n1", type: "start" as const, label: "Mulai", lane: "User", x: 0, y: 0 },
          { id: "n2", type: "call_activity" as const, label: "Panggil Sub", lane: "Sistem", x: 120, y: 0, linkedDiagramId: "d2" },
          { id: "n3", type: "db_action" as const, label: "Hapus Draft", lane: "Sistem", x: 240, y: 0, dbOperation: "DELETE" as const, targetTable: "orders" },
        ],
        edges: [
          { id: "e1", from: "n1", to: "n2" },
          { id: "e2", from: "n2", to: "n3" },
        ],
      },
    },
    {
      id: "d2",
      name: "Sub Pembayaran",
      diagram: {
        lanes: ["Sistem"],
        nodes: [
          { id: "s1", type: "db_action" as const, label: "Baca Order", lane: "Sistem", x: 0, y: 0, dbOperation: "READ" as const, targetTable: "orders" },
          // Intentional circular link back to d1
          { id: "s2", type: "call_activity" as const, label: "Balik Utama", lane: "Sistem", x: 120, y: 0, linkedDiagramId: "d1" },
        ],
        edges: [{ id: "se1", from: "s1", to: "s2" }],
      },
    },
  ];
  const comps = createDefaultReusableComponents(["orders", "products"], diagrams);
  assert.ok(comps.some((c) => c.dbOperation === "READ"));
  assert.ok(comps.some((c) => c.dbOperation === "DELETE"));

  const exp = expandBpmnDiagramFlow("d1", diagrams, comps);
  assert.equal(exp.expandedLinksCount, 1);
  assert.equal(exp.circularCount, 1);
  assert.ok(exp.steps.some((s) => s.depth === 1 && s.label === "Baca Order"));
  assert.ok(exp.steps.some((s) => s.isCircular === true));
});

test("SQLite 3 WASM driver executes GROUP BY, CTE WITH, SHOW TABLES, and UPDATE sync", async () => {
  const [seed] = createSeedProjects();
  const sqlSchema = parseDbml(seed.dbml);
  const objs = createDefaultDbObjects(sqlSchema, "sql");

  const ping = await testSqlDriverConnection(seed.mockData);
  assert.equal(ping.ok, true);
  assert.equal(ping.driver, "SQLite 3 WASM (sql.js)");

  const showRes = await executeSqlWithDriver("SHOW TABLES;", seed.mockData, sqlSchema, objs);
  assert.equal(showRes.ok, true);
  assert.ok(showRes.rows.some((r) => r.table_name === "orders"));

  const grpRes = await executeSqlWithDriver(
    "SELECT status, COUNT(*) AS total FROM orders GROUP BY status ORDER BY total DESC;",
    seed.mockData,
    sqlSchema,
    objs
  );
  assert.equal(grpRes.ok, true);
  assert.ok(grpRes.rows.length > 0);

  const cteRes = await executeSqlWithDriver(
    "WITH sample AS (SELECT id, status FROM orders LIMIT 2) SELECT * FROM sample;",
    seed.mockData,
    sqlSchema,
    objs
  );
  assert.equal(cteRes.ok, true);
  assert.equal(cteRes.rows.length, 2);

  const updRes = await executeSqlWithDriver(
    "UPDATE orders SET status = 'completed' WHERE id = 1;",
    seed.mockData,
    sqlSchema,
    objs
  );
  assert.equal(updRes.ok, true);
  assert.equal(updRes.mutatedDatasets?.orders.find((o) => o.id === 1)?.status, "completed");
});

test("Mongo Engine (mingo) driver runs chained find, aggregate $group, distinct, updateMany, and deleteOne", () => {
  const [seed] = createSeedProjects();

  const ping = testMongoDriverConnection(seed.mockData);
  assert.equal(ping.ok, true);
  assert.equal(ping.driver, "Mongo Engine (mingo)");

  const chainRes = executeMongoWithDriver(
    'db.orders.find({}).sort({ id: -1 }).limit(3)',
    seed.mockData
  );
  assert.equal(chainRes.ok, true);
  assert.equal(chainRes.rows.length, 3);
  assert.ok(Number(chainRes.rows[0].id) >= Number(chainRes.rows[1].id));

  const grpRes = executeMongoWithDriver(
    'db.orders.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }, { $sort: { count: -1 } }])',
    seed.mockData
  );
  assert.equal(grpRes.ok, true);
  assert.ok(grpRes.rows.length > 0);

  const distRes = executeMongoWithDriver('db.orders.distinct("status")', seed.mockData);
  assert.equal(distRes.ok, true);
  assert.ok(distRes.rows.length > 0);

  const updRes = executeMongoWithDriver(
    'db.orders.updateMany({ id: { $lte: 2 } }, { $set: { status: "verified" } })',
    seed.mockData
  );
  assert.equal(updRes.ok, true);
  assert.equal(updRes.affectedRows, 2);

  const delRes = executeMongoWithDriver('db.orders.deleteOne({ id: 1 })', seed.mockData);
  assert.equal(delRes.ok, true);
  assert.equal(delRes.affectedRows, 1);
});

test("bpmnListToDbml captures db_action target tables", () => {
  const dbml = bpmnListToDbml(
    [
      {
        id: "d1",
        name: "Aksi DB",
        diagram: {
          lanes: ["Sistem"],
          nodes: [
            {
              id: "n1",
              type: "db_action",
              label: "Simpan Invoice",
              lane: "Sistem",
              x: 40,
              y: 40,
              dbOperation: "CREATE",
              targetTable: "invoices",
            },
          ],
          edges: [],
        },
      },
    ],
    "Tes DB Action"
  );
  const parsed = parseDbml(dbml);
  assert.equal(parsed.errors.length, 0);
  assert.ok(parsed.tables.some((t) => t.name === "invoices"));
});

import {
  addDbmlColumn,
  deleteDbmlColumn,
  deleteDbmlRef,
  formatRelationCardinality,
  updateDbmlColumn,
  upsertDbmlRef,
} from "./dbmlParser";
import {
  deleteNosqlField,
  deleteNosqlRelation,
  upsertNosqlField,
  upsertNosqlRelation,
} from "./nosqlSchema";
import { nosqlToSqlQuery, sqlToNosqlQuery } from "./queryConverter";
import { createEnterpriseProject } from "./enterpriseSeed";
import { buildBpmnStoryTour, exportTourScriptMarkdown } from "./bpmnTour";

test("DBML visual column and relation CRUD helpers support length, PK, FK, and cardinalities", () => {
  const base = `Table users {\n  id int [pk, increment]\n}\nTable profiles {\n  id int [pk, increment]\n}\n`;
  const added = addDbmlColumn(base, "profiles", {
    name: "bio_code",
    baseType: "varchar",
    length: "32",
    pk: false,
    increment: false,
    notNull: true,
    unique: true,
    defaultValue: "STD",
    fkEnabled: true,
    fkTable: "users",
    fkColumn: "id",
    fkRelation: "-",
  });
  const parsedAdded = parseDbml(added);
  assert.equal(parsedAdded.errors.length, 0);
  const col = parsedAdded.tables.find((t) => t.name === "profiles")?.columns.find((c) => c.name === "bio_code");
  assert.equal(col?.type, "varchar(32)");
  assert.equal(col?.notNull, true);
  assert.equal(col?.unique, true);
  assert.equal(col?.defaultValue, "STD");
  assert.ok(parsedAdded.refs.some((r) => r.fromTable === "profiles" && r.fromColumn === "bio_code" && r.relation === "-"));

  const updated = updateDbmlColumn(added, "profiles", "bio_code", {
    name: "user_code",
    baseType: "varchar",
    length: "64",
    pk: false,
    increment: false,
    notNull: true,
    unique: false,
    fkEnabled: true,
    fkTable: "users",
    fkColumn: "id",
    fkRelation: ">",
  });
  const parsedUpdated = parseDbml(updated);
  assert.equal(parsedUpdated.errors.length, 0);
  assert.ok(parsedUpdated.tables.find((t) => t.name === "profiles")?.columns.some((c) => c.name === "user_code" && c.type === "varchar(64)"));

  const upsertedRef = upsertDbmlRef(updated, "profiles", "user_code", "<>", "users", "id");
  assert.ok(parseDbml(upsertedRef).refs.some((r) => r.relation === "<>"));

  assert.equal(formatRelationCardinality("-", "sql").label, "One to One");
  assert.equal(formatRelationCardinality("-", "nosql", "embed").routeNote, "1:1 Embed");
  assert.equal(formatRelationCardinality(">", "sql").label, "One to Many");
  assert.equal(formatRelationCardinality("<>", "nosql").routeNote, "N:M Ref Array");

  const refDeleted = deleteDbmlRef(upsertedRef, "profiles", "user_code", "users", "id");
  assert.equal(parseDbml(refDeleted).refs.length, 0);

  const colDeleted = deleteDbmlColumn(refDeleted, "profiles", "user_code");
  assert.ok(!parseDbml(colDeleted).tables.find((t) => t.name === "profiles")?.columns.some((c) => c.name === "user_code"));
});

test("NoSQL field and relation CRUD helpers roundtrip cardinality and embed/reference modes", () => {
  const base = JSON.stringify({
    database: "toko",
    engine: "mongodb",
    collections: {
      users: { fields: { _id: { type: "objectId", required: true } } },
      profiles: { fields: { _id: { type: "objectId", required: true } } },
    },
  });
  const added = upsertNosqlField(base, "profiles", null, {
    name: "user_id",
    type: "objectId",
    maxLength: 24,
    required: true,
    unique: true,
    fkEnabled: true,
    fkTable: "users",
    fkColumn: "id",
    fkRelation: "-",
    fkMode: "embed",
  });
  const parsedAdded = parseNosqlSchema(added);
  assert.equal(parsedAdded.errors.length, 0);
  assert.ok(parsedAdded.refs.some((r) => r.fromTable === "profiles" && r.fromColumn === "user_id" && r.relation === "-"));

  const doc = JSON.parse(added);
  assert.equal(doc.collections.profiles.fields.user_id.maxLength, 24);
  assert.equal(doc.collections.profiles.fields.user_id.refMode, "embed");

  const relUpdated = upsertNosqlRelation(added, "profiles", "user_id", "<>", "users", "id", "reference");
  assert.equal(parseNosqlSchema(relUpdated).refs[0].relation, "<>");

  const relDeleted = deleteNosqlRelation(relUpdated, "profiles", "user_id");
  assert.equal(parseNosqlSchema(relDeleted).refs.length, 0);

  const fldDeleted = deleteNosqlField(relDeleted, "profiles", "user_id");
  assert.ok(!("user_id" in JSON.parse(fldDeleted).collections.profiles.fields));
});

test("sqlToNosqlQuery and nosqlToSqlQuery convert common queries accurately both ways", () => {
  const showConv = sqlToNosqlQuery("SHOW TABLES;");
  assert.equal(showConv.query, "show collections");
  assert.equal(nosqlToSqlQuery(showConv.query).query, "SHOW TABLES;");

  const selSql = "SELECT id, status FROM orders WHERE status = 'paid' AND total_amount >= 100000 ORDER BY id DESC LIMIT 5 OFFSET 2;";
  const selMongo = sqlToNosqlQuery(selSql);
  assert.equal(selMongo.converted, true);
  assert.match(selMongo.query, /db\.orders\.find\(/);
  assert.match(selMongo.query, /\.sort\(\{"id":-1\}\)/);
  assert.match(selMongo.query, /\.skip\(2\)\.limit\(5\)/);
  const backToSql = nosqlToSqlQuery(selMongo.query);
  assert.equal(backToSql.converted, true);
  assert.match(backToSql.query, /SELECT id, status FROM orders WHERE status = 'paid' AND total_amount >= 100000 ORDER BY id DESC LIMIT 5 OFFSET 2;/);

  const grpSql = "SELECT channel, COUNT(*) AS total_order, SUM(total_amount) AS omzet FROM orders GROUP BY channel ORDER BY omzet DESC;";
  const grpMongo = sqlToNosqlQuery(grpSql);
  assert.equal(grpMongo.converted, true);
  assert.match(grpMongo.query, /db\.orders\.aggregate\(/);
  const grpBack = nosqlToSqlQuery(grpMongo.query);
  assert.equal(grpBack.converted, true);
  assert.match(grpBack.query, /SELECT channel, COUNT\(\*\) AS total_order, SUM\(total_amount\) AS omzet FROM orders GROUP BY channel ORDER BY omzet DESC;/);

  const distMongo = sqlToNosqlQuery("SELECT DISTINCT channel FROM orders WHERE status != 'draft';");
  assert.match(distMongo.query, /db\.orders\.distinct\("channel"/);
  assert.match(nosqlToSqlQuery(distMongo.query).query, /SELECT DISTINCT channel FROM orders WHERE status != 'draft';/);

  const updMongo = sqlToNosqlQuery("UPDATE orders SET status = 'shipped' WHERE id = 3;");
  assert.match(updMongo.query, /db\.orders\.updateOne\(/);
  assert.match(nosqlToSqlQuery(updMongo.query).query, /UPDATE orders SET status = 'shipped' WHERE id = 3;/);

  const delMongo = sqlToNosqlQuery("DELETE FROM orders WHERE id = 9;");
  assert.match(delMongo.query, /db\.orders\.deleteOne\(/);
  assert.match(nosqlToSqlQuery(delMongo.query).query, /DELETE FROM orders WHERE id = 9;/);

  const insMongo = sqlToNosqlQuery("INSERT INTO roles (id, name) VALUES (1, 'admin');");
  assert.match(insMongo.query, /db\.roles\.insertOne\(/);
  assert.match(nosqlToSqlQuery(insMongo.query).query, /INSERT INTO roles \(id, name\) VALUES \(1, 'admin'\);/);
});

test("createEnterpriseProject has 100 BPMN diagrams across 10 domains and validates end-to-end", async () => {
  const erp = createEnterpriseProject();
  assert.equal(erp.bpmnDiagrams?.length, 100, "must have exactly 100 BPMN diagrams");
  const domains = new Set((erp.bpmnDiagrams || []).map((d) => d.domain));
  assert.equal(domains.size, 10, "must span 10 business domains");
  assert.equal(erp.reusableComponents?.length, 18, "must provide 18 enriched reusable components");
  assert.equal(erp.uiPages?.length, 8, "must provide 8 interconnected UI pages");

  const sqlSchema = parseDbml(erp.dbml);
  assert.equal(sqlSchema.errors.length, 0);
  assert.equal(sqlSchema.tables.length, 24);
  assert.ok(sqlSchema.refs.some((r) => r.relation === "-"), "must include 1:1 relation");
  assert.ok(sqlSchema.refs.some((r) => r.relation === ">"), "must include 1:N relation");
  assert.ok(sqlSchema.refs.some((r) => r.relation === "<>"), "must include N:M relation");

  const nosqlSchema = parseNosqlSchema(erp.nosqlSchema || "{}");
  assert.equal(nosqlSchema.errors.length, 0);
  assert.equal(nosqlSchema.tables.length, 24);

  // Verify logical N:M ref did not overwrite products.id PK
  assert.deepEqual(erp.mockData.products.map((p) => p.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

  // Verify cross-diagram BPMN expansion chains hulu -> hilir without cycles
  const expanded = expandBpmnDiagramFlow(
    "ent_bm_01_01",
    erp.bpmnDiagrams || [],
    erp.reusableComponents || [],
    12
  );
  assert.ok(expanded.expandedLinksCount >= 9, "must expand across all 10 domain backbone links");
  assert.equal(expanded.circularCount, 0);

  // Verify SQL views and default query run on SQLite 3 WASM
  const viewRes = await executeSqlWithDriver(
    "SELECT * FROM v_ringkasan_channel;",
    erp.mockData,
    sqlSchema,
    erp.dbObjects || []
  );
  assert.equal(viewRes.ok, true);
  assert.ok(viewRes.rows.length > 0);

  const procViewRes = await executeSqlWithDriver(
    "SELECT * FROM v_ringkasan_pengadaan;",
    erp.mockData,
    sqlSchema,
    erp.dbObjects || []
  );
  assert.equal(procViewRes.ok, true);
  assert.ok(procViewRes.rows.length > 0);

  const sqlRes = await executeSqlWithDriver(
    erp.lastQuerySql || "",
    erp.mockData,
    sqlSchema,
    erp.dbObjects || []
  );
  assert.equal(sqlRes.ok, true);
  assert.ok(sqlRes.rows.length > 0);

  // Verify exact converted Mongo query runs on mingo and returns same row count
  const convertedMongo = sqlToNosqlQuery(erp.lastQuerySql || "");
  assert.equal(convertedMongo.converted, true);
  const mongoConvRes = executeMongoWithDriver(convertedMongo.query, erp.mockData);
  assert.equal(mongoConvRes.ok, true);
  assert.equal(mongoConvRes.rows.length, sqlRes.rows.length);

  // Verify default lastQueryNosql runs cleanly too
  const mongoDefaultRes = executeMongoWithDriver(erp.lastQueryNosql || "", erp.mockData);
  assert.equal(mongoDefaultRes.ok, true);
  assert.equal(mongoDefaultRes.rows.length, sqlRes.rows.length);

  // Verify project scaffold builds cleanly for monorepo + ddd
  const files = generateProjectScaffold(erp, sqlSchema);
  assert.ok(files.length > 10);
  assert.ok(files.some((f) => f.path.includes("docs/bpmn/")));
  assert.ok(files.some((f) => f.path.includes("src/pages/")));
});

test("buildBpmnStoryTour creates cross-domain hulu-ke-hilir narration and markdown script", () => {
  const erp = createEnterpriseProject();
  const tour = buildBpmnStoryTour(
    "ent_bm_01_01",
    erp.bpmnDiagrams || [],
    erp.reusableComponents || [],
    { maxDepth: 12, maxSteps: 60, defaultPauseMs: 2500 }
  );
  assert.ok(tour.length >= 20, "story tour should chain multiple domains end-to-end");
  const visitedDomains = new Set(tour.map((s) => s.diagramDomain).filter(Boolean));
  assert.ok(visitedDomains.size >= 5, "story tour should span multiple business domains");
  assert.ok(tour.every((s) => s.narration.trim().length >= 15), "every step needs Indonesian narration");
  assert.ok(tour.every((s) => s.pauseAfterMs >= 500), "every step needs valid pause duration");

  const md = exportTourScriptMarkdown(erp.name, tour);
  assert.match(md, /# Naskah Tour & Presentasi BPMN/);
  assert.match(md, /\*\*Jeda pindah\*\*:/);
  assert.ok(md.includes(tour[0].diagramName));
});

test("studioTour builds per-stage tours, full cross-tab redirect tour, and SQL/NoSQL presets", async () => {
  const erp = createEnterpriseProject();
  const schema = parseDbml(erp.dbml);

  // Every single stage produces focused non-empty Indonesian tour steps
  for (const st of STAGE_ORDER) {
    const steps = buildStageTourSteps(st, erp, schema);
    assert.ok(steps.length >= 2, `stage ${st} should produce >= 2 steps`);
    assert.ok(
      steps.every((s) => s.stage === st),
      `stage ${st} tour must stay strictly focused on ${st}`
    );
    assert.ok(
      steps.every((s) => s.narration.trim().length >= 15),
      `stage ${st} steps need clear narration`
    );
  }

  // Full end-to-end tour spans ALL 5 stages in order
  const full = buildFullSystemTourSteps(erp, schema, {
    customQuery: {
      sql: "SELECT channel, COUNT(*) AS jml FROM orders GROUP BY channel;",
      nosql: 'db.orders.aggregate([{ "$group": { "_id": "$channel", "jml": { "$sum": 1 } } }])',
    },
  });
  const visitedStages = new Set(full.map((s) => s.stage));
  for (const st of STAGE_ORDER) {
    assert.ok(visitedStages.has(st), `full tour must include stage ${st}`);
  }
  const customStep = full.find((s) => s.stage === "mock" && s.autoRunQuery);
  assert.ok(customStep, "full tour should include an auto-running mock query step");
  assert.match(customStep!.demoQuerySql || "", /GROUP BY channel/i);

  // Presets execute cleanly on real SQLite & mingo engines
  const presets = buildTourQueryPresets(schema, erp.dbObjects || []);
  assert.ok(presets.length >= 2, "should expose multiple contextual query presets");
  const sqlRes = await executeSqlWithDriver(
    presets[0].sql,
    erp.mockData,
    schema,
    erp.dbObjects || []
  );
  assert.equal(sqlRes.ok, true);
  assert.ok(sqlRes.rows.length > 0);
  const mongoRes = executeMongoWithDriver(presets[0].nosql, erp.mockData);
  assert.equal(mongoRes.ok, true);
  assert.ok(mongoRes.rows.length > 0);

  const md = exportStudioTourMarkdown(erp.name, full);
  assert.match(md, /# Naskah Tour & Presentasi Sistem:/);
  assert.match(md, /\[2\. DBML\]/);
  assert.match(md, /\[3\. Mock Data\]/);
  assert.match(md, /\[4\. Visual App\]/);
  assert.match(md, /\*\*Tujuan\*\*:/);
});

import { parseExtraParamsJson, validateExternalEndpointUrl } from "./aiSettingsUtils";
import { computeCleanErdRoutes } from "./dbmlRouting";

test("validateExternalEndpointUrl blocks loopback, private, metadata, and unsafe schemes", () => {
  assert.equal(validateExternalEndpointUrl("https://api.example.com/v1/chat").ok, true);
  assert.equal(validateExternalEndpointUrl("", { allowEmpty: true }).ok, true);
  assert.equal(validateExternalEndpointUrl("").ok, false);
  assert.equal(validateExternalEndpointUrl("http://localhost:3000/hook").ok, false);
  assert.equal(validateExternalEndpointUrl("http://127.0.0.1:8080/tts").ok, false);
  assert.equal(validateExternalEndpointUrl("http://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(validateExternalEndpointUrl("http://10.0.0.5/api").ok, false);
  assert.equal(validateExternalEndpointUrl("http://192.168.1.10/api").ok, false);
  assert.equal(validateExternalEndpointUrl("https://user:pass@api.example.com/v1").ok, false);
  assert.equal(validateExternalEndpointUrl("file:///etc/passwd").ok, false);
  assert.equal(validateExternalEndpointUrl("javascript:alert(1)").ok, false);
});

test("parseExtraParamsJson accepts JSON objects, rejects arrays, and strips forbidden keys", () => {
  const ok = parseExtraParamsJson('{"temperature": 0.4, "apiKey": "secret", "top_p": 0.9}');
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.params.temperature, 0.4);
    assert.equal("apiKey" in ok.params, false);
  }
  assert.equal(parseExtraParamsJson("[1,2,3]").ok, false);
  assert.equal(parseExtraParamsJson("{invalid}").ok, false);
});

test("computeCleanErdRoutes spreads ports and avoids colliding cardinality label spots", () => {
  const boxes = {
    orders: { x: 40, y: 40, w: 248, h: 160 },
    users: { x: 460, y: 40, w: 248, h: 160 },
  };
  const refs = [
    { id: "r1", fromTable: "orders", fromColumn: "user_id", relation: ">" as const, toTable: "users", toColumn: "id" },
    { id: "r2", fromTable: "orders", fromColumn: "created_by", relation: ">" as const, toTable: "users", toColumn: "id" },
    { id: "r3", fromTable: "orders", fromColumn: "approved_by", relation: "-" as const, toTable: "users", toColumn: "id" },
  ];
  const routes = computeCleanErdRoutes({
    refs,
    boxes,
    columnAnchorY: () => 96,
  });
  assert.equal(routes.length, 3);
  assert.ok(routes.every((r) => r.d.startsWith("M ") && r.d.includes("L ")));
  // Ensure distinct start/end ports were spread on the shared side
  const uniqueEndY = new Set(routes.map((r) => r.endY));
  assert.equal(uniqueEndY.size, 3);
  // Ensure label centers are vertically separated
  const minDist = Math.min(
    Math.hypot(routes[0].labelX - routes[1].labelX, routes[0].labelY - routes[1].labelY),
    Math.hypot(routes[1].labelX - routes[2].labelX, routes[1].labelY - routes[2].labelY)
  );
  assert.ok(minDist >= 15, `expected label separation >= 15px, got ${minDist}`);
});

test("upgraded studioTour provides goal, DBML field-level steps, UI triggers, and platform details", () => {
  const erp = createEnterpriseProject();
  const schema = parseDbml(erp.dbml);

  for (const st of STAGE_ORDER) {
    const steps = buildStageTourSteps(st, erp, schema);
    assert.ok(steps.every((s) => typeof s.goal === "string" && s.goal.trim().length >= 10), `stage ${st} needs goal`);
  }

  const dbmlSteps = buildStageTourSteps("dbml", erp, schema);
  const fieldSteps = dbmlSteps.filter((s) => Boolean(s.dbColumn));
  assert.ok(fieldSteps.length >= 2, "DBML tour should include field-level steps");
  assert.ok(fieldSteps.some((s) => /Primary Key|Foreign Key/i.test(s.narration)));

  const uiSteps = buildStageTourSteps("ui", erp, schema);
  const uiModes = new Set(uiSteps.map((s) => s.uiViewMode));
  assert.ok(uiModes.has("foundation"), "UI tour should cover Komponen & Docs");
  assert.ok(uiModes.has("grapes"), "UI tour should cover GrapesJS");
  assert.ok(uiModes.has("code"), "UI tour should cover Monaco Editor");
  assert.ok(uiSteps.some((s) => Boolean(s.uiRoute)));

  const projectSteps = buildStageTourSteps("project", erp, schema);
  assert.ok(projectSteps.length >= 3);
  assert.ok(projectSteps[0].narration.toLowerCase().includes("platform"));
  assert.ok(projectSteps[0].narration.toLowerCase().includes("frontend"));
  assert.ok(projectSteps[0].title.includes(erp.projectConfig.platform.toUpperCase()));
});

import {
  buildMockTableBlockHtml,
  createDefaultUiComponents,
  exportUiComponentDocMarkdown,
  renderComponentTemplate,
} from "./uiComponentLibrary";
import {
  adaptMarkupForCssFramework,
  buildFrameworkStylesheet,
  CSS_FRAMEWORKS,
  DEFAULT_UI_STYLE_CONFIG,
} from "./uiFrameworkStyles";

test("uiComponentLibrary builds reusable foundation components, escapes props, and exports docs", () => {
  const comps = createDefaultUiComponents("Nusantara <ERP>", ["orders", "products"]);
  assert.ok(comps.length >= 6);
  const navbar = comps.find((c) => c.name === "AppShellNavbar")!;
  assert.ok(navbar);
  const rendered = renderComponentTemplate(navbar);
  assert.ok(rendered.includes("Nusantara &lt;ERP&gt;"));
  assert.ok(!rendered.includes("<ERP>"));

  const doc = exportUiComponentDocMarkdown(navbar);
  assert.match(doc, /# AppShellNavbar/);
  assert.match(doc, /## Daftar Props/);
  assert.match(doc, /## Contoh Kode React \(TSX\)/);

  const tblHtml = buildMockTableBlockHtml("orders", [{ id: 1, code: "<script>bad</script>" }]);
  assert.ok(tblHtml.includes("&lt;script&gt;bad&lt;/script&gt;"));
  assert.ok(!tblHtml.includes("<script>"));
});

test("uiFrameworkStyles generates offline CSS for all 5 frameworks and sanitizes color tokens", () => {
  for (const fw of Object.keys(CSS_FRAMEWORKS) as Array<keyof typeof CSS_FRAMEWORKS>) {
    const css = buildFrameworkStylesheet({
      ...DEFAULT_UI_STYLE_CONFIG,
      framework: fw,
      primaryColor: fw === "custom" ? "red;background:url(bad)" : "#10B981",
      customCss: fw === "custom" ? ".brand-custom { letter-spacing: 0.02em; }" : "",
    });
    assert.ok(css.includes("--rk-primary:"));
    if (fw === "custom") {
      assert.ok(css.includes("#2563EB"), "invalid primaryColor should fall back safely");
      assert.ok(css.includes(".brand-custom"));
    } else {
      assert.ok(css.includes("#10B981"));
    }
  }
});

test("generateProjectScaffold outputs complete blueprint with migrations, rollbacks, seeders, login/RBAC, CRUD API, UI docs, and CSS framework", () => {
  const erp = createEnterpriseProject();
  erp.uiStyleConfig = {
    ...DEFAULT_UI_STYLE_CONFIG,
    framework: "bootstrap",
  };
  erp.uiComponents = createDefaultUiComponents(erp.name, ["orders"]);
  const schema = parseDbml(erp.dbml);
  const files = generateProjectScaffold(erp, schema);
  const paths = new Set(files.map((f) => f.path));

  const required = [
    "package.json",
    "Dockerfile",
    "index.html",
    "src/App.tsx",
    "src/styles/design-system.css",
    "database/migrations/001_create_schema.sql",
    "database/migrations/002_create_auth_tables.sql",
    "database/migrations/003_programmable_objects.sql",
    "database/migrations/999_rollback_all.sql",
    "database/migrate.ts",
    "database/seeders/001_auth_seed.sql",
    "database/seeders/002_mock_data_seed.sql",
    "database/seed.ts",
    "src/backend/server.ts",
    "src/backend/auth/password.ts",
    "src/backend/auth/jwt.ts",
    "src/backend/auth/auth.middleware.ts",
    "src/backend/auth/auth.routes.ts",
    "src/frontend/auth/AuthContext.tsx",
    "src/frontend/auth/ProtectedRoute.tsx",
    "src/pages/LoginPage.tsx",
    "src/pages/RegisterPage.tsx",
    "src/components/reusable/index.ts",
    "src/components/reusable/AppShellNavbar.tsx",
    "docs/components/README.md",
    "docs/components/AppShellNavbar.md",
    "docs/API_SPEC.md",
    "docs/DEPLOYMENT.md",
  ];
  for (const r of required) {
    assert.ok(paths.has(r), `Missing required blueprint file: ${r}`);
  }

  const pkg = JSON.parse(files.find((f) => f.path === "package.json")!.content);
  assert.ok(pkg.dependencies.bootstrap, "package.json should include chosen CSS framework");
  assert.ok(pkg.scripts["db:migrate"]);
  assert.ok(pkg.scripts["db:seed"]);

  const authSeed = files.find((f) => f.path === "database/seeders/001_auth_seed.sql")!.content;
  assert.ok(!/password\s*=\s*'[^']+'/i.test(authSeed), "auth seed must not contain hardcoded plaintext passwords");

  // Also check NoSQL variant emits Mongo migrations/seeders
  const nosqlProj = { ...erp, dbEngine: "nosql" as const };
  const nosqlPaths = new Set(generateProjectScaffold(nosqlProj, schema).map((f) => f.path));
  assert.ok(nosqlPaths.has("database/migrations/001_nosql_indexes.js"));
  assert.ok(nosqlPaths.has("database/seeders/001_auth_seed.js"));
});

import {
  buildComponentCodeForFramework,
  buildPageCodeForFramework,
  buildStackPreviewStripHtml,
  buildStackPreviewStylesheet,
  FRONTEND_FRAMEWORKS,
} from "./frontendFrameworks";
import type { FrontendFramework } from "../types/studio";

test("frontendFrameworks generates idiomatic component code, page code, and scaffold files for all 8 frameworks", () => {
  const erp = createEnterpriseProject();
  const schema = parseDbml(erp.dbml);
  const comps = createDefaultUiComponents(erp.name, ["orders"]);
  const navbar = comps[0];
  const leadPage = erp.uiPages[0];

  const expectedConfig: Record<FrontendFramework, string> = {
    "react-vite": "vite.config.ts",
    nextjs: "next.config.ts",
    vue: "vite.config.ts",
    nuxt: "nuxt.config.ts",
    sveltekit: "svelte.config.js",
    angular: "angular.json",
    astro: "astro.config.mjs",
    vanilla: "vite.config.ts",
  };

  for (const fw of Object.keys(FRONTEND_FRAMEWORKS) as FrontendFramework[]) {
    const compCode = buildComponentCodeForFramework(navbar, fw);
    assert.ok(compCode.trim().length > 20, `${fw} component code should be non-empty`);
    const pageCode = buildPageCodeForFramework(leadPage, erp.uiPages, ["orders"], fw, "bootstrap");
    assert.ok(pageCode.includes(leadPage.name), `${fw} page code should include page name`);

    const proj = {
      ...erp,
      uiComponents: comps,
      uiStyleConfig: {
        ...DEFAULT_UI_STYLE_CONFIG,
        frontendFramework: fw,
        framework: "bootstrap" as const,
      },
    };
    const files = generateProjectScaffold(proj, schema);
    const paths = new Set(files.map((f) => f.path));
    assert.ok(paths.has(expectedConfig[fw]), `${fw} should emit ${expectedConfig[fw]}`);
    const pkg = JSON.parse(files.find((f) => f.path === "package.json")!.content);
    assert.ok(pkg.dependencies.bootstrap, `${fw} package.json should retain chosen CSS framework`);
    assert.equal(pkg.scripts.dev, FRONTEND_FRAMEWORKS[fw].devScript);

    if (fw === "vue") {
      assert.ok(Array.from(paths).some((p) => p.endsWith(".vue")), "vue should emit .vue files");
      assert.ok(!paths.has("src/App.tsx"), "vue should not emit conflicting src/App.tsx");
    }
    if (fw === "nextjs") {
      assert.ok(paths.has("src/app/layout.tsx"));
      assert.ok(paths.has("src/app/page.tsx"));
    }
    if (fw === "sveltekit") {
      assert.ok(paths.has("src/routes/+layout.svelte"));
      assert.ok(paths.has("src/routes/+page.svelte"));
    }
    if (fw === "angular") {
      assert.ok(paths.has("src/app/app.routes.ts"));
      assert.ok(paths.has("src/app/app.component.ts"));
    }
    if (fw === "astro") {
      assert.ok(paths.has("src/layouts/BaseLayout.astro"));
      assert.ok(paths.has("src/pages/index.astro"));
    }

    // Tour reflects selected frontend framework
    const uiTour = buildStageTourSteps("ui", proj, schema);
    assert.ok(uiTour[0].title.includes(FRONTEND_FRAMEWORKS[fw].shortLabel));
    const projTour = buildStageTourSteps("project", proj, schema);
    assert.ok(projTour[0].subtitle?.includes(FRONTEND_FRAMEWORKS[fw].shortLabel));
  }
});

test("adaptMarkupForCssFramework is idempotent and Frontend x CSS combos produce distinct preview output", () => {
  const baseHtml = `<section class="rk-card"><button class="rk-btn rk-btn-primary">Simpan</button></section>`;

  // Idempotent switching chain: tailwind -> bootstrap -> bulma -> pico -> custom -> tailwind
  const tw1 = adaptMarkupForCssFramework(baseHtml, "tailwind", "html");
  const bs = adaptMarkupForCssFramework(tw1, "bootstrap", "html");
  const bu = adaptMarkupForCssFramework(bs, "bulma", "html");
  const pi = adaptMarkupForCssFramework(bu, "pico", "html");
  const cu = adaptMarkupForCssFramework(pi, "custom", "html");
  const tw2 = adaptMarkupForCssFramework(cu, "tailwind", "html");

  const getTokens = (html: string) =>
    Array.from(html.matchAll(/class="([^"]*)"/g)).flatMap((m) => m[1].split(/\s+/));

  assert.equal(tw2, tw1, "switching CSS frameworks round-trip should not accumulate stale classes");
  assert.ok(getTokens(bs).includes("btn-primary") && getTokens(bs).includes("card"));
  assert.ok(getTokens(bu).includes("is-link") && getTokens(bu).includes("box"));
  assert.ok(!getTokens(bu).includes("btn-primary"), "bulma output must not keep bootstrap classes");
  assert.ok(!getTokens(cu).includes("box") && !getTokens(cu).includes("rounded-xl"), "custom output must keep clean rk-* classes");

  // Component code adapts to BOTH frontend AND css framework
  const comps = createDefaultUiComponents("Nusantara ERP", ["orders"]);
  const navbar = comps.find((c) => c.name === "AppShellNavbar")!;
  const vueBs = buildComponentCodeForFramework(navbar, "vue", "bootstrap");
  const vueBu = buildComponentCodeForFramework(navbar, "vue", "bulma");
  const nextTw = buildComponentCodeForFramework(navbar, "nextjs", "tailwind");
  assert.ok(vueBs.includes("<RouterLink") && vueBs.includes("btn-primary"));
  assert.ok(vueBu.includes("<RouterLink") && vueBu.includes("is-link"));
  assert.ok(nextTw.includes("className=") && nextTw.includes("rounded-lg"));

  // Light vs Dark stack preview stylesheets & strips differ clearly
  const vueBsLight = buildStackPreviewStylesheet(
    { ...DEFAULT_UI_STYLE_CONFIG, frontendFramework: "vue", framework: "bootstrap" },
    "light"
  );
  const vueBsDark = buildStackPreviewStylesheet(
    { ...DEFAULT_UI_STYLE_CONFIG, frontendFramework: "vue", framework: "bootstrap" },
    "dark"
  );
  assert.ok(vueBsLight.includes("#10B981") && vueBsLight.includes("Preset Bootstrap 5"));
  assert.ok(vueBsDark.includes("#0b1120") && vueBsDark.includes("#f1f5f9"));
  assert.notEqual(vueBsLight, vueBsDark);

  const strip = buildStackPreviewStripHtml(
    { ...DEFAULT_UI_STYLE_CONFIG, frontendFramework: "sveltekit", framework: "bulma" },
    "/orders"
  );
  assert.ok(strip.includes('data-fw="sveltekit"') && strip.includes('data-css="bulma"'));
  assert.ok(strip.includes("SvelteKit 2 + Bulma"));
});

import {
  applyRecommendedProjectConfig,
  buildFolderPreviewTree,
  computeBlueprintTraceability,
  getPlatformRecommendations,
  getSecurityOptionsForPlatform,
  getTestingOptionsForPlatform,
  resolvePlatformScopeConfig,
  resolvePlatformTargets,
  updatePlatformScopeConfig,
} from "./platformArchitecture";
import {
  AI_SKILLS_CATALOG,
  generateArchitectureSpecMarkdown,
  getRecommendedSkillIds,
  getSkillById,
  getSkillFilePath,
  getSkillsForPlatform,
  resolveSelectedSkillIds,
} from "./blueprintSkills";

test("platformArchitecture resolves multi-platform targets, ripples recommendations into points 2-5, and scaffolds each platform", () => {
  const erp = createEnterpriseProject();
  const schema = parseDbml(erp.dbml);

  // Legacy single platform fallback resolves cleanly
  assert.deepEqual(
    resolvePlatformTargets({ ...erp.projectConfig, platformTargets: undefined, platform: "mobile-flutter" }),
    ["mobile"]
  );
  assert.deepEqual(
    resolvePlatformTargets({ ...erp.projectConfig, platformTargets: undefined, platform: "desktop-app" }),
    ["desktop"]
  );

  // Web-only vs Web+Mobile+Desktop ripple into recommendations
  const webRec = getPlatformRecommendations(["web"], { web: "react-express", mobile: "react-native-expo", desktop: "tauri" }, "sql");
  assert.equal(webRec.recommendedCicd, "cloud-run");
  assert.ok(webRec.recommendedTesting.includes("e2e"));
  assert.ok(!webRec.recommendedTesting.includes("desktop-ipc"));

  const allRec = getPlatformRecommendations(["web", "mobile", "desktop"], { web: "react-express", mobile: "react-native-expo", desktop: "tauri" }, "sql");
  assert.equal(allRec.recommendedCicd, "multi-os-release");
  assert.equal(allRec.recommendedPatterns[0], "ddd");
  assert.ok(allRec.recommendedTesting.includes("mobile-widget"));
  assert.ok(allRec.recommendedTesting.includes("desktop-ipc"));
  assert.ok(allRec.recommendedSecurity.includes("secure-storage"));
  assert.ok(allRec.recommendedSecurity.includes("ipc-sandbox"));
  assert.equal(allRec.recommendedStacks.mobile, "react-native-expo");
  assert.equal(allRec.recommendedStacks.desktop, "tauri");

  // applyRecommendedProjectConfig updates points 1-5 and syncs web frontend
  const applied = applyRecommendedProjectConfig(
    {
      ...erp.projectConfig,
      platformTargets: ["web", "desktop"],
      platformStacks: { web: "nextjs-fullstack", desktop: "electron" },
      platformConfigs: undefined,
    },
    { ...DEFAULT_UI_STYLE_CONFIG, frontendFramework: "react-vite" },
    "sql"
  );
  assert.equal(applied.config.cicd, "multi-os-release");
  assert.equal(applied.nextFrontendFramework, "nextjs");

  // Scaffold includes starter files per checked platform + shared contracts
  const multiFiles = generateProjectScaffold(
    {
      ...erp,
      projectConfig: {
        ...erp.projectConfig,
        platformTargets: ["web", "mobile", "desktop"],
        platformStacks: { web: "react-express", mobile: "flutter", desktop: "tauri" },
        platformConfigs: undefined,
      },
    },
    schema
  );
  const multiPaths = new Set(multiFiles.map((f) => f.path));
  assert.ok(multiPaths.has("apps/mobile/pubspec.yaml"));
  assert.ok(multiPaths.has("apps/mobile/lib/main.dart"));
  assert.ok(multiPaths.has("apps/desktop/src-tauri/tauri.conf.json"));
  assert.ok(multiPaths.has("apps/desktop/src-tauri/src/main.rs"));
  assert.ok(multiPaths.has("packages/shared-contracts/src/index.ts"));
  assert.ok(multiPaths.has("docs/platforms/MULTI_PLATFORM_STRATEGY.md"));
  const ciYml = multiFiles.find((f) => f.path === ".github/workflows/ci.yml")!.content;
  assert.ok(ciYml.includes("mobile_check") && ciYml.includes("desktop_matrix"));

  // Web-only removes mobile & desktop starters and shared contracts
  const webOnlyPaths = new Set(
    generateProjectScaffold(
      {
        ...erp,
        projectConfig: {
          ...erp.projectConfig,
          platform: "web-fullstack",
          platformTargets: ["web"],
          platformStacks: { web: "react-express" },
          cicd: "cloud-run",
        },
      },
      schema
    ).map((f) => f.path)
  );
  assert.ok(webOnlyPaths.has("docs/platforms/WEB_ARCHITECTURE.md"));
  assert.ok(!webOnlyPaths.has("apps/mobile/pubspec.yaml"));
  assert.ok(!webOnlyPaths.has("apps/desktop/src-tauri/tauri.conf.json"));
  assert.ok(!webOnlyPaths.has("packages/shared-contracts/src/index.ts"));
});

test("blueprintSkills exports curated professional AI skills, AGENTS.md, manifest, and prompts respecting selection", () => {
  const erp = createEnterpriseProject();
  const schema = parseDbml(erp.dbml);

  assert.ok(AI_SKILLS_CATALOG.length >= 12);
  const recIds = getRecommendedSkillIds(erp.projectConfig, "sql");
  assert.ok(recIds.includes("security-owasp-appsec"));
  assert.ok(recIds.includes("feature-prd-spec"));
  assert.ok(recIds.includes("clean-code-standards"));

  // Subset selection strictly filters emitted SKILL.md files
  const subset = ["security-owasp-appsec", "feature-prd-spec"];
  const subsetProj = {
    ...erp,
    projectConfig: {
      ...erp.projectConfig,
      aiSkills: subset,
    },
  };
  assert.deepEqual(resolveSelectedSkillIds(subsetProj.projectConfig, "sql"), subset);

  const files = generateProjectScaffold(subsetProj, schema);
  const paths = new Set(files.map((f) => f.path));
  assert.ok(paths.has("AGENTS.md"));
  assert.ok(paths.has(".ai/blueprint-manifest.json"));
  assert.ok(paths.has(".ai/skills/README.md"));
  assert.ok(paths.has(".ai/skills/security-owasp-appsec/SKILL.md"));
  assert.ok(paths.has(".ai/skills/feature-prd-spec/SKILL.md"));
  assert.ok(!paths.has(".ai/skills/observability-incident/SKILL.md"));
  assert.ok(paths.has(".ai/prompts/new-feature-checklist.md"));
  assert.ok(paths.has(".ai/prompts/security-audit-checklist.md"));
  assert.ok(paths.has(".ai/prompts/code-review-rubric.md"));

  const manifest = JSON.parse(files.find((f) => f.path === ".ai/blueprint-manifest.json")!.content);
  assert.deepEqual(manifest.platformTargets, ["web", "mobile", "desktop"]);
  assert.equal(manifest.bundledSkills.length, 2);

  const secSkill = files.find((f) => f.path === ".ai/skills/security-owasp-appsec/SKILL.md")!.content;
  assert.ok(secSkill.includes("Keychain/Keystore") && secSkill.includes("allowlist perintah IPC"));
  assert.ok(secSkill.includes("parameterized statement"));

  // Tour reflects multi-platform, per-platform live scope tabs & skill count
  const projTour = buildStageTourSteps("project", subsetProj, schema);
  assert.ok(projTour[0].title.includes("WEB + MOBILE + DESKTOP"));
  assert.equal(projTour[1].projectPlatformTab, "web");
  assert.equal(projTour[2].projectPlatformTab, "mobile");
  assert.equal(projTour[3].projectPlatformTab, "desktop");
  assert.equal(projTour[projTour.length - 1].projectPlatformTab, "release");
  assert.ok(projTour[projTour.length - 1].title.includes("2 Skill AI"));
});

test("per-platform PlatformScopeConfig isolation, tech-specific previews, specialized AI skill paths, traceability audit, and Spec .md", () => {
  const erp = createEnterpriseProject();
  const schema = parseDbml(erp.dbml);

  // Independent update to mobile does not overwrite web or desktop
  const updated = updatePlatformScopeConfig(
    erp.projectConfig,
    "mobile",
    {
      stack: "flutter",
      folderPattern: "clean-architecture",
      coverageTarget: 95,
      aiSkills: ["clean-code-standards", "mobile-masvs-hardening", "flutter-riverpod-arch"],
    },
    erp.uiStyleConfig,
    "sql"
  );
  const webScope = resolvePlatformScopeConfig(updated, "web", erp.uiStyleConfig, "sql");
  const mobileScope = resolvePlatformScopeConfig(updated, "mobile", erp.uiStyleConfig, "sql");
  const desktopScope = resolvePlatformScopeConfig(updated, "desktop", erp.uiStyleConfig, "sql");

  assert.equal(webScope.stack, "react-express");
  assert.equal(webScope.coverageTarget, 85);
  assert.equal(mobileScope.stack, "flutter");
  assert.equal(mobileScope.folderPattern, "clean-architecture");
  assert.equal(mobileScope.coverageTarget, 95);
  assert.equal(desktopScope.stack, "tauri");
  assert.equal(desktopScope.coverageTarget, 90);

  // Tech-specific testing & security labels adapt per exact stack
  const flutterTests = getTestingOptionsForPlatform("mobile", "flutter");
  assert.ok(flutterTests.some((t) => t.label.includes("flutter_test")));
  const expoTests = getTestingOptionsForPlatform("mobile", "react-native-expo");
  assert.ok(expoTests.some((t) => t.label.includes("Maestro/Detox")));
  const tauriTests = getTestingOptionsForPlatform("desktop", "tauri");
  assert.ok(tauriTests.some((t) => t.label.includes("Rust Command")));
  const electronSec = getSecurityOptionsForPlatform("desktop", "electron");
  assert.ok(electronSec.some((s) => s.label.includes("ContextIsolation")));
  const flutterSec = getSecurityOptionsForPlatform("mobile", "flutter");
  assert.ok(flutterSec.some((s) => s.label.includes("flutter_secure_storage")));

  // Folder preview trees reflect real framework conventions
  const flutterTree = buildFolderPreviewTree("mobile", "flutter", "clean-architecture", "orders");
  assert.ok(flutterTree.some((l) => l.includes("domain/entities/orders.dart")));
  const tauriTree = buildFolderPreviewTree("desktop", "tauri", "clean-architecture", "orders");
  assert.ok(tauriTree.some((l) => l.includes("src-tauri/src/commands/orders_cmd.rs")));

  // Specialized AI skill paths & catalog filtering
  const flutterSkill = getSkillById("flutter-riverpod-arch")!;
  assert.equal(getSkillFilePath(flutterSkill), ".ai/skills/mobile/flutter-riverpod-arch/SKILL.md");
  const coreSkill = getSkillById("security-owasp-appsec")!;
  assert.equal(getSkillFilePath(coreSkill), ".ai/skills/security-owasp-appsec/SKILL.md");
  const mobileSkillsForFlutter = getSkillsForPlatform("mobile", "flutter").map((s) => s.id);
  assert.ok(mobileSkillsForFlutter.includes("flutter-riverpod-arch"));
  assert.ok(!mobileSkillsForFlutter.includes("expo-native-bridge"));
  assert.ok(!mobileSkillsForFlutter.includes("tauri-rust-capabilities"));

  // Scaffold emits scoped skill files, platformConfigs manifest, AGENTS.md matrix, and ARCHITECTURE_SPEC.md
  const scopedProj = { ...erp, projectConfig: updated };
  const files = generateProjectScaffold(scopedProj, schema);
  const paths = new Set(files.map((f) => f.path));
  assert.ok(paths.has(".ai/skills/mobile/flutter-riverpod-arch/SKILL.md"));
  assert.ok(paths.has(".ai/skills/desktop/tauri-rust-capabilities/SKILL.md"));
  assert.ok(paths.has("docs/ARCHITECTURE_SPEC.md"));

  const manifest = JSON.parse(files.find((f) => f.path === ".ai/blueprint-manifest.json")!.content);
  assert.equal(manifest.platformConfigs.mobile.stack, "flutter");
  assert.equal(manifest.platformConfigs.mobile.coverageTarget, 95);
  assert.equal(manifest.platformConfigs.desktop.stack, "tauri");

  const mobileArchDoc = files.find((f) => f.path === "docs/platforms/MOBILE_ARCHITECTURE.md")!.content;
  assert.ok(mobileArchDoc.includes("domain/entities/") && mobileArchDoc.includes("95%"));

  // Real deterministic traceability audit passes on enterprise seed and catches missing UI binding
  const goodTrace = computeBlueprintTraceability(scopedProj, schema);
  assert.ok(goodTrace.totalChecks >= 7);
  assert.equal(goodTrace.warnChecks, 0, JSON.stringify(goodTrace.checks.filter((c) => c.status === "warn")));

  const brokenProj = {
    ...scopedProj,
    uiPages: [
      ...scopedProj.uiPages,
      {
        id: "p_bad",
        name: "Broken",
        route: "/broken",
        components: [{ id: "c1", type: "table" as const, title: "X", tableBinding: "tabel_fiktif", width: "full" as const, visible: true }],
      },
    ],
  };
  const warnTrace = computeBlueprintTraceability(brokenProj, schema);
  assert.ok(warnTrace.warnChecks >= 1);
  assert.ok(warnTrace.checks.some((c) => c.id === "ui-bindings" && c.status === "warn"));

  // Spec .md generator includes per-platform scopes and traceability audit table
  const specMd = generateArchitectureSpecMarkdown(scopedProj, schema);
  assert.ok(specMd.includes("Platform: MOBILE") && specMd.includes("Flutter 3"));
  assert.ok(specMd.includes("Audit Keterlacakan End-to-End"));
});

import {
  getAiLanguageInstruction,
  getTtsLanguageTag,
  MESSAGES,
  normalizeAppLanguage,
} from "./i18n";

test("i18n helpers and bilingual id/en dictionaries stay in full parity", () => {
  assert.equal(normalizeAppLanguage("en"), "en");
  assert.equal(normalizeAppLanguage("en-US"), "en");
  assert.equal(normalizeAppLanguage("EN_gb"), "en");
  assert.equal(normalizeAppLanguage("id"), "id");
  assert.equal(normalizeAppLanguage("id-ID"), "id");
  assert.equal(normalizeAppLanguage(undefined), "id");
  assert.equal(normalizeAppLanguage("fr"), "id");

  assert.equal(getTtsLanguageTag("en"), "en-US");
  assert.equal(getTtsLanguageTag("id"), "id-ID");

  assert.match(getAiLanguageInstruction("en"), /English/i);
  assert.match(getAiLanguageInstruction("id"), /Bahasa Indonesia/i);

  const collectLeaves = (obj: unknown, prefix = ""): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      for (const [k, v] of Object.entries(obj)) {
        const key = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === "object" && !Array.isArray(v)) {
          Object.assign(out, collectLeaves(v, key));
        } else {
          out[key] = v;
        }
      }
    }
    return out;
  };

  const idLeaves = collectLeaves(MESSAGES.id);
  const enLeaves = collectLeaves(MESSAGES.en);

  assert.deepEqual(
    Object.keys(idLeaves).sort(),
    Object.keys(enLeaves).sort(),
    "MESSAGES.id and MESSAGES.en must have identical key paths"
  );

  for (const [key, val] of Object.entries(idLeaves)) {
    if (Array.isArray(val)) {
      assert.ok(val.length > 0, `MESSAGES.id.${key} must be non-empty array`);
      const enVal = enLeaves[key] as unknown[];
      assert.equal(val.length, enVal.length, `Array length mismatch at ${key}`);
    } else {
      assert.equal(typeof val, "string", `MESSAGES.id.${key} must be string`);
      assert.ok((val as string).trim().length > 0, `MESSAGES.id.${key} must be non-empty`);
      assert.ok((enLeaves[key] as string).trim().length > 0, `MESSAGES.en.${key} must be non-empty`);
    }
  }
});
