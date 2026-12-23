export type StepId = "bpmn" | "dbml" | "mock" | "ui" | "project";

export type DatabaseEngine = "sql" | "nosql";

export type BpmnNodeType =
  | "start"
  | "end"
  | "task"
  | "service"
  | "call_activity"
  | "db_action"
  | "link_event"
  | "subprocess"
  | "gateway"
  | "parallel_gateway"
  | "timer_event"
  | "message_event"
  | "datastore"
  | "note";

export type DbActionOp = "READ" | "CREATE" | "UPDATE" | "DELETE" | "QUERY";

export type BpmnErrorStrategy = "retry" | "rollback" | "escalate" | "notify" | "skip";

export interface BpmnReusableComponent {
  id: string;
  name: string;
  category: "db" | "auth" | "notification" | "finance" | "logistics" | "custom";
  nodeType: BpmnNodeType;
  dbOperation?: DbActionOp;
  targetTable?: string;
  linkedDiagramId?: string;
  queryTemplate?: string;
  description?: string;
  actorRole?: string;
  slaDuration?: string;
  apiEndpoint?: string;
  payloadSchema?: string;
  errorHandling?: BpmnErrorStrategy;
  targetUiRoute?: string;
  storyNarration?: string;
  pauseAfterMs?: number;
  tags?: string[];
}

export interface BpmnNode {
  id: string;
  type: BpmnNodeType;
  label: string;
  lane: string;
  x: number;
  y: number;
  description?: string;
  linkedDiagramId?: string;
  reusableRefId?: string;
  dbOperation?: DbActionOp;
  targetTable?: string;
  queryTemplate?: string;
  linkTargetNodeId?: string;
  actorRole?: string;
  slaDuration?: string;
  apiEndpoint?: string;
  payloadSchema?: string;
  errorHandling?: BpmnErrorStrategy;
  targetUiRoute?: string;
  storyNarration?: string;
  pauseAfterMs?: number;
  tags?: string[];
}

export interface BpmnEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface BpmnDiagram {
  lanes: string[];
  nodes: BpmnNode[];
  edges: BpmnEdge[];
}

export interface BpmnDiagramItem {
  id: string;
  name: string;
  domain?: string;
  code?: string;
  description?: string;
  diagram: BpmnDiagram;
}

export interface BpmnTourStep {
  key: string;
  stepIndex: number;
  depth: number;
  diagramId: string;
  diagramName: string;
  diagramDomain?: string;
  nodeId: string;
  nodeType: BpmnNodeType;
  label: string;
  lane: string;
  actorRole?: string;
  slaDuration?: string;
  dbOperation?: DbActionOp;
  targetTable?: string;
  apiEndpoint?: string;
  errorHandling?: BpmnErrorStrategy;
  queryTemplate?: string;
  targetUiRoute?: string;
  linkedDiagramId?: string;
  linkedDiagramName?: string;
  incomingLabel?: string;
  narration: string;
  pauseAfterMs: number;
  isCircular?: boolean;
}

export interface DbmlColumn {
  name: string;
  type: string;
  pk?: boolean;
  increment?: boolean;
  notNull?: boolean;
  unique?: boolean;
  defaultValue?: string;
  note?: string;
  inlineRef?: {
    relation: ">" | "<" | "-" | "<>";
    targetTable: string;
    targetColumn: string;
  };
}

export interface DbmlTable {
  name: string;
  alias?: string;
  columns: DbmlColumn[];
  note?: string;
}

export interface DbmlRef {
  id: string;
  fromTable: string;
  fromColumn: string;
  relation: ">" | "<" | "-" | "<>";
  toTable: string;
  toColumn: string;
}

export interface DbmlEnum {
  name: string;
  values: string[];
}

export interface DbmlParseError {
  line: number;
  message: string;
}

export interface DbmlSchema {
  tables: DbmlTable[];
  refs: DbmlRef[];
  enums: DbmlEnum[];
  errors: DbmlParseError[];
}

export type DbObjectType = "view" | "function" | "procedure" | "trigger";

export interface DbProgrammableObject {
  id: string;
  name: string;
  type: DbObjectType;
  engine: DatabaseEngine;
  targetTable?: string;
  description: string;
  code: string;
  updatedAt: string;
}

export type MockRow = Record<string, string | number | boolean | null>;
export type MockDatasets = Record<string, MockRow[]>;

export type UiComponentType =
  | "navbar"
  | "hero"
  | "stats"
  | "table"
  | "form"
  | "card_grid"
  | "chart"
  | "search"
  | "button"
  | "empty";

export type UiActionType =
  | "none"
  | "navigate"
  | "submit_form"
  | "run_query"
  | "open_modal";

export interface UiComponent {
  id: string;
  type: UiComponentType;
  title: string;
  subtitle?: string;
  tableBinding?: string;
  width: "full" | "half" | "third";
  accent?: string;
  padding?: "sm" | "md" | "lg";
  visible: boolean;
  actionType?: UiActionType;
  actionTarget?: string;
  customClass?: string;
}

