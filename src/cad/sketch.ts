import type { LineEntity, ProjectFile, SketchEntity, SketchFeature } from "./types";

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

export type ProfileBounds = { width: number; height: number; cx: number; cy: number };

export function profileBounds(sketch: SketchFeature): ProfileBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const include = (x: number, y: number) => {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  };
  for (const entity of sketch.entities) {
    if (entity.kind === "rectangle") {
      include(entity.centerX - entity.width / 2, entity.centerY - entity.height / 2);
      include(entity.centerX + entity.width / 2, entity.centerY + entity.height / 2);
    } else if (entity.kind === "circle" || entity.kind === "polygon" || entity.kind === "arc") {
      include(entity.cx - entity.radius, entity.cy - entity.radius);
      include(entity.cx + entity.radius, entity.cy + entity.radius);
    } else if (entity.kind === "ellipse") {
      include(entity.cx - entity.major, entity.cy - entity.minor);
      include(entity.cx + entity.major, entity.cy + entity.minor);
    } else {
      include(entity.x1, entity.y1);
      include(entity.x2, entity.y2);
    }
  }
  if (!Number.isFinite(minX) || maxX - minX < 0.5 || maxY - minY < 0.5) return null;
  const lines = sketch.entities.filter((entity) => entity.kind === "line");
  const closed = sketch.entities.some((entity) => entity.kind === "rectangle" || entity.kind === "circle" || entity.kind === "polygon" || entity.kind === "ellipse" || entity.kind === "arc") || closedLoops(lines).length > 0;
  if (!closed) return null;
  return { width: maxX - minX, height: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

export function latestPullSketch(project: ProjectFile): { sketch: SketchFeature; bounds: ProfileBounds; distance: number } | null {
  const sketches = project.features.filter((feature) => feature.type === "sketch");
  for (let index = sketches.length - 1; index >= 0; index -= 1) {
    const bounds = profileBounds(sketches[index]);
    if (!bounds) continue;
    const used = project.features.some((feature) => feature.type === "extrude" && feature.sketchId === sketches[index].id);
    if (!used) return { sketch: sketches[index], bounds, distance: 5 };
  }
  for (let index = sketches.length - 1; index >= 0; index -= 1) {
    const bounds = profileBounds(sketches[index]);
    if (!bounds) continue;
    const created = project.features.find((feature) => feature.type === "extrude" && feature.sketchId === sketches[index].id && feature.operation === "new");
    if (created?.type === "extrude") return { sketch: sketches[index], bounds, distance: created.distance };
  }
  return null;
}

export function arcSector(cx: number, cy: number, radius: number, startAngle: number, endAngle: number): [number, number][] {
  let sweep = endAngle - startAngle;
  if (sweep <= 0) sweep += 360;
  const steps = Math.max(8, Math.round(sweep / 6));
  const loop: [number, number][] = [[cx, cy]];
  for (let index = 0; index <= steps; index += 1) {
    const angle = ((startAngle + (sweep * index) / steps) * Math.PI) / 180;
    loop.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
  }
  return loop;
}

export function polygonLoop(cx: number, cy: number, radius: number, sides: number): [number, number][] {
  const count = Math.max(3, Math.round(sides));
  const loop: [number, number][] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = -Math.PI / 2 + (index / count) * Math.PI * 2;
    loop.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
  }
  return loop;
}

export function lineWithLength(entity: LineEntity, length: number): { x2: number; y2: number } {
  const dx = entity.x2 - entity.x1;
  const dy = entity.y2 - entity.y1;
  const current = Math.hypot(dx, dy);
  if (current < 1e-9) return { x2: entity.x1 + length, y2: entity.y1 };
  const factor = length / current;
  return { x2: entity.x1 + dx * factor, y2: entity.y1 + dy * factor };
}

export function entityLabel(entity: SketchEntity): string {
  if (entity.kind === "rectangle") {
    return `Retângulo ${trim(entity.width)} × ${trim(entity.height)}`;
  }
  if (entity.kind === "circle") return `Círculo Ø${trim(entity.radius * 2)}`;
  if (entity.kind === "polygon") return `Polígono ${entity.sides} Ø${trim(entity.radius * 2)}`;
  if (entity.kind === "ellipse") return `Elipse ${trim(entity.major * 2)} × ${trim(entity.minor * 2)}`;
  if (entity.kind === "arc") return `Arco Ø${trim(entity.radius * 2)}`;
  return "Linha";
}

function trim(value: number): string {
  return String(Number(value.toFixed(2)));
}
