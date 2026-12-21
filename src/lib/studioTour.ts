import type {
  BpmnDiagramItem,
  BpmnReusableComponent,
  DatabaseEngine,
  DbmlSchema,
  DbProgrammableObject,
  MockDatasets,
  StepId,
  StudioProject,
  UiPage,
} from "../types/studio";
import { buildBpmnStoryTour } from "./bpmnTour";
import { formatRelationCardinality } from "./dbmlParser";
import { sqlToNosqlQuery } from "./queryConverter";

export type TourScope = "stage" | "full";
export type TourAnimationStyle = "pulse" | "spotlight" | "flow";

export interface StudioTourStep {
  key: string;
  stepIndex: number;
  stage: StepId;
  stageLabel: string;
  title: string;
  subtitle?: string;
  narration: string;
  pauseAfterMs: number;
  animationStyle?: TourAnimationStyle;
  // Stage-specific live focus & interactive targets
  diagramId?: string;
  diagramName?: string;
  diagramDomain?: string;
  nodeId?: string;
  actorRole?: string;
  slaDuration?: string;
  dbOperation?: string;
  targetTable?: string;
  apiEndpoint?: string;
  dbTable?: string;
  mockTab?: "table" | "query" | "objects";
  demoQuerySql?: string;
  demoQueryNosql?: string;
  autoRunQuery?: boolean;
  uiPageId?: string;
  uiRoute?: string;
  projectSection?: "config" | "preview";
}

export interface TourQueryPreset {
  id: string;
  label: string;
  description: string;
  sql: string;
  nosql: string;
}

export const STAGE_LABELS: Record<StepId, string> = {
  bpmn: "1. BPMN",
  dbml: "2. DBML",
  mock: "3. Mock Data",
  ui: "4. Visual App",
  project: "5. Proyek",
};

export const STAGE_ORDER: StepId[] = ["bpmn", "dbml", "mock", "ui", "project"];

/**
 * Generates contextual SQL + NoSQL preset queries adapted to whichever tables
 * exist in the active project schema so the presenter can customize live demos.
 */
export function buildTourQueryPresets(
  schema: DbmlSchema,
  dbObjects: DbProgrammableObject[] = []
): TourQueryPreset[] {
  const tableNames = schema.tables.map((t) => t.name);
  const hasOrders = tableNames.includes("orders");
  const hasProducts = tableNames.includes("products");
  const hasPo = tableNames.includes("purchase_orders");
  const firstTable = tableNames[0] || "orders";
  const sqlView = dbObjects.find((o) => o.engine === "sql" && o.type === "view");

  const presets: TourQueryPreset[] = [];

  if (hasOrders) {
    const channelSql =
      "SELECT channel, COUNT(*) AS total_order, SUM(total_amount) AS omzet FROM orders GROUP BY channel ORDER BY omzet DESC;";
    presets.push({
      id: "omzet_channel",
      label: "Omzet per Channel",
      description: "Agregasi transaksi penjualan per kanal omnichannel",
      sql: channelSql,
      nosql: sqlToNosqlQuery(channelSql).query,
    });
    const highSql =
      "SELECT id, channel, status, total_amount FROM orders WHERE total_amount >= 50000 ORDER BY total_amount DESC LIMIT 6;";
    presets.push({
      id: "high_orders",
      label: "Order Nilai Tinggi",
      description: "Menampilkan transaksi terbesar untuk simulasi audit",
      sql: highSql,
      nosql: sqlToNosqlQuery(highSql).query,
    });
  }

  if (sqlView) {
    const viewSql = `SELECT * FROM ${sqlView.name} LIMIT 10;`;
    presets.push({
      id: "view_summary",
      label: `View: ${sqlView.name}`,
      description: sqlView.description || "Ringkasan agregasi dari view database",
      sql: viewSql,
      nosql: hasOrders
        ? 'db.orders.aggregate([{ "$group": { "_id": "$channel", "total_order": { "$sum": 1 } } }])'
        : `db.${firstTable}.find({}).limit(10)`,
    });
  }

  if (hasProducts) {
    const prodSql = "SELECT id, name FROM products ORDER BY id ASC LIMIT 8;";
    presets.push({
      id: "produk_katalog",
      label: "Katalog Produk",
      description: "Sampel daftar master produk & SKU aktif",
      sql: prodSql,
      nosql: sqlToNosqlQuery(prodSql).query,
    });
  }

  if (hasPo) {
    const poSql = "SELECT * FROM purchase_orders LIMIT 6;";
    presets.push({
      id: "po_list",
      label: "Purchase Order",
      description: "Daftar pengadaan bahan baku ke supplier",
      sql: poSql,
      nosql: sqlToNosqlQuery(poSql).query,
    });
  }

  if (presets.length === 0) {
    const fallbackSql = `SELECT * FROM ${firstTable} LIMIT 10;`;
    presets.push({
      id: "sample_all",
      label: `Cek ${firstTable}`,
      description: "Menampilkan 10 baris sampel awal",
      sql: fallbackSql,
      nosql: sqlToNosqlQuery(fallbackSql).query,
    });
  }

  return presets;
}

