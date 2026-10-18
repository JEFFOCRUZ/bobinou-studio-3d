/**
 * 2D sketch constraint helpers + lightweight iterative solver.
 * Driving dimensions update geometry; constraints keep related entities consistent.
 */
import { uid } from "./id";
import type { LineEntity, SketchConstraint, SketchEntity } from "./types";

export type PointPatch = { x1: number; y1: number; x2: number; y2: number };
export type LineAlignment = "horizontal" | "vertical";
export type LineEnd = "start" | "end";
export type { SketchConstraint };

/** Alinha a linha e mantém o comprimento. A ponta inicial fica parada. */
export function alignLine(entity: LineEntity, alignment: LineAlignment): { x2: number; y2: number } {
  const length = Math.hypot(entity.x2 - entity.x1, entity.y2 - entity.y1);
  if (alignment === "horizontal") {
    const sign = entity.x2 >= entity.x1 ? 1 : -1;
    return { x2: entity.x1 + sign * length, y2: entity.y1 };
  }
  const sign = entity.y2 >= entity.y1 ? 1 : -1;
  return { x2: entity.x1, y2: entity.y1 + sign * length };
}

/** Encosta o início da linha móvel no fim da linha fixa, sem mudar o comprimento nem a direção. */
export function coincideStartToEnd(fixed: LineEntity, moving: LineEntity): PointPatch {
  const dx = fixed.x2 - moving.x1;
  const dy = fixed.y2 - moving.y1;
  return { x1: moving.x1 + dx, y1: moving.y1 + dy, x2: moving.x2 + dx, y2: moving.y2 + dy };
}

export function lineLength(entity: LineEntity): number {
  return Math.hypot(entity.x2 - entity.x1, entity.y2 - entity.y1);
}

export function setLineLength(entity: LineEntity, length: number): PointPatch {
  const dx = entity.x2 - entity.x1;
  const dy = entity.y2 - entity.y1;
  const current = Math.hypot(dx, dy);
  if (current < 1e-9) return { x1: entity.x1, y1: entity.y1, x2: entity.x1 + length, y2: entity.y1 };
  const f = length / current;
  return { x1: entity.x1, y1: entity.y1, x2: entity.x1 + dx * f, y2: entity.y1 + dy * f };
}

function getEnd(line: LineEntity, end: LineEnd): [number, number] {
  return end === "start" ? [line.x1, line.y1] : [line.x2, line.y2];
}

function setEnd(line: LineEntity, end: LineEnd, point: [number, number]): LineEntity {
  if (end === "start") return { ...line, x1: point[0], y1: point[1] };
  return { ...line, x2: point[0], y2: point[1] };
}

function asLine(entity: SketchEntity | undefined): LineEntity | null {
  return entity?.kind === "line" ? entity : null;
}

/** One Gauss-Seidel style pass over constraints. */
function applyOnce(entities: SketchEntity[], constraints: SketchConstraint[]): SketchEntity[] {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));

  for (const constraint of constraints) {
    if (constraint.type === "horizontal" || constraint.type === "vertical") {
      const line = asLine(byId.get(constraint.entityId));
      if (!line) continue;
      byId.set(line.id, { ...line, ...alignLine(line, constraint.type) });
      continue;
    }

    if (constraint.type === "length") {
      const line = asLine(byId.get(constraint.entityId));
      if (!line) continue;
      byId.set(line.id, { ...line, ...setLineLength(line, constraint.value) });
      continue;
    }

    if (constraint.type === "radius") {
      const entity = byId.get(constraint.entityId);
      if (!entity) continue;
      if (entity.kind === "circle" || entity.kind === "arc" || entity.kind === "polygon") {
        byId.set(entity.id, { ...entity, radius: Math.max(0.01, constraint.value) });
      }
      continue;
    }

    if (constraint.type === "coincident") {
      const a = asLine(byId.get(constraint.a.entityId));
      const b = asLine(byId.get(constraint.b.entityId));
      if (!a || !b) continue;
      const target = getEnd(a, constraint.a.end);
      byId.set(b.id, setEnd(b, constraint.b.end, target));
      continue;
    }

    if (constraint.type === "parallel") {
      const a = asLine(byId.get(constraint.aId));
      const b = asLine(byId.get(constraint.bId));
      if (!a || !b) continue;
      const adx = a.x2 - a.x1;
      const ady = a.y2 - a.y1;
      const alen = Math.hypot(adx, ady);
      const blen = lineLength(b);
      if (alen < 1e-9 || blen < 1e-9) continue;
      const ux = adx / alen;
      const uy = ady / alen;
      const midX = (b.x1 + b.x2) / 2;
      const midY = (b.y1 + b.y2) / 2;
      byId.set(b.id, {
        ...b,
        x1: midX - (ux * blen) / 2,
        y1: midY - (uy * blen) / 2,
        x2: midX + (ux * blen) / 2,
        y2: midY + (uy * blen) / 2,
      });
      continue;
    }

    if (constraint.type === "equal") {
      const a = asLine(byId.get(constraint.aId));
      const b = asLine(byId.get(constraint.bId));
      if (!a || !b) continue;
      byId.set(b.id, { ...b, ...setLineLength(b, lineLength(a)) });
    }
  }

  return entities.map((entity) => byId.get(entity.id) ?? entity);
}

