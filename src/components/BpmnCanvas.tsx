import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Circle,
  Clock,
  Cog,
  Copy,
  Database,
  Diamond,
  Download,
  ExternalLink,
  GitBranch,
  Layers,
  Link2,
  Mail,
  Maximize2,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Square,
  StickyNote,
  Trash2,
  Workflow,
  X,
} from "lucide-react";
import type {
  BpmnDiagram,
  BpmnDiagramItem,
  BpmnEdge,
  BpmnNode,
  BpmnNodeType,
  BpmnReusableComponent,
  DbActionOp,
} from "../types/studio";
import {
  addBpmnLane,
  DEFAULT_CANVAS_WIDTH,
  DEFAULT_LANE_HEIGHT,
  deleteBpmnLane,
  duplicateBpmnNode,
  expandBpmnDiagramFlow,
  exportExpandedFlowMarkdown,
  getBpmnDefaultLabel,
  moveBpmnLane,
  renameBpmnLane,
} from "../lib/bpmnUtils";

interface BpmnCanvasProps {
  diagrams: BpmnDiagramItem[];
  activeDiagramId: string;
  diagram: BpmnDiagram;
  projectKey: string;
  tableNames: string[];
  reusableComponents: BpmnReusableComponent[];
  onSelectDiagram: (id: string) => void;
  onAddDiagram: (name: string) => void;
  onRenameDiagram: (id: string, name: string) => void;
  onDuplicateDiagram: (id: string) => void;
  onDeleteDiagram: (id: string) => void;
  onChange: (next: BpmnDiagram) => void;
  onChangeReusableComponents: (next: BpmnReusableComponent[]) => void;
  onGenerateDbml: () => void;
  onOpenAi: (presetPrompt?: string) => void;
}

const NODE_WIDTH = 152;
const NODE_HEIGHT = 64;
const SMALL_SIZE = 46;
const GATEWAY_SIZE = 54;
const LANE_HEIGHT = DEFAULT_LANE_HEIGHT;
const CANVAS_WIDTH = DEFAULT_CANVAS_WIDTH;

const PALETTE: Array<{
  type: BpmnNodeType;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: string;
}> = [
  { type: "start", label: "Start Event", desc: "Titik awal proses", icon: Circle },
  { type: "task", label: "User Task", desc: "Aktivitas manual/aktor", icon: Square },
  { type: "service", label: "Service Task", desc: "Proses sistem/API", icon: Cog },
  {
    type: "db_action",
    label: "Aksi DB (CRUD)",
    desc: "Read / Create / Update / Delete",
    icon: Database,
    accent: "text-[#047857]",
  },
  {
    type: "call_activity",
    label: "Call Activity",
    desc: "Link reusable ke diagram lain",
    icon: Workflow,
    accent: "text-[#2563EB]",
  },
  {
    type: "link_event",
    label: "Link Connector",
    desc: "Lompat ringkas antar alur",
    icon: Link2,
    accent: "text-[#7C3AED]",
  },
  { type: "subprocess", label: "Sub-Proses", desc: "Blok proses bertingkat", icon: Layers },
  { type: "gateway", label: "Gateway XOR", desc: "Keputusan Ya / Tidak", icon: Diamond },
  {
    type: "parallel_gateway",
    label: "Gateway AND",
    desc: "Cabang eksekusi paralel",
    icon: Plus,
    accent: "text-[#D97706]",
  },
  { type: "timer_event", label: "Timer Event", desc: "Jadwal / jeda waktu", icon: Clock },
  { type: "message_event", label: "Message Event", desc: "Webhook / notifikasi", icon: Mail },
  { type: "datastore", label: "Data Store", desc: "Tabel / penyimpanan", icon: Database },
  { type: "note", label: "Catatan", desc: "Anotasi aturan bisnis", icon: StickyNote },
  { type: "end", label: "End Event", desc: "Titik akhir proses", icon: GitBranch },
];

const DB_OP_COLORS: Record<DbActionOp, { bg: string; text: string; border: string }> = {
  READ: { bg: "bg-[#EFF6FF]", text: "text-[#1D4ED8]", border: "border-[#BFDBFE]" },
  CREATE: { bg: "bg-[#ECFDF5]", text: "text-[#047857]", border: "border-[#A7F3D0]" },
  UPDATE: { bg: "bg-[#FFFBEB]", text: "text-[#B45309]", border: "border-[#FDE68A]" },
  DELETE: { bg: "bg-[#FEF2F2]", text: "text-[#B91C1C]", border: "border-[#FECACA]" },
  QUERY: { bg: "bg-[#F5F3FF]", text: "text-[#6D28D9]", border: "border-[#DDD6FE]" },
};

function getNodeBox(node: BpmnNode) {
  if (
    node.type === "start" ||
    node.type === "end" ||
    node.type === "link_event" ||
    node.type === "timer_event" ||
    node.type === "message_event"
  ) {
    return { w: SMALL_SIZE, h: SMALL_SIZE };
  }
  if (node.type === "gateway" || node.type === "parallel_gateway") {
    return { w: GATEWAY_SIZE, h: GATEWAY_SIZE };
  }
  return { w: NODE_WIDTH, h: NODE_HEIGHT };
}

function snap(val: number) {
  return Math.round(val / 10) * 10;
}

function buildEdgePath(from: BpmnNode, to: BpmnNode) {
  const fb = getNodeBox(from);
  const tb = getNodeBox(to);
  const fx = from.x + fb.w / 2;
  const fy = from.y + fb.h / 2;
  const tx = to.x + tb.w / 2;
  const ty = to.y + tb.h / 2;

  if (from.id === to.id) {
    return {
      d: `M ${from.x + fb.w} ${fy - 10} C ${from.x + fb.w + 48} ${fy - 44}, ${fx - 20} ${from.y - 44}, ${fx} ${from.y}`,
      lx: from.x + fb.w + 18,
      ly: from.y - 24,
    };
  }

  const dx = tx - fx;
  const dy = ty - fy;

  let sx = fx;
  let sy = fy;
  let ex = tx;
  let ey = ty;

  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx >= 0) {
      sx = from.x + fb.w;
      ex = to.x;
    } else {
      sx = from.x;
      ex = to.x + tb.w;
    }
    const mx = (sx + ex) / 2;
    return {
      d: `M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${ey}, ${ex} ${ey}`,
      lx: mx,
      ly: (sy + ey) / 2 - 8,
    };
  } else {
    if (dy >= 0) {
      sy = from.y + fb.h;
      ey = to.y;
    } else {
      sy = from.y;
      ey = to.y + tb.h;
    }
    const my = (sy + ey) / 2;
    return {
      d: `M ${sx} ${sy} C ${sx} ${my}, ${ex} ${my}, ${ex} ${ey}`,
      lx: (sx + ex) / 2 + 6,
      ly: my,
    };
  }
}

