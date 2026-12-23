import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, FolderPlus, Globe, Moon, Pencil, PlayCircle, Sparkles, Sun, Trash2 } from "lucide-react";
import type {
  BpmnDiagram,
  BpmnDiagramItem,
  BpmnEdge,
  BpmnNode,
  BpmnReusableComponent,
  DatabaseEngine,
  DbProgrammableObject,
  GeneratedFile,
  MockDatasets,
  ProjectConfig,
  StepId,
  StudioProject,
  UiComponent,
  UiPage,
  UiReusableComponent,
  UiStyleConfig,
} from "./types/studio";
import { createDefaultReusableComponents } from "./lib/bpmnUtils";
import { bpmnListToDbml, parseDbml } from "./lib/dbmlParser";
import { createDefaultDbObjects } from "./lib/dbObjects";
import {
  coerceMockCellValue,
  createBlankMockRow,
  generateMockData,
} from "./lib/mockGenerator";
import { dbmlToNosqlJson, parseNosqlSchema } from "./lib/nosqlSchema";
import { createSeedProjects } from "./lib/seedProjects";
import { ENTERPRISE_PROJECT_ID } from "./lib/enterpriseSeed";
import { BpmnCanvas } from "./components/BpmnCanvas";
import { DbmlStudio } from "./components/DbmlStudio";
import { MockDataStudio } from "./components/MockDataStudio";
import { VisualAppStudio } from "./components/VisualAppStudio";
import {
  ProjectArchitectStudio,
  type ProjectTourDirective,
} from "./components/ProjectArchitectStudio";
import { AiAssistantDrawer } from "./components/AiAssistantDrawer";
import { StudioTourOverlay } from "./components/StudioTourOverlay";
import { WelcomeLanguageModal } from "./components/WelcomeLanguageModal";
import { useI18n } from "./lib/i18nContext";
import {
  buildFullSystemTourSteps,
  buildStageTourSteps,
  type StudioTourStep,
  type TourScope,
} from "./lib/studioTour";
import { DEFAULT_AI_SETTINGS, type ServerAiSettings } from "./lib/aiSettingsUtils";
import { createDefaultUiComponents } from "./lib/uiComponentLibrary";
import { DEFAULT_UI_STYLE_CONFIG } from "./lib/uiFrameworkStyles";

const STORAGE_KEY = "rangka_studio_projects_v2";
const LEGACY_STORAGE_KEY = "rangka_studio_projects_v1";
const THEME_STORAGE_KEY = "rangka_theme_v1";

const STEPS: Array<{ id: StepId; label: string }> = [
  { id: "bpmn", label: "1. BPMN" },
  { id: "dbml", label: "2. DBML" },
  { id: "mock", label: "3. Mock Data" },
  { id: "ui", label: "4. Visual App" },
  { id: "project", label: "5. Proyek" },
];

function normalizeProject(p: StudioProject): StudioProject {
  const parsedSql = parseDbml(p.dbml || "");
  const bpmnDiagrams: BpmnDiagramItem[] =
    Array.isArray(p.bpmnDiagrams) && p.bpmnDiagrams.length > 0
      ? p.bpmnDiagrams
      : [
          {
            id: `bpmn_${p.id}_main`,
            name: "Alur Utama",
            description: "Diagram BPMN utama proyek.",
            diagram: p.bpmn,
          },
        ];
  const activeBpmnId =
    p.activeBpmnId && bpmnDiagrams.some((d) => d.id === p.activeBpmnId)
      ? p.activeBpmnId
      : bpmnDiagrams[0].id;
  const activeDiag = bpmnDiagrams.find((d) => d.id === activeBpmnId)!.diagram;
  const firstTable = parsedSql.tables[0]?.name || "orders";

  return {
    ...p,
    bpmn: activeDiag,
    bpmnDiagrams,
    activeBpmnId,
    dbEngine: p.dbEngine === "nosql" ? "nosql" : "sql",
    nosqlSchema: p.nosqlSchema || dbmlToNosqlJson(parsedSql, p.name),
    dbObjects:
      Array.isArray(p.dbObjects) && p.dbObjects.length > 0
        ? p.dbObjects
        : [
            ...createDefaultDbObjects(parsedSql, "sql"),
            ...createDefaultDbObjects(parsedSql, "nosql"),
          ],
    lastQuerySql:
      p.lastQuerySql || `SELECT * FROM ${firstTable} LIMIT 10;`,
    lastQueryNosql:
      p.lastQueryNosql || `db.${firstTable}.find({})`,
    customFiles: Array.isArray(p.customFiles) ? p.customFiles : [],
    uiComponents:
      Array.isArray(p.uiComponents) && p.uiComponents.length > 0
        ? p.uiComponents
        : createDefaultUiComponents(
            p.name,
            parsedSql.tables.map((t) => t.name)
          ),
    uiStyleConfig: p.uiStyleConfig?.framework
      ? p.uiStyleConfig
      : structuredClone(DEFAULT_UI_STYLE_CONFIG),
    reusableComponents:
      Array.isArray(p.reusableComponents) && p.reusableComponents.length > 0
        ? p.reusableComponents
        : createDefaultReusableComponents(
            parsedSql.tables.map((t) => t.name),
            bpmnDiagrams
          ),
  };
}

function loadInitialProjects(): StudioProject[] {
  try {
    // Erase legacy local sample data as requested by user
    if (localStorage.getItem(LEGACY_STORAGE_KEY) !== null) {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StudioProject[];
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.bpmn) {
        return parsed.map(normalizeProject);
      }
    }
  } catch {
    // Fallback to clean seeds
  }
  return createSeedProjects().map(normalizeProject);
}

