import type {
  BpmnDiagram,
  BpmnDiagramItem,
  BpmnNode,
  BpmnNodeType,
  BpmnReusableComponent,
} from "../types/studio";

export const DEFAULT_LANE_HEIGHT = 152;
export const DEFAULT_CANVAS_WIDTH = 980;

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
    call_activity: "Panggil Sub-Alur",
    db_action: "Aksi DB",
    link_event: "Link Alur",
    subprocess: "Sub-Proses",
    gateway: "Valid?",
    parallel_gateway: "Paralel",
    timer_event: "Timer / Jadwal",
    message_event: "Pesan / Event",
    datastore: "DB Entitas",
    note: "Catatan aturan",
  };
  return labels[type];
}

export function createDefaultReusableComponents(
  tableNames: string[],
  diagrams: BpmnDiagramItem[]
): BpmnReusableComponent[] {
  const mainTable =
    tableNames.find((t) => /order|visit|transaction|record/i.test(t)) ||
    tableNames[0] ||
    "orders";
  const secondTable =
    tableNames.find((t) => t !== mainTable && /product|item|medicine|stock/i.test(t)) ||
    tableNames[1] ||
    mainTable;
  const secondaryDiag = diagrams[1];

  const list: BpmnReusableComponent[] = [
    {
      id: "cmp_db_read",
      name: `DB Read ${mainTable}`,
      category: "db",
      nodeType: "db_action",
      dbOperation: "READ",
      targetTable: mainTable,
      queryTemplate: `SELECT * FROM ${mainTable} WHERE id = :id;`,
      description: `Ambil detail rekaman dari tabel ${mainTable}.`,
    },
    {
      id: "cmp_db_create",
      name: `DB Create ${mainTable}`,
      category: "db",
      nodeType: "db_action",
      dbOperation: "CREATE",
      targetTable: mainTable,
      queryTemplate: `INSERT INTO ${mainTable} (...) VALUES (...);`,
      description: `Simpan rekaman baru ke ${mainTable}.`,
    },
    {
      id: "cmp_db_update",
      name: `DB Update ${secondTable}`,
      category: "db",
      nodeType: "db_action",
      dbOperation: "UPDATE",
      targetTable: secondTable,
      queryTemplate: `UPDATE ${secondTable} SET status = 'updated' WHERE id = :id;`,
      description: `Perbarui status atau stok di ${secondTable}.`,
    },
    {
      id: "cmp_db_delete",
      name: `DB Delete ${mainTable}`,
      category: "db",
      nodeType: "db_action",
      dbOperation: "DELETE",
      targetTable: mainTable,
      queryTemplate: `DELETE FROM ${mainTable} WHERE id = :id;`,
      description: `Hapus rekaman terpilih dari ${mainTable}.`,
    },
    {
      id: "cmp_auth_check",
      name: "Validasi Sesi & RBAC",
      category: "auth",
      nodeType: "service",
      description: "Pastikan token JWT valid dan role pengguna memiliki izin aksi.",
    },
    {
      id: "cmp_notify",
      name: "Kirim Notifikasi WA/Email",
      category: "notification",
      nodeType: "message_event",
      description: "Kirim ringkasan status otomatis ke pelanggan atau admin.",
    },
  ];

  if (secondaryDiag) {
    list.push({
      id: `cmp_link_${secondaryDiag.id}`,
      name: `Link: ${secondaryDiag.name}`,
      category: "custom",
      nodeType: "call_activity",
      linkedDiagramId: secondaryDiag.id,
      description: `Panggil diagram "${secondaryDiag.name}" sebagai sub-alur reusable.`,
    });
  }

  return list;
}

export interface ExpandedFlowStep {
  key: string;
  depth: number;
  sourceDiagramId: string;
  sourceDiagramName: string;
  nodeId: string;
  label: string;
  type: BpmnNodeType;
  lane: string;
  dbOperation?: string;
  targetTable?: string;
  queryTemplate?: string;
  description?: string;
  reusableName?: string;
  linkedDiagramName?: string;
  incomingLabel?: string;
  isCircular?: boolean;
}

