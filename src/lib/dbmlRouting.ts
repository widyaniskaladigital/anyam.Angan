import type { DbmlRef } from "../types/studio";

export interface ErdNodeBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ErdPoint {
  x: number;
  y: number;
}

export interface CleanErdRoute {
  refId: string;
  d: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  startSide: "left" | "right";
  endSide: "left" | "right";
  labelX: number;
  labelY: number;
  label: string;
  cardinalityText: string;
}

export function getCardinalityText(rel: DbmlRef["relation"]): string {
  if (rel === ">") return "N : 1";
  if (rel === "<") return "1 : N";
  if (rel === "<>") return "M : N";
  return "1 : 1";
}

function buildRoundedOrthogonalPath(points: ErdPoint[], radius = 8): string {
  if (points.length < 2) return "";
  // Remove consecutive duplicate points
  const pts: ErdPoint[] = [];
  for (const p of points) {
    const prev = pts[pts.length - 1];
    if (!prev || Math.abs(prev.x - p.x) > 0.5 || Math.abs(prev.y - p.y) > 0.5) {
      pts.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
    }
  }
  if (pts.length < 2) return "";
  if (pts.length === 2) {
    return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`;
  }

  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;

    const len1 = Math.hypot(dx1, dy1);
    const len2 = Math.hypot(dx2, dy2);
    if (len1 < 0.5 || len2 < 0.5) {
      d += ` L ${curr.x} ${curr.y}`;
      continue;
    }

    const r = Math.min(radius, len1 / 2, len2 / 2);
    const p1x = curr.x - (dx1 / len1) * r;
    const p1y = curr.y - (dy1 / len1) * r;
    const p2x = curr.x + (dx2 / len2) * r;
    const p2y = curr.y + (dy2 / len2) * r;

    d += ` L ${p1x} ${p1y} Q ${curr.x} ${curr.y} ${p2x} ${p2y}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last.x} ${last.y}`;
  return d;
}

/**
 * Checks whether a vertical segment at X strictly intersects any table box (excluding endpoints tables).
 */
function verticalSegmentHitsBox(
  x: number,
  y1: number,
  y2: number,
  boxes: ErdNodeBox[],
  margin = 10
): boolean {
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  for (const b of boxes) {
    if (x > b.x - margin && x < b.x + b.w + margin && maxY > b.y - margin && minY < b.y + b.h + margin) {
      return true;
    }
  }
  return false;
}

function horizontalSegmentHitsBox(
  y: number,
  x1: number,
  x2: number,
  boxes: ErdNodeBox[],
  margin = 10
): boolean {
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  for (const b of boxes) {
    if (y > b.y - margin && y < b.y + b.h + margin && maxX > b.x - margin && minX < b.x + b.w + margin) {
      return true;
    }
  }
  return false;
}

interface RawEdgeSpec {
  ref: DbmlRef;
  fromBox: ErdNodeBox;
  toBox: ErdNodeBox;
  baseFromY: number;
  baseToY: number;
  startSide: "left" | "right";
  endSide: "left" | "right";
  isSelf: boolean;
}

/**
 * Computes clean, orthogonal Manhattan channel-routed ERD paths with:
 * - Port Y-spreading per table side so arrows never pile on the exact same anchor.
 * - Gutter lane offsets so parallel vertical segments never overlap.
 * - Box-avoidance detour channels when routing across unrelated tables.
 * - Non-overlapping cardinality label pill positions.
 */
export function computeCleanErdRoutes(params: {
  refs: DbmlRef[];
  boxes: Record<string, ErdNodeBox>;
  columnAnchorY: (tableName: string, columnName: string) => number | null;
  laneStep?: number;
  stubLength?: number;
}): CleanErdRoute[] {
  const { refs, boxes, columnAnchorY, laneStep = 10, stubLength = 24 } = params;
  const specs: RawEdgeSpec[] = [];

  for (const ref of refs) {
    const fromBox = boxes[ref.fromTable];
    const toBox = boxes[ref.toTable];
    if (!fromBox || !toBox) continue;

    const fromCenterX = fromBox.x + fromBox.w / 2;
    const toCenterX = toBox.x + toBox.w / 2;
    const isSelf = ref.fromTable === ref.toTable;

    let startSide: "left" | "right" = "right";
    let endSide: "left" | "right" = "left";

    if (isSelf) {
      startSide = "right";
      endSide = "right";
    } else if (fromBox.x + fromBox.w + 16 < toBox.x) {
      startSide = "right";
      endSide = "left";
    } else if (toBox.x + toBox.w + 16 < fromBox.x) {
      startSide = "left";
      endSide = "right";
    } else if (fromCenterX <= toCenterX) {
      // Vertically stacked or closely aligned — loop neatly on the right gutter
      startSide = "right";
      endSide = "right";
    } else {
      startSide = "left";
      endSide = "left";
    }

    const baseFromY = columnAnchorY(ref.fromTable, ref.fromColumn) ?? fromBox.y + 48;
    const baseToY = columnAnchorY(ref.toTable, ref.toColumn) ?? toBox.y + 48;

    specs.push({ ref, fromBox, toBox, baseFromY, baseToY, startSide, endSide, isSelf });
  }

  // Spread port offsets for connections touching the same table + side at similar Y coordinates
  const portGroups = new Map<string, Array<{ specIdx: number; endpoint: "from" | "to"; y: number }>>();
  specs.forEach((s, idx) => {
    const fk = `${s.ref.fromTable}:${s.startSide}`;
    const tk = `${s.ref.toTable}:${s.endSide}`;
    if (!portGroups.has(fk)) portGroups.set(fk, []);
    if (!portGroups.has(tk)) portGroups.set(tk, []);
    portGroups.get(fk)!.push({ specIdx: idx, endpoint: "from", y: s.baseFromY });
    portGroups.get(tk)!.push({ specIdx: idx, endpoint: "to", y: s.baseToY });
  });

  const fromYMap = new Map<number, number>();
  const toYMap = new Map<number, number>();
  specs.forEach((s, idx) => {
    fromYMap.set(idx, s.baseFromY);
    toYMap.set(idx, s.baseToY);
  });

  for (const group of portGroups.values()) {
    if (group.length <= 1) continue;
    group.sort((a, b) => a.y - b.y || a.specIdx - b.specIdx);
    const minSep = 11;
    for (let i = 1; i < group.length; i++) {
      const prev = group[i - 1];
      const curr = group[i];
      if (curr.y < prev.y + minSep) {
        curr.y = prev.y + minSep;
      }
    }
    for (const item of group) {
      const box = item.endpoint === "from" ? specs[item.specIdx].fromBox : specs[item.specIdx].toBox;
      const clampedY = Math.max(box.y + 34, Math.min(box.y + box.h - 14, item.y));
      if (item.endpoint === "from") fromYMap.set(item.specIdx, clampedY);
      else toYMap.set(item.specIdx, clampedY);
    }
  }

  // Track used vertical channel X buckets and placed label coordinates
  const verticalBucketCounts = new Map<number, number>();
  const placedLabels: Array<{ x: number; y: number }> = [];
  const allBoxesList = Object.values(boxes);

  const allocateLaneX = (desiredX: number): number => {
    const bucket = Math.round(desiredX / 36);
    const used = verticalBucketCounts.get(bucket) ?? 0;
    verticalBucketCounts.set(bucket, used + 1);
    if (used === 0) return desiredX;
    const dir = used % 2 === 1 ? 1 : -1;
    const stepMul = Math.ceil(used / 2);
    return desiredX + dir * stepMul * laneStep;
  };

  const reserveLabelSpot = (x: number, y: number): ErdPoint => {
    let lx = x;
    let ly = y;
    for (let attempt = 0; attempt < 8; attempt++) {
      const collides = placedLabels.some((p) => Math.abs(p.x - lx) < 54 && Math.abs(p.y - ly) < 20);
      if (!collides) break;
      ly += attempt % 2 === 0 ? 18 : -18;
      if (attempt >= 4) lx += 22;
    }
    placedLabels.push({ x: lx, y: ly });
    return { x: lx, y: ly };
  };

  return specs.map((s, idx) => {
    const startY = fromYMap.get(idx) ?? s.baseFromY;
    const endY = toYMap.get(idx) ?? s.baseToY;
    const startX = s.startSide === "right" ? s.fromBox.x + s.fromBox.w : s.fromBox.x;
    const endX = s.endSide === "right" ? s.toBox.x + s.toBox.w : s.toBox.x;

    const otherBoxes = allBoxesList.filter((b) => b !== s.fromBox && b !== s.toBox);
    let points: ErdPoint[] = [];
    let rawLabelX = (startX + endX) / 2;
    let rawLabelY = (startY + endY) / 2;

    if (s.isSelf) {
      const loopX = allocateLaneX(s.fromBox.x + s.fromBox.w + 34);
      const topY = Math.min(startY, endY);
      const botY = Math.max(startY, endY) + (Math.abs(startY - endY) < 12 ? 22 : 0);
      points = [
        { x: startX, y: topY },
        { x: loopX, y: topY },
        { x: loopX, y: botY },
        { x: endX, y: botY },
      ];
      rawLabelX = loopX;
      rawLabelY = (topY + botY) / 2;
    } else if (s.startSide !== s.endSide) {
      // Opposite-side clean gutter channel
      const desiredMidX = (startX + endX) / 2;
      const laneX = allocateLaneX(desiredMidX);
      const minX = Math.min(startX, endX);
      const maxX = Math.max(startX, endX);
      const clampedLaneX =
        maxX - minX > stubLength * 2
          ? Math.max(minX + stubLength, Math.min(maxX - stubLength, laneX))
          : laneX;

      if (!verticalSegmentHitsBox(clampedLaneX, startY, endY, otherBoxes)) {
        points = [
          { x: startX, y: startY },
          { x: clampedLaneX, y: startY },
          { x: clampedLaneX, y: endY },
          { x: endX, y: endY },
        ];
        rawLabelX = clampedLaneX;
        rawLabelY = (startY + endY) / 2;
      } else {
        // Route cleanly through a horizontal gutter above or below the blocking table(s)
        const sOutX = s.startSide === "right" ? startX + stubLength : startX - stubLength;
        const eOutX = s.endSide === "right" ? endX + stubLength : endX - stubLength;
        const minY = Math.min(s.fromBox.y, s.toBox.y);
        const maxY = Math.max(s.fromBox.y + s.fromBox.h, s.toBox.y + s.toBox.h);
        const aboveY = minY - 22 - (idx % 4) * 10;
        const belowY = maxY + 22 + (idx % 4) * 10;
        const detourY = !horizontalSegmentHitsBox(aboveY, sOutX, eOutX, otherBoxes, 6)
          ? aboveY
          : belowY;

        points = [
          { x: startX, y: startY },
          { x: sOutX, y: startY },
          { x: sOutX, y: detourY },
          { x: eOutX, y: detourY },
          { x: eOutX, y: endY },
          { x: endX, y: endY },
        ];
        rawLabelX = (sOutX + eOutX) / 2;
        rawLabelY = detourY;
      }
    } else {
      // Same-side vertical stack routing via outer gutter lane
      const dir = s.startSide === "right" ? 1 : -1;
      const baseGutterX =
        dir > 0
          ? Math.max(startX, endX) + stubLength + 8
          : Math.min(startX, endX) - stubLength - 8;
      const laneX = allocateLaneX(baseGutterX);
      points = [
        { x: startX, y: startY },
        { x: laneX, y: startY },
        { x: laneX, y: endY },
        { x: endX, y: endY },
      ];
      rawLabelX = laneX;
      rawLabelY = (startY + endY) / 2;
    }

    const labelSpot = reserveLabelSpot(rawLabelX, rawLabelY);
    const cardinalityText = getCardinalityText(s.ref.relation);

    return {
      refId: s.ref.id,
      d: buildRoundedOrthogonalPath(points, 8),
      startX,
      startY,
      endX,
      endY,
      startSide: s.startSide,
      endSide: s.endSide,
      labelX: labelSpot.x,
      labelY: labelSpot.y,
      label: `${s.ref.fromTable}.${s.ref.fromColumn} ${cardinalityText} ${s.ref.toTable}.${s.ref.toColumn}`,
      cardinalityText,
    };
  });
}
