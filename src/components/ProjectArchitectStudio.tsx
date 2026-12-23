import React, { useEffect, useMemo, useState } from "react";
import { useI18n } from "../lib/i18nContext";
import JSZip from "jszip";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileText,
  FlaskConical,
  FolderGit2,
  FolderTree,
  GitBranch,
  Globe,
  Layers,
  Monitor,
  Plus,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  CicdOption,
  CssFramework,
  DbmlSchema,
  FolderPattern,
  FrontendFramework,
  GeneratedFile,
  GitFlowOption,
  PlatformScopeConfig,
  PlatformTarget,
  ProjectConfig,
  SecurityOption,
  StudioProject,
  TestingOption,
  UiStyleConfig,
} from "../types/studio";
import {
  generateProjectScaffold,
  PATTERN_LABELS,
} from "../lib/projectScaffold";
import {
  applyRecommendedProjectConfig,
  buildFolderPreviewTree,
  CICD_LABELS,
  computeBlueprintTraceability,
  deriveLegacyPlatformFocus,
  getDefaultPlatformCoverage,
  getDefaultPlatformSecurity,
  getDefaultPlatformSkills,
  getDefaultPlatformTesting,
  getPlatformRecommendations,
  getSecurityOptionsForPlatform,
  getTechOption,
  getTestingOptionsForPlatform,
  PLATFORM_TARGETS,
  PLATFORM_TECH_OPTIONS,
  resolvePlatformScopeConfig,
  resolvePlatformStacks,
  resolvePlatformTargets,
  updatePlatformScopeConfig,
} from "../lib/platformArchitecture";
import {
  AI_SKILL_CATEGORY_LABELS,
  generateArchitectureSpecMarkdown,
  getSkillFilePath,
  getSkillsForPlatform,
  resolveSelectedSkillIds,
  type AiSkillCategory,
} from "../lib/blueprintSkills";
import { CSS_FRAMEWORKS, DEFAULT_UI_STYLE_CONFIG } from "../lib/uiFrameworkStyles";
import { FRONTEND_FRAMEWORKS, resolveFrontendFramework } from "../lib/frontendFrameworks";
import {
  mapExtToMonacoLanguage,
  StudioMonacoEditor,
  type StudioAutocompleteContext,
} from "./StudioMonacoEditor";

export type ProjectFileCategory =
  | "all"
  | "platform"
  | "skills"
  | "db"
  | "auth"
  | "api"
  | "ui"
  | "devops";

export interface ProjectTourDirective {
  tab?: PlatformTarget | "release";
  fileCategory?: ProjectFileCategory;
  openPath?: string;
  nonce?: number;
}

interface ProjectArchitectStudioProps {
  project: StudioProject;
  schema: DbmlSchema;
  onChangeConfig: (next: ProjectConfig) => void;
  onChangeStyleConfig: (next: UiStyleConfig) => void;
  onChangeCustomFiles: (next: GeneratedFile[]) => void;
  onOpenAi: (presetPrompt?: string) => void;
  tourDirective?: ProjectTourDirective | null;
}

const PLATFORM_ICON_MAP: Record<
  PlatformTarget,
  React.ComponentType<{ className?: string }>
> = {
  web: Globe,
  mobile: Smartphone,
  desktop: Monitor,
};

