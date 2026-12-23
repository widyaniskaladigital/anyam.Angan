import type {
  BpmnDiagramItem,
  BpmnReusableComponent,
  DatabaseEngine,
  DbmlSchema,
  DbProgrammableObject,
  MockDatasets,
  PlatformTarget,
  StepId,
  StudioProject,
  UiPage,
  UiStyleConfig,
} from "../types/studio";
import { buildBpmnStoryTour } from "./bpmnTour";
import { formatRelationCardinality } from "./dbmlParser";
import { sqlToNosqlQuery } from "./queryConverter";
import { CSS_FRAMEWORKS, DEFAULT_UI_STYLE_CONFIG } from "./uiFrameworkStyles";
import { FRONTEND_FRAMEWORKS, resolveFrontendFramework } from "./frontendFrameworks";
import {
  CICD_LABELS,
  computeBlueprintTraceability,
  getTechOption,
  resolvePlatformScopeConfig,
  resolvePlatformTargets,
} from "./platformArchitecture";
import { resolveSelectedSkillIds } from "./blueprintSkills";

export type TourScope = "stage" | "full";
export type TourAnimationStyle = "pulse" | "spotlight" | "flow";

export type TourUiActionTrigger =
  | "highlight"
  | "click"
  | "open_modal"
  | "submit_form"
  | "navigate"
  | "run_query";

export interface StudioTourStep {
  key: string;
  stepIndex: number;
  stage: StepId;
  stageLabel: string;
  title: string;
  subtitle?: string;
  goal: string;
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
  dbColumn?: string;
  dbColumnMeta?: string;
  mockTab?: "table" | "query" | "objects";
  demoQuerySql?: string;
  demoQueryNosql?: string;
  autoRunQuery?: boolean;
  uiViewMode?: "foundation" | "grapes" | "code";
  uiPageId?: string;
  uiRoute?: string;
  uiComponentId?: string;
  uiActionTrigger?: TourUiActionTrigger;
  projectSection?: "config" | "preview";
  projectPlatformTab?: PlatformTarget | "release";
  projectFileCategory?: "all" | "platform" | "skills" | "db" | "auth" | "api" | "ui" | "devops";
  projectOpenPath?: string;
}

const PLATFORM_LABELS: Record<string, string> = {
  "web-fullstack": "Web Fullstack (Frontend SPA + Backend API + Database)",
  "web-spa": "Web SPA (React + REST/GraphQL eksternal)",
  "mobile-flutter": "Mobile Flutter (Android & iOS lintas platform)",
  "mobile-rn": "Mobile React Native (Android & iOS berbasis TypeScript)",
  "desktop-app": "Desktop Native (Tauri / Electron / Windows-macOS-Linux)",
  "backend-api": "Backend API / Microservice (REST + Database Engine)",
  monorepo: "Monorepo Multi-Platform (Web + Mobile + Desktop + Shared Contracts)",
};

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
  return raw.map((s, idx) => {
    const goal =
      s.dbOperation && s.targetTable
        ? `Menjalankan aksi ${s.dbOperation} ke tabel/koleksi ${s.targetTable} secara terukur.`
        : s.linkedDiagramName
        ? `Menghubungkan alur ke sub-proses "${s.linkedDiagramName}" agar komponen dapat dipakai ulang.`
        : s.targetUiRoute
        ? `Mengarahkan pengguna ke layar ${s.targetUiRoute} sesuai urutan proses bisnis.`
        : `Memastikan peran ${s.actorRole || s.lane} menyelesaikan langkah "${s.label}" tepat waktu${
            s.slaDuration ? ` (SLA ${s.slaDuration})` : ""
          }.`;

    return {
      key: `bpmn:${s.key}`,
      stepIndex: idx,
      stage: "bpmn",
      stageLabel: STAGE_LABELS.bpmn,
      title: s.label,
      subtitle: s.diagramDomain ? `${s.diagramDomain} · ${s.diagramName}` : s.diagramName,
      goal,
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
    };
  });
}

