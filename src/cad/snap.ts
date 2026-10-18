/**
 * Sketch snap helpers: grid, vertices, midpoints, and nearest edge projection.
 */
import type { SketchEntity } from "./types";

export type SnapPoint = { uv: [number, number]; kind: "vertex" | "mid" | "edge" | "grid" };
export type SketchEdge = [[number, number], [number, number]];

/** Collect snap geometry from sketch entities on the active plane. */
export function sketchEdgesFromEntities(entities: SketchEntity[]): {
  vertices: [number, number][];
  mids: [number, number][];
  edges: SketchEdge[];
} {
  const vertices: [number, number][] = [];
  const mids: [number, number][] = [];
  const edges: SketchEdge[] = [];

  const pushEdge = (a: [number, number], b: [number, number]) => {
    edges.push([a, b]);
    mids.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    vertices.push(a, b);
  };

  for (const entity of entities) {
    if (entity.kind === "line") {
      pushEdge([entity.x1, entity.y1], [entity.x2, entity.y2]);
    } else if (entity.kind === "rectangle") {
      const hx = entity.width / 2;
      const hy = entity.height / 2;
      const corners: [number, number][] = [
        [entity.centerX - hx, entity.centerY - hy],
        [entity.centerX + hx, entity.centerY - hy],
        [entity.centerX + hx, entity.centerY + hy],
        [entity.centerX - hx, entity.centerY + hy],
      ];
      vertices.push([entity.centerX, entity.centerY], ...corners);
      for (let i = 0; i < 4; i += 1) pushEdge(corners[i], corners[(i + 1) % 4]);
    } else if (entity.kind === "circle" || entity.kind === "polygon" || entity.kind === "ellipse" || entity.kind === "arc") {
      vertices.push([entity.cx, entity.cy]);
      if (entity.kind === "circle") {
        const r = entity.radius;
        vertices.push([entity.cx + r, entity.cy], [entity.cx - r, entity.cy], [entity.cx, entity.cy + r], [entity.cx, entity.cy - r]);
      }
    }
  }
  return { vertices, mids, edges };
}

export function collectSnapTargets(points: [number, number][]): {
  vertices: [number, number][];
  mids: [number, number][];
  edges: SketchEdge[];
} {
  const vertices = [...points];
  const mids: [number, number][] = [];
  const edges: SketchEdge[] = [];
  for (let i = 0; i + 1 < points.length; i += 2) {
    const a = points[i];
    const b = points[i + 1];
    edges.push([a, b]);
    mids.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  }
  return { vertices, mids, edges };
}

export function projectToSegment(
  p: [number, number],
  a: [number, number],
  b: [number, number],
): { point: [number, number]; distance: number } {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const len2 = abx * abx + aby * aby;
  if (len2 < 1e-12) return { point: a, distance: Math.hypot(p[0] - a[0], p[1] - a[1]) };
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[1] - a[1]) * aby) / len2));
  const point: [number, number] = [a[0] + abx * t, a[1] + aby * t];
  return { point, distance: Math.hypot(p[0] - point[0], p[1] - point[1]) };
}

/** Snap UV to vertices, midpoints, edges, then grid within tolerance (mm). */
export function snapUv(
  uv: [number, number],
  opts: {
    vertices?: [number, number][];
    mids?: [number, number][];
    edges?: SketchEdge[];
    grid?: number;
    tol?: number;
  },
): SnapPoint {
  const tol = opts.tol ?? 1.25;
  const grid = opts.grid ?? 1;
  // Priority: vertex → mid → edge → grid. Geometric snaps win over grid at equal distance.
  let best: SnapPoint | null = null;
  let bestDist = Infinity;
  const rank = (kind: SnapPoint["kind"]) => (kind === "vertex" ? 0 : kind === "mid" ? 1 : kind === "edge" ? 2 : 3);

  const consider = (point: [number, number], kind: SnapPoint["kind"]) => {
    const d = Math.hypot(point[0] - uv[0], point[1] - uv[1]);
    if (d > tol) return;
    if (!best || d < bestDist - 1e-9 || (Math.abs(d - bestDist) <= 1e-9 && rank(kind) < rank(best.kind))) {
      best = { uv: point, kind };
      bestDist = d;
    }
  };

  for (const v of opts.vertices ?? []) consider(v, "vertex");
  for (const m of opts.mids ?? []) consider(m, "mid");
  for (const [a, b] of opts.edges ?? []) {
    const hit = projectToSegment(uv, a, b);
    consider(hit.point, "edge");
  }
  if (best) return best;
  return {
    uv: [Math.round(uv[0] / grid) * grid, Math.round(uv[1] / grid) * grid],
    kind: "grid",
  };
}

/** During drag: pull nearly-axis-aligned lines onto H/V. */
export function softAxisSnap(a: [number, number], b: [number, number], tol = 0.75): [number, number] {
  const dx = Math.abs(b[0] - a[0]);
  const dy = Math.abs(b[1] - a[1]);
  if (dy <= tol && dx > tol) return [b[0], a[1]];
  if (dx <= tol && dy > tol) return [a[0], b[1]];
  return b;
}