export function BpmnCanvas({
  diagrams,
  activeDiagramId,
  diagram,
  projectKey,
  tableNames,
  reusableComponents,
  onSelectDiagram,
  onAddDiagram,
  onRenameDiagram,
  onDuplicateDiagram,
  onDeleteDiagram,
  onChange,
  onChangeReusableComponents,
  onGenerateDbml,
  onOpenAi,
}: BpmnCanvasProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    diagram.nodes[0]?.id ?? null
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [connectingFrom, setConnectingFrom] = useState<string | null>(null);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState<{
    id: string;
    offsetX: number;
    offsetY: number;
    snapshotSaved: boolean;
  } | null>(null);
  const [history, setHistory] = useState<BpmnDiagram[]>([]);
  const [newLaneName, setNewLaneName] = useState("");
  const [editingLane, setEditingLane] = useState<string | null>(null);
  const [editingLaneDraft, setEditingLaneDraft] = useState("");
  const [laneError, setLaneError] = useState<string | null>(null);
  const [newDiagramName, setNewDiagramName] = useState("");
  const [editingDiagramId, setEditingDiagramId] = useState<string | null>(null);
  const [editingDiagramDraft, setEditingDiagramDraft] = useState("");
  const [sidebarTab, setSidebarTab] = useState<"elements" | "reusable" | "lanes">("elements");
  const [expandOpen, setExpandOpen] = useState(false);
  const [copiedFlow, setCopiedFlow] = useState(false);

  // Reusable Component creator/editor state
  const [compModalOpen, setCompModalOpen] = useState(false);
  const [editingCompId, setEditingCompId] = useState<string | null>(null);
  const [compDraft, setCompDraft] = useState<Omit<BpmnReusableComponent, "id">>({
    name: "",
    category: "db",
    nodeType: "db_action",
    dbOperation: "READ",
    targetTable: tableNames[0] || "orders",
    linkedDiagramId: "",
    queryTemplate: "",
    description: "",
  });

  const boardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setHistory([]);
    setSelectedNodeId(diagram.nodes[0]?.id ?? null);
    setSelectedEdgeId(null);
    setEditingLane(null);
    setLaneError(null);
    setEditingDiagramId(null);
  }, [projectKey, activeDiagramId]);

  const selectedNode = diagram.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedEdge = diagram.edges.find((e) => e.id === selectedEdgeId) ?? null;
  const activeDiagramName =
    diagrams.find((d) => d.id === activeDiagramId)?.name || "Diagram BPMN";

  const expandedFlow = useMemo(
    () => expandBpmnDiagramFlow(activeDiagramId, diagrams, reusableComponents),
    [activeDiagramId, diagrams, reusableComponents]
  );

  const commit = (next: BpmnDiagram) => {
    setHistory((prev) => [...prev.slice(-24), diagram]);
    onChange(next);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    onChange(prev);
  };

  const deleteNode = (id: string) => {
    commit({
      ...diagram,
      nodes: diagram.nodes.filter((n) => n.id !== id),
      edges: diagram.edges.filter((e) => e.from !== id && e.to !== id),
    });
    if (selectedNodeId === id) setSelectedNodeId(null);
  };

  const deleteEdge = (id: string) => {
    commit({
      ...diagram,
      edges: diagram.edges.filter((e) => e.id !== id),
    });
    if (selectedEdgeId === id) setSelectedEdgeId(null);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (e.key === "Escape") {
        setExpandOpen(false);
        setCompModalOpen(false);
      }
      if ((e.key === "Delete" || e.key === "Backspace") && !expandOpen && !compModalOpen) {
        if (selectedNodeId) {
          e.preventDefault();
          deleteNode(selectedNodeId);
        } else if (selectedEdgeId) {
          e.preventDefault();
          deleteEdge(selectedEdgeId);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const placeInLane = (laneName?: string) => {
    const targetLane = laneName || selectedNode?.lane || diagram.lanes[0] || "Utama";
    const laneIdx = Math.max(0, diagram.lanes.indexOf(targetLane));
    const laneNodes = diagram.nodes.filter((n) => n.lane === targetLane);
    const baseY = snap(24 + laneIdx * LANE_HEIGHT + 44);
    const slots = [90, 258, 426, 594, 762];
    const freeX = slots.find((sx) =>
      laneNodes.every((n) => Math.abs(n.x - sx) > 84 || Math.abs(n.y - baseY) > 36)
    );
    const staggerIdx = laneNodes.length % 5;
    const x = Math.min(
      CANVAS_WIDTH - 170,
      snap(freeX !== undefined ? freeX : slots[staggerIdx] + 24)
    );
    const y = freeX !== undefined ? baseY : snap(baseY + (laneNodes.length >= 5 ? 28 : 0));
    return { lane: targetLane, x, y };
  };

  const addNode = (type: BpmnNodeType, overrides: Partial<BpmnNode> = {}) => {
    const id = `n_${Date.now().toString(36)}_${Math.floor(Math.random() * 99)}`;
    const pos = placeInLane(overrides.lane);
    const nextNode: BpmnNode = {
      id,
      type,
      label: overrides.label || getBpmnDefaultLabel(type),
      lane: pos.lane,
      x: pos.x,
      y: pos.y,
      description: overrides.description || "",
      ...(type === "db_action"
        ? {
            dbOperation: overrides.dbOperation || "READ",
            targetTable: overrides.targetTable || tableNames[0] || "orders",
            queryTemplate:
              overrides.queryTemplate ||
              `SELECT * FROM ${overrides.targetTable || tableNames[0] || "orders"} LIMIT 10;`,
          }
        : {}),
      ...(type === "call_activity" || type === "link_event"
        ? {
            linkedDiagramId:
              overrides.linkedDiagramId ||
              diagrams.find((d) => d.id !== activeDiagramId)?.id ||
              "",
          }
        : {}),
      ...(overrides.reusableRefId ? { reusableRefId: overrides.reusableRefId } : {}),
    };
    commit({ ...diagram, nodes: [...diagram.nodes, nextNode] });
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
  };

  const insertReusableComponent = (comp: BpmnReusableComponent) => {
    addNode(comp.nodeType, {
      label: comp.name,
      reusableRefId: comp.id,
      dbOperation: comp.dbOperation,
      targetTable: comp.targetTable,
      linkedDiagramId: comp.linkedDiagramId,
      queryTemplate: comp.queryTemplate,
      description: comp.description,
    });
  };

  const openNewCompModal = () => {
    setEditingCompId(null);
    setCompDraft({
      name: "",
      category: "db",
      nodeType: "db_action",
      dbOperation: "READ",
      targetTable: tableNames[0] || "orders",
      linkedDiagramId: diagrams.find((d) => d.id !== activeDiagramId)?.id || "",
      queryTemplate: "",
      description: "",
    });
    setCompModalOpen(true);
  };

  const openEditCompModal = (comp: BpmnReusableComponent) => {
    setEditingCompId(comp.id);
    setCompDraft({
      name: comp.name,
      category: comp.category,
      nodeType: comp.nodeType,
      dbOperation: comp.dbOperation || "READ",
      targetTable: comp.targetTable || tableNames[0] || "orders",
      linkedDiagramId: comp.linkedDiagramId || "",
      queryTemplate: comp.queryTemplate || "",
      description: comp.description || "",
    });
    setCompModalOpen(true);
  };

  const saveReusableComponent = (e: React.FormEvent) => {
    e.preventDefault();
    const name = compDraft.name.trim();
    if (!name) return;
    const payload: BpmnReusableComponent = {
      id: editingCompId || `cmp_${Date.now().toString(36)}`,
      name,
      category: compDraft.category,
      nodeType: compDraft.nodeType,
      dbOperation: compDraft.nodeType === "db_action" ? compDraft.dbOperation : undefined,
      targetTable: compDraft.nodeType === "db_action" ? compDraft.targetTable : undefined,
      linkedDiagramId:
        compDraft.nodeType === "call_activity" || compDraft.nodeType === "link_event"
          ? compDraft.linkedDiagramId || undefined
          : undefined,
      queryTemplate: compDraft.queryTemplate?.trim() || undefined,
      description: compDraft.description?.trim() || undefined,
    };
    const nextList = editingCompId
      ? reusableComponents.map((c) => (c.id === editingCompId ? payload : c))
      : [...reusableComponents, payload];
    onChangeReusableComponents(nextList);
    setCompModalOpen(false);
  };

  const handleDuplicateNode = (id: string) => {
    const { diagram: next, newNodeId } = duplicateBpmnNode(diagram, id);
    if (!newNodeId) return;
    commit(next);
    setSelectedNodeId(newNodeId);
    setSelectedEdgeId(null);
  };

  const updateNode = (id: string, patch: Partial<BpmnNode>) => {
    onChange({
      ...diagram,
      nodes: diagram.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    });
  };

  const updateEdge = (id: string, patch: Partial<BpmnEdge>) => {
    onChange({
      ...diagram,
      edges: diagram.edges.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    });
  };

  const handleAddLane = () => {
    const trimmed = newLaneName.trim();
    if (!trimmed) return;
    if (diagram.lanes.includes(trimmed)) {
      setLaneError(`Swimlane "${trimmed}" sudah ada.`);
      return;
    }
    setLaneError(null);
    commit(addBpmnLane(diagram, trimmed));
    setNewLaneName("");
  };

  const startRenameLane = (lane: string) => {
    setSidebarTab("lanes");
    setEditingLane(lane);
    setEditingLaneDraft(lane);
    setLaneError(null);
  };

  const saveRenameLane = () => {
    if (!editingLane) return;
    const trimmed = editingLaneDraft.trim();
    if (!trimmed) {
      setLaneError("Nama swimlane tidak boleh kosong.");
      return;
    }
    if (trimmed !== editingLane && diagram.lanes.includes(trimmed)) {
      setLaneError(`Swimlane "${trimmed}" sudah digunakan.`);
      return;
    }
    setLaneError(null);
    if (trimmed !== editingLane) {
      commit(renameBpmnLane(diagram, editingLane, trimmed));
    }
    setEditingLane(null);
  };

  const handleMoveLane = (idx: number, dir: -1 | 1) => {
    commit(moveBpmnLane(diagram, idx, dir, LANE_HEIGHT));
  };

  const handleDeleteLane = (lane: string) => {
    if (diagram.lanes.length <= 1) {
      setLaneError("Minimal harus ada 1 swimlane.");
      return;
    }
    setLaneError(null);
    commit(deleteBpmnLane(diagram, lane, LANE_HEIGHT));
    if (editingLane === lane) setEditingLane(null);
  };

  const toCanvasCoords = (clientX: number, clientY: number) => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left) / zoom,
      y: (clientY - rect.top) / zoom,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      const pt = toCanvasCoords(e.clientX, e.clientY);
      const nx = Math.max(48, Math.min(CANVAS_WIDTH - 60, snap(pt.x - dragging.offsetX)));
      const maxH = Math.max(1, diagram.lanes.length) * LANE_HEIGHT + 40;
      const ny = Math.max(24, Math.min(maxH - 40, snap(pt.y - dragging.offsetY)));
      const laneIdx = Math.min(
        Math.max(0, Math.floor((ny - 24) / LANE_HEIGHT)),
        Math.max(0, diagram.lanes.length - 1)
      );
      if (!dragging.snapshotSaved) {
        setHistory((prev) => [...prev.slice(-24), diagram]);
        setDragging((d) => (d ? { ...d, snapshotSaved: true } : null));
      }
      updateNode(dragging.id, {
        x: nx,
        y: ny,
        lane: diagram.lanes[laneIdx] ?? diagram.lanes[0] ?? "Utama",
      });
    } else if (connectingFrom) {
      setPointerPos(toCanvasCoords(e.clientX, e.clientY));
    }
  };

  const handlePointerUp = () => {
    setDragging(null);
    setConnectingFrom(null);
    setPointerPos(null);
  };

  const finishConnection = (targetId: string) => {
    if (!connectingFrom || connectingFrom === targetId) return;
    const exists = diagram.edges.some(
      (e) => e.from === connectingFrom && e.to === targetId
    );
    if (!exists) {
      const newEdge: BpmnEdge = {
        id: `e_${Date.now().toString(36)}`,
        from: connectingFrom,
        to: targetId,
        label: "",
      };
      commit({ ...diagram, edges: [...diagram.edges, newEdge] });
      setSelectedEdgeId(newEdge.id);
      setSelectedNodeId(null);
    }
    setConnectingFrom(null);
    setPointerPos(null);
  };

  const handleCopyExpandedMd = async () => {
    try {
      await navigator.clipboard.writeText(
        exportExpandedFlowMarkdown(activeDiagramName, expandedFlow.steps)
      );
      setCopiedFlow(true);
      setTimeout(() => setCopiedFlow(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadExpandedMd = () => {
    const md = exportExpandedFlowMarkdown(activeDiagramName, expandedFlow.steps);
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `alur-utuh-${activeDiagramName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalHeight = Math.max(2, diagram.lanes.length) * LANE_HEIGHT + 64;

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row bg-[#F7F8FA]">
      {/* Left Sidebar: Multi-BPMN Diagram List + Tabbed Palette / Reusable / Swimlanes */}
      <aside className="w-full lg:w-[272px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#E2E8F0] bg-white flex flex-col overflow-hidden">
        <div className="p-3 border-b border-[#E2E8F0] space-y-2 shrink-0">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#0F172A]">Daftar Diagram BPMN</h2>
            <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
              {diagrams.length}
            </span>
          </div>
          <div className="space-y-1 max-h-[140px] overflow-y-auto">
            {diagrams.map((item) => {
              const isActive = item.id === activeDiagramId;
              const isEditing = editingDiagramId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-md border px-2 py-1.5 transition-colors ${
                    isActive
                      ? "bg-[#EFF6FF] border-[#BFDBFE]"
                      : "border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white"
                  }`}
                >
                  {isEditing ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        autoFocus
                        aria-label={`Ubah nama diagram ${item.name}`}
                        value={editingDiagramDraft}
                        onChange={(e) => setEditingDiagramDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && editingDiagramDraft.trim()) {
                            onRenameDiagram(item.id, editingDiagramDraft.trim());
                            setEditingDiagramId(null);
                          }
                          if (e.key === "Escape") setEditingDiagramId(null);
                        }}
                        className="flex-1 min-w-0 h-6 px-1.5 text-xs rounded border border-[#2563EB] bg-white"
                      />
                      <button
                        type="button"
                        aria-label="Simpan nama diagram"
                        onClick={() => {
                          if (editingDiagramDraft.trim()) {
                            onRenameDiagram(item.id, editingDiagramDraft.trim());
                          }
                          setEditingDiagramId(null);
                        }}
                        className="w-6 h-6 rounded hover:bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectDiagram(item.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div
                          className={`text-xs truncate ${
                            isActive ? "text-[#1D4ED8] font-semibold" : "text-[#0F172A] font-medium"
                          }`}
                        >
                          {item.name}
                        </div>
                        <div className="text-[10px] text-[#64748B] tabular-nums">
                          {item.diagram.nodes.length} elemen · {item.diagram.lanes.length} lane
                        </div>
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          aria-label={`Edit nama diagram ${item.name}`}
                          onClick={() => {
                            setEditingDiagramId(item.id);
                            setEditingDiagramDraft(item.name);
                          }}
                          className="w-5 h-5 rounded hover:bg-white text-[#2563EB] flex items-center justify-center"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Duplikat diagram ${item.name}`}
                          onClick={() => onDuplicateDiagram(item.id)}
                          className="w-5 h-5 rounded hover:bg-white text-[#475569] flex items-center justify-center"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={diagrams.length <= 1}
                          aria-label={`Hapus diagram ${item.name}`}
                          onClick={() => onDeleteDiagram(item.id)}
                          className="w-5 h-5 rounded hover:bg-[#FEE2E2] text-[#DC2626] disabled:opacity-30 flex items-center justify-center"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={newDiagramName}
              onChange={(e) => setNewDiagramName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newDiagramName.trim()) {
                  onAddDiagram(newDiagramName.trim());
                  setNewDiagramName("");
                }
              }}
              placeholder="Diagram BPMN baru..."
              aria-label="Nama diagram BPMN baru"
              className="flex-1 min-w-0 h-7 px-2 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white"
            />
            <button
              type="button"
              aria-label="Tambah diagram BPMN"
              onClick={() => {
                if (newDiagramName.trim()) {
                  onAddDiagram(newDiagramName.trim());
                  setNewDiagramName("");
                }
              }}
              className="h-7 px-2 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-[#0F172A]"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Sidebar Section Switcher */}
        <div className="grid grid-cols-3 border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-medium shrink-0">
          <button
            type="button"
            onClick={() => setSidebarTab("elements")}
            className={`py-2 border-b-2 transition-colors ${
              sidebarTab === "elements"
                ? "border-[#2563EB] text-[#1D4ED8] bg-white"
                : "border-transparent text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            Elemen (14)
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab("reusable")}
            className={`py-2 border-b-2 transition-colors ${
              sidebarTab === "reusable"
                ? "border-[#2563EB] text-[#1D4ED8] bg-white"
                : "border-transparent text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            Reusable ({reusableComponents.length})
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab("lanes")}
            className={`py-2 border-b-2 transition-colors ${
              sidebarTab === "lanes"
                ? "border-[#2563EB] text-[#1D4ED8] bg-white"
                : "border-transparent text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            Lane ({diagram.lanes.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          {sidebarTab === "elements" && (
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-1">
              {PALETTE.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => addNode(item.type)}
                    className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-transparent hover:border-[#E2E8F0] hover:bg-[#F8FAFC] text-left transition-colors"
                  >
                    <span
                      className={`w-6 h-6 rounded-md bg-[#F1F5F9] flex items-center justify-center shrink-0 ${
                        item.accent || "text-[#0F172A]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-medium text-[#0F172A] truncate">
                        {item.label}
                      </span>
                      <span className="hidden lg:block text-[10px] text-[#64748B] truncate">
                        {item.desc}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {sidebarTab === "reusable" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <p className="text-[10.5px] text-[#64748B] leading-snug">
                  Klik untuk sisipkan aksi DB atau sub-alur reusable ke kanvas.
                </p>
                <button
                  type="button"
                  onClick={openNewCompModal}
                  className="h-7 px-2 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium flex items-center gap-1 shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  <span>Buat</span>
                </button>
              </div>
              <div className="space-y-1.5">
                {reusableComponents.map((comp) => {
                  const opStyle = comp.dbOperation ? DB_OP_COLORS[comp.dbOperation] : null;
                  const targetDiag = comp.linkedDiagramId
                    ? diagrams.find((d) => d.id === comp.linkedDiagramId)
                    : null;
                  return (
                    <div
                      key={comp.id}
                      className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white p-2 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => insertReusableComponent(comp)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {opStyle && (
                              <span
                                className={`text-[9px] font-bold px-1.5 py-0.5 rounded border ${opStyle.bg} ${opStyle.text} ${opStyle.border}`}
                              >
                                {comp.dbOperation}
                              </span>
                            )}
                            {targetDiag && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded border bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]">
                                LINK
                              </span>
                            )}
                            <span className="text-xs font-semibold text-[#0F172A] truncate">
                              {comp.name}
                            </span>
                          </div>
                          {comp.targetTable && (
                            <div className="text-[10px] font-mono text-[#047857] mt-0.5 truncate">
                              tabel: {comp.targetTable}
                            </div>
                          )}
                          {targetDiag && (
                            <div className="text-[10px] text-[#2563EB] mt-0.5 truncate">
                              → {targetDiag.name}
                            </div>
                          )}
                          {comp.description && (
                            <div className="text-[10px] text-[#64748B] mt-0.5 line-clamp-1">
                              {comp.description}
                            </div>
                          )}
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            aria-label={`Edit komponen ${comp.name}`}
                            onClick={() => openEditCompModal(comp)}
                            className="w-6 h-6 rounded hover:bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus komponen ${comp.name}`}
                            onClick={() =>
                              onChangeReusableComponents(
                                reusableComponents.filter((c) => c.id !== comp.id)
                              )
                            }
                            className="w-6 h-6 rounded hover:bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {sidebarTab === "lanes" && (
            <div className="space-y-2">
              {diagram.lanes.map((lane, idx) => {
                const isEditing = editingLane === lane;
                const nodeCount = diagram.nodes.filter((n) => n.lane === lane).length;
                return (
                  <div
                    key={lane}
                    className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1.5"
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          autoFocus
                          aria-label={`Ubah nama swimlane ${lane}`}
                          value={editingLaneDraft}
                          onChange={(e) => setEditingLaneDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveRenameLane();
                            if (e.key === "Escape") {
                              setEditingLane(null);
                              setLaneError(null);
                            }
                          }}
                          className="flex-1 min-w-0 h-6 px-1.5 text-xs rounded border border-[#2563EB] bg-white text-[#0F172A]"
                        />
                        <button
                          type="button"
                          aria-label="Simpan nama swimlane"
                          onClick={saveRenameLane}
                          className="w-6 h-6 rounded hover:bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Batal ubah swimlane"
                          onClick={() => {
                            setEditingLane(null);
                            setLaneError(null);
                          }}
                          className="w-6 h-6 rounded hover:bg-[#E2E8F0] text-[#475569] flex items-center justify-center shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-1">
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-[#0F172A] truncate">
                            {lane}
                          </div>
                          <div className="text-[10px] text-[#64748B] tabular-nums">
                            {nodeCount} elemen
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label={`Naikkan swimlane ${lane}`}
                            onClick={() => handleMoveLane(idx, -1)}
                            className="w-6 h-6 rounded hover:bg-white text-[#475569] disabled:opacity-30 flex items-center justify-center"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === diagram.lanes.length - 1}
                            aria-label={`Turunkan swimlane ${lane}`}
                            onClick={() => handleMoveLane(idx, 1)}
                            className="w-6 h-6 rounded hover:bg-white text-[#475569] disabled:opacity-30 flex items-center justify-center"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Edit swimlane ${lane}`}
                            onClick={() => startRenameLane(lane)}
                            className="w-6 h-6 rounded hover:bg-white text-[#2563EB] flex items-center justify-center"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={diagram.lanes.length <= 1}
                            aria-label={`Hapus swimlane ${lane}`}
                            onClick={() => handleDeleteLane(lane)}
                            className="w-6 h-6 rounded hover:bg-[#FEE2E2] text-[#DC2626] disabled:opacity-30 flex items-center justify-center"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}

              {laneError && (
                <p role="alert" className="text-[11px] text-[#DC2626]">
                  {laneError}
                </p>
              )}

              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newLaneName}
                  onChange={(e) => {
                    setNewLaneName(e.target.value);
                    if (laneError) setLaneError(null);
                  }}
                  placeholder="Nama aktor baru..."
                  aria-label="Nama swimlane baru"
                  onKeyDown={(e) => e.key === "Enter" && handleAddLane()}
                  className="flex-1 min-w-0 h-8 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] focus:bg-white"
                />
                <button
                  type="button"
                  onClick={handleAddLane}
                  aria-label="Tambah swimlane"
                  className="h-8 px-2.5 rounded-md border border-[#E2E8F0] hover:bg-[#F1F5F9] text-[#0F172A]"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="p-2.5 border-t border-[#E2E8F0] shrink-0">
          <button
            type="button"
            onClick={() =>
              onOpenAi(
                "Tinjau alur BPMN ini dan usulkan komponen reusable (DB Read/Create/Update/Delete) atau link sub-proses agar rancangan lebih ringkas dan lengkap."
              )
            }
            className="w-full py-1.5 px-3 rounded-lg border border-[#E2E8F0] hover:border-[#2563EB]/40 text-xs font-medium text-[#2563EB] bg-white transition-colors"
          >
            Sempurnakan Alur dengan AI
          </button>
        </div>
      </aside>

      {/* Main Drafting Canvas */}
      <div className="flex-1 min-w-0 min-h-[420px] flex flex-col">
        <div className="h-11 px-4 border-b border-[#E2E8F0] bg-white flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-2.5 text-xs text-[#64748B] tabular-nums whitespace-nowrap shrink-0">
            <span>{diagram.lanes.length} lane</span>
            <span aria-hidden="true">·</span>
            <span>{diagram.nodes.length} elemen</span>
            <span aria-hidden="true">·</span>
            <span>{diagram.edges.length} koneksi</span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setExpandOpen(true)}
              className="h-7 px-2.5 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] flex items-center gap-1.5 text-xs font-medium whitespace-nowrap"
            >
              <Workflow className="w-3.5 h-3.5" />
              <span>Jabarkan Alur Utuh</span>
              {expandedFlow.expandedLinksCount > 0 && (
                <span className="text-[10px] font-mono bg-white px-1 rounded">
                  +{expandedFlow.expandedLinksCount} link
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              aria-label="Urungkan perubahan"
              className="h-7 px-2 rounded-md border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] disabled:opacity-40 flex items-center gap-1 text-xs whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <div className="flex items-center border border-[#E2E8F0] rounded-md overflow-hidden">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.1).toFixed(2))))}
                aria-label="Perkecil kanvas"
                className="h-7 w-7 flex items-center justify-center hover:bg-[#F1F5F9] text-[#475569]"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-xs font-mono tabular-nums text-[#0F172A] border-x border-[#E2E8F0]">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                aria-label="Perbesar kanvas"
                className="h-7 w-7 flex items-center justify-center hover:bg-[#F1F5F9] text-[#475569]"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                aria-label="Reset zoom kanvas"
                className="h-7 w-7 flex items-center justify-center hover:bg-[#F1F5F9] text-[#475569] border-l border-[#E2E8F0]"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            </div>
            <button
              type="button"
              onClick={onGenerateDbml}
              className="h-7 px-3 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <span>Sinkron Semua ke DBML</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div
          className="flex-1 overflow-auto dot-grid p-4"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onClick={() => {
            setSelectedNodeId(null);
            setSelectedEdgeId(null);
          }}
        >
          <div
            ref={boardRef}
            data-testid="bpmn-canvas"
            style={{
              width: CANVAS_WIDTH,
              height: totalHeight,
              transform: `scale(${zoom})`,
              transformOrigin: "top left",
            }}
            className="relative bg-white/85 border border-[#E2E8F0] rounded-xl overflow-hidden shadow-xs"
          >
            {diagram.lanes.map((lane, i) => (
              <div
                key={lane}
                style={{ top: 24 + i * LANE_HEIGHT, height: LANE_HEIGHT }}
                className="absolute left-0 right-0 border-y border-[#E2E8F0] flex"
              >
                <button
                  type="button"
                  title="Klik ganda untuk mengubah nama swimlane"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    startRenameLane(lane);
                  }}
                  className="w-10 shrink-0 bg-[#F8FAFC] hover:bg-[#EFF6FF] border-r border-[#E2E8F0] flex items-center justify-center transition-colors"
                >
                  <span
                    className="text-[11px] font-semibold text-[#475569] tracking-wide whitespace-nowrap"
                    style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
                  >
                    {lane}
                  </span>
                </button>
                <div className="flex-1" />
              </div>
            ))}

            <svg width={CANVAS_WIDTH} height={totalHeight} className="absolute inset-0 pointer-events-none">
              <defs>
                <marker
                  id="bpmn-arrow"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
                </marker>
                <marker
                  id="bpmn-arrow-active"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
                </marker>
              </defs>

              {diagram.edges.map((edge) => {
                const from = diagram.nodes.find((n) => n.id === edge.from);
                const to = diagram.nodes.find((n) => n.id === edge.to);
                if (!from || !to) return null;
                const { d, lx, ly } = buildEdgePath(from, to);
                const isSelected = selectedEdgeId === edge.id;
                const labelW = edge.label ? Math.max(46, edge.label.length * 6.5 + 16) : 0;
                return (
                  <g
                    key={edge.id}
                    className="pointer-events-auto cursor-pointer"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      setSelectedEdgeId(edge.id);
                      setSelectedNodeId(null);
                    }}
                  >
                    <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
                    <path
                      d={d}
                      fill="none"
                      stroke={isSelected ? "#2563EB" : "#475569"}
                      strokeWidth={isSelected ? 2.2 : 1.5}
                      markerEnd={isSelected ? "url(#bpmn-arrow-active)" : "url(#bpmn-arrow)"}
                    />
                    {edge.label && (
                      <g transform={`translate(${lx}, ${ly})`}>
                        <rect
                          x={-labelW / 2}
                          y={-10}
                          width={labelW}
                          height={20}
                          rx={4}
                          fill="#FFFFFF"
                          stroke={isSelected ? "#2563EB" : "#E2E8F0"}
                        />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          className="text-[10px] font-medium fill-[#334155]"
                        >
                          {edge.label}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {connectingFrom &&
                pointerPos &&
                (() => {
                  const src = diagram.nodes.find((n) => n.id === connectingFrom);
                  if (!src) return null;
                  const b = getNodeBox(src);
                  return (
                    <line
                      x1={src.x + b.w}
                      y1={src.y + b.h / 2}
                      x2={pointerPos.x}
                      y2={pointerPos.y}
                      stroke="#2563EB"
                      strokeWidth={1.8}
                      strokeDasharray="5 4"
                      markerEnd="url(#bpmn-arrow-active)"
                    />
                  );
                })()}
            </svg>

            {diagram.nodes.map((node) => {
              const box = getNodeBox(node);
              const isSelected = selectedNodeId === node.id;
              const linkedDiag = node.linkedDiagramId
                ? diagrams.find((d) => d.id === node.linkedDiagramId)
                : null;
              const opStyle = DB_OP_COLORS[node.dbOperation || "READ"];

              const startDrag = (e: React.PointerEvent) => {
                e.stopPropagation();
                if (connectingFrom && connectingFrom !== node.id) {
                  finishConnection(node.id);
                  return;
                }
                const pt = toCanvasCoords(e.clientX, e.clientY);
                setSelectedNodeId(node.id);
                setSelectedEdgeId(null);
                setDragging({
                  id: node.id,
                  offsetX: pt.x - node.x,
                  offsetY: pt.y - node.y,
                  snapshotSaved: false,
                });
              };

              return (
                <div
                  key={node.id}
                  data-node-id={node.id}
                  style={{ left: node.x, top: node.y, width: box.w, height: box.h }}
                  onPointerDown={startDrag}
                  onPointerUp={(e) => {
                    if (connectingFrom && connectingFrom !== node.id) {
                      e.stopPropagation();
                      finishConnection(node.id);
                    }
                  }}
                  onDoubleClick={(e) => {
                    if (node.linkedDiagramId && diagrams.some((d) => d.id === node.linkedDiagramId)) {
                      e.stopPropagation();
                      onSelectDiagram(node.linkedDiagramId);
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedNodeId(node.id);
                    setSelectedEdgeId(null);
                  }}
                  className="absolute group select-none"
                >
                  {node.type === "start" && (
                    <div
                      className={`w-full h-full rounded-full bg-[#ECFDF5] border-2 border-[#16A34A] flex items-center justify-center shadow-xs ${
                        isSelected ? "ring-2 ring-[#2563EB] ring-offset-2" : ""
                      }`}
                    >
                      <span className="text-[10px] font-semibold text-[#15803D] px-1 text-center leading-tight">
                        {node.label}
                      </span>
                    </div>
                  )}

                  {node.type === "end" && (
                    <div
                      className={`w-full h-full rounded-full bg-[#FEF2F2] border-[3px] border-[#DC2626] flex items-center justify-center shadow-xs ${
                        isSelected ? "ring-2 ring-[#2563EB] ring-offset-2" : ""
                      }`}
                    >
                      <span className="text-[10px] font-semibold text-[#B91C1C] px-1 text-center leading-tight">
                        {node.label}
                      </span>
                    </div>
                  )}

                  {(node.type === "timer_event" || node.type === "message_event" || node.type === "link_event") && (
                    <div className="w-full h-full relative flex items-center justify-center">
                      <div
                        className={`w-full h-full rounded-full border-2 flex items-center justify-center shadow-xs ${
                          node.type === "link_event"
                            ? "bg-[#F5F3FF] border-[#7C3AED] text-[#6D28D9]"
                            : node.type === "timer_event"
                            ? "bg-[#FFFBEB] border-[#D97706] text-[#B45309]"
                            : "bg-[#EFF6FF] border-[#2563EB] text-[#1D4ED8]"
                        } ${isSelected ? "ring-2 ring-[#2563EB] ring-offset-2" : ""}`}
                      >
                        {node.type === "link_event" ? (
                          <Link2 className="w-4 h-4" />
                        ) : node.type === "timer_event" ? (
                          <Clock className="w-4 h-4" />
                        ) : (
                          <Mail className="w-4 h-4" />
                        )}
                      </div>
                      <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 text-[10px] font-medium text-[#0F172A] whitespace-nowrap bg-white/95 px-1 rounded border border-[#E2E8F0]">
                        {node.label}
                        {linkedDiag ? ` → ${linkedDiag.name}` : ""}
                      </span>
                    </div>
                  )}

                  {(node.type === "gateway" || node.type === "parallel_gateway") && (
                    <div className="w-full h-full relative flex items-center justify-center">
                      <div
                        className={`w-10 h-10 rotate-45 rounded-[4px] bg-[#FFFBEB] border-2 border-[#D97706] shadow-xs flex items-center justify-center ${
                          isSelected ? "ring-2 ring-[#2563EB] ring-offset-2" : ""
                        }`}
                      >
                        <span className="-rotate-45 text-sm font-bold text-[#B45309]">
                          {node.type === "parallel_gateway" ? "+" : "×"}
                        </span>
                      </div>
                      <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 text-[11px] font-medium text-[#0F172A] whitespace-nowrap bg-white/90 px-1 rounded">
                        {node.label}
                      </span>
                    </div>
                  )}

                  {(node.type === "task" || node.type === "service") && (
                    <div
                      className={`w-full h-full rounded-lg bg-white border ${
                        isSelected
                          ? "border-[#2563EB] ring-2 ring-[#2563EB]/20"
                          : "border-[#CBD5E1] hover:border-[#94A3B8]"
                      } px-3 py-1.5 flex flex-col justify-center shadow-xs transition-colors`}
                    >
                      <div className="flex items-center gap-1.5 text-[10px] text-[#64748B] mb-0.5">
                        {node.type === "service" ? (
                          <Cog className="w-3 h-3 shrink-0 text-[#2563EB]" />
                        ) : (
                          <Square className="w-2.5 h-2.5 shrink-0" />
                        )}
                        <span className="truncate">
                          {node.type === "service" ? "Sistem" : node.lane}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[#0F172A] leading-tight line-clamp-2">
                        {node.label}
                      </span>
                    </div>
                  )}

                  {node.type === "db_action" && (
                    <div
                      className={`w-full h-full rounded-lg bg-white border-2 ${
                        isSelected ? "border-[#2563EB] ring-2 ring-[#2563EB]/20" : opStyle.border
                      } px-2.5 py-1.5 flex flex-col justify-center shadow-xs`}
                    >
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span
                          className={`text-[9px] font-bold px-1 py-0.2 rounded ${opStyle.bg} ${opStyle.text}`}
                        >
                          DB {node.dbOperation || "READ"}
                        </span>
                        <span className="text-[9.5px] font-mono text-[#64748B] truncate">
                          {node.targetTable || "tabel"}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[#0F172A] leading-tight line-clamp-1">
                        {node.label}
                      </span>
                    </div>
                  )}

                  {node.type === "call_activity" && (
                    <div
                      title={
                        linkedDiag
                          ? `Klik ganda untuk membuka diagram "${linkedDiag.name}"`
                          : "Hubungkan ke diagram BPMN lain di panel Properti"
                      }
                      className={`w-full h-full rounded-lg bg-[#EFF6FF] border-[3px] ${
                        isSelected ? "border-[#1D4ED8] ring-2 ring-[#2563EB]/30" : "border-[#3B82F6]"
                      } px-2.5 py-1.5 flex flex-col justify-center shadow-xs`}
                    >
                      <div className="flex items-center gap-1 text-[9.5px] font-semibold text-[#1D4ED8] mb-0.5">
                        <Link2 className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {linkedDiag ? linkedDiag.name : "Link Sub-Alur"}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[#0F172A] leading-tight line-clamp-1">
                        {node.label}
                      </span>
                    </div>
                  )}

                  {node.type === "subprocess" && (
                    <div
                      className={`w-full h-full rounded-lg bg-[#F8FAFC] border border-dashed border-[#475569] ${
                        isSelected ? "ring-2 ring-[#2563EB]" : ""
                      } px-2.5 py-1.5 flex flex-col justify-center shadow-xs`}
                    >
                      <div className="flex items-center justify-between text-[9.5px] text-[#475569] mb-0.5">
                        <span>Sub-Proses</span>
                        <span className="font-mono font-bold border border-[#CBD5E1] px-1 rounded leading-none">
                          +
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[#0F172A] leading-tight line-clamp-2">
                        {node.label}
                      </span>
                    </div>
                  )}

                  {node.type === "datastore" && (
                    <div
                      className={`w-full h-full rounded-lg bg-[#F8FAFC] border ${
                        isSelected ? "border-[#2563EB] ring-2 ring-[#2563EB]/20" : "border-[#64748B]"
                      } px-3 py-1.5 flex items-center gap-2 shadow-xs`}
                    >
                      <Database className="w-4 h-4 text-[#2563EB] shrink-0" />
                      <span className="text-xs font-semibold text-[#0F172A] leading-tight line-clamp-2">
                        {node.label}
                      </span>
                    </div>
                  )}

                  {node.type === "note" && (
                    <div
                      className={`w-full h-full rounded-md bg-[#FEFCE8] border border-dashed ${
                        isSelected ? "border-[#2563EB]" : "border-[#CA8A04]"
                      } px-2.5 py-1.5 flex items-center shadow-xs`}
                    >
                      <span className="text-[11px] text-[#713F12] leading-snug line-clamp-3">
                        {node.label}
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    aria-label={`Hubungkan dari ${node.label}`}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setConnectingFrom(node.id);
                      setPointerPos(toCanvasCoords(e.clientX, e.clientY));
                    }}
                    className={`absolute -right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-[#2563EB] border-2 border-white shadow-sm transition-opacity ${
                      isSelected ? "opacity-100" : "opacity-0 group-hover:opacity-100"
                    }`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right Properties Inspector */}
      <aside className="w-full lg:w-[262px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#E2E8F0] bg-white p-4 overflow-y-auto">
        <h2 className="text-sm font-semibold text-[#0F172A] mb-3">Properti</h2>

        {selectedNode ? (
          <div className="space-y-3.5">
            <div>
              <label htmlFor="bpmn-node-label" className="block text-xs font-medium text-[#475569] mb-1">
                Label Elemen
              </label>
              <input
                id="bpmn-node-label"
                type="text"
                value={selectedNode.label}
                onChange={(e) => updateNode(selectedNode.id, { label: e.target.value })}
                className="w-full h-9 px-3 text-sm rounded-md border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-[#0F172A]"
              />
            </div>

            <div>
              <label htmlFor="bpmn-node-type" className="block text-xs font-medium text-[#475569] mb-1">
                Tipe BPMN
              </label>
              <select
                id="bpmn-node-type"
                value={selectedNode.type}
                onChange={(e) => updateNode(selectedNode.id, { type: e.target.value as BpmnNodeType })}
                className="w-full h-9 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-[#0F172A]"
              >
                {PALETTE.map((p) => (
                  <option key={p.type} value={p.type}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {/* DB Action Settings */}
            {selectedNode.type === "db_action" && (
              <div className="p-2.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] space-y-2">
                <div className="text-[11px] font-semibold text-[#166534]">Konfigurasi Aksi DB</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    aria-label="Operasi database"
                    value={selectedNode.dbOperation || "READ"}
                    onChange={(e) =>
                      updateNode(selectedNode.id, { dbOperation: e.target.value as DbActionOp })
                    }
                    className="h-8 px-2 text-xs font-semibold rounded border border-[#BBF7D0] bg-white"
                  >
                    <option value="READ">READ</option>
                    <option value="CREATE">CREATE</option>
                    <option value="UPDATE">UPDATE</option>
                    <option value="DELETE">DELETE</option>
                    <option value="QUERY">QUERY</option>
                  </select>
                  <select
                    aria-label="Tabel target DB action"
                    value={selectedNode.targetTable || ""}
                    onChange={(e) => updateNode(selectedNode.id, { targetTable: e.target.value })}
                    className="h-8 px-2 text-xs font-mono rounded border border-[#BBF7D0] bg-white"
                  >
                    {tableNames.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                    <option value="">-- kustom --</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  aria-label="Template query aksi DB"
                  value={selectedNode.queryTemplate || ""}
                  onChange={(e) => updateNode(selectedNode.id, { queryTemplate: e.target.value })}
                  placeholder="SELECT * FROM orders WHERE id = :id;"
                  className="w-full p-2 text-[11px] font-mono rounded border border-[#BBF7D0] bg-white"
                />
              </div>
            )}

            {/* Cross-diagram Link Settings */}
            {(selectedNode.type === "call_activity" || selectedNode.type === "link_event") && (
              <div className="p-2.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] space-y-2">
                <div className="text-[11px] font-semibold text-[#1D4ED8]">Link ke Diagram Lain</div>
                <select
                  aria-label="Diagram BPMN tujuan link"
                  value={selectedNode.linkedDiagramId || ""}
                  onChange={(e) => updateNode(selectedNode.id, { linkedDiagramId: e.target.value })}
                  className="w-full h-8 px-2 text-xs rounded border border-[#BFDBFE] bg-white"
                >
                  <option value="">-- Pilih Diagram Tujuan --</option>
                  {diagrams.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} {d.id === activeDiagramId ? "(Diagram Ini)" : ""}
                    </option>
                  ))}
                </select>
                {selectedNode.linkedDiagramId &&
                  diagrams.some((d) => d.id === selectedNode.linkedDiagramId) && (
                    <button
                      type="button"
                      onClick={() => onSelectDiagram(selectedNode.linkedDiagramId!)}
                      className="w-full h-7 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-medium flex items-center justify-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Buka Diagram Tujuan</span>
                    </button>
                  )}
              </div>
            )}

            <div>
              <label htmlFor="bpmn-node-lane" className="block text-xs font-medium text-[#475569] mb-1">
                Swimlane / Aktor
              </label>
              <select
                id="bpmn-node-lane"
                value={selectedNode.lane}
                onChange={(e) => {
                  const nextLane = e.target.value;
                  const laneIdx = Math.max(0, diagram.lanes.indexOf(nextLane));
                  updateNode(selectedNode.id, {
                    lane: nextLane,
                    y: 24 + laneIdx * LANE_HEIGHT + 44,
                  });
                }}
                className="w-full h-9 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-[#0F172A]"
              >
                {diagram.lanes.map((lane) => (
                  <option key={lane} value={lane}>
                    {lane}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="bpmn-node-desc" className="block text-xs font-medium text-[#475569] mb-1">
                Catatan / Aturan Bisnis
              </label>
              <textarea
                id="bpmn-node-desc"
                rows={3}
                value={selectedNode.description || ""}
                onChange={(e) => updateNode(selectedNode.id, { description: e.target.value })}
                placeholder="Jelaskan input, validasi, atau output tahap ini..."
                className="w-full p-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-[#0F172A]"
              />
            </div>

            <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-xs text-[#64748B] font-mono tabular-nums">
              <span>X: {selectedNode.x}px</span>
              <span>Y: {selectedNode.y}px</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleDuplicateNode(selectedNode.id)}
                className="py-2 px-3 rounded-md border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#334155] text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplikat</span>
              </button>
              <button
                type="button"
                onClick={() => deleteNode(selectedNode.id)}
                className="py-2 px-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] text-xs font-medium flex items-center justify-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Hapus</span>
              </button>
            </div>
          </div>
        ) : selectedEdge ? (
          <div className="space-y-4">
            <div className="text-xs text-[#64748B]">Koneksi alur proses terpilih.</div>
            <div>
              <label htmlFor="bpmn-edge-label" className="block text-xs font-medium text-[#475569] mb-1">
                Label Kondisi / Panah
              </label>
              <input
                id="bpmn-edge-label"
                type="text"
                value={selectedEdge.label || ""}
                onChange={(e) => updateEdge(selectedEdge.id, { label: e.target.value })}
                placeholder="Contoh: Ya, Tidak, Lunas"
                className="w-full h-9 px-3 text-sm rounded-md border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white text-[#0F172A]"
              />
            </div>
            <div>
              <label htmlFor="bpmn-edge-from" className="block text-xs font-medium text-[#475569] mb-1">
                Dari Elemen
              </label>
              <select
                id="bpmn-edge-from"
                value={selectedEdge.from}
                onChange={(e) => updateEdge(selectedEdge.id, { from: e.target.value })}
                className="w-full h-9 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
              >
                {diagram.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bpmn-edge-to" className="block text-xs font-medium text-[#475569] mb-1">
                Ke Elemen
              </label>
              <select
                id="bpmn-edge-to"
                value={selectedEdge.to}
                onChange={(e) => updateEdge(selectedEdge.id, { to: e.target.value })}
                className="w-full h-9 px-2.5 text-xs rounded-md border border-[#E2E8F0] bg-[#F8FAFC]"
              >
                {diagram.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => deleteEdge(selectedEdge.id)}
              className="w-full py-2 px-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] text-xs font-medium flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus Koneksi</span>
            </button>
          </div>
        ) : (
          <div className="py-6 text-xs text-[#64748B] leading-relaxed space-y-2">
            <p>
              Pilih elemen untuk mengatur properti, aksi DB (READ/CREATE/UPDATE/DELETE),
              atau tautan <strong>Call Activity / Link</strong> ke diagram lain.
            </p>
            <p>
              Gunakan tab <strong>Reusable</strong> di kiri untuk membuat komponen aksi
              buatan sendiri agar penulisan alur kompleks jauh lebih singkat.
            </p>
          </div>
        )}
      </aside>

      {/* Modal: Jabarkan Alur Utuh (Recursive Expansion View) */}
      {expandOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Penjabaran Alur Utuh BPMN"
          className="fixed inset-0 z-50 bg-[#0F172A]/50 backdrop-blur-xs p-4 flex items-center justify-center"
        >
          <div className="bg-white border border-[#E2E8F0] rounded-xl w-full max-w-3xl max-h-[85vh] shadow-2xl flex flex-col overflow-hidden">
            <div className="h-12 px-5 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-[#0F172A] truncate">
                  Alur Utuh: {activeDiagramName}
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  {expandedFlow.steps.length} langkah terjabar · {expandedFlow.expandedLinksCount} tautan sub-alur diperluas
                  {expandedFlow.circularCount > 0 ? ` · ${expandedFlow.circularCount} link melingkar dicegah` : ""}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleCopyExpandedMd}
                  className="h-7 px-2.5 rounded border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-medium flex items-center gap-1"
                >
                  {copiedFlow ? <Check className="w-3.5 h-3.5 text-[#16A34A]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedFlow ? "Tersalin" : "Salin MD"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadExpandedMd}
                  className="h-7 px-2.5 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh .md</span>
                </button>
                <button
                  type="button"
                  aria-label="Tutup penjabaran alur"
                  onClick={() => setExpandOpen(false)}
                  className="w-8 h-8 rounded hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-1.5 bg-[#F8FAFC]">
              {expandedFlow.steps.map((s, idx) => {
                const opStyle = s.dbOperation ? DB_OP_COLORS[s.dbOperation as DbActionOp] : null;
                return (
                  <div
                    key={s.key}
                    style={{ marginLeft: s.depth * 22 }}
                    className={`rounded-lg border px-3 py-2 bg-white flex flex-col gap-1 ${
                      s.depth > 0 ? "border-l-4 border-l-[#3B82F6] border-[#E2E8F0]" : "border-[#E2E8F0]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                          {idx + 1}.
                        </span>
                        {s.incomingLabel && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569] font-medium">
                            [{s.incomingLabel}]
                          </span>
                        )}
                        <span className="text-xs font-semibold text-[#0F172A]">{s.label}</span>
                        {opStyle && (
                          <span
                            className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded border ${opStyle.bg} ${opStyle.text} ${opStyle.border}`}
                          >
                            DB {s.dbOperation} {s.targetTable ? `· ${s.targetTable}` : ""}
                          </span>
                        )}
                        {s.linkedDiagramName && (
                          <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                            Link → {s.linkedDiagramName}
                          </span>
                        )}
                        {s.isCircular && (
                          <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#B91C1C]">
                            Loop dicegah
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-[#64748B]">
                        {s.sourceDiagramName} · {s.lane}
                      </span>
                    </div>
                    {(s.description || s.queryTemplate) && (
                      <div className="pl-5 text-[11px] text-[#475569] space-y-0.5">
                        {s.description && <div>{s.description}</div>}
                        {s.queryTemplate && (
                          <div className="font-mono text-[10.5px] text-[#047857] bg-[#F0FDF4] px-2 py-0.5 rounded inline-block">
                            {s.queryTemplate}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Reusable BPMN Component */}
      {compModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Form Komponen Reusable BPMN"
          className="fixed inset-0 z-50 bg-[#0F172A]/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={saveReusableComponent}
            className="bg-white border border-[#E2E8F0] rounded-xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="h-11 px-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#0F172A]">
                {editingCompId ? "Edit Komponen Reusable" : "Buat Komponen Reusable"}
              </h2>
              <button
                type="button"
                aria-label="Tutup modal komponen"
                onClick={() => setCompModalOpen(false)}
                className="w-7 h-7 rounded hover:bg-[#F1F5F9] flex items-center justify-center text-[#475569]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#475569] mb-1">Nama Komponen</label>
                <input
                  type="text"
                  required
                  value={compDraft.name}
                  onChange={(e) => setCompDraft({ ...compDraft, name: e.target.value })}
                  placeholder="Contoh: DB Delete Draft Order"
                  className="w-full h-8 px-2.5 rounded border border-[#E2E8F0] bg-[#F8FAFC]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-[#475569] mb-1">Tipe Elemen</label>
                  <select
                    value={compDraft.nodeType}
                    onChange={(e) =>
                      setCompDraft({ ...compDraft, nodeType: e.target.value as BpmnNodeType })
                    }
                    className="w-full h-8 px-2 rounded border border-[#E2E8F0] bg-[#F8FAFC]"
                  >
                    <option value="db_action">Aksi DB (CRUD)</option>
                    <option value="call_activity">Call Activity (Link)</option>
                    <option value="service">Service Task</option>
                    <option value="message_event">Message Event</option>
                    <option value="subprocess">Sub-Proses</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#475569] mb-1">Kategori</label>
                  <select
                    value={compDraft.category}
                    onChange={(e) =>
                      setCompDraft({
                        ...compDraft,
                        category: e.target.value as BpmnReusableComponent["category"],
                      })
                    }
                    className="w-full h-8 px-2 rounded border border-[#E2E8F0] bg-[#F8FAFC]"
                  >
                    <option value="db">Database</option>
                    <option value="auth">Autentikasi</option>
                    <option value="notification">Notifikasi</option>
                    <option value="custom">Kustom</option>
                  </select>
                </div>
              </div>

              {compDraft.nodeType === "db_action" && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-medium text-[#475569] mb-1">Operasi DB</label>
                      <select
                        value={compDraft.dbOperation || "READ"}
                        onChange={(e) =>
                          setCompDraft({ ...compDraft, dbOperation: e.target.value as DbActionOp })
                        }
                        className="w-full h-8 px-2 rounded border border-[#E2E8F0] bg-[#F8FAFC]"
                      >
                        <option value="READ">READ</option>
                        <option value="CREATE">CREATE</option>
                        <option value="UPDATE">UPDATE</option>
                        <option value="DELETE">DELETE</option>
                        <option value="QUERY">QUERY</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-[#475569] mb-1">Tabel Target</label>
                      <select
                        value={compDraft.targetTable || ""}
                        onChange={(e) => setCompDraft({ ...compDraft, targetTable: e.target.value })}
                        className="w-full h-8 px-2 font-mono rounded border border-[#E2E8F0] bg-[#F8FAFC]"
                      >
                        {tableNames.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-[#475569] mb-1">Template Query</label>
                    <textarea
                      rows={2}
                      value={compDraft.queryTemplate || ""}
                      onChange={(e) => setCompDraft({ ...compDraft, queryTemplate: e.target.value })}
                      placeholder="DELETE FROM orders WHERE status = 'draft';"
                      className="w-full p-2 font-mono rounded border border-[#E2E8F0] bg-[#F8FAFC]"
                    />
                  </div>
                </>
              )}

              {(compDraft.nodeType === "call_activity" || compDraft.nodeType === "link_event") && (
                <div>
                  <label className="block font-medium text-[#475569] mb-1">Diagram Tujuan</label>
                  <select
                    value={compDraft.linkedDiagramId || ""}
                    onChange={(e) =>
                      setCompDraft({ ...compDraft, linkedDiagramId: e.target.value })
                    }
                    className="w-full h-8 px-2 rounded border border-[#E2E8F0] bg-[#F8FAFC]"
                  >
                    <option value="">-- Pilih Diagram --</option>
                    {diagrams.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-medium text-[#475569] mb-1">Deskripsi</label>
                <textarea
                  rows={2}
                  value={compDraft.description || ""}
                  onChange={(e) => setCompDraft({ ...compDraft, description: e.target.value })}
                  placeholder="Jelaskan kegunaan aksi reusable ini..."
                  className="w-full p-2 rounded border border-[#E2E8F0] bg-[#F8FAFC]"
                />
              </div>
            </div>
            <div className="px-4 py-3 border-t border-[#E2E8F0] bg-[#F8FAFC] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCompModalOpen(false)}
                className="h-8 px-3 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#475569]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="h-8 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-medium"
              >
                Simpan Komponen
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
