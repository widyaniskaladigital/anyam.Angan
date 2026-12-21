import type {
  BpmnDiagramItem,
  BpmnReusableComponent,
  BpmnTourStep,
} from "../types/studio";
import { expandBpmnDiagramFlow } from "./bpmnUtils";

const ERROR_LABELS: Record<string, string> = {
  retry: "percobaan ulang otomatis",
  rollback: "pembatalan transaksi (rollback)",
  escalate: "eskalasi ke manajer terkait",
  notify: "pengiriman notifikasi peringatan",
  skip: "dilewati dengan catatan log",
};

function composeDefaultNarration(params: {
  label: string;
  type: string;
  lane: string;
  actorRole?: string;
  diagramName: string;
  description?: string;
  incomingLabel?: string;
  dbOperation?: string;
  targetTable?: string;
  slaDuration?: string;
  apiEndpoint?: string;
  errorHandling?: string;
  linkedDiagramName?: string;
  isCircular?: boolean;
}): string {
  const parts: string[] = [];
  const actor = params.actorRole || params.lane;

  if (params.incomingLabel) {
    parts.push(`Melanjutkan cabang "${params.incomingLabel}".`);
  }

  if (params.type === "start") {
    parts.push(
      `Kita memulai alur "${params.diagramName}" dari tahap "${params.label}" yang dipicu oleh ${actor}.`
    );
  } else if (params.type === "end") {
    parts.push(
      `Proses pada bagian "${params.diagramName}" berakhir di titik "${params.label}" bersama ${actor}.`
    );
  } else if (params.type === "gateway") {
    parts.push(
      `Di titik keputusan "${params.label}", ${actor} memeriksa kondisi bisnis sebelum memilih jalur berikutnya.`
    );
  } else if (params.type === "parallel_gateway") {
    parts.push(
      `Pada gerbang paralel "${params.label}", beberapa aktivitas dijalankan serentak agar proses lebih cepat.`
    );
  } else if (params.type === "db_action") {
    parts.push(
      `Sistem menjalankan aksi database ${params.dbOperation || "QUERY"} pada entitas ${
        params.targetTable || "terkait"
      } untuk tahap "${params.label}".`
    );
  } else if (params.type === "call_activity" || params.type === "link_event") {
    if (params.isCircular) {
      parts.push(
        `Tahap "${params.label}" merujuk kembali ke diagram "${
          params.linkedDiagramName || "sebelumnya"
        }", sehingga perulangan dihentikan otomatis.`
      );
    } else if (params.linkedDiagramName) {
      parts.push(
        `Dari "${params.label}", alur beralih secara terstruktur ke sub-diagram "${params.linkedDiagramName}".`
      );
    } else {
      parts.push(`Tahap penghubung "${params.label}" dijalankan oleh ${actor}.`);
    }
  } else {
    parts.push(`${actor} menjalankan langkah "${params.label}".`);
  }

  if (params.description) {
    const clean = params.description.trim();
    parts.push(clean.endsWith(".") ? clean : `${clean}.`);
  }
  if (params.apiEndpoint) {
    parts.push(`Terintegrasi melalui layanan ${params.apiEndpoint}.`);
  }
  if (params.slaDuration) {
    parts.push(`Target waktu penyelesaian adalah ${params.slaDuration}.`);
  }
  if (params.errorHandling && ERROR_LABELS[params.errorHandling]) {
    parts.push(`Jika terjadi kendala, diterapkan ${ERROR_LABELS[params.errorHandling]}.`);
  }

  return parts.join(" ");
}

/**
 * Build a complete storytelling presentation tour across linked BPMN diagrams
 * from upstream (hulu) to downstream (hilir), preserving per-node narration and pause timers.
 */