function orderDiagramNodes(diagram: BpmnDiagram): Array<{ node: BpmnNode; incomingLabel?: string }> {
  const nodeMap = new Map(diagram.nodes.map((n) => [n.id, n]));
  const inDegree = new Map<string, number>();
  const outgoing = new Map<string, Array<{ to: string; label?: string }>>();

  for (const n of diagram.nodes) {
    inDegree.set(n.id, 0);
    outgoing.set(n.id, []);
  }
  for (const e of diagram.edges) {
    if (!nodeMap.has(e.from) || !nodeMap.has(e.to)) continue;
    inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1);
    outgoing.get(e.from)!.push({ to: e.to, label: e.label });
  }

  const starts = diagram.nodes
    .filter((n) => n.type === "start" || (inDegree.get(n.id) || 0) === 0)
    .sort((a, b) => a.x - b.x || a.y - b.y);

  const visited = new Set<string>();
  const ordered: Array<{ node: BpmnNode; incomingLabel?: string }> = [];
  const queue: Array<{ id: string; incomingLabel?: string }> = starts.map((s) => ({
    id: s.id,
  }));

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (visited.has(cur.id)) continue;
    const node = nodeMap.get(cur.id);
    if (!node) continue;
    visited.add(cur.id);
    ordered.push({ node, incomingLabel: cur.incomingLabel });
    for (const edge of outgoing.get(cur.id) || []) {
      if (!visited.has(edge.to)) {
        queue.push({ id: edge.to, incomingLabel: edge.label });
      }
    }
  }

  // Append any disconnected nodes sorted visually
  const leftover = diagram.nodes
    .filter((n) => !visited.has(n.id))
    .sort((a, b) => a.y - b.y || a.x - b.x);
  for (const n of leftover) {
    ordered.push({ node: n });
  }

  return ordered;
}

/**
 * Recursively expands a BPMN diagram (including call_activity, link_event,
 * and reusable DB action references) into a complete end-to-end execution trace.
 */
export function expandBpmnDiagramFlow(
  rootDiagramId: string,
  diagrams: BpmnDiagramItem[],
  reusableComponents: BpmnReusableComponent[] = [],
  maxDepth = 4
): { steps: ExpandedFlowStep[]; circularCount: number; expandedLinksCount: number } {
  const diagMap = new Map(diagrams.map((d) => [d.id, d]));
  const compMap = new Map(reusableComponents.map((c) => [c.id, c]));
  const steps: ExpandedFlowStep[] = [];
  let circularCount = 0;
  let expandedLinksCount = 0;

  const visit = (diagId: string, depth: number, stack: Set<string>, prefix: string) => {
    const diagItem = diagMap.get(diagId);
    if (!diagItem) return;

    const ordered = orderDiagramNodes(diagItem.diagram);
    ordered.forEach(({ node, incomingLabel }, idx) => {
      const reusable = node.reusableRefId ? compMap.get(node.reusableRefId) : undefined;
      const linkedDiagId = node.linkedDiagramId || reusable?.linkedDiagramId;
      const linkedDiag = linkedDiagId ? diagMap.get(linkedDiagId) : undefined;
      const dbOperation = node.dbOperation || reusable?.dbOperation;
      const targetTable = node.targetTable || reusable?.targetTable;
      const queryTemplate = node.queryTemplate || reusable?.queryTemplate;
      const description = node.description || reusable?.description;

      const stepKey = `${prefix}${diagId}_${node.id}_${idx}`;
      const isCircular = Boolean(linkedDiag && (stack.has(linkedDiag.id) || depth >= maxDepth));

      steps.push({
        key: stepKey,
        depth,
        sourceDiagramId: diagItem.id,
        sourceDiagramName: diagItem.name,
        nodeId: node.id,
        label: node.label,
        type: node.type,
        lane: node.lane,
        dbOperation,
        targetTable,
        queryTemplate,
        description,
        reusableName: reusable?.name,
        linkedDiagramName: linkedDiag?.name,
        incomingLabel,
        isCircular: linkedDiag ? isCircular : undefined,
      });

      if (linkedDiag) {
        if (isCircular) {
          circularCount++;
        } else {
          expandedLinksCount++;
          const nextStack = new Set(stack);
          nextStack.add(linkedDiag.id);
          visit(linkedDiag.id, depth + 1, nextStack, `${stepKey}>`);
        }
      }
    });
  };

  visit(rootDiagramId, 0, new Set([rootDiagramId]), "");
  return { steps, circularCount, expandedLinksCount };
}

export function exportExpandedFlowMarkdown(
  rootDiagramName: string,
  steps: ExpandedFlowStep[]
): string {
  const lines: string[] = [
    `# Penjabaran Alur Utuh BPMN: ${rootDiagramName}`,
    "",
    `Total langkah terjabar: **${steps.length}**`,
    "",
  ];
  steps.forEach((s, i) => {
    const indent = "  ".repeat(s.depth);
    const meta: string[] = [s.type.toUpperCase(), `Lane: ${s.lane}`];
    if (s.dbOperation) meta.push(`DB ${s.dbOperation}${s.targetTable ? ` → ${s.targetTable}` : ""}`);
    if (s.linkedDiagramName) meta.push(`Link → ${s.linkedDiagramName}`);
    if (s.isCircular) meta.push("LINK MELINGKAR TERDETEKSI");
    lines.push(`${indent}${i + 1}. **${s.label}** _(${meta.join(" · ")})_`);
    if (s.description) lines.push(`${indent}   - ${s.description}`);
    if (s.queryTemplate) lines.push(`${indent}   - Query: \`${s.queryTemplate}\``);
  });
  return lines.join("\n") + "\n";
}
