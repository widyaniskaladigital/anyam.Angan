import React, { useEffect, useMemo, useState } from "react";
import JSZip from "jszip";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FlaskConical,
  FolderGit2,
  GitBranch,
  Layers,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type {
  CicdOption,
  DbmlSchema,
  FolderPattern,
  GeneratedFile,
  GitFlowOption,
  PlatformFocus,
  ProjectConfig,
  SecurityOption,
  StudioProject,
  TestingOption,
} from "../types/studio";
import {
  generateProjectScaffold,
  PATTERN_LABELS,
  PLATFORM_LABELS,
} from "../lib/projectScaffold";
import {
  mapExtToMonacoLanguage,
  StudioMonacoEditor,
  type StudioAutocompleteContext,
} from "./StudioMonacoEditor";

interface ProjectArchitectStudioProps {
  project: StudioProject;
  schema: DbmlSchema;
  onChangeConfig: (next: ProjectConfig) => void;
  onChangeCustomFiles: (next: GeneratedFile[]) => void;
  onOpenAi: (presetPrompt?: string) => void;
}

const TESTING_OPTIONS: Array<{ id: TestingOption; label: string }> = [
  { id: "unit", label: "Unit Test (Node / Vitest)" },
  { id: "integration", label: "Integration API Test" },
  { id: "e2e", label: "E2E Browser (Playwright)" },
  { id: "db-migration", label: "Migrasi Database Test" },
  { id: "load", label: "Load / Stress Test (k6)" },
];

const SECURITY_OPTIONS: Array<{ id: SecurityOption; label: string }> = [
  { id: "jwt", label: "JWT + Refresh Token" },
  { id: "rbac", label: "RBAC Role Guard" },
  { id: "validation", label: "Validasi Input Ketat (Zod)" },
  { id: "rate-limit", label: "Rate Limiting & Helmet" },
  { id: "cors", label: "Strict CORS Policy" },
  { id: "owasp", label: "Checklist Audit OWASP" },
  { id: "env-vault", label: "Isolasi Secrets (.env)" },
];

export function ProjectArchitectStudio({
  project,
  schema,
  onChangeConfig,
  onChangeCustomFiles,
  onOpenAi,
}: ProjectArchitectStudioProps) {
  const cfg = project.projectConfig;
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

  useEffect(() => {
    if (!files.some((f) => f.path === selectedPath)) {
      setSelectedPath(files.find((f) => f.path === "README.md")?.path || files[0]?.path || "");
      setEditingFile(false);
    }
  }, [project.id, project.dbEngine, files.length]);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];
  const isCustomActive = Boolean(
    activeFile && customFiles.some((f) => f.path === activeFile.path)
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
      a.download = `${slug}-scaffold.zip`;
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
          <span>{files.length} file dihasilkan</span>
          <span aria-hidden="true">·</span>
          <span>{schema.tables.length} entitas DBML</span>
          <span aria-hidden="true">·</span>
          <span>{project.uiPages.length} layar UI</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              onOpenAi(
                "Beri rekomendasi pola folder, strategi testing, keamanan OWASP, dan alur CI/CD terbaik untuk proyek ini."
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
            className="h-7 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{zipping ? "Menyiapkan..." : "Unduh Blueprint .zip"}</span>
          </button>
        </div>
      </div>

      {/* Main 3-column workbench */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
        {/* Left: 5-category configurator */}
        <section className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-white overflow-y-auto p-5 space-y-6">
          <div>
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#2563EB]" />
              <span>1. Fokus Platform</span>
            </h2>
            <select
              aria-label="Fokus Platform"
              value={cfg.platform}
              onChange={(e) =>
                onChangeConfig({
                  ...cfg,
                  platform: e.target.value as PlatformFocus,
                })
              }
              className="mt-2 w-full h-9 px-3 text-xs rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-[#0F172A]"
            >
              {(Object.keys(PLATFORM_LABELS) as PlatformFocus[]).map((k) => (
                <option key={k} value={k}>
                  {PLATFORM_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <FolderGit2 className="w-4 h-4 text-[#2563EB]" />
              <span>2. Pola Folder (Folder Pattern)</span>
            </h2>
            <div className="mt-2 space-y-1.5">
              {(Object.keys(PATTERN_LABELS) as FolderPattern[]).map((k) => (
                <label
                  key={k}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                    cfg.folderPattern === k
                      ? "border-[#2563EB] bg-[#EFF6FF] text-[#1D4ED8] font-medium"
                      : "border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#334155]"
                  }`}
                >
                  <input
                    type="radio"
                    name="folderPattern"
                    checked={cfg.folderPattern === k}
                    onChange={() => onChangeConfig({ ...cfg, folderPattern: k })}
                    className="accent-[#2563EB]"
                  />
                  <span>{PATTERN_LABELS[k]}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-[#2563EB]" />
              <span>3. Strategi Testing</span>
            </h2>
            <div className="mt-2 space-y-1.5">
              {TESTING_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[#F8FAFC] text-xs text-[#334155] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={cfg.testing.includes(opt.id)}
                    onChange={() => toggleTesting(opt.id)}
                    className="accent-[#2563EB] rounded"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs text-[#475569] mb-1">
                <span>Target Coverage</span>
                <span className="font-mono font-semibold tabular-nums">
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

          <div>
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
              <span>4. Keamanan</span>
            </h2>
            <div className="mt-2 space-y-1.5">
              {SECURITY_OPTIONS.map((opt) => (
                <label
                  key={opt.id}
                  className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-md hover:bg-[#F8FAFC] text-xs text-[#334155] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={cfg.security.includes(opt.id)}
                    onChange={() => toggleSecurity(opt.id)}
                    className="accent-[#2563EB] rounded"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-[#2563EB]" />
              <span>5. Build & Version Control</span>
            </h2>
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
                  CI/CD & Build
                </label>
                <select
                  id="cfg-cicd"
                  value={cfg.cicd}
                  onChange={(e) =>
                    onChangeConfig({ ...cfg, cicd: e.target.value as CicdOption })
                  }
                  className="w-full h-8 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
                >
                  <option value="github-actions">GitHub Actions</option>
                  <option value="gitlab-ci">GitLab CI</option>
                  <option value="docker-compose">Docker Compose</option>
                  <option value="cloud-run">Cloud Run + Docker</option>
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
          </div>
        </section>

        {/* Middle: Live Generated File Tree + Custom File Adder */}
        <section className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-[#F8FAFC] flex flex-col min-h-[240px]">
          <div className="h-9 px-3 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#0F172A]">
              Struktur ({files.length})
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

          <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
            {files.map((file) => {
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
                className="text-[11px] font-medium text-[#93C5FD] hover:text-white"
              >
                {editingFile ? "Selesai Edit" : "Edit Isi"}
              </button>
              {isCustomActive && (
                <button
                  type="button"
                  aria-label="Hapus atau kembalikan file kustom"
                  onClick={handleDeleteOrRevertFile}
                  className="text-[11px] text-[#FCA5A5] hover:text-white flex items-center gap-1"
                >
                  {activeFile?.path.startsWith("docs/") ||
                  activeFile?.path.startsWith("database/") ||
                  activeFile?.path === "README.md" ? (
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
                language={mapExtToMonacoLanguage(activeFile.language || activeFile.path.split(".").pop() || "txt")}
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
