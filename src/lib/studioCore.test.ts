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
  assert.ok(parsed.tables.some((t) => t.name === "orders_payments"));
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
  assert.ok(sqlFiles.some((f) => f.path === "database/002_objects.sql"));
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