export function buildBpmnStageTourSteps(
  rootDiagramId: string,
  diagrams: BpmnDiagramItem[],
  reusableComponents: BpmnReusableComponent[] = [],
  options?: { maxDepth?: number; maxSteps?: number; defaultPauseMs?: number }
): StudioTourStep[] {
  const raw = buildBpmnStoryTour(rootDiagramId, diagrams, reusableComponents, options);
  return raw.map((s, idx) => ({
    key: `bpmn:${s.key}`,
    stepIndex: idx,
    stage: "bpmn",
    stageLabel: STAGE_LABELS.bpmn,
    title: s.label,
    subtitle: s.diagramDomain ? `${s.diagramDomain} · ${s.diagramName}` : s.diagramName,
    narration: s.narration,
    pauseAfterMs: s.pauseAfterMs,
    animationStyle: s.nodeType === "call_activity" ? "flow" : "spotlight",
    diagramId: s.diagramId,
    diagramName: s.diagramName,
    diagramDomain: s.diagramDomain,
    nodeId: s.nodeId,
    actorRole: s.actorRole || s.lane,
    slaDuration: s.slaDuration,
    dbOperation: s.dbOperation,
    targetTable: s.targetTable,
    apiEndpoint: s.apiEndpoint,
    uiRoute: s.targetUiRoute,
  }));
}

export function buildDbmlTourSteps(
  schema: DbmlSchema,
  dbEngine: DatabaseEngine,
  maxTables = 8
): StudioTourStep[] {
  const steps: StudioTourStep[] = [];
  const totalTables = schema.tables.length;
  const totalRefs = schema.refs.length;
  const engineLabel = dbEngine === "nosql" ? "NoSQL (MongoDB JSON)" : "SQL (PostgreSQL / DBML)";

  const oneToOne = schema.refs.filter((r) => r.relation === "-").length;
  const oneToMany = schema.refs.filter((r) => r.relation === ">" || r.relation === "<").length;
  const manyToMany = schema.refs.filter((r) => r.relation === "<>").length;

  steps.push({
    key: "dbml:overview",
    stepIndex: 0,
    stage: "dbml",
    stageLabel: STAGE_LABELS.dbml,
    title: `Arsitektur Skema ${engineLabel}`,
    subtitle: `${totalTables} tabel/koleksi · ${totalRefs} relasi aktif`,
    narration: `Di tahap skema database ini, seluruh proses bisnis diterjemahkan ke ${totalTables} ${
      dbEngine === "nosql" ? "koleksi dokumen" : "tabel relasional"
    } dengan ${totalRefs} relasi (${oneToOne} One to One, ${oneToMany} One to Many, dan ${manyToMany} Many to Many). Semua tipe data, panjang kolom, Primary Key, dan Foreign Key dapat langsung disunting secara visual maupun lewat editor kode.`,
    pauseAfterMs: 3000,
    animationStyle: "pulse",
    dbTable: schema.tables[0]?.name,
  });

  // Pick representative key tables across the model
  const keyNames = [
    "users",
    "products",
    "suppliers",
    "purchase_orders",
    "work_orders",
    "orders",
    "payments",
    "shipments",
    "ledger_entries",
  ];
  const prioritized = [
    ...keyNames
      .map((n) => schema.tables.find((t) => t.name === n))
      .filter((t): t is NonNullable<typeof t> => Boolean(t)),
    ...schema.tables.filter((t) => !keyNames.includes(t.name)),
  ].slice(0, maxTables);

  prioritized.forEach((tbl, idx) => {
    const pkCols = tbl.columns.filter((c) => c.pk).map((c) => c.name);
    const outRefs = schema.refs.filter((r) => r.fromTable === tbl.name);
    const inRefs = schema.refs.filter((r) => r.toTable === tbl.name);
    const relSentences = [...outRefs.slice(0, 2)].map((r) => {
      const card = formatRelationCardinality(r.relation, dbEngine);
      return `${card.label} menuju ${r.toTable}`;
    });
    const relText =
      relSentences.length > 0
        ? `Relasi utamanya mencakup ${relSentences.join(" serta ")}.`
        : inRefs.length > 0
        ? `Menjadi tabel rujukan bagi ${inRefs.length} relasi di modul hilir.`
        : "Berdiri sebagai entitas referensi mandiri.";

    steps.push({
      key: `dbml:table:${tbl.name}`,
      stepIndex: idx + 1,
      stage: "dbml",
      stageLabel: STAGE_LABELS.dbml,
      title: `Entitas ${tbl.name}`,
      subtitle: `${tbl.columns.length} kolom · PK: ${pkCols.join(", ") || "—"}`,
      narration: `Mari sorot entitas "${tbl.name}". Struktur ini menyimpan ${tbl.columns.length} atribut termasuk kunci utama ${
        pkCols.join(", ") || "standar"
      }. ${relText}`,
      pauseAfterMs: 2600,
      animationStyle: "spotlight",
      dbTable: tbl.name,
    });
  });

  return steps.map((s, i) => ({ ...s, stepIndex: i }));
}