/** Resolve constraints after a driving edit. Returns updated entity list. */
export function solveSketch(
  entities: SketchEntity[],
  constraints: SketchConstraint[],
  drive?: { entityId: string; patch: Record<string, number> },
  iterations = 12,
): SketchEntity[] {
  let next = entities.map((entity) =>
    drive && entity.id === drive.entityId ? ({ ...entity, ...drive.patch } as SketchEntity) : entity,
  );

  // Sync length constraint values when the user edits a length-driving line.
  const synced = constraints.map((constraint) => {
    if (constraint.type !== "length" || !drive || drive.entityId !== constraint.entityId) return constraint;
    const line = asLine(next.find((entity) => entity.id === constraint.entityId));
    if (!line) return constraint;
    return { ...constraint, value: lineLength(line) };
  });

  if (synced.length === 0) return next;
  for (let i = 0; i < iterations; i += 1) next = applyOnce(next, synced);
  return next;
}

/** Auto H/V when a line is nearly axis-aligned; coincident when ends are close. */
export function autoConstraintsForNewLine(
  entities: SketchEntity[],
  line: LineEntity,
  existing: SketchConstraint[],
  tol = 0.75,
): SketchConstraint[] {
  const added: SketchConstraint[] = [];
  const dx = Math.abs(line.x2 - line.x1);
  const dy = Math.abs(line.y2 - line.y1);
  if (dy <= tol && dx > tol) added.push({ id: uid(), type: "horizontal", entityId: line.id });
  if (dx <= tol && dy > tol) added.push({ id: uid(), type: "vertical", entityId: line.id });

  const ends: { end: LineEnd; point: [number, number] }[] = [
    { end: "start", point: [line.x1, line.y1] },
    { end: "end", point: [line.x2, line.y2] },
  ];
  for (const entity of entities) {
    if (entity.kind !== "line" || entity.id === line.id) continue;
    for (const otherEnd of ["start", "end"] as LineEnd[]) {
      const op = getEnd(entity, otherEnd);
      for (const mine of ends) {
        if (Math.hypot(op[0] - mine.point[0], op[1] - mine.point[1]) <= tol) {
          added.push({
            id: uid(),
            type: "coincident",
            a: { entityId: entity.id, end: otherEnd },
            b: { entityId: line.id, end: mine.end },
          });
        }
      }
    }
  }

  // Avoid duplicates of same H/V on this entity
  const filtered = added.filter((constraint) => {
    if (constraint.type === "horizontal" || constraint.type === "vertical") {
      return !existing.some((item) => item.type === constraint.type && "entityId" in item && item.entityId === line.id);
    }
    return true;
  });
  return filtered;
}

export function constraintLabel(constraint: SketchConstraint): string {
  if (constraint.type === "horizontal") return "Horizontal";
  if (constraint.type === "vertical") return "Vertical";
  if (constraint.type === "length") return `Comprimento ${constraint.value.toFixed(1)}`;
  if (constraint.type === "radius") return `Raio ${constraint.value.toFixed(1)}`;
  if (constraint.type === "coincident") return "Coincidente";
  if (constraint.type === "parallel") return "Paralelo";
  if (constraint.type === "equal") return "Igual";
  return "Restrição";
}