export function buildDbmlTourSteps(
  schema: DbmlSchema,
  dbEngine: DatabaseEngine,
  maxTables = 6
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
    goal: "Memetakan seluruh entitas, tipe kolom, panjang data, dan relasi ERD yang bersih tanpa garis tumpang tindih untuk semua platform target.",
    narration: `Di tahap skema database ini, seluruh proses bisnis diterjemahkan ke ${totalTables} ${
      dbEngine === "nosql" ? "koleksi dokumen" : "tabel relasional"
    } dengan ${totalRefs} relasi (${oneToOne} One to One, ${oneToMany} One to Many, dan ${manyToMany} Many to Many). Semua panah relasi dirutekan melalui jalur terpisah agar mudah dibaca dan otomatis menjadi kontrak DTO lintas platform.`,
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

  prioritized.forEach((tbl) => {
    const pkCols = tbl.columns.filter((c) => c.pk);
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
      stepIndex: steps.length,
      stage: "dbml",
      stageLabel: STAGE_LABELS.dbml,
      title: `Entitas ${tbl.name}`,
      subtitle: `${tbl.columns.length} kolom · PK: ${pkCols.map((c) => c.name).join(", ") || "—"}`,
      goal: `Memahami peran tabel "${tbl.name}" beserta relasi keluar/masuk di sistem.`,
      narration: `Mari sorot entitas "${tbl.name}". Struktur ini menyimpan ${tbl.columns.length} atribut termasuk kunci utama ${
        pkCols.map((c) => c.name).join(", ") || "standar"
      }. ${relText}`,
      pauseAfterMs: 2400,
      animationStyle: "spotlight",
      dbTable: tbl.name,
    });

    // Field-level spotlight for Primary Key & key Foreign Key / typed column
    const focusCols = [
      ...pkCols.slice(0, 1),
      ...tbl.columns.filter((c) =>
        outRefs.some((r) => r.fromColumn === c.name)
      ).slice(0, 1),
      ...tbl.columns.filter(
        (c) => !c.pk && !outRefs.some((r) => r.fromColumn === c.name) && /\(/.test(c.type)
      ).slice(0, 1),
    ].slice(0, 2);

    focusCols.forEach((col) => {
      const fkRef = outRefs.find((r) => r.fromColumn === col.name);
      const lengthMatch = col.type.match(/\(([^)]+)\)/);
      const baseType = col.type.replace(/\([^)]*\)/, "");
      const roleLabel = col.pk
        ? "Primary Key (PK)"
        : fkRef
        ? `Foreign Key (FK → ${fkRef.toTable}.${fkRef.toColumn})`
        : "Atribut Data";
      const constraints = [
        col.notNull ? "wajib diisi (NOT NULL)" : null,
        col.unique ? "unik (UNIQUE)" : null,
        col.increment ? "auto increment" : null,
      ].filter(Boolean);

      const lengthDesc = lengthMatch
        ? ` dengan panjang/presisi ${lengthMatch[1]}`
        : "";

      steps.push({
        key: `dbml:col:${tbl.name}.${col.name}`,
        stepIndex: steps.length,
        stage: "dbml",
        stageLabel: STAGE_LABELS.dbml,
        title: `Field ${tbl.name}.${col.name}`,
        subtitle: `${col.type} · ${roleLabel}`,
        goal: `Memeriksa spesifikasi teknis kolom ${col.name} (${col.type}) sebagai ${roleLabel}.`,
        narration: `Fokus ke field "${col.name}" pada "${tbl.name}". Kolom ini bertipe ${baseType}${lengthDesc} dan berperan sebagai ${roleLabel}${
          constraints.length > 0 ? `, dengan aturan ${constraints.join(", ")}` : ""
        }.${
          fkRef
            ? ` Koneksi ini menjamin konsistensi referensi ke ${fkRef.toTable}.${fkRef.toColumn} (${formatRelationCardinality(fkRef.relation, dbEngine).label}).`
            : ""
        }`,
        pauseAfterMs: 2500,
        animationStyle: "spotlight",
        dbTable: tbl.name,
        dbColumn: col.name,
        dbColumnMeta: `${col.type} · ${roleLabel}`,
      });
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
      goal: "Memvalidasi struktur baris data tiruan, konsistensi Foreign Key, dan kesiapan seeder untuk pengujian Web/Mobile/Desktop.",
      narration: `Tahap Mock Data menyiapkan ${totalRows} baris data uji berbahasa Indonesia pada ${activeTables.length} tabel dengan relasi Foreign Key yang konsisten. Anda dapat langsung mengganti mode default SQL atau NoSQL, dan seluruh data ini ikut dibundel sebagai seeder otomatis di blueprint.`,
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
      goal: "Membuktikan rancangan skema dapat menjawab kebutuhan agregasi dan analitik bisnis secara nyata.",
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
      goal: "Menguji skenario penyaringan & pengurutan data untuk kebutuhan audit maupun dashboard.",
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
    goal: "Menyimpan logika database reusable (View, Function, Procedure, Trigger) siap ekspor.",
    narration: `Selain data mentah, proyek ini juga membawa ${engineObjs.length} objek database profesional seperti View, Function, Procedure, dan Trigger yang siap diekspor ke skrip SQL maupun MongoDB.`,
    pauseAfterMs: 2800,
    animationStyle: "pulse",
    mockTab: "objects",
  });

  return steps.map((s, i) => ({ ...s, stepIndex: i }));
}