export default function App() {
  const { lang, toggleLang, showWelcome, completeWelcome, t } = useI18n();
  const [projects, setProjects] = useState<StudioProject[]>(loadInitialProjects);
  const [activeProjectId, setActiveProjectId] = useState<string>(() => {
    const list = loadInitialProjects();
    return list.some((p) => p.id === ENTERPRISE_PROJECT_ID)
      ? ENTERPRISE_PROJECT_ID
      : list[0].id;
  });
  const [step, setStep] = useState<StepId>("bpmn");
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "dark") return true;
      if (saved === "light") return false;
      return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
    } catch {
      return false;
    }
  });
  const [aiOpen, setAiOpen] = useState(false);
  const [aiDrawerTab, setAiDrawerTab] = useState<"chat" | "settings">("chat");
  const [aiPresetPrompt, setAiPresetPrompt] = useState<string | undefined>(undefined);
  const [serverAiSettings, setServerAiSettings] = useState<ServerAiSettings>(DEFAULT_AI_SETTINGS);
  const [notice, setNotice] = useState<string | null>(null);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("");
  const [newProjectDesc, setNewProjectDesc] = useState("");

  const [manageProjectOpen, setManageProjectOpen] = useState(false);
  const [editProjName, setEditProjName] = useState("");
  const [editProjDesc, setEditProjDesc] = useState("");

  // Unified multi-stage animated tour state
  const [tourOpen, setTourOpen] = useState(false);
  const [tourScope, setTourScope] = useState<TourScope>("stage");
  const [tourStageAnchor, setTourStageAnchor] = useState<StepId>("bpmn");
  const [tourCustomQuery, setTourCustomQuery] = useState<{ sql: string; nosql: string }>({
    sql: "",
    nosql: "",
  });
  const [tourNodeId, setTourNodeId] = useState<string | null>(null);
  const [tourDbTable, setTourDbTable] = useState<string | null>(null);
  const [tourDbColumn, setTourDbColumn] = useState<string | null>(null);
  const [tourUiPageId, setTourUiPageId] = useState<string | null>(null);
  const [tourUiDirective, setTourUiDirective] = useState<{
    viewMode?: "foundation" | "grapes" | "code";
    pageId?: string;
    componentId?: string;
    actionTrigger?: "highlight" | "click" | "open_modal" | "submit_form" | "navigate" | "run_query";
    nonce?: number;
  } | null>(null);
  const [tourMockDirective, setTourMockDirective] = useState<{
    tab?: "table" | "query" | "objects";
    tableName?: string;
    querySql?: string;
    queryNosql?: string;
    queryMode?: DatabaseEngine;
    runNonce?: number;
  } | null>(null);
  const [tourProjectDirective, setTourProjectDirective] =
    useState<ProjectTourDirective | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [projects]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? "dark" : "light");
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  // Close open modals cleanly on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNewProjectOpen(false);
        setManageProjectOpen(false);
        setAiOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const activeProject =
    projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const activeEngine: DatabaseEngine = activeProject.dbEngine || "sql";
  const activeBpmnList = activeProject.bpmnDiagrams || [
    { id: "main", name: "Alur Utama", diagram: activeProject.bpmn },
  ];
  const activeBpmnId =
    activeProject.activeBpmnId &&
    activeBpmnList.some((b) => b.id === activeProject.activeBpmnId)
      ? activeProject.activeBpmnId
      : activeBpmnList[0].id;
  const activeBpmnDiagram =
    activeBpmnList.find((b) => b.id === activeBpmnId)?.diagram ?? activeProject.bpmn;

  const dbmlSchema = useMemo(
    () =>
      activeEngine === "nosql"
        ? parseNosqlSchema(activeProject.nosqlSchema || "{}")
        : parseDbml(activeProject.dbml),
    [activeEngine, activeProject.dbml, activeProject.nosqlSchema]
  );

  const updateProject = (updater: (p: StudioProject) => StudioProject) => {
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProject.id
          ? { ...updater(p), updatedAt: new Date().toISOString() }
          : p
      )
    );
  };

  const tourSteps = useMemo(() => {
    if (!tourOpen) return [];
    const customOpt =
      tourCustomQuery.sql.trim() || tourCustomQuery.nosql.trim()
        ? tourCustomQuery
        : undefined;
    if (tourScope === "full") {
      return buildFullSystemTourSteps(activeProject, dbmlSchema, {
        activeDiagramId: activeBpmnId,
        customQuery: customOpt,
      });
    }
    return buildStageTourSteps(tourStageAnchor, activeProject, dbmlSchema, {
      activeDiagramId: activeBpmnId,
      customQuery: customOpt,
    });
  }, [
    tourOpen,
    tourScope,
    tourStageAnchor,
    activeProject.id,
    activeProject.dbEngine,
    activeProject.uiStyleConfig?.frontendFramework,
    activeProject.uiStyleConfig?.framework,
    activeProject.uiComponents?.length,
    activeBpmnId,
    dbmlSchema,
    tourCustomQuery.sql,
    tourCustomQuery.nosql,
  ]);

  const clearTourHighlights = useCallback(() => {
    setTourNodeId(null);
    setTourDbTable(null);
    setTourDbColumn(null);
    setTourUiPageId(null);
    setTourUiDirective(null);
    setTourMockDirective(null);
    setTourProjectDirective(null);
  }, []);

  const openTourForCurrentStage = (scopeOverride: TourScope = "stage") => {
    clearTourHighlights();
    setTourStageAnchor(step);
    setTourScope(scopeOverride);
    setTourOpen(true);
  };

  const handleFocusTourStep = useCallback(
    (tStep: StudioTourStep) => {
      // Redirect seamlessly to the step's stage tab
      if (tStep.stage !== step) {
        setStep(tStep.stage);
      }
      if (tStep.stage === "bpmn") {
        setTourDbTable(null);
        setTourDbColumn(null);
        setTourUiPageId(null);
        setTourUiDirective(null);
        if (tStep.diagramId && tStep.diagramId !== activeBpmnId) {
          const found = activeBpmnList.find((b) => b.id === tStep.diagramId);
          if (found) {
            setProjects((prev) =>
              prev.map((p) =>
                p.id === activeProject.id
                  ? { ...p, activeBpmnId: tStep.diagramId, bpmn: found.diagram }
                  : p
              )
            );
          }
        }
        setTourNodeId(tStep.nodeId || null);
      } else if (tStep.stage === "dbml") {
        setTourNodeId(null);
        setTourUiPageId(null);
        setTourUiDirective(null);
        setTourDbTable(tStep.dbTable || null);
        setTourDbColumn(tStep.dbColumn || null);
      } else if (tStep.stage === "mock") {
        setTourNodeId(null);
        setTourDbTable(null);
        setTourDbColumn(null);
        setTourUiPageId(null);
        setTourUiDirective(null);
        setTourMockDirective((prev) => ({
          tab: tStep.mockTab || "table",
          tableName: tStep.targetTable,
          querySql: tStep.demoQuerySql,
          queryNosql: tStep.demoQueryNosql,
          queryMode: activeEngine,
          runNonce: tStep.autoRunQuery ? (prev?.runNonce || 0) + 1 : prev?.runNonce,
        }));
      } else if (tStep.stage === "ui") {
        setTourNodeId(null);
        setTourDbTable(null);
        setTourDbColumn(null);
        setTourUiPageId(tStep.uiPageId || null);
        setTourUiDirective((prev) => ({
          viewMode: tStep.uiViewMode,
          pageId: tStep.uiPageId,
          componentId: tStep.uiComponentId,
          actionTrigger: tStep.uiActionTrigger || "highlight",
          nonce: (prev?.nonce || 0) + 1,
        }));
      } else {
        setTourNodeId(null);
        setTourDbTable(null);
        setTourDbColumn(null);
        setTourUiPageId(null);
        setTourUiDirective(null);
        setTourProjectDirective((prev) => ({
          tab: tStep.projectPlatformTab,
          fileCategory: tStep.projectFileCategory,
          openPath: tStep.projectOpenPath,
          nonce: (prev?.nonce || 0) + 1,
        }));
      }
    },
    [step, activeBpmnId, activeBpmnList, activeProject.id, activeEngine]
  );

  const handleApplyLiveTourQuery = useCallback(
    (sql: string, nosql: string, mode: DatabaseEngine) => {
      setStep("mock");
      setTourMockDirective((prev) => ({
        tab: "query",
        querySql: sql,
        queryNosql: nosql,
        queryMode: mode,
        runNonce: (prev?.runNonce || 0) + 1,
      }));
    },
    []
  );

  const openAiWith = (preset?: string) => {
    setAiPresetPrompt(preset);
    setAiOpen(true);
  };

  const openManageProject = () => {
    setEditProjName(activeProject.name);
    setEditProjDesc(activeProject.description);
    setManageProjectOpen(true);
  };

  const handleSaveProjectMeta = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = editProjName.trim();
    if (!trimmed) return;
    updateProject((p) => ({
      ...p,
      name: trimmed,
      description: editProjDesc.trim(),
    }));
    setManageProjectOpen(false);
    showNotice(`Proyek "${trimmed}" diperbarui.`);
  };

  const handleDuplicateProject = () => {
    const copy: StudioProject = {
      ...JSON.parse(JSON.stringify(activeProject)),
      id: `proj_${Date.now().toString(36)}`,
      name: `${activeProject.name} (Salinan)`,
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => [copy, ...prev]);
    setActiveProjectId(copy.id);
    setManageProjectOpen(false);
    showNotice(`Proyek berhasil diduplikasi.`);
  };

  const handleDeleteProject = () => {
    if (projects.length <= 1) return;
    const remaining = projects.filter((p) => p.id !== activeProject.id);
    setProjects(remaining);
    setActiveProjectId(remaining[0].id);
    setManageProjectOpen(false);
    showNotice(`Proyek "${activeProject.name}" dihapus.`);
  };

  const handleResetAllLocalData = () => {
    const fresh = createSeedProjects().map(normalizeProject);
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore storage errors
    }
    setProjects(fresh);
    setActiveProjectId(fresh[0].id);
    setStep("bpmn");
    setManageProjectOpen(false);
    showNotice("Semua data lokal dibersihkan & direset ke Blueprint 100 BPMN.");
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newProjectName.trim();
    if (!name) return;
    const starterDbml = `Table users {\n  id int [pk, increment]\n  full_name varchar(120) [not null]\n  email varchar(160) [unique, not null]\n}\n\nTable records {\n  id int [pk, increment]\n  user_id int [not null]\n  title varchar(160) [not null]\n  status varchar(32) [default: 'draft']\n  created_at timestamp [default: 'now()']\n}\n\nRef: records.user_id > users.id\n`;
    const schema = parseDbml(starterDbml);
    const created: StudioProject = {
      id: `proj_${Date.now().toString(36)}`,
      name,
      description: newProjectDesc.trim() || "Proyek sistem bisnis baru.",
      updatedAt: new Date().toISOString(),
      bpmn: {
        lanes: ["Pengguna", "Sistem"],
        nodes: [
          { id: "n1", type: "start", label: "Mulai", lane: "Pengguna", x: 90, y: 78 },
          { id: "n2", type: "task", label: "Input Data", lane: "Pengguna", x: 220, y: 70 },
          { id: "n3", type: "service", label: "Simpan & Validasi", lane: "Sistem", x: 420, y: 218 },
          { id: "n4", type: "datastore", label: "DB Records", lane: "Sistem", x: 630, y: 218 },
          { id: "n5", type: "end", label: "Selesai", lane: "Pengguna", x: 820, y: 78 },
        ],
        edges: [
          { id: "e1", from: "n1", to: "n2" },
          { id: "e2", from: "n2", to: "n3", label: "Kirim" },
          { id: "e3", from: "n3", to: "n4" },
          { id: "e4", from: "n4", to: "n5", label: "OK" },
        ],
      },
      dbml: starterDbml,
      erdPositions: {
        users: { x: 40, y: 40 },
        records: { x: 340, y: 40 },
      },
      mockSettings: { rowCount: 6, locale: "id", seed: Date.now() % 9999 },
      mockData: generateMockData(schema, { rowCount: 6, locale: "id", seed: 77 }),
      uiPages: [
        {
          id: "p_home",
          name: "Halaman Utama",
          route: "/",
          components: [
            { id: "c1", type: "navbar", title: name, subtitle: "Beranda · Data", width: "full", visible: true },
            { id: "c2", type: "stats", title: "Ringkasan", tableBinding: "records", width: "full", visible: true },
            { id: "c3", type: "table", title: "Daftar Records", tableBinding: "records", width: "full", visible: true },
          ],
        },
      ],
      projectConfig: {
        platform: "web-fullstack",
        platformTargets: ["web"],
        platformStacks: { web: "react-express" },
        folderPattern: "feature-based",
        testing: ["unit", "integration", "e2e", "db-migration"],
        coverageTarget: 80,
        security: ["jwt", "rbac", "validation", "owasp", "cors", "rate-limit", "env-vault"],
        gitFlow: "github-flow",
        cicd: "cloud-run",
        commitConvention: "conventional",
        versionScheme: "semver",
      },
      customFiles: [],
    };
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setStep("bpmn");
    setNewProjectName("");
    setNewProjectDesc("");
    setNewProjectOpen(false);
    showNotice(`Proyek "${name}" berhasil dibuat.`);
  };

  // Sync missing tables into mockData when navigating to Mock Data tab
  const goToStep = (target: StepId) => {
    if (target === "mock") {
      const missingTables = dbmlSchema.tables.filter(
        (t) => !(t.name in activeProject.mockData)
      );
      if (missingTables.length > 0) {
        const fresh = generateMockData(dbmlSchema, activeProject.mockSettings);
        const merged: MockDatasets = {};
        for (const t of dbmlSchema.tables) {
          merged[t.name] = activeProject.mockData[t.name] ?? fresh[t.name] ?? [];
        }
        updateProject((p) => ({ ...p, mockData: merged }));
      }
    }
    setStep(target);
  };

  const handleSyncDbmlFromBpmn = () => {
    const generated = bpmnListToDbml(activeBpmnList, activeProject.name);
    const parsed = parseDbml(generated);
    const generatedNosql = dbmlToNosqlJson(parsed, activeProject.name);
    const refreshedMock = generateMockData(parsed, activeProject.mockSettings);
    updateProject((p) => ({
      ...p,
      dbml: generated,
      nosqlSchema: generatedNosql,
      mockData: refreshedMock,
    }));
    setStep("dbml");
    showNotice(
      `Skema (${parsed.tables.length} entitas) disinkronkan dari ${activeBpmnList.length} diagram BPMN.`
    );
  };

  const handleSelectBpmnDiagram = (id: string) => {
    const found = activeBpmnList.find((b) => b.id === id);
    if (!found) return;
    updateProject((p) => ({ ...p, activeBpmnId: id, bpmn: found.diagram }));
  };

  const handleAddBpmnDiagram = (name: string) => {
    const newId = `bpmn_${Date.now().toString(36)}`;
    const starter: BpmnDiagram = {
      lanes: ["Pengguna", "Sistem"],
      nodes: [
        { id: "n1", type: "start", label: "Mulai", lane: "Pengguna", x: 80, y: 78 },
        { id: "n2", type: "task", label: name, lane: "Pengguna", x: 210, y: 70 },
        { id: "n3", type: "service", label: "Proses Otomatis", lane: "Sistem", x: 430, y: 218 },
        { id: "n4", type: "end", label: "Selesai", lane: "Pengguna", x: 700, y: 78 },
      ],
      edges: [
        { id: "e1", from: "n1", to: "n2" },
        { id: "e2", from: "n2", to: "n3", label: "Kirim" },
        { id: "e3", from: "n3", to: "n4", label: "OK" },
      ],
    };
    const item: BpmnDiagramItem = { id: newId, name, diagram: starter };
    updateProject((p) => ({
      ...p,
      bpmnDiagrams: [...activeBpmnList, item],
      activeBpmnId: newId,
      bpmn: starter,
    }));
    showNotice(`Diagram BPMN "${name}" ditambahkan.`);
  };

  const handleRenameBpmnDiagram = (id: string, name: string) => {
    updateProject((p) => ({
      ...p,
      bpmnDiagrams: activeBpmnList.map((b) => (b.id === id ? { ...b, name } : b)),
    }));
  };

  const handleDuplicateBpmnDiagram = (id: string) => {
    const src = activeBpmnList.find((b) => b.id === id);
    if (!src) return;
    const newId = `bpmn_${Date.now().toString(36)}`;
    const copy: BpmnDiagramItem = {
      id: newId,
      name: `${src.name} (Salinan)`,
      description: src.description,
      diagram: JSON.parse(JSON.stringify(src.diagram)) as BpmnDiagram,
    };
    updateProject((p) => ({
      ...p,
      bpmnDiagrams: [...activeBpmnList, copy],
      activeBpmnId: newId,
      bpmn: copy.diagram,
    }));
  };

  const handleDeleteBpmnDiagram = (id: string) => {
    if (activeBpmnList.length <= 1) return;
    const remaining = activeBpmnList.filter((b) => b.id !== id);
    const nextActive = remaining[0];
    updateProject((p) => ({
      ...p,
      bpmnDiagrams: remaining,
      activeBpmnId: nextActive.id,
      bpmn: nextActive.diagram,
    }));
  };

  const handleUpdateActiveBpmn = (next: BpmnDiagram) => {
    updateProject((p) => ({
      ...p,
      bpmn: next,
      bpmnDiagrams: activeBpmnList.map((b) =>
        b.id === activeBpmnId ? { ...b, diagram: next } : b
      ),
    }));
  };

  const handleChangeEngine = (nextEngine: DatabaseEngine) => {
    updateProject((p) => {
      let nextNosql = p.nosqlSchema;
      if (nextEngine === "nosql" && (!nextNosql || nextNosql === "{}")) {
        nextNosql = dbmlToNosqlJson(parseDbml(p.dbml), p.name);
      }
      return { ...p, dbEngine: nextEngine, nosqlSchema: nextNosql };
    });
    showNotice(`Mode database dialihkan ke ${nextEngine.toUpperCase()}.`);
  };

  const handleAddLiveRow = (
    table: string,
    row: Record<string, string | number | boolean | null>
  ) => {
    updateProject((p) => ({
      ...p,
      mockData: {
        ...p.mockData,
        [table]: [...(p.mockData[table] || []), row],
      },
    }));
  };

  const handleNextToMock = () => {
    const refreshed = generateMockData(dbmlSchema, activeProject.mockSettings);
    updateProject((p) => ({ ...p, mockData: refreshed }));
    setStep("mock");
    showNotice("Data mockup disinkronkan dengan skema DBML terbaru.");
  };

  const handleRegenerateMock = (override?: {
    rowCount?: number;
    locale?: "id" | "global";
    seed?: number;
  }) => {
    const nextSettings = {
      ...activeProject.mockSettings,
      ...override,
    };
    const nextData = generateMockData(dbmlSchema, nextSettings);
    updateProject((p) => ({
      ...p,
      mockSettings: nextSettings,
      mockData: nextData,
    }));
  };

  const handleUpdateMockCell = (
    table: string,
    rowIndex: number,
    col: string,
    value: string,
    colType?: string
  ) => {
    const coerced = coerceMockCellValue(value, colType);
    updateProject((p) => {
      const existing = p.mockData[table] || [];
      const nextRows = existing.map((row, idx) =>
        idx === rowIndex ? { ...row, [col]: coerced } : row
      );
      return { ...p, mockData: { ...p.mockData, [table]: nextRows } };
    });
  };

  const handleAddMockRow = (table: string) => {
    const tSchema = dbmlSchema.tables.find((t) => t.name === table);
    const cols = tSchema?.columns ?? [];
    updateProject((p) => {
      const existing = p.mockData[table] || [];
      const newRow = createBlankMockRow(cols, existing);
      return {
        ...p,
        mockData: { ...p.mockData, [table]: [...existing, newRow] },
      };
    });
  };

  const handleDeleteMockRow = (table: string, rowIndex: number) => {
    updateProject((p) => {
      const existing = p.mockData[table] || [];
      return {
        ...p,
        mockData: {
          ...p.mockData,
          [table]: existing.filter((_, idx) => idx !== rowIndex),
        },
      };
    });
  };

  const handleClearMockTable = (table: string) => {
    updateProject((p) => ({
      ...p,
      mockData: { ...p.mockData, [table]: [] },
    }));
    showNotice(`Baris tabel "${table}" dikosongkan.`);
  };

  const projectContext = useMemo(() => {
    return JSON.stringify(
      {
        projectName: activeProject.name,
        description: activeProject.description,
        activeStep: step,
        dbEngine: activeEngine,
        bpmnDiagrams: activeBpmnList.map((b) => ({
          name: b.name,
          nodes: b.diagram.nodes.length,
        })),
        lanes: activeBpmnDiagram.lanes,
        bpmnNodes: activeBpmnDiagram.nodes.map((n) => ({
          id: n.id,
          type: n.type,
          label: n.label,
          lane: n.lane,
        })),
        dbml: activeProject.dbml,
        nosqlSchema: activeEngine === "nosql" ? activeProject.nosqlSchema : undefined,
        dbObjects: (activeProject.dbObjects || [])
          .filter((o) => o.engine === activeEngine)
          .map((o) => `${o.type}:${o.name}`),
        uiPages: activeProject.uiPages.map((p) => ({
          name: p.name,
          route: p.route,
          components: p.components.length,
        })),
        projectConfig: activeProject.projectConfig,
      },
      null,
      2
    );
  }, [activeProject, activeEngine, activeBpmnList, activeBpmnDiagram, step]);

  const handleApplyStructured = (
    targetStep: StepId,
    data: Record<string, unknown>
  ): string | null => {
    if (targetStep === "bpmn" && Array.isArray(data.nodes)) {
      const nodes = data.nodes as BpmnNode[];
      const edges = Array.isArray(data.edges) ? (data.edges as BpmnEdge[]) : [];
      const lanes = Array.from(new Set(nodes.map((n) => n.lane || "Utama")));
      const nextDiag: BpmnDiagram = {
        lanes: lanes.length > 0 ? lanes : activeBpmnDiagram.lanes,
        nodes,
        edges,
      };
      updateProject((p) => ({
        ...p,
        bpmn: nextDiag,
        bpmnDiagrams: activeBpmnList.map((b) =>
          b.id === activeBpmnId ? { ...b, diagram: nextDiag } : b
        ),
      }));
      showNotice("Diagram BPMN diperbarui oleh AI.");
      return null;
    }

    if (targetStep === "dbml" && typeof data.dbml === "string") {
      const parsed = parseDbml(data.dbml);
      updateProject((p) => ({
        ...p,
        dbml: data.dbml as string,
        nosqlSchema: dbmlToNosqlJson(parsed, p.name),
        mockData: generateMockData(parsed, p.mockSettings),
      }));
      showNotice("Skema DBML & NoSQL diperbarui oleh AI.");
      return null;
    }

    if (
      targetStep === "mock" &&
      data.datasets &&
      typeof data.datasets === "object"
    ) {
      updateProject((p) => ({
        ...p,
        mockData: { ...p.mockData, ...(data.datasets as MockDatasets) },
      }));
      showNotice("Data mockup diperbarui oleh AI.");
      return null;
    }

    if (targetStep === "ui" && Array.isArray(data.uiComponents)) {
      const incoming = (data.uiComponents as UiReusableComponent[]).filter(
        (c) => c && typeof c.name === "string" && typeof c.baseHtml === "string"
      );
      if (incoming.length > 0) {
        updateProject((p) => {
          const existing = p.uiComponents || [];
          const normalized = incoming.map((c, idx) => ({
            ...c,
            id: c.id || `uic_ai_${Date.now().toString(36)}_${idx}`,
            props: Array.isArray(c.props) ? c.props : [],
            baseCss: typeof c.baseCss === "string" ? c.baseCss : "",
            baseTsx: typeof c.baseTsx === "string" ? c.baseTsx : "",
            documentation:
              typeof c.documentation === "string" ? c.documentation : c.description || "",
          }));
          return { ...p, uiComponents: [...normalized, ...existing] };
        });
        showNotice(`${incoming.length} komponen UI reusable & dokumentasi ditambahkan oleh AI.`);
        return null;
      }
    }

    if (targetStep === "ui" && Array.isArray(data.components)) {
      const nextPage: UiPage = {
        id: `ai_page_${Date.now().toString(36)}`,
        name: typeof data.pageName === "string" ? data.pageName : "Halaman AI",
        route: "/ai-layout",
        components: data.components as UiComponent[],
      };
      updateProject((p) => ({
        ...p,
        uiPages: [nextPage, ...p.uiPages],
      }));
      showNotice(`Halaman "${nextPage.name}" ditambahkan oleh AI.`);
      return null;
    }

    if (targetStep === "project" && data.config && typeof data.config === "object") {
      updateProject((p) => ({
        ...p,
        projectConfig: {
          ...p.projectConfig,
          ...(data.config as Partial<ProjectConfig>),
        },
      }));
      showNotice("Konfigurasi arsitektur proyek diterapkan oleh AI.");
      return null;
    }

    return "Format JSON dari AI belum sesuai dengan skema tahap ini. Coba ulangi prompt dengan lebih spesifik.";
  };

  return (
    <div className="h-[100dvh] flex flex-col bg-[#F7F8FA] overflow-hidden">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="h-12 sm:h-14 shrink-0 px-3 sm:px-5 2xl:px-7 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-2 sm:gap-5 lg:gap-8">
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            goToStep("bpmn");
          }}
          className="text-base sm:text-lg 2xl:text-[19px] font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Rangka
        </a>

        <nav
          aria-label={lang === "en" ? "System Design Stages" : "Tahap Perancangan Sistem"}
          className="hidden md:flex items-center gap-4 lg:gap-6 2xl:gap-8 h-full"
        >
          {STEPS.map((s) => {
            const active = step === s.id;
            return (
              <button
                key={s.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => goToStep(s.id)}
                className={`h-full px-1 text-[13px] lg:text-sm 2xl:text-[15px] font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "border-[#2563EB] text-[#0F172A]"
                    : "border-transparent text-[#64748B] hover:text-[#0F172A]"
                }`}
              >
                {t.steps[s.id]}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0 flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            data-testid="language-toggle"
            aria-label={t.header.switchLangAria}
            title={t.header.switchLangTitle}
            onClick={toggleLang}
            className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#334155] text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-[#2563EB] shrink-0" />
            <span className="font-mono uppercase">{lang}</span>
          </button>
          <button
            type="button"
            data-testid="theme-toggle"
            aria-label={darkMode ? t.header.toLightAria : t.header.toDarkAria}
            aria-pressed={darkMode}
            title={darkMode ? t.header.light : t.header.dark}
            onClick={() => setDarkMode((prev) => !prev)}
            className="h-8 sm:h-9 px-2 sm:px-2.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#F1F5F9] text-[#334155] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {darkMode ? (
              <Sun className="w-3.5 h-3.5 text-[#FBBF24]" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-[#475569]" />
            )}
            <span className="hidden lg:inline">{darkMode ? t.header.light : t.header.dark}</span>
          </button>
          <button
            type="button"
            onClick={() => openTourForCurrentStage("stage")}
            className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] text-[#047857] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            <span>{t.header.tour}</span>
          </button>
          <button
            type="button"
            onClick={() => openAiWith()}
            className="h-8 sm:h-9 px-2.5 sm:px-4 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.header.aiAssistant}</span>
            <span className="sm:hidden sr-only">AI</span>
          </button>
        </div>
      </header>

      {/* Mobile Step Nav — all 5 steps fit cleanly at 360px+ with zero clipping */}
      <nav
        aria-label={lang === "en" ? "Mobile Stage Navigation" : "Navigasi Tahap Mobile"}
        className="md:hidden h-10 shrink-0 px-1.5 border-b border-[#E2E8F0] bg-white grid grid-cols-5 items-center gap-1"
      >
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-current={step === s.id ? "page" : undefined}
            onClick={() => goToStep(s.id)}
            className={`h-7 px-1 text-[11.5px] font-medium rounded-md whitespace-nowrap text-center transition-colors ${
              step === s.id
                ? "bg-[#EFF6FF] text-[#1D4ED8]"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            {t.stepsShort[s.id]}
          </button>
        ))}
      </nav>

      {/* Workspace Context Bar with Project Management */}
      <div className="h-10 sm:h-11 shrink-0 px-3 sm:px-5 2xl:px-7 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <select
            aria-label={t.workspace.selectProjectAria}
            value={activeProject.id}
            onChange={(e) => setActiveProjectId(e.target.value)}
            className="h-7 px-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#E2E8F0] rounded-md min-w-0 flex-1 sm:flex-none sm:w-[220px] lg:w-[260px] 2xl:w-[320px] truncate"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={openManageProject}
            aria-label={t.workspace.manageProjectAria}
            title={t.workspace.manageProject}
            className="h-7 w-7 sm:w-auto sm:px-2 rounded-md border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#475569] flex items-center justify-center gap-1 whitespace-nowrap shrink-0"
          >
            <Pencil className="w-3 h-3 shrink-0" />
            <span className="hidden sm:inline">{t.workspace.manageProject}</span>
          </button>

          <span className="hidden lg:inline text-xs text-[#64748B] truncate max-w-[380px] 2xl:max-w-[680px] ml-1">
            {activeProject.description}
          </span>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {notice && (
            <span className="text-xs font-medium text-[#15803D] hidden md:inline whitespace-nowrap">
              {notice}
            </span>
          )}
          <button
            type="button"
            onClick={() => setNewProjectOpen(true)}
            className="h-7 px-2 sm:px-2.5 rounded-md border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] text-xs font-medium text-[#0F172A] flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <FolderPlus className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.workspace.newProject}</span>
            <span className="sm:hidden">{t.workspace.newProjectShort}</span>
          </button>
        </div>
      </div>

      {/* Main Active Stage */}
      <main className="flex-1 min-h-0 overflow-hidden">
        {step === "bpmn" && (
          <BpmnCanvas
            projectKey={activeProject.id}
            projectName={activeProject.name}
            diagrams={activeBpmnList}
            activeDiagramId={activeBpmnId}
            diagram={activeBpmnDiagram}
            tableNames={dbmlSchema.tables.map((t) => t.name)}
            uiPageRoutes={activeProject.uiPages.map((p) => p.route)}
            reusableComponents={activeProject.reusableComponents || []}
            onSelectDiagram={handleSelectBpmnDiagram}
            onAddDiagram={handleAddBpmnDiagram}
            onRenameDiagram={handleRenameBpmnDiagram}
            onDuplicateDiagram={handleDuplicateBpmnDiagram}
            onDeleteDiagram={handleDeleteBpmnDiagram}
            onChange={handleUpdateActiveBpmn}
            onChangeReusableComponents={(nextComps: BpmnReusableComponent[]) =>
              updateProject((p) => ({ ...p, reusableComponents: nextComps }))
            }
            onGenerateDbml={handleSyncDbmlFromBpmn}
            onRedirectUi={() => goToStep("ui")}
            onOpenAi={openAiWith}
            onStartGlobalTour={() => openTourForCurrentStage("stage")}
            externalTourNodeId={tourOpen ? tourNodeId : null}
          />
        )}

        {step === "dbml" && (
          <DbmlStudio
            engine={activeEngine}
            dbml={activeProject.dbml}
            nosqlSchema={activeProject.nosqlSchema || "{}"}
            dbObjects={activeProject.dbObjects || []}
            erdPositions={activeProject.erdPositions}
            onChangeEngine={handleChangeEngine}
            onChangeDbml={(nextDbml) =>
              updateProject((p) => ({ ...p, dbml: nextDbml }))
            }
            onChangeNosqlSchema={(nextNosql) =>
              updateProject((p) => ({ ...p, nosqlSchema: nextNosql }))
            }
            onChangePositions={(nextPos) =>
              updateProject((p) => ({ ...p, erdPositions: nextPos }))
            }
            onSyncFromBpmn={handleSyncDbmlFromBpmn}
            onNextToMock={handleNextToMock}
            onOpenAi={openAiWith}
            tourHighlightTable={tourOpen ? tourDbTable : null}
            tourHighlightColumn={tourOpen ? tourDbColumn : null}
          />
        )}

        {step === "mock" && (
          <MockDataStudio
            projectKey={activeProject.id}
            engine={activeEngine}
            schema={dbmlSchema}
            datasets={activeProject.mockData}
            dbObjects={activeProject.dbObjects || []}
            lastQuerySql={activeProject.lastQuerySql || ""}
            lastQueryNosql={activeProject.lastQueryNosql || ""}
            settings={activeProject.mockSettings}
            onUpdateSettings={(next) =>
              updateProject((p) => ({ ...p, mockSettings: next }))
            }
            onRegenerate={handleRegenerateMock}
            onReplaceDatasets={(nextData) =>
              updateProject((p) => ({ ...p, mockData: nextData }))
            }
            onUpdateCell={handleUpdateMockCell}
            onAddRow={handleAddMockRow}
            onDeleteRow={handleDeleteMockRow}
            onClearTable={handleClearMockTable}
            onChangeDbObjects={(nextObjs: DbProgrammableObject[]) =>
              updateProject((p) => ({ ...p, dbObjects: nextObjs }))
            }
            onChangeQuerySql={(q) =>
              updateProject((p) => ({ ...p, lastQuerySql: q }))
            }
            onChangeQueryNosql={(q) =>
              updateProject((p) => ({ ...p, lastQueryNosql: q }))
            }
            onChangeEngine={handleChangeEngine}
            onNextToUi={() => goToStep("ui")}
            onOpenAi={openAiWith}
            tourDirective={tourOpen ? tourMockDirective : null}
          />
        )}

        {step === "ui" && (
          <VisualAppStudio
            projectKey={activeProject.id}
            pages={activeProject.uiPages}
            schema={dbmlSchema}
            mockData={activeProject.mockData}
            uiComponents={
              activeProject.uiComponents ||
              createDefaultUiComponents(
                activeProject.name,
                dbmlSchema.tables.map((t) => t.name)
              )
            }
            styleConfig={activeProject.uiStyleConfig || DEFAULT_UI_STYLE_CONFIG}
            previewTheme={darkMode ? "dark" : "light"}
            onChangePages={(nextPages) =>
              updateProject((p) => ({ ...p, uiPages: nextPages }))
            }
            onChangeUiComponents={(nextComps: UiReusableComponent[]) =>
              updateProject((p) => ({ ...p, uiComponents: nextComps }))
            }
            onChangeStyleConfig={(nextStyle: UiStyleConfig) =>
              updateProject((p) => ({ ...p, uiStyleConfig: nextStyle }))
            }
            onAddLiveRow={handleAddLiveRow}
            onNextToProject={() => goToStep("project")}
            onOpenAi={openAiWith}
            tourPageId={tourOpen ? tourUiPageId : null}
            tourDirective={tourOpen ? tourUiDirective : null}
          />
        )}

        {step === "project" && (
          <ProjectArchitectStudio
            project={activeProject}
            schema={dbmlSchema}
            onChangeConfig={(nextCfg) =>
              updateProject((p) => ({ ...p, projectConfig: nextCfg }))
            }
            onChangeStyleConfig={(nextStyle: UiStyleConfig) =>
              updateProject((p) => ({ ...p, uiStyleConfig: nextStyle }))
            }
            onChangeCustomFiles={(nextFiles: GeneratedFile[]) =>
              updateProject((p) => ({ ...p, customFiles: nextFiles }))
            }
            onOpenAi={openAiWith}
            tourDirective={tourOpen ? tourProjectDirective : null}
          />
        )}
      </main>

      {/* AI Copilot & Provider Settings Slide-Over */}
      <AiAssistantDrawer
        open={aiOpen}
        step={step}
        initialTab={aiDrawerTab}
        initialPrompt={aiPresetPrompt}
        projectContext={projectContext}
        onClose={() => {
          setAiOpen(false);
          setAiDrawerTab("chat");
        }}
        onApplyStructured={handleApplyStructured}
        onSettingsUpdated={(nextSettings) => {
          setServerAiSettings(nextSettings);
          showNotice(t.workspace.aiSettingsApplied);
        }}
      />

      {/* Unified Multi-Stage Animated Story Tour & Dual TTS Overlay */}
      <StudioTourOverlay
        open={tourOpen}
        projectName={activeProject.name}
        activeStage={step}
        scope={tourScope}
        dbEngine={activeEngine}
        schema={dbmlSchema}
        dbObjects={activeProject.dbObjects || []}
        steps={tourSteps}
        customQuery={tourCustomQuery}
        ttsSettings={serverAiSettings.tts}
        onOpenTtsSettings={() => {
          setAiDrawerTab("settings");
          setAiOpen(true);
        }}
        onChangeScope={(nextScope) => {
          setTourStageAnchor(step);
          setTourScope(nextScope);
        }}
        onChangeCustomQuery={setTourCustomQuery}
        onApplyLiveQuery={handleApplyLiveTourQuery}
        onFocusStep={handleFocusTourStep}
        onJumpStage={(targetStage) => {
          clearTourHighlights();
          setStep(targetStage);
          setTourStageAnchor(targetStage);
        }}
        onRedirectUi={(route) => {
          const matched = activeProject.uiPages.find((p) => p.route === route);
          setStep("ui");
          setTourUiPageId(matched?.id || activeProject.uiPages[0]?.id || null);
        }}
        onClose={() => {
          setTourOpen(false);
          clearTourHighlights();
        }}
      />

      {/* Manage Active Project Modal (Rename, Edit Desc, Duplicate, Delete) */}
      {manageProjectOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.projectModals.manageTitle}
          className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveProjectMeta}
            className="bg-white border border-[#E2E8F0] rounded-xl w-full max-w-md p-6 shadow-xl space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                {t.projectModals.manageTitle}
              </h2>
              <p className="text-xs text-[#64748B] mt-1">
                {t.projectModals.manageSubtitle}
              </p>
            </div>
            <div>
              <label
                htmlFor="edit-proj-name"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                {t.projectModals.nameLabel}
              </label>
              <input
                id="edit-proj-name"
                type="text"
                required
                value={editProjName}
                onChange={(e) => setEditProjName(e.target.value)}
                className="w-full h-9 px-3 text-sm rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white"
              />
            </div>
            <div>
              <label
                htmlFor="edit-proj-desc"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                {t.projectModals.descLabel}
              </label>
              <textarea
                id="edit-proj-desc"
                rows={2}
                value={editProjDesc}
                onChange={(e) => setEditProjDesc(e.target.value)}
                className="w-full p-2.5 text-xs rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white"
              />
            </div>

            <div className="pt-2 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDuplicateProject}
                  className="h-8 px-3 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-medium text-[#334155] flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{t.projectModals.duplicateBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={projects.length <= 1}
                  onClick={handleDeleteProject}
                  className="h-8 px-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-medium text-[#DC2626] flex items-center gap-1 disabled:opacity-40"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.projectModals.deleteBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetAllLocalData}
                  className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[11px] font-medium text-[#475569] whitespace-nowrap"
                >
                  {lang === "en" ? "Reset Samples" : "Reset Contoh"}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setManageProjectOpen(false)}
                  className="h-8 px-3 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
                >
                  {t.projectModals.cancelBtn}
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
                >
                  {t.projectModals.saveBtn}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* New Project Modal */}
      {newProjectOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.projectModals.newTitle}
          className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCreateProject}
            className="bg-white border border-[#E2E8F0] rounded-xl w-full max-w-md p-6 shadow-xl space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                {t.projectModals.newTitle}
              </h2>
              <p className="text-xs text-[#64748B] mt-1">
                {t.projectModals.newSubtitle}
              </p>
            </div>
            <div>
              <label
                htmlFor="new-proj-name"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                {t.projectModals.nameLabel}
              </label>
              <input
                id="new-proj-name"
                type="text"
                required
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder={t.projectModals.newNamePlaceholder}
                className="w-full h-9 px-3 text-sm rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white"
              />
            </div>
            <div>
              <label
                htmlFor="new-proj-desc"
                className="block text-xs font-medium text-[#334155] mb-1"
              >
                {t.projectModals.descLabel}
              </label>
              <textarea
                id="new-proj-desc"
                rows={2}
                value={newProjectDesc}
                onChange={(e) => setNewProjectDesc(e.target.value)}
                placeholder={t.projectModals.newDescPlaceholder}
                className="w-full p-2.5 text-xs rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewProjectOpen(false)}
                className="h-9 px-4 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#475569] hover:bg-[#F8FAFC]"
              >
                {t.projectModals.cancelBtn}
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
              >
                {t.projectModals.createBtn}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* First-Visit Welcome & Language Selector */}
      <WelcomeLanguageModal
        open={showWelcome}
        initialLang={lang}
        onComplete={(selectedLang) => {
          completeWelcome(selectedLang);
          if (selectedLang === "en" && activeProject.mockSettings.locale === "id") {
            updateProject((p) => ({
              ...p,
              mockSettings: { ...p.mockSettings, locale: "global" },
            }));
          }
        }}
      />
    </div>
  );
}