export type CssFramework = "tailwind" | "bootstrap" | "bulma" | "pico" | "custom";

export type FrontendFramework =
  | "react-vite"
  | "nextjs"
  | "vue"
  | "nuxt"
  | "sveltekit"
  | "angular"
  | "astro"
  | "vanilla";

export interface UiStyleConfig {
  frontendFramework?: FrontendFramework;
  framework: CssFramework;
  primaryColor: string;
  surfaceColor: string;
  borderRadius: "sharp" | "rounded" | "soft";
  fontFamily: string;
  customCss?: string;
}

export interface UiComponentProp {
  name: string;
  type: "string" | "number" | "boolean" | "array" | "function";
  defaultValue: string;
  required?: boolean;
  description?: string;
}

export type UiReusableCategory =
  | "layout"
  | "navigation"
  | "data-display"
  | "form"
  | "feedback"
  | "auth"
  | "custom";

export interface UiReusableComponent {
  id: string;
  name: string;
  category: UiReusableCategory;
  description: string;
  documentation: string;
  props: UiComponentProp[];
  baseHtml: string;
  baseCss: string;
  baseTsx: string;
  tags?: string[];
}

export interface UiPage {
  id: string;
  name: string;
  route: string;
  components: UiComponent[];
  customCode?: string;
  customHtml?: string;
  customCss?: string;
  gjsComponentsJson?: string;
}

export type PlatformTarget = "web" | "mobile" | "desktop";

export type PlatformFocus =
  | "web-fullstack"
  | "web-spa"
  | "mobile-flutter"
  | "mobile-rn"
  | "desktop-app"
  | "backend-api"
  | "monorepo";

export type FolderPattern =
  | "feature-based"
  | "clean-architecture"
  | "layered-mvc"
  | "ddd"
  | "atomic";

export type TestingOption =
  | "unit"
  | "integration"
  | "e2e"
  | "db-migration"
  | "load"
  | "mobile-widget"
  | "desktop-ipc"
  | "offline-sync";

export type SecurityOption =
  | "jwt"
  | "rbac"
  | "rate-limit"
  | "validation"
  | "owasp"
  | "cors"
  | "env-vault"
  | "csp-csrf"
  | "cert-pinning"
  | "secure-storage"
  | "ipc-sandbox"
  | "code-signing"
  | "local-encryption";

export type GitFlowOption = "trunk-based" | "github-flow" | "git-flow";
export type CicdOption =
  | "github-actions"
  | "gitlab-ci"
  | "docker-compose"
  | "cloud-run"
  | "eas-fastlane"
  | "multi-os-release";

export interface PlatformScopeConfig {
  stack: string;
  folderPattern: FolderPattern;
  testing: TestingOption[];
  coverageTarget: number;
  security: SecurityOption[];
  aiSkills: string[];
}

export interface ProjectConfig {
  platform: PlatformFocus;
  platformTargets?: PlatformTarget[];
  platformStacks?: Partial<Record<PlatformTarget, string>>;
  platformConfigs?: Partial<Record<PlatformTarget, PlatformScopeConfig>>;
  aiSkills?: string[];
  folderPattern: FolderPattern;
  testing: TestingOption[];
  coverageTarget: number;
  security: SecurityOption[];
  gitFlow: GitFlowOption;
  cicd: CicdOption;
  commitConvention: "conventional" | "freeform";
  versionScheme: "semver" | "calver";
}

export interface GeneratedFile {
  path: string;
  content: string;
  language: string;
}

export interface StudioProject {
  id: string;
  name: string;
  description: string;
  updatedAt: string;
  bpmn: BpmnDiagram;
  bpmnDiagrams?: BpmnDiagramItem[];
  activeBpmnId?: string;
  dbEngine?: DatabaseEngine;
  dbml: string;
  nosqlSchema?: string;
  dbObjects?: DbProgrammableObject[];
  lastQuerySql?: string;
  lastQueryNosql?: string;
  erdPositions: Record<string, { x: number; y: number }>;
  mockSettings: {
    rowCount: number;
    locale: "id" | "global";
    seed: number;
  };
  mockData: MockDatasets;
  uiPages: UiPage[];
  uiComponents?: UiReusableComponent[];
  uiStyleConfig?: UiStyleConfig;
  projectConfig: ProjectConfig;
  customFiles?: GeneratedFile[];
  reusableComponents?: BpmnReusableComponent[];
}

export interface AiStatus {
  geminiConfigured: boolean;
  openaiConfigured: boolean;
  customAiKeyConfigured?: boolean;
  customTtsKeyConfigured?: boolean;
  openaiModel: string;
  openaiBaseHost: string | null;
  defaultProvider: "gemini";
  defaultGeminiModel: string;
  settings?: import("../lib/aiSettingsUtils").ServerAiSettings;
}
