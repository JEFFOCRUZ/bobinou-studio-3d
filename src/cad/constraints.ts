import type { LineEntity } from "./types";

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
