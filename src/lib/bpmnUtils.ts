import type {
  BpmnDiagram,
  BpmnNode,
  BpmnNodeType,
} from "../types/studio";

export const DEFAULT_LANE_HEIGHT = 148;
export const DEFAULT_CANVAS_WIDTH = 930;

export function addBpmnLane(diagram: BpmnDiagram, rawName: string): BpmnDiagram {
  const name = rawName.trim();
  if (!name || diagram.lanes.includes(name)) return diagram;
  return {
    ...diagram,
    lanes: [...diagram.lanes, name],
  };
}

export function renameBpmnLane(
  diagram: BpmnDiagram,
  oldName: string,
  rawNewName: string
): BpmnDiagram {
  const newName = rawNewName.trim();
  if (!newName || newName === oldName) return diagram;
  if (diagram.lanes.includes(newName)) return diagram;
  return {
    ...diagram,
    lanes: diagram.lanes.map((l) => (l === oldName ? newName : l)),
    nodes: diagram.nodes.map((n) =>
      n.lane === oldName ? { ...n, lane: newName } : n
    ),
  };
}

export function moveBpmnLane(
  diagram: BpmnDiagram,
  index: number,
  direction: -1 | 1,
  laneHeight = DEFAULT_LANE_HEIGHT
): BpmnDiagram {
  const targetIndex = index + direction;
  if (index < 0 || targetIndex < 0 || targetIndex >= diagram.lanes.length) {
    return diagram;
  }
  const laneA = diagram.lanes[index];
  const laneB = diagram.lanes[targetIndex];
  const nextLanes = [...diagram.lanes];
  nextLanes[index] = laneB;
  nextLanes[targetIndex] = laneA;

  const shift = (targetIndex - index) * laneHeight;
  const nextNodes = diagram.nodes.map((n) => {
    if (n.lane === laneA) return { ...n, y: Math.max(16, n.y + shift) };
    if (n.lane === laneB) return { ...n, y: Math.max(16, n.y - shift) };
    return n;
  });

  return {
    ...diagram,
    lanes: nextLanes,
    nodes: nextNodes,
  };
}

export function deleteBpmnLane(
  diagram: BpmnDiagram,
  laneName: string,
  laneHeight = DEFAULT_LANE_HEIGHT
): BpmnDiagram {
  if (diagram.lanes.length <= 1) return diagram;
  const removedIdx = diagram.lanes.indexOf(laneName);
  if (removedIdx === -1) return diagram;

  const nextLanes = diagram.lanes.filter((l) => l !== laneName);
  const fallbackLane = nextLanes[Math.max(0, removedIdx - 1)] ?? nextLanes[0];
  const thresholdY = 24 + (removedIdx + 1) * laneHeight;

  const nextNodes = diagram.nodes.map((n) => {
    if (n.lane === laneName) {
      const clampedY =
        removedIdx === 0
          ? Math.max(36, n.y)
          : Math.max(36, n.y - laneHeight);
      return { ...n, lane: fallbackLane, y: clampedY };
    }
    if (n.y >= thresholdY) {
      return { ...n, y: Math.max(36, n.y - laneHeight) };
    }
    return n;
  });

  return {
    ...diagram,
    lanes: nextLanes,
    nodes: nextNodes,
  };
}

export function duplicateBpmnNode(
  diagram: BpmnDiagram,
  nodeId: string
): { diagram: BpmnDiagram; newNodeId: string | null } {
  const src = diagram.nodes.find((n) => n.id === nodeId);
  if (!src) return { diagram, newNodeId: null };
  const newNodeId = `n_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`;
  const copy: BpmnNode = {
    ...src,
    id: newNodeId,
    label: `${src.label} (Salinan)`,
    x: Math.min(DEFAULT_CANVAS_WIDTH - 150, src.x + 28),
    y: src.y + 20,
  };
  return {
    diagram: { ...diagram, nodes: [...diagram.nodes, copy] },
    newNodeId,
  };
}

export function getBpmnDefaultLabel(type: BpmnNodeType): string {
  const labels: Record<BpmnNodeType, string> = {
    start: "Mulai",
    end: "Selesai",
    task: "Tugas Baru",
    service: "Proses Sistem",
    gateway: "Valid?",
    datastore: "DB Entitas",
    note: "Catatan aturan",
  };
  return labels[type];
}
