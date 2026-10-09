import type { LineEntity, SketchEntity } from "./types";

const JOIN_TOLERANCE_MM = 0.05;

function distance(a: [number, number], b: [number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function closedLoops(lines: LineEntity[]): [number, number][][] {
  const pool = lines.map((line) => ({
    a: [line.x1, line.y1] as [number, number],
    b: [line.x2, line.y2] as [number, number],
  }));
  const loops: [number, number][][] = [];

  while (pool.length > 0) {
    const first = pool.pop();
    if (!first) break;
    const poly: [number, number][] = [first.a, first.b];
    let closed = false;

    for (let guard = 0; guard < 10000 && !closed; guard += 1) {
      const last = poly[poly.length - 1];
      if (poly.length >= 4 && distance(last, poly[0]) <= JOIN_TOLERANCE_MM) {
        closed = true;
        break;
      }
      const index = pool.findIndex(
        (segment) => distance(segment.a, last) <= JOIN_TOLERANCE_MM || distance(segment.b, last) <= JOIN_TOLERANCE_MM,
      );
      if (index < 0) break;
      const [segment] = pool.splice(index, 1);
      poly.push(distance(segment.a, last) <= JOIN_TOLERANCE_MM ? segment.b : segment.a);
    }

    if (closed && poly.length >= 4) loops.push(poly.slice(0, -1));
  }

  return loops;
}

export function entityLabel(entity: SketchEntity): string {
  if (entity.kind === "rectangle") {
    return `Retângulo ${trim(entity.width)} × ${trim(entity.height)}`;
  }
  if (entity.kind === "circle") return `Círculo Ø${trim(entity.radius * 2)}`;
  return "Linha";
}

function trim(value: number): string {
  return String(Number(value.toFixed(2)));
}