export function buildMockTourSteps(
  schema: DbmlSchema,
  dbEngine: DatabaseEngine,
  datasets: MockDatasets,
  dbObjects: DbProgrammableObject[] = [],
  customQuery?: { sql?: string; nosql?: string }
): StudioTourStep[] {
  const presets = buildTourQueryPresets(schema, dbObjects);
  const firstPreset = presets[0];
  const secondPreset = presets[1] || firstPreset;
  const activeTables = schema.tables.filter((t) => (datasets[t.name]?.length || 0) > 0);
  const sampleTable = activeTables.find((t) => t.name === "orders")?.name || activeTables[0]?.name || schema.tables[0]?.name || "";
  const totalRows = Object.values(datasets).reduce((acc, rows) => acc + rows.length, 0);

  const primarySql = customQuery?.sql?.trim() || firstPreset.sql;
  const primaryNosql = customQuery?.nosql?.trim() || firstPreset.nosql;

  const steps: StudioTourStep[] = [
    {
      key: "mock:table_intro",
      stepIndex: 0,
      stage: "mock",
      stageLabel: STAGE_LABELS.mock,
      title: "Data Uji Realistis & Integritas FK",
      subtitle: `${activeTables.length} tabel terisi · ${totalRows} baris total`,
      narration: `Tahap Mock Data menyiapkan ${totalRows} baris data uji berbahasa Indonesia pada ${activeTables.length} tabel dengan relasi Foreign Key yang konsisten. Di sini kita sedang melihat isi tabel "${sampleTable}".`,
      pauseAfterMs: 2600,
      animationStyle: "spotlight",
      mockTab: "table",
      targetTable: sampleTable,
    },
    {
      key: "mock:query_live_1",
      stepIndex: 1,
      stage: "mock",
      stageLabel: STAGE_LABELS.mock,
      title: `Simulasi Query Live: ${customQuery?.sql ? "Kustom" : firstPreset.label}`,
      subtitle: dbEngine === "nosql" ? "Mongo Engine (mingo)" : "SQLite 3 WASM",
      narration: `Sekarang kita berpindah ke Query Console dan menjalankan query langsung secara live untuk melihat imajinasi data nyata. Anda dapat mengubah query melalui panel Atur Query Demo kapan saja saat presentasi.`,
      pauseAfterMs: 3600,
      animationStyle: "flow",
      mockTab: "query",
      demoQuerySql: primarySql,
      demoQueryNosql: primaryNosql,
      autoRunQuery: true,
    },
  ];

  if (secondPreset && secondPreset.id !== firstPreset.id) {
    steps.push({
      key: "mock:query_live_2",
      stepIndex: 2,
      stage: "mock",
      stageLabel: STAGE_LABELS.mock,
      title: `Analisis Lanjutan: ${secondPreset.label}`,
      subtitle: secondPreset.description,
      narration: `Kita lanjutkan dengan simulasi query "${secondPreset.label}". Hasil ini langsung dihitung dari data mock aktif sehingga perubahan data di tabel maupun konversi SQL ke NoSQL langsung terlihat akurat.`,
      pauseAfterMs: 3200,
      animationStyle: "flow",
      mockTab: "query",
      demoQuerySql: secondPreset.sql,
      demoQueryNosql: secondPreset.nosql,
      autoRunQuery: true,
    });
  }

  const engineObjs = dbObjects.filter((o) => o.engine === dbEngine);
  steps.push({
    key: "mock:objects",
    stepIndex: steps.length,
    stage: "mock",
    stageLabel: STAGE_LABELS.mock,
    title: "Objek Database Profesional",
    subtitle: `${engineObjs.length} objek (${dbEngine.toUpperCase()})`,
    narration: `Selain data mentah, proyek ini juga membawa ${engineObjs.length} objek database profesional seperti View, Function, Procedure, dan Trigger yang siap diekspor ke skrip SQL maupun MongoDB.`,
    pauseAfterMs: 2800,
    animationStyle: "pulse",
    mockTab: "objects",
  });

  return steps.map((s, i) => ({ ...s, stepIndex: i }));
}

