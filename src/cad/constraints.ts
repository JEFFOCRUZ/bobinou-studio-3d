import type { LineEntity } from "./types";

export type PointPatch = { x1: number; y1: number; x2: number; y2: number };

export type LineAlignment = "horizontal" | "vertical";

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