export function buildUiTourSteps(
  uiPages: UiPage[],
  mockData: MockDatasets = {},
  styleConfig?: UiStyleConfig,
  componentCount = 0
): StudioTourStep[] {
  const effectiveStyle = styleConfig || DEFAULT_UI_STYLE_CONFIG;
  const frontendFw = FRONTEND_FRAMEWORKS[resolveFrontendFramework(effectiveStyle)];
  const cssFw = CSS_FRAMEWORKS[effectiveStyle.framework];

  const steps: StudioTourStep[] = [
    {
      key: "ui:foundation",
      stepIndex: 0,
      stage: "ui",
      stageLabel: STAGE_LABELS.ui,
      title: `Landasan Komponen & Stack (${frontendFw.shortLabel} + ${cssFw.shortLabel})`,
      subtitle: `${componentCount || 7} komponen reusable · Dokumentasi & token desain`,
      goal: `Memilih stack ${frontendFw.label} dengan gaya ${cssFw.label} serta menyiapkan komponen dasar yang konsisten.`,
      narration: `Di tahap Visual App yang sudah diringkas, kita mulai dari tab Komponen dan Docs dengan stack ${frontendFw.label} dan ${cssFw.label}. Semua komponen reusable lengkap dengan dokumentasi dan kontrak props langsung siap ditarik ke kanvas GrapesJS tanpa duplikasi panel.`,
      pauseAfterMs: 2800,
      animationStyle: "pulse",
      uiViewMode: "foundation",
      uiPageId: uiPages[0]?.id,
      uiRoute: uiPages[0]?.route,
    },
  ];

  if (uiPages.length === 0) {
    return steps;
  }

  uiPages.forEach((page) => {
    const visibleComps = page.components.filter((c) => c.visible);
    const boundTables = Array.from(
      new Set(visibleComps.map((c) => c.tableBinding).filter((t): t is string => Boolean(t)))
    );
    const boundRows = boundTables.reduce((acc, t) => acc + (mockData[t]?.length || 0), 0);
    const interactiveComp =
      visibleComps.find((c) => c.actionType && c.actionType !== "none") ||
      visibleComps.find((c) => c.type === "button" || c.type === "form" || c.type === "table") ||
      visibleComps[0];

    steps.push({
      key: `ui:grapes:${page.id}`,
      stepIndex: steps.length,
      stage: "ui",
      stageLabel: STAGE_LABELS.ui,
      title: `Route ${page.name} (${page.route})`,
      subtitle: `GrapesJS · ${visibleComps.length} blok awal`,
      goal: `Menyusun route ${page.route} secara drag-and-drop di GrapesJS dengan gaya ${cssFw.shortLabel}.`,
      narration: `Sekarang kita berpindah ke route "${page.name}" (${page.route}) di kanvas GrapesJS.${
        boundTables.length > 0
          ? ` Halaman ini terhubung ke tabel ${boundTables.slice(0, 3).join(", ")} (${boundRows} baris data uji).`
          : ""
      } Tarik komponen reusable, atur layout, gaya, layer, atau atribut langsung dari panel kanan GrapesJS.`,
      pauseAfterMs: 2600,
      animationStyle: "spotlight",
      uiViewMode: "grapes",
      uiPageId: page.id,
      uiRoute: page.route,
      uiComponentId: interactiveComp?.id,
      uiActionTrigger: interactiveComp?.actionType === "open_modal" ? "open_modal" : "navigate",
    });
  });

  const leadPage = uiPages[0];
  steps.push({
    key: "ui:monaco",
    stepIndex: steps.length,
    stage: "ui",
    stageLabel: STAGE_LABELS.ui,
    title: `Kode Sumber ${frontendFw.pageTabLabel} di Monaco Editor`,
    subtitle: `${frontendFw.label} · ${cssFw.label} · ${leadPage.route}`,
    goal: `Meninjau dan menyempurnakan HTML, CSS, route JSON, dan kode ${frontendFw.shortLabel} siap ekspor.`,
    narration: `Terakhir, tab Monaco Editor menampilkan kode HTML, CSS, route JSON, serta berkas ${frontendFw.pageTabLabel} untuk ${frontendFw.label}. Seluruh perubahan sinkron langsung dengan unduhan blueprint di tahap Proyek.`,
    pauseAfterMs: 2700,
    animationStyle: "flow",
    uiViewMode: "code",
    uiPageId: leadPage.id,
    uiRoute: leadPage.route,
  });

  return steps.map((s, i) => ({ ...s, stepIndex: i }));
}