export function buildBpmnStoryTour(
  rootDiagramId: string,
  diagrams: BpmnDiagramItem[],
  reusableComponents: BpmnReusableComponent[] = [],
  options?: {
    maxDepth?: number;
    maxSteps?: number;
    defaultPauseMs?: number;
  }
): BpmnTourStep[] {
  const maxDepth = options?.maxDepth ?? 6;
  const maxSteps = options?.maxSteps ?? 48;
  const defaultPauseMs = options?.defaultPauseMs ?? 2500;

  const expanded = expandBpmnDiagramFlow(
    rootDiagramId,
    diagrams,
    reusableComponents,
    maxDepth
  );
  const diagMap = new Map(diagrams.map((d) => [d.id, d]));
  const compMap = new Map(reusableComponents.map((c) => [c.id, c]));

  return expanded.steps.slice(0, maxSteps).map((step, idx) => {
    const diagItem = diagMap.get(step.sourceDiagramId);
    const node = diagItem?.diagram.nodes.find((n) => n.id === step.nodeId);
    const reusable = node?.reusableRefId ? compMap.get(node.reusableRefId) : undefined;

    const actorRole = node?.actorRole || reusable?.actorRole;
    const slaDuration = node?.slaDuration || reusable?.slaDuration;
    const apiEndpoint = node?.apiEndpoint || reusable?.apiEndpoint;
    const errorHandling = node?.errorHandling || reusable?.errorHandling;
    const targetUiRoute = node?.targetUiRoute || reusable?.targetUiRoute;
    const customNarration = node?.storyNarration || reusable?.storyNarration;
    const pauseAfterMs =
      node?.pauseAfterMs ?? reusable?.pauseAfterMs ?? defaultPauseMs;
    const linkedDiagramId = node?.linkedDiagramId || reusable?.linkedDiagramId;

    const narration =
      customNarration && customNarration.trim().length > 0
        ? customNarration.trim()
        : composeDefaultNarration({
            label: step.label,
            type: step.type,
            lane: step.lane,
            actorRole,
            diagramName: step.sourceDiagramName,
            description: step.description,
            incomingLabel: step.incomingLabel,
            dbOperation: step.dbOperation,
            targetTable: step.targetTable,
            slaDuration,
            apiEndpoint,
            errorHandling,
            linkedDiagramName: step.linkedDiagramName,
            isCircular: step.isCircular,
          });

    return {
      key: step.key,
      stepIndex: idx,
      depth: step.depth,
      diagramId: step.sourceDiagramId,
      diagramName: step.sourceDiagramName,
      diagramDomain: diagItem?.domain,
      nodeId: step.nodeId,
      nodeType: step.type,
      label: step.label,
      lane: step.lane,
      actorRole,
      slaDuration,
      dbOperation: (step.dbOperation as BpmnTourStep["dbOperation"]) || undefined,
      targetTable: step.targetTable,
      apiEndpoint,
      errorHandling,
      queryTemplate: step.queryTemplate,
      targetUiRoute,
      linkedDiagramId,
      linkedDiagramName: step.linkedDiagramName,
      incomingLabel: step.incomingLabel,
      narration,
      pauseAfterMs: Math.max(500, Math.min(15000, pauseAfterMs)),
      isCircular: step.isCircular,
    };
  });
}

export function exportTourScriptMarkdown(
  projectName: string,
  steps: BpmnTourStep[]
): string {
  const lines: string[] = [
    `# Naskah Tour & Presentasi BPMN: ${projectName}`,
    "",
    `Total adegan: **${steps.length}**`,
    "",
  ];
  steps.forEach((s, idx) => {
    lines.push(`## ${idx + 1}. ${s.label}`);
    lines.push(
      `- **Diagram**: ${s.diagramDomain ? `[${s.diagramDomain}] ` : ""}${s.diagramName} · **Aktor**: ${s.actorRole || s.lane}`
    );
    if (s.slaDuration || s.apiEndpoint || s.targetTable) {
      const details: string[] = [];
      if (s.slaDuration) details.push(`SLA: ${s.slaDuration}`);
      if (s.apiEndpoint) details.push(`API: \`${s.apiEndpoint}\``);
      if (s.dbOperation && s.targetTable) {
        details.push(`DB: ${s.dbOperation} → \`${s.targetTable}\``);
      }
      lines.push(`- ${details.join(" | ")}`);
    }
    lines.push(`- **Narasi**: ${s.narration}`);
    lines.push(`- **Jeda pindah**: ${(s.pauseAfterMs / 1000).toFixed(1)} detik`);
    lines.push("");
  });
  return lines.join("\n");
}