export function buildUiTourSteps(
  uiPages: UiPage[],
  mockData: MockDatasets = {}
): StudioTourStep[] {
  if (uiPages.length === 0) {
    return [
      {
        key: "ui:empty",
        stepIndex: 0,
        stage: "ui",
        stageLabel: STAGE_LABELS.ui,
        title: "Visual App Builder",
        narration: "Belum ada halaman Visual App. Tambahkan halaman untuk mulai mendesain antarmuka yang terhubung langsung dengan Mock Data.",
        pauseAfterMs: 2500,
      },
    ];
  }

  return uiPages.map((page, idx) => {
    const visibleComps = page.components.filter((c) => c.visible);
    const boundTables = Array.from(
      new Set(visibleComps.map((c) => c.tableBinding).filter((t): t is string => Boolean(t)))
    );
    const boundRows = boundTables.reduce((acc, t) => acc + (mockData[t]?.length || 0), 0);
    const navButtons = visibleComps.filter((c) => c.actionType === "navigate").length;

    return {
      key: `ui:page:${page.id}`,
      stepIndex: idx,
      stage: "ui",
      stageLabel: STAGE_LABELS.ui,
      title: `Halaman ${page.name}`,
      subtitle: `${page.route} · ${visibleComps.length} komponen`,
      narration: `Kita membuka halaman "${page.name}" pada rute ${page.route}. Layar ini tersusun dari ${visibleComps.length} komponen visual${
        boundTables.length > 0
          ? ` yang langsung menarik ${boundRows} baris data dari tabel ${boundTables.slice(0, 3).join(", ")}`
          : ""
      }${navButtons > 0 ? ` dan memiliki ${navButtons} tombol navigasi antar-halaman` : ""}.`,
      pauseAfterMs: 2800,
      animationStyle: "spotlight",
      uiPageId: page.id,
      uiRoute: page.route,
    };
  });
}

export function buildProjectTourSteps(project: StudioProject): StudioTourStep[] {
  const cfg = project.projectConfig;
  return [
    {
      key: "project:overview",
      stepIndex: 0,
      stage: "project",
      stageLabel: STAGE_LABELS.project,
      title: `Struktur Proyek ${cfg.platform.toUpperCase()}`,
      subtitle: `Pola: ${cfg.folderPattern} · CI/CD: ${cfg.cicd}`,
      narration: `Sebagai penutup dari hulu ke hilir, seluruh rancangan BPMN, skema ${(project.dbEngine || "sql").toUpperCase()}, mock data, dan halaman Visual App dikemas otomatis menjadi kerangka proyek ${cfg.platform} berpola ${cfg.folderPattern}.`,
      pauseAfterMs: 3000,
      animationStyle: "pulse",
      projectSection: "config",
    },
    {
      key: "project:quality",
      stepIndex: 1,
      stage: "project",
      stageLabel: STAGE_LABELS.project,
      title: "Kualitas, Keamanan & Siap Rilis",
      subtitle: `Target coverage ${cfg.coverageTarget}% · ${cfg.security.length} lapis keamanan`,
      narration: `Proyek dilengkapi strategi pengujian ${cfg.testing.join(", ") || "standar"} dengan target cakupan ${cfg.coverageTarget} persen, serta pengamanan ${cfg.security.join(", ") || "dasar"}. Seluruh berkas kode dan dokumentasi siap diunduh dan dikembangkan tim.`,
      pauseAfterMs: 3200,
      animationStyle: "spotlight",
      projectSection: "preview",
    },
  ];
}