export function buildProjectTourSteps(
  project: StudioProject,
  schema?: DbmlSchema
): StudioTourStep[] {
  const cfg = project.projectConfig;
  const styleCfg = project.uiStyleConfig || DEFAULT_UI_STYLE_CONFIG;
  const frontendFw = FRONTEND_FRAMEWORKS[resolveFrontendFramework(styleCfg)];
  const cssFw = CSS_FRAMEWORKS[styleCfg.framework];
  const targets = resolvePlatformTargets(cfg);
  const dbEngine = project.dbEngine || "sql";
  const engineLabel = dbEngine === "nosql" ? "NoSQL (MongoDB)" : "SQL (PostgreSQL / SQLite)";
  const skillCount = resolveSelectedSkillIds(cfg, dbEngine).length;
  const platformHuman = PLATFORM_LABELS[cfg.platform] || cfg.platform.toUpperCase();
  const stackSummary = targets
    .map((t) => `${t.toUpperCase()}: ${getTechOption(t, resolvePlatformScopeConfig(cfg, t, styleCfg, dbEngine).stack).shortLabel}`)
    .join(" · ");
  const trace = schema ? computeBlueprintTraceability(project, schema) : null;

  const steps: StudioTourStep[] = [
    {
      key: "project:platform",
      stepIndex: 0,
      stage: "project",
      stageLabel: STAGE_LABELS.project,
      title: `Platform Target: ${cfg.platform.toUpperCase()} (${targets.map((t) => t.toUpperCase()).join(" + ")})`,
      subtitle: `${targets.includes("web") ? `${frontendFw.shortLabel} + ${cssFw.shortLabel} · ` : ""}${stackSummary} · ${engineLabel}`,
      goal: "Menjelaskan checklist platform aktif serta pemisahan scope mandiri (poin 1, 2, 3, 4, dan 6) untuk tiap platform.",
      narration: `Proyek "${project.name}" menargetkan platform ${platformHuman} (${targets.map((t) => t.toUpperCase()).join(", ")})${
        targets.includes("web") ? ` dengan frontend web ${frontendFw.label} dan ${cssFw.label}` : ""
      }. Setiap platform kini memiliki tab scope mandiri agar pilihan teknologi base, pola folder, strategi testing, keamanan, dan skill AI benar-benar spesifik dan realistis sesuai karakteristik masing-masing teknologi.`,
      pauseAfterMs: 3200,
      animationStyle: "pulse",
      projectSection: "config",
      projectPlatformTab: targets[0] || "release",
      projectFileCategory: "platform",
      projectOpenPath: targets.length >= 2 ? "docs/platforms/MULTI_PLATFORM_STRATEGY.md" : `docs/platforms/${(targets[0] || "web").toUpperCase()}_ARCHITECTURE.md`,
    },
  ];

  // Dedicated live-tab-switching step for every checked platform
  targets.forEach((plat) => {
    const sc = resolvePlatformScopeConfig(cfg, plat, styleCfg, dbEngine);
    const tech = getTechOption(plat, sc.stack);
    const platLabel = plat === "web" ? "Web" : plat === "mobile" ? "Mobile" : "Desktop";
    steps.push({
      key: `project:scope:${plat}`,
      stepIndex: steps.length,
      stage: "project",
      stageLabel: STAGE_LABELS.project,
      title: `Scope ${platLabel}: ${tech.shortLabel} (${sc.folderPattern})`,
      subtitle: `${tech.language} · ${sc.testing.length} tes (${sc.coverageTarget}%) · ${sc.security.length} kontrol aman · ${sc.aiSkills.length} skill AI`,
      goal: `Meninjau konfigurasi poin 1, 2 (preview folder), 3 (testing), 4 (keamanan), dan 6 (skill AI) khusus ${platLabel}.`,
      narration: `Sekarang kita membuka tab scope ${platLabel} dengan teknologi base ${tech.label}. Di dalamnya sudah terisolasi pola folder ${sc.folderPattern} lengkap dengan preview pohon direktori, ${sc.testing.length} lapisan pengujian dengan target coverage ${sc.coverageTarget}%, ${sc.security.length} kontrol keamanan khas ${tech.shortLabel}, serta ${sc.aiSkills.length} skill AI yang relevan.`,
      pauseAfterMs: 3100,
      animationStyle: "spotlight",
      projectSection: "config",
      projectPlatformTab: plat,
      projectFileCategory: "platform",
      projectOpenPath: `docs/platforms/${plat.toUpperCase()}_ARCHITECTURE.md`,
    });
  });

  // Final Release, Traceability Audit & Download step
  steps.push({
    key: "project:quality",
    stepIndex: steps.length,
    stage: "project",
    stageLabel: STAGE_LABELS.project,
    title: `Rilis, Audit & Blueprint Lengkap + ${skillCount} Skill AI (.zip)`,
    subtitle: `${CICD_LABELS[cfg.cicd]} · ${cfg.gitFlow}${trace ? ` · Audit ${trace.passedChecks}/${trace.totalChecks} OK` : ""}`,
    goal: "Memverifikasi audit keterlacakan BPMN → DBML → Mock → UI → Platform, lalu mengunduh Spec .md atau Blueprint .zip.",
    narration: `Terakhir, tab Rilis dan Audit menyatukan poin 5 (Git Flow ${cfg.gitFlow} dan pipeline ${CICD_LABELS[cfg.cicd]}), matriks lintas platform${
      trace ? `, serta audit keterlacakan otomatis (${trace.passedChecks} dari ${trace.totalChecks} pemeriksaan lulus)` : ""
    }. Unduh Blueprint .zip atau Spec .md untuk mendapatkan migrasi, seeder, login RBAC, starter tiap platform, AGENTS.md, dan ${skillCount} skill AI siap pakai.`,
    pauseAfterMs: 3400,
    animationStyle: "flow",
    projectSection: "preview",
    projectPlatformTab: "release",
    projectFileCategory: "skills",
    projectOpenPath: "AGENTS.md",
  });

  return steps.map((s, i) => ({ ...s, stepIndex: i }));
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
    return buildUiTourSteps(
      project.uiPages || [],
      project.mockData,
      project.uiStyleConfig,
      project.uiComponents?.length || 0
    );
  }
  return buildProjectTourSteps(project, schema);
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
    ...buildUiTourSteps(
      (project.uiPages || []).slice(0, 4),
      project.mockData,
      project.uiStyleConfig,
      project.uiComponents?.length || 0
    ),
    ...buildProjectTourSteps(project, schema),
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
    if (s.goal) lines.push(`- **Tujuan**: ${s.goal}`);
    if (s.dbColumn) lines.push(`- **Fokus Field**: \`${s.dbTable}.${s.dbColumn}\` (${s.dbColumnMeta || ""})`);
    if (s.uiViewMode) lines.push(`- **Mode Visual App**: \`${s.uiViewMode}\``);
    if (s.uiComponentId) lines.push(`- **Aksi UI**: \`${s.uiActionTrigger || "highlight"}\` pada \`${s.uiComponentId}\``);
    if (s.demoQuerySql) {
      lines.push(`- **Query Demo SQL**: \`${s.demoQuerySql}\``);
    }
    if (s.demoQueryNosql) {
      lines.push(`- **Query Demo NoSQL**: \`${s.demoQueryNosql}\``);
    }
    if (s.uiRoute) lines.push(`- **Rute UI**: \`${s.uiRoute}\``);
    if (s.projectPlatformTab) lines.push(`- **Tab Scope Proyek**: \`${s.projectPlatformTab}\``);
    if (s.projectOpenPath) lines.push(`- **Fokus File**: \`${s.projectOpenPath}\``);
    lines.push(`- **Penjelasan**: ${s.narration}`);
    lines.push(`- **Jeda pindah**: ${(s.pauseAfterMs / 1000).toFixed(1)} detik`);
    lines.push("");
  });
  return lines.join("\n");
}
