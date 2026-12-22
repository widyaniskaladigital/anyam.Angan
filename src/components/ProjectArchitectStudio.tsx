import React, { useEffect, useMemo, useState } from "react";
import JSZip from "jszip";
import {
  Bot,
  Check,
  Copy,
  Download,
  FileCode2,
  FlaskConical,
  FolderGit2,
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
  CICD_LABELS,
  deriveLegacyPlatformFocus,
  getPlatformRecommendations,
  getTechOption,
  PLATFORM_TARGETS,
  PLATFORM_TECH_OPTIONS,
  resolvePlatformStacks,
  resolvePlatformTargets,
  SCOPED_SECURITY_OPTIONS,
  SCOPED_TESTING_OPTIONS,
} from "../lib/platformArchitecture";
import {
  AI_SKILL_CATEGORY_LABELS,
  AI_SKILLS_CATALOG,
  getRecommendedSkillIds,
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

interface ProjectArchitectStudioProps {
  project: StudioProject;
  schema: DbmlSchema;
  onChangeConfig: (next: ProjectConfig) => void;
  onChangeStyleConfig: (next: UiStyleConfig) => void;
  onChangeCustomFiles: (next: GeneratedFile[]) => void;
  onOpenAi: (presetPrompt?: string) => void;
}

const PLATFORM_ICON_MAP: Record<PlatformTarget, React.ComponentType<{ className?: string }>> = {
  web: Globe,
  mobile: Smartphone,
  desktop: Monitor,
};

function formatScopeText(scope: Array<PlatformTarget | "shared">): string {
  if (scope.includes("shared") && scope.length === 1) return "Semua platform";
  return scope
    .filter((s) => s !== "shared")
    .map((s) => (s === "web" ? "Web" : s === "mobile" ? "Mobile" : "Desktop"))
    .join(" · ");
}

function isOptionRelevant(
  scope: Array<PlatformTarget | "shared">,
  targets: PlatformTarget[]
): boolean {
  if (scope.includes("shared")) return true;
  return scope.some((s) => s !== "shared" && targets.includes(s));
}

export function ProjectArchitectStudio({
  project,
  schema,
  onChangeConfig,
  onChangeStyleConfig,
  onChangeCustomFiles,
  onOpenAi,
}: ProjectArchitectStudioProps) {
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

  const customFiles = project.customFiles || [];
  const files = useMemo(
    () => generateProjectScaffold(project, schema),
    [project, schema]
  );

  const [selectedPath, setSelectedPath] = useState<string>("README.md");
  const [copiedTree, setCopiedTree] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [showAddFile, setShowAddFile] = useState(false);
  const [newFilePath, setNewFilePath] = useState("");
  const [editingFile, setEditingFile] = useState(false);
  const [skillCategory, setSkillCategory] = useState<AiSkillCategory | "all">("all");
  const [fileCategory, setFileCategory] = useState<
    "all" | "platform" | "skills" | "db" | "auth" | "api" | "ui" | "devops"
  >("all");

  const matchCategory = (path: string, cat: typeof fileCategory) => {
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

  const visibleTestingOptions = useMemo(
    () => SCOPED_TESTING_OPTIONS.filter((o) => isOptionRelevant(o.scope, activeTargets)),
    [activeTargets]
  );
  const visibleSecurityOptions = useMemo(
    () => SCOPED_SECURITY_OPTIONS.filter((o) => isOptionRelevant(o.scope, activeTargets)),
    [activeTargets]
  );
  const visibleSkills = useMemo(
    () =>
      skillCategory === "all"
        ? AI_SKILLS_CATALOG
        : AI_SKILLS_CATALOG.filter((s) => s.category === skillCategory),
    [skillCategory]
  );

  const projectAutocomplete: StudioAutocompleteContext = useMemo(() => {
    const columnsByTable: Record<string, string[]> = {};
    for (const t of schema.tables) columnsByTable[t.name] = t.columns.map((c) => c.name);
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

  // Toggle platform target (keep at least 1 active)
  const togglePlatformTarget = (target: PlatformTarget) => {
    const exists = activeTargets.includes(target);
    if (exists && activeTargets.length === 1) return;
    const nextTargets = exists
      ? activeTargets.filter((t) => t !== target)
      : [...activeTargets, target];
    const orderedTargets = PLATFORM_TARGETS.map((p) => p.id).filter((id) =>
      nextTargets.includes(id)
    );
    const nextStacks: Partial<Record<PlatformTarget, string>> = {};
    for (const t of orderedTargets) {
      nextStacks[t] = activeStacks[t];
    }
    const mergedStacks: Record<PlatformTarget, string> = {
      web: nextStacks.web || activeStacks.web,
      mobile: nextStacks.mobile || activeStacks.mobile,
      desktop: nextStacks.desktop || activeStacks.desktop,
    };
    const nextRec = getPlatformRecommendations(orderedTargets, mergedStacks, dbEngine);

    // Sync testing & security options cleanly: add recommended on check, prune exclusive options on uncheck
    const relevantTestIds = new Set(
      SCOPED_TESTING_OPTIONS.filter((o) => isOptionRelevant(o.scope, orderedTargets)).map((o) => o.id)
    );
    const relevantSecIds = new Set(
      SCOPED_SECURITY_OPTIONS.filter((o) => isOptionRelevant(o.scope, orderedTargets)).map((o) => o.id)
    );
    const nextTesting = exists
      ? cfg.testing.filter((id) => relevantTestIds.has(id))
      : Array.from(new Set([...cfg.testing, ...nextRec.recommendedTesting]));
    const nextSecurity = exists
      ? cfg.security.filter((id) => relevantSecIds.has(id))
      : Array.from(new Set([...cfg.security, ...nextRec.recommendedSecurity]));

    onChangeConfig({
      ...cfg,
      platform: deriveLegacyPlatformFocus(orderedTargets, mergedStacks),
      platformTargets: orderedTargets,
      platformStacks: nextStacks,
      testing: nextTesting,
      security: nextSecurity,
      cicd:
        orderedTargets.includes("desktop") && cfg.cicd === "cloud-run"
          ? "multi-os-release"
          : !orderedTargets.includes("desktop") && cfg.cicd === "multi-os-release"
          ? nextRec.recommendedCicd
          : orderedTargets.length === 1 && orderedTargets[0] === "mobile"
          ? "eas-fastlane"
          : cfg.cicd,
    });
  };

  const handleSelectPlatformStack = (platform: PlatformTarget, stackId: string) => {
    const nextStacks: Partial<Record<PlatformTarget, string>> = {};
    for (const t of activeTargets) {
      nextStacks[t] = t === platform ? stackId : activeStacks[t];
    }
    const fullStacks: Record<PlatformTarget, string> = {
      web: nextStacks.web || activeStacks.web,
      mobile: nextStacks.mobile || activeStacks.mobile,
      desktop: nextStacks.desktop || activeStacks.desktop,
    };
    onChangeConfig({
      ...cfg,
      platform: deriveLegacyPlatformFocus(activeTargets, fullStacks),
      platformTargets: activeTargets,
      platformStacks: nextStacks,
    });
    if (platform === "web") {
      const option = getTechOption("web", stackId);
      if (option.linkedFrontendFramework && option.linkedFrontendFramework !== frontendFwId) {
        onChangeStyleConfig({
          ...styleCfg,
          frontendFramework: option.linkedFrontendFramework,
        });
      }
    }
  };

  const handleApplyAllRecommendations = () => {
    const { config: nextCfg, nextFrontendFramework } = applyRecommendedProjectConfig(
      cfg,
      styleCfg,
      dbEngine
    );
    const recSkills = getRecommendedSkillIds(nextCfg, dbEngine);
    onChangeConfig({
      ...nextCfg,
      aiSkills: recSkills,
    });
    if (nextFrontendFramework && nextFrontendFramework !== frontendFwId) {
      onChangeStyleConfig({
        ...styleCfg,
        frontendFramework: nextFrontendFramework,
      });
    }
  };

  const toggleTesting = (id: TestingOption) => {
    const next = cfg.testing.includes(id)
      ? cfg.testing.filter((x) => x !== id)
      : [...cfg.testing, id];
    onChangeConfig({ ...cfg, testing: next });
  };

  const toggleSecurity = (id: SecurityOption) => {
    const next = cfg.security.includes(id)
      ? cfg.security.filter((x) => x !== id)
      : [...cfg.security, id];
    onChangeConfig({ ...cfg, security: next });
  };

  const toggleSkill = (id: string) => {
    const next = selectedSkillIds.includes(id)
      ? selectedSkillIds.filter((x) => x !== id)
      : [...selectedSkillIds, id];
    onChangeConfig({ ...cfg, aiSkills: next });
  };

  const handleOpenSkillFile = (skillId: string) => {
    const targetPath = `.ai/skills/${skillId}/SKILL.md`;
    if (!selectedSkillIds.includes(skillId)) {
      onChangeConfig({ ...cfg, aiSkills: [...selectedSkillIds, skillId] });
    }
    setFileCategory("skills");
    setSelectedPath(targetPath);
    setEditingFile(false);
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
      {/* Toolbar */}
      <div className="h-11 px-4 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-3 overflow-x-auto">
        <div className="flex items-center gap-3 text-xs text-[#64748B] tabular-nums whitespace-nowrap shrink-0">
          <span className="font-medium text-[#0F172A]">{files.length} file blueprint</span>
          <span aria-hidden="true">·</span>
          <span>
            {activeTargets.map((t) => (t === "web" ? "Web" : t === "mobile" ? "Mobile" : "Desktop")).join(" + ")}
          </span>
          <span aria-hidden="true">·</span>
          <span>{selectedSkillIds.length} skill AI</span>
          <span aria-hidden="true">·</span>
          <span>
            {frontendMeta.shortLabel} + {cssMeta.shortLabel}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              onOpenAi(
                `Audit arsitektur multi-platform (${activeTargets.join(", ")}), rekomendasi teknologi base, keamanan OWASP, dan skill AI untuk proyek ini.`
              )
            }
            className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:border-[#2563EB]/40 text-xs font-medium text-[#2563EB] whitespace-nowrap"
          >
            Saran Arsitek AI
          </button>
          <button
            type="button"
            onClick={handleCopyTree}
            className="h-7 px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-medium text-[#475569] flex items-center gap-1 whitespace-nowrap"
          >
            {copiedTree ? (
              <Check className="w-3.5 h-3.5 text-[#16A34A]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedTree ? "Tersalin" : "Salin Struktur"}</span>
          </button>
          <button
            type="button"
            disabled={zipping}
            onClick={handleDownloadZip}
            className="h-7 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{zipping ? "Menyiapkan..." : "Unduh Blueprint .zip"}</span>
          </button>
        </div>
      </div>

      {/* Main 3-column workbench */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* Left: 6-category architecture & AI skills configurator */}
        <section className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-white overflow-y-auto p-5 space-y-6">
          {/* 1. Platform Checklist + Tech Base Recommendations */}
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#2563EB] shrink-0" />
                <span>1. Target Platform &amp; Teknologi Base</span>
              </h2>
              <button
                type="button"
                data-testid="apply-platform-recommendations"
                onClick={handleApplyAllRecommendations}
                className="text-[11px] font-medium text-[#2563EB] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3 h-3" />
                <span>Terapkan Optimal</span>
              </button>
            </div>
            <p className="text-[11.5px] text-[#64748B] leading-relaxed">
              Centang satu atau lebih platform target. Pilihan di sini otomatis menyesuaikan rekomendasi teknologi base, poin 2–5, serta isi unduhan blueprint.
            </p>

            {/* Checklist: Desktop, Mobile, Web */}
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Checklist platform target">
              {PLATFORM_TARGETS.map((plat) => {
                const checked = activeTargets.includes(plat.id);
                const isLast = checked && activeTargets.length === 1;
                const Icon = PLATFORM_ICON_MAP[plat.id];
                return (
                  <label
                    key={plat.id}
                    className={`flex flex-col gap-1 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                      checked
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8]"
                        : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-white"
                    } ${isLast ? "opacity-90 cursor-not-allowed" : ""}`}
                    title={isLast ? "Minimal satu platform harus dipilih" : plat.tagline}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <Icon className="w-4 h-4 shrink-0" />
                      <input
                        type="checkbox"
                        data-testid={`platform-check-${plat.id}`}
                        checked={checked}
                        disabled={isLast}
                        onChange={() => togglePlatformTarget(plat.id)}
                        className="accent-[#2563EB] w-3.5 h-3.5"
                      />
                    </div>
                    <span className="text-xs font-semibold">{plat.shortLabel}</span>
                  </label>
                );
              })}
            </div>

            {/* Scoped technology base recommendation per checked platform */}
            <div className="space-y-3 pt-1">
              {activeTargets.map((platId) => {
                const platMeta = PLATFORM_TARGETS.find((p) => p.id === platId)!;
                const options = PLATFORM_TECH_OPTIONS[platId];
                const selectedStackId = activeStacks[platId];
                const selectedMeta = getTechOption(platId, selectedStackId);
                const recId = recommendations.recommendedStacks[platId];
                const Icon = PLATFORM_ICON_MAP[platId];

                const synergyNotes = activeTargets
                  .filter((other) => other !== platId && selectedMeta.synergyWith?.[other])
                  .map((other) => selectedMeta.synergyWith?.[other]);

                return (
                  <div
                    key={platId}
                    data-testid={`platform-scope-${platId}`}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#0F172A] flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>{platMeta.label}</span>
                      </span>
                      <span className="text-[10.5px] text-[#64748B] font-mono">
                        {selectedMeta.language}
                      </span>
                    </div>

                    <select
                      aria-label={`Teknologi base ${platMeta.label}`}
                      data-testid={`platform-stack-${platId}`}
                      value={selectedStackId}
                      onChange={(e) => handleSelectPlatformStack(platId, e.target.value)}
                      className="w-full h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-white text-[#0F172A]"
                    >
                      {options.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                          {opt.id === recId ? " (Disarankan)" : ""}
                        </option>
                      ))}
                    </select>

                    <p className="text-[11px] text-[#475569] leading-relaxed">
                      <strong className="font-medium text-[#0F172A]">Cocok untuk:</strong>{" "}
                      {selectedMeta.bestFor}.{" "}
                      <span className="text-[#64748B]">
                        Output: <span className="font-mono">{selectedMeta.buildOutputs}</span>
                      </span>
                    </p>

                    {selectedStackId !== recId && (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#1D4ED8] pt-0.5">
                        <span className="truncate">
                          Saran optimal: {getTechOption(platId, recId).shortLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSelectPlatformStack(platId, recId)}
                          className="font-medium underline whitespace-nowrap shrink-0"
                        >
                          Pakai
                        </button>
                      </div>
                    )}

                    {synergyNotes.length > 0 && (
                      <p className="text-[11px] text-[#15803D] leading-snug">
                        Sinergi: {synergyNotes[0]}
                      </p>
                    )}

                    {/* Synced Web Frontend & CSS Framework selector inside Web scope */}
                    {platId === "web" && (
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
                            className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-white text-[#0F172A]"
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
                            className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-white text-[#0F172A]"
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
                );
              })}
            </div>
          </div>

          {/* 2. Folder Pattern */}
          <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <FolderGit2 className="w-4 h-4 text-[#2563EB]" />
              <span>2. Pola Folder (Folder Pattern)</span>
            </h2>
            <p className="text-[11px] text-[#64748B] leading-snug">
              {recommendations.patternReason}
            </p>
            <div className="space-y-1.5">
              {(Object.keys(PATTERN_LABELS) as FolderPattern[]).map((k) => {
                const isRec = recommendations.recommendedPatterns.includes(k);
                return (
                  <label
                    key={k}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                      cfg.folderPattern === k
                        ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8] font-medium"
                        : "border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#334155]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="radio"
                        name="folderPattern"
                        checked={cfg.folderPattern === k}
                        onChange={() => onChangeConfig({ ...cfg, folderPattern: k })}
                        className="accent-[#2563EB] shrink-0"
                      />
                      <span className="truncate">{PATTERN_LABELS[k]}</span>
                    </span>
                    {isRec && (
                      <span className="text-[10px] font-medium text-[#15803D] whitespace-nowrap shrink-0">
                        Disarankan
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>

          {/* 3. Scoped Testing Strategy */}
          <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-[#2563EB]" />
                <span>3. Strategi Testing</span>
              </h2>
              <button
                type="button"
                onClick={() =>
                  onChangeConfig({
                    ...cfg,
                    testing: recommendations.recommendedTesting,
                    coverageTarget: recommendations.recommendedCoverage,
                  })
                }
                className="text-[11px] font-medium text-[#2563EB] hover:underline whitespace-nowrap"
              >
                Pilih Saran
              </button>
            </div>
            <p className="text-[11px] text-[#64748B] leading-snug">
              {recommendations.testingReason}
            </p>
            <div className="space-y-1">
              {visibleTestingOptions.map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-start gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[#F8FAFC] text-xs text-[#334155] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={cfg.testing.includes(opt.id)}
                    onChange={() => toggleTesting(opt.id)}
                    className="accent-[#2563EB] rounded mt-0.5 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="font-medium text-[#0F172A]">{opt.label}</span>
                    <span className="block text-[10.5px] text-[#64748B]">
                      {opt.description} · {formatScopeText(opt.scope)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            <div className="pt-2">
              <div className="flex items-center justify-between text-xs text-[#475569] mb-1">
                <span>Target Coverage</span>
                <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                  {cfg.coverageTarget}%
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={95}
                step={5}
                aria-label="Target coverage testing"
                value={cfg.coverageTarget}
                onChange={(e) =>
                  onChangeConfig({ ...cfg, coverageTarget: Number(e.target.value) })
                }
                className="w-full accent-[#2563EB]"
              />
            </div>
          </div>

          {/* 4. Scoped Security Controls */}
          <div className="space-y-2 pt-2 border-t border-[#E2E8F0]">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                <span>4. Keamanan</span>
              </h2>
              <button
                type="button"
                onClick={() =>
                  onChangeConfig({
                    ...cfg,
                    security: recommendations.recommendedSecurity,
                  })
                }
                className="text-[11px] font-medium text-[#2563EB] hover:underline whitespace-nowrap"
              >
                Pilih Saran
              </button>
            </div>
            <p className="text-[11px] text-[#64748B] leading-snug">
              {recommendations.securityReason}
            </p>
            <div className="space-y-1">
              {visibleSecurityOptions.map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-start gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[#F8FAFC] text-xs text-[#334155] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={cfg.security.includes(opt.id)}
                    onChange={() => toggleSecurity(opt.id)}
                    className="accent-[#2563EB] rounded mt-0.5 shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="font-medium text-[#0F172A]">{opt.label}</span>
                    <span className="block text-[10.5px] text-[#64748B]">
                      {opt.description} · {formatScopeText(opt.scope)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* 5. Build, CI/CD & Version Control */}
          <div className="space-y-2.5 pt-2 border-t border-[#E2E8F0]">
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-[#2563EB]" />
              <span>5. Build &amp; Version Control</span>
            </h2>
            <p className="text-[11px] text-[#64748B] leading-snug">
              {recommendations.cicdReason}
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="cfg-gitflow"
                  className="block text-[11px] font-medium text-[#475569] mb-1"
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
                  className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
                >
                  <option value="github-flow">GitHub Flow</option>
                  <option value="trunk-based">Trunk-Based</option>
                  <option value="git-flow">Git Flow</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="cfg-cicd"
                  className="block text-[11px] font-medium text-[#475569] mb-1"
                >
                  CI/CD &amp; Build
                </label>
                <select
                  id="cfg-cicd"
                  value={cfg.cicd}
                  onChange={(e) =>
                    onChangeConfig({ ...cfg, cicd: e.target.value as CicdOption })
                  }
                  className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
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
                  className="block text-[11px] font-medium text-[#475569] mb-1"
                >
                  Commit Style
                </label>
                <select
                  id="cfg-commit"
                  value={cfg.commitConvention}
                  onChange={(e) =>
                    onChangeConfig({
                      ...cfg,
                      commitConvention: e.target.value as "conventional" | "freeform",
                    })
                  }
                  className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
                >
                  <option value="conventional">Conventional</option>
                  <option value="freeform">Bebas</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="cfg-version"
                  className="block text-[11px] font-medium text-[#475569] mb-1"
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
                  className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
                >
                  <option value="semver">SemVer (v1.0.0)</option>
                  <option value="calver">CalVer (2026.12)</option>
                </select>
              </div>
            </div>
            <div className="rounded-md bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 space-y-1">
              <div className="text-[10.5px] font-medium text-[#475569]">
                Target output build aktif
              </div>
              {recommendations.buildMatrixSummary.map((line) => (
                <div key={line} className="text-[11px] font-mono text-[#0F172A]">
                  {line}
                </div>
              ))}
            </div>
          </div>

          {/* 6. Curated Professional AI Skills Collection */}
          <div className="space-y-2.5 pt-2 border-t border-[#E2E8F0]" data-testid="ai-skills-section">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#2563EB]" />
                <span>6. Koleksi Skill AI ({selectedSkillIds.length}/{AI_SKILLS_CATALOG.length})</span>
              </h2>
              <div className="flex items-center gap-2 shrink-0 text-[11px]">
                <button
                  type="button"
                  onClick={() =>
                    onChangeConfig({
                      ...cfg,
                      aiSkills: getRecommendedSkillIds(cfg, dbEngine),
                    })
                  }
                  className="font-medium text-[#2563EB] hover:underline whitespace-nowrap"
                >
                  Saran
                </button>
                <span className="text-[#CBD5E1]" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeConfig({
                      ...cfg,
                      aiSkills: AI_SKILLS_CATALOG.map((s) => s.id),
                    })
                  }
                  className="font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap"
                >
                  Semua
                </button>
              </div>
            </div>
            <p className="text-[11px] text-[#64748B] leading-snug">
              Disertakan sebagai <span className="font-mono">AGENTS.md</span>,{" "}
              <span className="font-mono">.ai/skills/*/SKILL.md</span>, dan template prompt di dalam unduhan blueprint untuk mengelola penulisan kode, keamanan, serta fitur kedepan.
            </p>

            {/* Skill category filter */}
            <div className="flex flex-wrap gap-1">
              {(Object.keys(AI_SKILL_CATEGORY_LABELS) as Array<AiSkillCategory | "all">).map(
                (cat) => (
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
                )
              )}
            </div>

            <div className="space-y-1.5">
              {visibleSkills.map((skill) => {
                const checked = selectedSkillIds.includes(skill.id);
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
                          data-testid={`skill-check-${skill.id}`}
                          checked={checked}
                          onChange={() => toggleSkill(skill.id)}
                          className="accent-[#2563EB] mt-0.5 shrink-0"
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-medium text-[#0F172A]">
                            {skill.title}
                          </span>
                          <span className="block text-[10.5px] text-[#64748B] leading-snug mt-0.5">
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
        </section>

        {/* Middle: Live Generated File Tree + Custom File Adder */}
        <section className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-[#F8FAFC] flex flex-col min-h-[240px]">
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
        <section className="lg:col-span-5 bg-[#0F172A] text-[#E2E8F0] flex flex-col min-h-[300px]">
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