export function buildStageTourSteps(
  stage: StepId,
  project: StudioProject,
  schema: DbmlSchema,
  options?: {
    activeDiagramId?: string;
    customQuery?: { sql?: string; nosql?: string };
  }
): StudioTourStep[] {
  const diagrams = project.bpmnDiagrams || [];
  const rootId = options?.activeDiagramId || project.activeBpmnId || diagrams[0]?.id || "";
  if (stage === "bpmn") {
    return buildBpmnStageTourSteps(rootId, diagrams, project.reusableComponents || [], {
      maxDepth: 12,
      maxSteps: 60,
      defaultPauseMs: 2500,
    });
  }
  const engine: DatabaseEngine = project.dbEngine || "sql";
  if (stage === "dbml") {
    return buildDbmlTourSteps(schema, engine, 8);
  }
  if (stage === "mock") {
    return buildMockTourSteps(
      schema,
      engine,
      project.mockData,
      project.dbObjects || [],
      options?.customQuery
    );
  }
  if (stage === "ui") {
    return buildUiTourSteps(project.uiPages || [], project.mockData);
  }
  return buildProjectTourSteps(project);
}

/**
 * Combines all 5 stages into one seamless animated end-to-end redirect presentation:
 * BPMN (hulu->hilir highlights) -> DBML (ERD spotlight) -> Mock Data (live query!) ->
 * Visual App (page showcase) -> Proyek (scaffold summary).
 */
export function buildFullSystemTourSteps(
  project: StudioProject,
  schema: DbmlSchema,
  options?: {
    activeDiagramId?: string;
    customQuery?: { sql?: string; nosql?: string };
  }
): StudioTourStep[] {
  const diagrams = project.bpmnDiagrams || [];
  const rootId = diagrams[0]?.id || options?.activeDiagramId || project.activeBpmnId || "";
  const bpmnAll = buildBpmnStageTourSteps(rootId, diagrams, project.reusableComponents || [], {
    maxDepth: 12,
    maxSteps: 60,
    defaultPauseMs: 2400,
  });

  // Keep full tour crisp and engaging: sample start/cross-domain handoffs from BPMN
  const bpmnKeySteps = bpmnAll.filter(
    (s, idx) =>
      idx === 0 ||
      idx === 1 ||
      idx === 3 ||
      (s.diagramId && s.diagramId !== bpmnAll[idx - 1]?.diagramId)
  ).slice(0, 8);

  const engine: DatabaseEngine = project.dbEngine || "sql";
  const combined: StudioTourStep[] = [
    ...bpmnKeySteps,
    ...buildDbmlTourSteps(schema, engine, 4),
    ...buildMockTourSteps(
      schema,
      engine,
      project.mockData,
      project.dbObjects || [],
      options?.customQuery
    ),
    ...buildUiTourSteps((project.uiPages || []).slice(0, 5), project.mockData),
    ...buildProjectTourSteps(project),
  ];

  return combined.map((s, idx) => ({ ...s, stepIndex: idx }));
}

export function exportStudioTourMarkdown(
  projectName: string,
  steps: StudioTourStep[]
): string {
  const lines: string[] = [
    `# Naskah Tour & Presentasi Sistem: ${projectName}`,
    "",
    `Total adegan: **${steps.length}**`,
    "",
  ];
  steps.forEach((s, idx) => {
    lines.push(`## ${idx + 1}. [${s.stageLabel}] ${s.title}`);
    if (s.subtitle) lines.push(`- **Konteks**: ${s.subtitle}`);
    if (s.demoQuerySql) {
      lines.push(`- **Query Demo SQL**: \`${s.demoQuerySql}\``);
    }
    if (s.demoQueryNosql) {
      lines.push(`- **Query Demo NoSQL**: \`${s.demoQueryNosql}\``);
    }
    if (s.uiRoute) lines.push(`- **Rute UI**: \`${s.uiRoute}\``);
    lines.push(`- **Narasi**: ${s.narration}`);
    lines.push(`- **Jeda pindah**: ${(s.pauseAfterMs / 1000).toFixed(1)} detik`);
    lines.push("");
  });
  return lines.join("\n");
}