export function ProjectArchitectStudio({
  project,
  schema,
  onChangeConfig,
  onChangeStyleConfig,
  onChangeCustomFiles,
  onOpenAi,
  tourDirective,
}: ProjectArchitectStudioProps) {
  const { t } = useI18n();
  const cfg = project.projectConfig;
  const dbEngine = project.dbEngine || "sql";
  const styleCfg = project.uiStyleConfig || DEFAULT_UI_STYLE_CONFIG;
  const frontendFwId = resolveFrontendFramework(styleCfg);
  const frontendMeta = FRONTEND_FRAMEWORKS[frontendFwId];
  const cssMeta = CSS_FRAMEWORKS[styleCfg.framework];

  const activeTargets = useMemo(() => resolvePlatformTargets(cfg), [cfg]);
  const activeStacks = useMemo(
    () => resolvePlatformStacks(cfg, styleCfg),
    [cfg, styleCfg]
  );
  const recommendations = useMemo(
    () => getPlatformRecommendations(activeTargets, activeStacks, dbEngine),
    [activeTargets, activeStacks, dbEngine]
  );
  const selectedSkillIds = useMemo(
    () => resolveSelectedSkillIds(cfg, dbEngine),
    [cfg, dbEngine]
  );
  const traceReport = useMemo(
    () => computeBlueprintTraceability(project, schema),
    [project, schema]
  );

  const customFiles = project.customFiles || [];
  const files = useMemo(
    () => generateProjectScaffold(project, schema),
    [project, schema]
  );

  const [scopeTab, setScopeTab] = useState<PlatformTarget | "release">(
    () => activeTargets[0] || "web"
  );
  const [selectedPath, setSelectedPath] = useState<string>("README.md");
  const [copiedTree, setCopiedTree] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [showAddFile, setShowAddFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState("");
  const [editingFile, setEditingFile] = useState(false);
  const [skillCategory, setSkillCategory] = useState<AiSkillCategory | "all">("all");
  const [fileCategory, setFileCategory] = useState<ProjectFileCategory>("all");
  const [mobilePane, setMobilePane] = useState<"config" | "files" | "editor">("config");

  // Keep active scope tab valid when platforms are toggled
  useEffect(() => {
    if (scopeTab !== "release" && !activeTargets.includes(scopeTab)) {
      setScopeTab(activeTargets[0] || "release");
    }
  }, [activeTargets, scopeTab]);

  // Apply live tour directives (switching platform scope tab & file filter)
  useEffect(() => {
    if (!tourDirective) return;
    if (tourDirective.tab) {
      if (tourDirective.tab === "release" || activeTargets.includes(tourDirective.tab)) {
        setScopeTab(tourDirective.tab);
      } else {
        setScopeTab(activeTargets[0] || "release");
      }
    }
    if (tourDirective.fileCategory) {
      setFileCategory(tourDirective.fileCategory);
    }
    if (tourDirective.openPath && files.some((f) => f.path === tourDirective.openPath)) {
      setSelectedPath(tourDirective.openPath);
      setEditingFile(false);
    }
  }, [tourDirective, activeTargets, files]);

  const matchCategory = (path: string, cat: ProjectFileCategory) => {
    if (cat === "all") return true;
    if (cat === "platform")
      return (
        path.startsWith("apps/") ||
        path.startsWith("packages/shared-contracts/") ||
        path.startsWith("docs/platforms/") ||
        path === "capacitor.config.ts"
      );
    if (cat === "skills")
      return path === "AGENTS.md" || path.startsWith(".ai/");
    if (cat === "db") return path.startsWith("database/");
    if (cat === "auth")
      return (
        path.includes("/auth/") ||
        path.includes("LoginPage") ||
        path.includes("RegisterPage") ||
        path.includes("auth_seed") ||
        path.includes("auth_tables")
      );
    if (cat === "api")
      return (
        path.startsWith("src/backend/routes/") ||
        path === "src/backend/server.ts" ||
        path === "docs/API_SPEC.md"
      );
    if (cat === "ui")
      return (
        path.startsWith("src/components/") ||
        path.startsWith("components/") ||
        path.startsWith("src/lib/components/") ||
        path.startsWith("src/app/") ||
        path.startsWith("src/routes/") ||
        path.startsWith("docs/components/") ||
        path.startsWith("design/") ||
        path.startsWith("src/styles/") ||
        path.startsWith("src/pages/") ||
        path.startsWith("pages/") ||
        path === "app.vue" ||
        path === "next.config.ts" ||
        path === "nuxt.config.ts" ||
        path === "svelte.config.js" ||
        path === "astro.config.mjs" ||
        path === "angular.json" ||
        path === "vite.config.ts"
      );
    return (
      path.startsWith(".github/") ||
      path.startsWith("tests/") ||
      path === "Dockerfile" ||
      path === "docker-compose.yml" ||
      path === ".gitlab-ci.yml" ||
      path === "package.json" ||
      path === "docs/DEPLOYMENT.md" ||
      path === "docs/ARCHITECTURE_SPEC.md" ||
      path === "SECURITY.md" ||
      path === "CONTRIBUTING.md"
    );
  };

  const filteredFiles = useMemo(
    () => files.filter((f) => matchCategory(f.path, fileCategory)),
    [files, fileCategory]
  );

  useEffect(() => {
    if (!files.some((f) => f.path === selectedPath)) {
      setSelectedPath(
        files.find((f) => f.path === "README.md")?.path || files[0]?.path || ""
      );
      setEditingFile(false);
    }
  }, [project.id, project.dbEngine, files, selectedPath]);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];
  const isCustomActive = Boolean(
    activeFile && customFiles.some((f) => f.path === activeFile.path)
  );

  const sampleEntity = schema.tables[0]?.name || "orders";

  const activePlatform: PlatformTarget | null =
    scopeTab === "release" ? null : scopeTab;

  const activePlatformScope: PlatformScopeConfig | null = useMemo(
    () =>
      activePlatform
        ? resolvePlatformScopeConfig(cfg, activePlatform, styleCfg, dbEngine)
        : null,
    [activePlatform, cfg, styleCfg, dbEngine]
  );

  const activeTechMeta = useMemo(
    () =>
      activePlatform && activePlatformScope
        ? getTechOption(activePlatform, activePlatformScope.stack)
        : null,
    [activePlatform, activePlatformScope]
  );

  const scopedTestingOptions = useMemo(
    () =>
      activePlatform && activePlatformScope
        ? getTestingOptionsForPlatform(activePlatform, activePlatformScope.stack)
        : [],
    [activePlatform, activePlatformScope]
  );

  const scopedSecurityOptions = useMemo(
    () =>
      activePlatform && activePlatformScope
        ? getSecurityOptionsForPlatform(activePlatform, activePlatformScope.stack)
        : [],
    [activePlatform, activePlatformScope]
  );

  const scopedFolderTree = useMemo(
    () =>
      activePlatform && activePlatformScope
        ? buildFolderPreviewTree(
            activePlatform,
            activePlatformScope.stack,
            activePlatformScope.folderPattern,
            sampleEntity
          )
        : [],
    [activePlatform, activePlatformScope, sampleEntity]
  );

  const platformSkillsCatalog = useMemo(
    () =>
      activePlatform && activePlatformScope
        ? getSkillsForPlatform(activePlatform, activePlatformScope.stack)
        : [],
    [activePlatform, activePlatformScope]
  );

  const visibleSkills = useMemo(
    () =>
      skillCategory === "all"
        ? platformSkillsCatalog
        : platformSkillsCatalog.filter((s) => s.category === skillCategory),
    [platformSkillsCatalog, skillCategory]
  );

  const projectAutocomplete: StudioAutocompleteContext = useMemo(() => {
    const columnsByTable: Record<string, string[]> = {};
    for (const t of schema.tables)
      columnsByTable[t.name] = t.columns.map((c) => c.name);
    return {
      kind: "project",
      tables: schema.tables.map((t) => t.name),
      columnsByTable,
      routes: project.uiPages.map((p) => p.route),
      filePaths: files.map((f) => f.path),
      bpmnNames: (project.bpmnDiagrams || []).map((b) => b.name),
      objectNames: (project.dbObjects || []).map((o) => o.name),
    };
  }, [schema.tables, project.uiPages, project.bpmnDiagrams, project.dbObjects, files]);

  // Toggle platform target (keep at least 1 active) and keep platformConfigs synced
  const togglePlatformTarget = (target: PlatformTarget) => {
    const exists = activeTargets.includes(target);
    if (exists && activeTargets.length === 1) return;
    const nextTargets = exists
      ? activeTargets.filter((t) => t !== target)
      : [...activeTargets, target];
    const orderedTargets = PLATFORM_TARGETS.map((p) => p.id).filter((id) =>
      nextTargets.includes(id)
    );

    const nextConfigs: Partial<Record<PlatformTarget, PlatformScopeConfig>> = {};
    const nextStacks: Partial<Record<PlatformTarget, string>> = {};
    const mergedTesting = new Set<TestingOption>();
    const mergedSecurity = new Set<SecurityOption>();
    const mergedSkills = new Set<string>();
    let totalCov = 0;

    for (const t of orderedTargets) {
      const sc = resolvePlatformScopeConfig(cfg, t, styleCfg, dbEngine);
      nextConfigs[t] = sc;
      nextStacks[t] = sc.stack;
      sc.testing.forEach((x) => mergedTesting.add(x));
      sc.security.forEach((x) => mergedSecurity.add(x));
      sc.aiSkills.forEach((x) => mergedSkills.add(x));
      totalCov += sc.coverageTarget;
    }

    const fullStacks: Record<PlatformTarget, string> = {
      web: nextStacks.web || activeStacks.web,
      mobile: nextStacks.mobile || activeStacks.mobile,
      desktop: nextStacks.desktop || activeStacks.desktop,
    };
    const nextRec = getPlatformRecommendations(orderedTargets, fullStacks, dbEngine);

    onChangeConfig({
      ...cfg,
      platform: deriveLegacyPlatformFocus(orderedTargets, fullStacks),
      platformTargets: orderedTargets,
      platformStacks: nextStacks,
      platformConfigs: nextConfigs,
      folderPattern: nextConfigs[orderedTargets[0]]?.folderPattern || cfg.folderPattern,
      testing: Array.from(mergedTesting),
      security: Array.from(mergedSecurity),
      coverageTarget: Math.round(totalCov / Math.max(1, orderedTargets.length)),
      aiSkills: Array.from(mergedSkills),
      cicd:
        orderedTargets.includes("desktop") && cfg.cicd === "cloud-run"
          ? "multi-os-release"
          : !orderedTargets.includes("desktop") && cfg.cicd === "multi-os-release"
          ? nextRec.recommendedCicd
          : orderedTargets.length === 1 && orderedTargets[0] === "mobile"
          ? "eas-fastlane"
          : cfg.cicd,
    });

    if (!exists) {
      setScopeTab(target);
    }
  };

  const patchActivePlatform = (patch: Partial<PlatformScopeConfig>) => {
    if (!activePlatform) return;
    const nextCfg = updatePlatformScopeConfig(
      cfg,
      activePlatform,
      patch,
      styleCfg,
      dbEngine
    );
    onChangeConfig(nextCfg);
  };

  const handleSelectPlatformStack = (platform: PlatformTarget, stackId: string) => {
    const meta = getTechOption(platform, stackId);
    const nextTesting = getDefaultPlatformTesting(platform, stackId, dbEngine);
    const nextSecurity = getDefaultPlatformSecurity(platform);
    const nextSkills = getDefaultPlatformSkills(platform, stackId);

    const nextCfg = updatePlatformScopeConfig(
      cfg,
      platform,
      {
        stack: stackId,
        folderPattern: meta.defaultPattern,
        testing: nextTesting,
        security: nextSecurity,
        aiSkills: nextSkills,
      },
      styleCfg,
      dbEngine
    );
    onChangeConfig(nextCfg);

    if (platform === "web" && meta.linkedFrontendFramework && meta.linkedFrontendFramework !== frontendFwId) {
      onChangeStyleConfig({
        ...styleCfg,
        frontendFramework: meta.linkedFrontendFramework,
      });
    }
  };

  const handleApplyAllRecommendations = () => {
    const { config: nextCfg, nextFrontendFramework } = applyRecommendedProjectConfig(
      cfg,
      styleCfg,
      dbEngine
    );
    onChangeConfig(nextCfg);
    if (nextFrontendFramework && nextFrontendFramework !== frontendFwId) {
      onChangeStyleConfig({
        ...styleCfg,
        frontendFramework: nextFrontendFramework,
      });
    }
  };

  const toggleScopedTesting = (id: TestingOption) => {
    if (!activePlatformScope) return;
    const exists = activePlatformScope.testing.includes(id);
    const next = exists
      ? activePlatformScope.testing.filter((x) => x !== id)
      : [...activePlatformScope.testing, id];
    patchActivePlatform({ testing: next });
  };

  const toggleScopedSecurity = (id: SecurityOption) => {
    if (!activePlatformScope) return;
    const exists = activePlatformScope.security.includes(id);
    const next = exists
      ? activePlatformScope.security.filter((x) => x !== id)
      : [...activePlatformScope.security, id];
    patchActivePlatform({ security: next });
  };

  const toggleScopedSkill = (skillId: string) => {
    if (!activePlatformScope) return;
    const exists = activePlatformScope.aiSkills.includes(skillId);
    const next = exists
      ? activePlatformScope.aiSkills.filter((x) => x !== skillId)
      : [...activePlatformScope.aiSkills, skillId];
    patchActivePlatform({ aiSkills: next });
  };

  const handleOpenSkillFile = (skillId: string) => {
    if (!activePlatformScope) return;
    const skill = platformSkillsCatalog.find((s) => s.id === skillId);
    if (!skill) return;
    const targetPath = getSkillFilePath(skill);
    if (!activePlatformScope.aiSkills.includes(skillId)) {
      patchActivePlatform({ aiSkills: [...activePlatformScope.aiSkills, skillId] });
    }
    setFileCategory("skills");
    setSelectedPath(targetPath);
    setEditingFile(false);
    setMobilePane("editor");
  };

  const handleAddFile = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFilePath.trim().replace(/^\/+/, "");
    if (!clean) return;
    const ext = clean.split(".").pop() || "txt";
    const exists = customFiles.some((f) => f.path === clean);
    if (!exists) {
      onChangeCustomFiles([
        ...customFiles,
        {
          path: clean,
          language: ext,
          content: `// File kustom: ${clean}\n`,
        },
      ]);
    }
    setSelectedPath(clean);
    setNewFilePath("");
    setShowAddFile(false);
    setEditingFile(true);
    setMobilePane("editor");
  };

  const handleSaveFileEdit = (content: string) => {
    if (!activeFile) return;
    const exists = customFiles.some((f) => f.path === activeFile.path);
    const next = exists
      ? customFiles.map((f) =>
          f.path === activeFile.path ? { ...f, content } : f
        )
      : [...customFiles, { ...activeFile, content }];
    onChangeCustomFiles(next);
  };

  const handleDeleteOrRevertFile = () => {
    if (!activeFile) return;
    onChangeCustomFiles(customFiles.filter((f) => f.path !== activeFile.path));
    setEditingFile(false);
  };

  const handleCopyTree = async () => {
    const treeText = files.map((f) => f.path).join("\n");
    try {
      await navigator.clipboard.writeText(treeText);
      setCopiedTree(true);
      setTimeout(() => setCopiedTree(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadSpecMd = () => {
    const md = generateArchitectureSpecMarkdown(project, schema);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug =
      project.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "rangka-spec";
    a.href = url;
    a.download = `${slug}-architecture-spec.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      const zip = new JSZip();
      for (const file of files) {
        zip.file(file.path, file.content);
      }
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug =
        project.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "rangka-blueprint";
      a.href = url;
      a.download = `${slug}-blueprint-complete.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#F7F8FA]">
      {/* Top Toolbar */}
      <div className="min-h-11 px-3 sm:px-4 py-1.5 sm:py-0 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-2 sm:gap-3 overflow-x-auto shrink-0">
        <div className="flex items-center gap-2 sm:gap-2.5 text-xs text-[#64748B] tabular-nums whitespace-nowrap shrink-0">
          <span className="font-medium text-[#0F172A]">{files.length} {t.studio.projectFilesCount}</span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="hidden sm:inline">
            {activeTargets
              .map((tgt) => (tgt === "web" ? "Web" : tgt === "mobile" ? "Mobile" : "Desktop"))
              .join(" + ")}
          </span>
          <span aria-hidden="true">·</span>
          <span
            className={
              traceReport.warnChecks === 0
                ? "text-[#15803D] font-medium"
                : "text-[#B45309] font-medium"
            }
          >
            {traceReport.passedChecks}/{traceReport.totalChecks} {t.studio.projectAuditLabel}
          </span>
          <span aria-hidden="true" className="hidden md:inline">·</span>
          <span className="hidden md:inline">{selectedSkillIds.length} {t.studio.projectSkillsLabel}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              onOpenAi(
                `Audit arsitektur per-platform (${activeTargets.join(", ")}), rekomendasi teknologi base, keamanan OWASP/MASVS/IPC, dan skill AI untuk proyek ini.`
              )
            }
            className="hidden sm:flex h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:border-[#2563EB]/40 text-xs font-medium text-[#2563EB] whitespace-nowrap items-center"
          >
            {t.studio.projectAiAdvice}
          </button>
          <button
            type="button"
            onClick={handleCopyTree}
            aria-label={t.studio.projectCopyTree}
            className="h-7 px-2 sm:px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#475569] flex items-center gap-1 whitespace-nowrap"
          >
            {copiedTree ? (
              <Check className="w-3.5 h-3.5 text-[#16A34A]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span className="hidden md:inline">{copiedTree ? t.studio.projectCopied : t.studio.projectCopyTree}</span>
          </button>
          <button
            type="button"
            data-testid="download-spec-md"
            onClick={handleDownloadSpecMd}
            className="h-7 px-2 sm:px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#334155] flex items-center gap-1 whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Spec .md</span>
          </button>
          <button
            type="button"
            disabled={zipping}
            onClick={handleDownloadZip}
            className="h-7 px-2.5 sm:px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{zipping ? t.studio.projectPreparingZip : t.studio.projectDownloadZip}</span>
            <span className="sm:hidden">{zipping ? "..." : ".zip"}</span>
          </button>
        </div>
      </div>

      {/* Mobile Pane Switcher — gives Konfigurasi / File / Editor full height on phones */}
      <div
        role="tablist"
        aria-label="Panel Proyek Mobile"
        className="lg:hidden h-10 shrink-0 px-2 border-b border-[#E2E8F0] bg-white grid grid-cols-3 items-center gap-1"
      >
        {(
          [
            { id: "config", label: t.studio.projectConfigTab },
            { id: "files", label: `${t.studio.projectFilesTab} (${files.length})` },
            { id: "editor", label: t.studio.projectEditorTab },
          ] as const
        ).map((pane) => (
          <button
            key={pane.id}
            type="button"
            role="tab"
            aria-selected={mobilePane === pane.id}
            onClick={() => setMobilePane(pane.id)}
            className={`h-7 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
              mobilePane === pane.id
                ? "bg-[#EFF6FF] text-[#1D4ED8] font-semibold"
                : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            {pane.label}
          </button>
        ))}
      </div>

      {/* Main 3-column workbench */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Platform checklist + Tabbed Independent Scope Configurator */}
        <section
          className={`${
            mobilePane === "config" ? "flex" : "hidden"
          } lg:flex lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-white flex-col min-h-0`}
        >
          {/* Compact Platform Checklist Header */}
          <div className="px-4 pt-3.5 pb-3 border-b border-[#E2E8F0] space-y-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>{t.studio.projectActivePlatforms}</span>
              </h2>
              <button
                type="button"
                data-testid="apply-platform-recommendations"
                onClick={handleApplyAllRecommendations}
                className="text-[11px] font-medium text-[#2563EB] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3 h-3" />
                <span>{t.studio.projectApplyOptimal}</span>
              </button>
            </div>

            <div
              className="grid grid-cols-3 gap-1.5"
              role="group"
              aria-label="Checklist platform target"
            >
              {PLATFORM_TARGETS.map((plat) => {
                const checked = activeTargets.includes(plat.id);
                const isLast = checked && activeTargets.length === 1;
                const Icon = PLATFORM_ICON_MAP[plat.id];
                return (
                  <label
                    key={plat.id}
                    className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-md border cursor-pointer transition-colors ${
                      checked
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-white"
                    } ${isLast ? "opacity-90 cursor-not-allowed" : ""}`}
                    title={isLast ? "Minimal satu platform harus dipilih" : plat.tagline}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-xs font-medium truncate">
                        {plat.shortLabel}
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      data-testid={`platform-check-${plat.id}`}
                      checked={checked}
                      disabled={isLast}
                      onChange={() => togglePlatformTarget(plat.id)}
                      className="accent-[#2563EB] w-3.5 h-3.5 shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Scope Tab Strip (Web | Mobile | Desktop | Rilis & Audit) */}
          <div
            role="tablist"
            aria-label="Scope konfigurasi per platform"
            className="flex items-center border-b border-[#E2E8F0] bg-[#F8FAFC] px-2 overflow-x-auto shrink-0"
          >
            {activeTargets.map((t) => {
              const Icon = PLATFORM_ICON_MAP[t];
              const isSelected = scopeTab === t;
              const label =
                t === "web" ? "Web" : t === "mobile" ? "Mobile" : "Desktop";
              return (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`scope-tab-${t}`}
                  onClick={() => {
                    setScopeTab(t);
                    setSkillCategory("all");
                  }}
                  className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isSelected
                      ? "border-[#2563EB] text-[#2563EB] bg-white"
                      : "border-transparent text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
            <button
              type="button"
              role="tab"
              aria-selected={scopeTab === "release"}
              data-testid="scope-tab-release"
              onClick={() => setScopeTab("release")}
              className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                scopeTab === "release"
                  ? "border-[#2563EB] text-[#2563EB] bg-white"
                  : "border-transparent text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Rilis &amp; Audit</span>
            </button>
          </div>

          {/* Scrollable Tab Body */}
          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {activePlatform && activePlatformScope && activeTechMeta ? (
              <div
                data-testid={`platform-scope-${activePlatform}`}
                className="space-y-5"
              >
                {/* Quiet scope identity header */}
                <div className="text-[11px] text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-0.5 pb-2 border-b border-[#E2E8F0]">
                  <span className="font-semibold text-[#0F172A]">
                    Scope {activePlatform === "web" ? "Web" : activePlatform === "mobile" ? "Mobile" : "Desktop"}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{activeTechMeta.language}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Target {activePlatformScope.coverageTarget}%
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {activePlatformScope.aiSkills.length} skill AI
                  </span>
                </div>

                {/* 1. Teknologi Base inside this platform scope */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#0F172A]">
                      1. Teknologi Base ({activeTechMeta.shortLabel})
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        const docPath = `docs/platforms/${activePlatform.toUpperCase()}_ARCHITECTURE.md`;
                        setFileCategory("platform");
                        setSelectedPath(docPath);
                        setMobilePane("editor");
                      }}
                      className="text-[11px] font-medium text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      Lihat Dokumen
                    </button>
                  </div>

                  <select
                    aria-label={`Teknologi base ${activePlatform}`}
                    data-testid={`platform-stack-${activePlatform}`}
                    value={activePlatformScope.stack}
                    onChange={(e) =>
                      handleSelectPlatformStack(activePlatform, e.target.value)
                    }
                    className="w-full h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                  >
                    {PLATFORM_TECH_OPTIONS[activePlatform].map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                        {opt.id === recommendations.recommendedStacks[activePlatform]
                          ? " (Disarankan)"
                          : ""}
                      </option>
                    ))}
                  </select>

                  <p className="text-[11px] text-[#475569] leading-relaxed">
                    <strong className="font-medium text-[#0F172A]">Cocok untuk:</strong>{" "}
                    {activeTechMeta.bestFor}.{" "}
                    <span className="text-[#64748B]">
                      Output: <span className="font-mono">{activeTechMeta.buildOutputs}</span>
                    </span>
                  </p>

                  {activePlatformScope.stack !==
                    recommendations.recommendedStacks[activePlatform] && (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#1D4ED8]">
                      <span>
                        Saran sinergi:{" "}
                        {
                          getTechOption(
                            activePlatform,
                            recommendations.recommendedStacks[activePlatform]
                          ).shortLabel
                        }
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleSelectPlatformStack(
                            activePlatform,
                            recommendations.recommendedStacks[activePlatform]
                          )
                        }
                        className="font-medium underline whitespace-nowrap"
                      >
                        Pakai
                      </button>
                    </div>
                  )}

                  {activeTargets
                    .filter(
                      (other) =>
                        other !== activePlatform && activeTechMeta.synergyWith?.[other]
                    )
                    .slice(0, 1)
                    .map((other) => (
                      <p key={other} className="text-[11px] text-[#15803D] leading-snug">
                        Sinergi {other.toUpperCase()}: {activeTechMeta.synergyWith?.[other]}
                      </p>
                    ))}

                  {activePlatform === "web" && (
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0]">
                      <div>
                        <label
                          htmlFor="cfg-frontend-fw"
                          className="block text-[10.5px] font-medium text-[#475569] mb-1"
                        >
                          Frontend Framework
                        </label>
                        <select
                          id="cfg-frontend-fw"
                          data-testid="project-frontend-framework-select"
                          value={frontendFwId}
                          onChange={(e) =>
                            onChangeStyleConfig({
                              ...styleCfg,
                              frontendFramework: e.target.value as FrontendFramework,
                            })
                          }
                          className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                        >
                          {(Object.keys(FRONTEND_FRAMEWORKS) as FrontendFramework[]).map(
                            (k) => (
                              <option key={k} value={k}>
                                {FRONTEND_FRAMEWORKS[k].label}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="cfg-css-fw"
                          className="block text-[10.5px] font-medium text-[#475569] mb-1"
                        >
                          CSS Framework
                        </label>
                        <select
                          id="cfg-css-fw"
                          data-testid="project-css-framework-select"
                          value={styleCfg.framework}
                          onChange={(e) =>
                            onChangeStyleConfig({
                              ...styleCfg,
                              framework: e.target.value as CssFramework,
                            })
                          }
                          className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                        >
                          {(Object.keys(CSS_FRAMEWORKS) as CssFramework[]).map((k) => (
                            <option key={k} value={k}>
                              {CSS_FRAMEWORKS[k].shortLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. Pola Folder scoped to this platform + live tree preview */}
                <div className="space-y-2.5 pt-3 border-t border-[#E2E8F0]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                      <FolderGit2 className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>2. Pola Folder ({activeTechMeta.shortLabel})</span>
                    </h3>
                  </div>
                  <p className="text-[11px] text-[#64748B] leading-snug">
                    {activeTechMeta.patternTip}
                  </p>
                  <div className="space-y-1.5">
                    {(Object.keys(PATTERN_LABELS) as FolderPattern[]).map((k) => {
                      const isRec = activeTechMeta.recommendedPatterns.includes(k);
                      const checked = activePlatformScope.folderPattern === k;
                      return (
                        <label
                          key={k}
                          className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                            checked
                              ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8] font-medium"
                              : "border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#334155]"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="radio"
                              name={`folderPattern-${activePlatform}`}
                              data-testid={`folder-pattern-${activePlatform}-${k}`}
                              checked={checked}
                              onChange={() => patchActivePlatform({ folderPattern: k })}
                              className="accent-[#2563EB] shrink-0"
                            />
                            <span className="truncate">{PATTERN_LABELS[k]}</span>
                          </span>
                          {isRec && (
                            <span className="text-[10px] font-medium text-[#15803D] whitespace-nowrap shrink-0">
                              Saran
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>

                  {/* Live Folder Tree Preview */}
                  <div
                    data-testid={`folder-preview-${activePlatform}`}
                    className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 space-y-1"
                  >
                    <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#475569]">
                      <FolderTree className="w-3 h-3 text-[#2563EB]" />
                      <span>Preview Struktur ({sampleEntity})</span>
                    </div>
                    <pre className="text-[10.5px] leading-relaxed font-mono text-[#334155] overflow-x-auto">
                      {scopedFolderTree.join("\n")}
                    </pre>
                  </div>
                </div>

                {/* 3. Strategi Testing scoped to this platform & stack */}
                <div className="space-y-2 pt-3 border-t border-[#E2E8F0]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                      <FlaskConical className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>3. Strategi Testing</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        patchActivePlatform({
                          testing: getDefaultPlatformTesting(
                            activePlatform,
                            activePlatformScope.stack,
                            dbEngine
                          ),
                          coverageTarget: getDefaultPlatformCoverage(activePlatform),
                        })
                      }
                      className="text-[11px] font-medium text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      Pilih Saran
                    </button>
                  </div>
                  <div className="space-y-1">
                    {scopedTestingOptions.map((opt) => (
                      <label
                        key={opt.id}
                        className="flex items-start gap-2.5 px-2 py-1.5 rounded-md hover:bg-[#F8FAFC] text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          data-testid={`test-opt-${activePlatform}-${opt.id}`}
                          checked={activePlatformScope.testing.includes(opt.id)}
                          onChange={() => toggleScopedTesting(opt.id)}
                          className="accent-[#2563EB] rounded mt-0.5 shrink-0"
                        />
                        <span className="min-w-0">
                          <span className="font-medium text-[#0F172A] block">
                            {opt.label}
                          </span>
                          <span className="block text-[10.5px] text-[#64748B]">
                            {opt.description}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                  <div className="pt-1.5">
                    <div className="flex items-center justify-between text-xs text-[#475569] mb-1">
                      <span>Target Coverage {activePlatform.toUpperCase()}</span>
                      <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                        {activePlatformScope.coverageTarget}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={95}
                      step={5}
                      aria-label={`Target coverage testing ${activePlatform}`}
                      data-testid={`coverage-slider-${activePlatform}`}
                      value={activePlatformScope.coverageTarget}
                      onChange={(e) =>
                        patchActivePlatform({ coverageTarget: Number(e.target.value) })
                      }
                      className="w-full accent-[#2563EB]"
                    />
                  </div>
                </div>

                {/* 4. Keamanan scoped to this platform & stack */}
                <div className="space-y-2 pt-3 border-t border-[#E2E8F0]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>4. Keamanan ({activeTechMeta.shortLabel})</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        patchActivePlatform({
                          security: getDefaultPlatformSecurity(activePlatform),
                        })
                      }
                      className="text-[11px] font-medium text-[#2563EB] hover:underline whitespace-nowrap"
                    >
                      Pilih Saran
                    </button>
                  </div>
                  <div className="space-y-1">
                    {scopedSecurityOptions.map((opt) => (
                      <label
                        key={opt.id}
                        className="flex items-start gap-2.5 px-2 py-1.5 rounded-md hover:bg-[#F8FAFC] text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          data-testid={`sec-opt-${activePlatform}-${opt.id}`}
                          checked={activePlatformScope.security.includes(opt.id)}
                          onChange={() => toggleScopedSecurity(opt.id)}
                          className="accent-[#2563EB] rounded mt-0.5 shrink-0"
                        />
                        <span className="min-w-0">
                          <span className="font-medium text-[#0F172A] block">
                            {opt.label}
                          </span>
                          <span className="block text-[10.5px] text-[#64748B]">
                            {opt.description}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* 6. Koleksi Skill AI scoped to this platform & stack */}
                <div
                  className="space-y-2.5 pt-3 border-t border-[#E2E8F0]"
                  data-testid={`ai-skills-section-${activePlatform}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                      <Bot className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>
                        6. Skill AI ({activePlatformScope.aiSkills.length}/
                        {platformSkillsCatalog.length})
                      </span>
                    </h3>
                    <div className="flex items-center gap-2 shrink-0 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          patchActivePlatform({
                            aiSkills: getDefaultPlatformSkills(
                              activePlatform,
                              activePlatformScope.stack
                            ),
                          })
                        }
                        className="font-medium text-[#2563EB] hover:underline whitespace-nowrap"
                      >
                        Saran
                      </button>
                      <span className="text-[#CBD5E1]" aria-hidden="true">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          patchActivePlatform({
                            aiSkills: platformSkillsCatalog.map((s) => s.id),
                          })
                        }
                        className="font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap"
                      >
                        Semua
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#64748B] leading-snug">
                    Skill khusus{" "}
                    <span className="font-medium text-[#0F172A]">
                      {activeTechMeta.shortLabel}
                    </span>{" "}
                    disimpan di{" "}
                    <span className="font-mono">.ai/skills/{activePlatform}/</span>,
                    skill inti di <span className="font-mono">.ai/skills/</span>.
                  </p>

                  {/* Category Filter */}
                  <div className="flex flex-wrap gap-1">
                    {(
                      Object.keys(AI_SKILL_CATEGORY_LABELS) as Array<
                        AiSkillCategory | "all"
                      >
                    ).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSkillCategory(cat)}
                        className={`px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                          skillCategory === cat
                            ? "bg-[#0F172A] dark:bg-[#2563EB] text-white"
                            : "bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]"
                        }`}
                      >
                        {AI_SKILL_CATEGORY_LABELS[cat]}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    {visibleSkills.map((skill) => {
                      const checked = activePlatformScope.aiSkills.includes(skill.id);
                      const isPlatformOnly = skill.platformScope !== "shared";
                      return (
                        <div
                          key={skill.id}
                          className={`rounded-md border px-2.5 py-2 transition-colors ${
                            checked
                              ? "border-[#2563EB]/40 bg-[#EFF6FF]/60"
                              : "border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <label className="flex items-start gap-2 min-w-0 cursor-pointer">
                              <input
                                type="checkbox"
                                data-testid={`skill-check-${activePlatform}-${skill.id}`}
                                checked={checked}
                                onChange={() => toggleScopedSkill(skill.id)}
                                className="accent-[#2563EB] mt-0.5 shrink-0"
                              />
                              <span className="min-w-0">
                                <span className="block text-xs font-medium text-[#0F172A]">
                                  {skill.title}
                                </span>
                                <span className="block text-[10.5px] text-[#64748B] leading-snug mt-0.5">
                                  {isPlatformOnly
                                    ? `Khusus ${skill.platformScope.toUpperCase()} · `
                                    : "Inti · "}
                                  {skill.categoryLabel} · {skill.summary}
                                </span>
                              </span>
                            </label>
                            <button
                              type="button"
                              onClick={() => handleOpenSkillFile(skill.id)}
                              className="text-[10.5px] font-medium text-[#2563EB] hover:underline whitespace-nowrap shrink-0 mt-0.5"
                              aria-label={`Buka skill ${skill.title}`}
                            >
                              Lihat
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              /* Rilis & Audit Tab (Point 5 + Cross-Platform Matrix + Traceability Audit) */
              <div className="space-y-5" data-testid="release-audit-panel">
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                    <GitBranch className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>5. Build, CI/CD &amp; Version Control</span>
                  </h3>
                  <p className="text-[11px] text-[#64748B] leading-snug">
                    {recommendations.cicdReason}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="cfg-gitflow"
                        className="block text-[10.5px] font-medium text-[#475569] mb-1"
                      >
                        Git Flow
                      </label>
                      <select
                        id="cfg-gitflow"
                        value={cfg.gitFlow}
                        onChange={(e) =>
                          onChangeConfig({
                            ...cfg,
                            gitFlow: e.target.value as GitFlowOption,
                          })
                        }
                        className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                      >
                        <option value="github-flow">GitHub Flow</option>
                        <option value="trunk-based">Trunk-Based</option>
                        <option value="git-flow">Git Flow</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="cfg-cicd"
                        className="block text-[10.5px] font-medium text-[#475569] mb-1"
                      >
                        CI/CD &amp; Build
                      </label>
                      <select
                        id="cfg-cicd"
                        value={cfg.cicd}
                        onChange={(e) =>
                          onChangeConfig({
                            ...cfg,
                            cicd: e.target.value as CicdOption,
                          })
                        }
                        className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                      >
                        {(Object.keys(CICD_LABELS) as CicdOption[]).map((k) => (
                          <option key={k} value={k}>
                            {CICD_LABELS[k]}
                            {k === recommendations.recommendedCicd ? " (Saran)" : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="cfg-commit"
                        className="block text-[10.5px] font-medium text-[#475569] mb-1"
                      >
                        Commit Style
                      </label>
                      <select
                        id="cfg-commit"
                        value={cfg.commitConvention}
                        onChange={(e) =>
                          onChangeConfig({
                            ...cfg,
                            commitConvention: e.target.value as
                              | "conventional"
                              | "freeform",
                          })
                        }
                        className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                      >
                        <option value="conventional">Conventional</option>
                        <option value="freeform">Bebas</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="cfg-version"
                        className="block text-[10.5px] font-medium text-[#475569] mb-1"
                      >
                        Versioning
                      </label>
                      <select
                        id="cfg-version"
                        value={cfg.versionScheme}
                        onChange={(e) =>
                          onChangeConfig({
                            ...cfg,
                            versionScheme: e.target.value as "semver" | "calver",
                          })
                        }
                        className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A]"
                      >
                        <option value="semver">SemVer (v1.0.0)</option>
                        <option value="calver">CalVer (2026.12)</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Per-Platform Summary Matrix */}
                <div className="space-y-2 pt-3 border-t border-[#E2E8F0]">
                  <h3 className="text-xs font-semibold text-[#0F172A]">
                    Matriks Konfigurasi Per Platform
                  </h3>
                  <div className="divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md bg-[#F8FAFC]">
                    {activeTargets.map((t) => {
                      const sc = resolvePlatformScopeConfig(cfg, t, styleCfg, dbEngine);
                      const tech = getTechOption(t, sc.stack);
                      const Icon = PLATFORM_ICON_MAP[t];
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setScopeTab(t)}
                          className="w-full px-3 py-2.5 text-left hover:bg-white transition-colors space-y-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                              <Icon className="w-3.5 h-3.5 text-[#2563EB]" />
                              <span>
                                {t.toUpperCase()} · {tech.shortLabel}
                              </span>
                            </span>
                            <span className="text-[10.5px] font-mono text-[#64748B] tabular-nums">
                              {sc.coverageTarget}% cov
                            </span>
                          </div>
                          <div className="text-[10.5px] text-[#64748B] truncate">
                            {sc.folderPattern} · {sc.testing.length} tes ·{" "}
                            {sc.security.length} aman · {sc.aiSkills.length} skill AI
                          </div>
                          <div className="text-[10.5px] font-mono text-[#475569] truncate">
                            {tech.buildOutputs}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Real Deterministic End-to-End Traceability Audit */}
                <div className="space-y-2 pt-3 border-t border-[#E2E8F0]">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-[#0F172A]">
                      Audit Keterlacakan Blueprint
                    </h3>
                    <span className="text-[11px] font-mono font-medium tabular-nums text-[#475569]">
                      {traceReport.passedChecks}/{traceReport.totalChecks} OK
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {traceReport.checks.map((chk) => (
                      <div
                        key={chk.id}
                        className="flex items-start gap-2 px-2.5 py-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
                      >
                        {chk.status === "ok" ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] mt-0.5 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] mt-0.5 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#0F172A]">
                            {chk.title}
                          </div>
                          <div className="text-[10.5px] text-[#64748B] leading-snug">
                            {chk.detail}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick Export Actions */}
                <div className="flex items-center gap-2 pt-2 border-t border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={handleDownloadSpecMd}
                    className="flex-1 h-8 px-3 rounded-md border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-medium text-[#0F172A] flex items-center justify-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Unduh Spec .md</span>
                  </button>
                  <button
                    type="button"
                    disabled={zipping}
                    onClick={handleDownloadZip}
                    className="flex-1 h-8 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh .zip</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Middle: Live Generated File Tree + Custom File Adder */}
        <section
          className={`${
            mobilePane === "files" ? "flex" : "hidden"
          } lg:flex lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-[#F8FAFC] flex-col min-h-0`}
        >
          <div className="h-9 px-3 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#0F172A] tabular-nums">
              Struktur ({filteredFiles.length}/{files.length})
            </span>
            <button
              type="button"
              onClick={() => setShowAddFile((v) => !v)}
              className="text-xs font-medium text-[#2563EB] hover:underline flex items-center gap-0.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>File Baru</span>
            </button>
          </div>

          {showAddFile && (
            <form
              onSubmit={handleAddFile}
              className="p-2 bg-white border-b border-[#E2E8F0] flex items-center gap-1"
            >
              <input
                type="text"
                autoFocus
                aria-label="Path file kustom baru"
                value={newFilePath}
                onChange={(e) => setNewFilePath(e.target.value)}
                placeholder="src/config/app.ts"
                className="flex-1 min-w-0 h-7 px-2 text-[11px] font-mono rounded border border-[#2563EB]"
              />
              <button
                type="submit"
                aria-label="Tambah file"
                className="h-7 px-2 rounded bg-[#2563EB] text-white text-[11px] font-medium"
              >
                Buat
              </button>
              <button
                type="button"
                aria-label="Batal tambah file"
                onClick={() => setShowAddFile(false)}
                className="h-7 w-7 rounded border border-[#E2E8F0] flex items-center justify-center text-[#64748B]"
              >
                <X className="w-3 h-3" />
              </button>
            </form>
          )}

          <div className="px-2 py-1.5 bg-white border-b border-[#E2E8F0] flex flex-wrap gap-1">
            {(
              [
                { id: "all", label: "Semua" },
                { id: "platform", label: "Platform" },
                { id: "skills", label: "AI Skills" },
                { id: "db", label: "Migration & Seed" },
                { id: "auth", label: "Login & Auth" },
                { id: "api", label: "API CRUD" },
                { id: "ui", label: "UI & Docs" },
                { id: "devops", label: "DevOps" },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                data-testid={`file-filter-${cat.id}`}
                onClick={() => setFileCategory(cat.id)}
                className={`px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                  fileCategory === cat.id
                    ? "bg-[#0F172A] dark:bg-[#2563EB] text-white"
                    : "bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
            {filteredFiles.map((file) => {
              const isActive = activeFile?.path === file.path;
              const isCustom = customFiles.some((c) => c.path === file.path);
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => {
                    setSelectedPath(file.path);
                    setEditingFile(false);
                    setMobilePane("editor");
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-left font-mono text-[11.5px] transition-colors ${
                    isActive
                      ? "bg-[#EFF6FF] text-[#1D4ED8] font-medium"
                      : "text-[#334155] hover:bg-white"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    <span className="truncate">{file.path}</span>
                  </span>
                  {isCustom && (
                    <span className="text-[9px] text-[#2563EB] shrink-0">edit</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: Editable Code / Artifact Preview */}
        <section
          className={`${
            mobilePane === "editor" ? "flex" : "hidden"
          } lg:flex lg:col-span-5 bg-[#0F172A] text-[#E2E8F0] flex-col min-h-0`}
        >
          <div className="h-9 px-4 border-b border-[#1E293B] flex items-center justify-between gap-2 text-xs">
            <span className="font-mono text-[#F8FAFC] truncate">
              {activeFile?.path}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditingFile((v) => !v)}
                className="text-[11px] font-medium text-[#93C5FD] hover:text-white whitespace-nowrap"
              >
                {editingFile ? "Selesai Edit" : "Edit Isi"}
              </button>
              {isCustomActive && (
                <button
                  type="button"
                  aria-label="Hapus atau kembalikan file kustom"
                  onClick={handleDeleteOrRevertFile}
                  className="text-[11px] text-[#FCA5A5] hover:text-white flex items-center gap-1 whitespace-nowrap"
                >
                  {activeFile?.path.startsWith("docs/") ||
                  activeFile?.path.startsWith("database/") ||
                  activeFile?.path.startsWith(".ai/") ||
                  activeFile?.path === "README.md" ||
                  activeFile?.path === "AGENTS.md" ? (
                    <>
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0">
            {activeFile && (
              <StudioMonacoEditor
                value={activeFile.content}
                onChange={(val) => {
                  if (editingFile) handleSaveFileEdit(val);
                }}
                readOnly={!editingFile}
                language={mapExtToMonacoLanguage(
                  activeFile.language || activeFile.path.split(".").pop() || "txt"
                )}
                ariaLabel={`Editor Monaco ${activeFile.path}`}
                autocomplete={projectAutocomplete}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
