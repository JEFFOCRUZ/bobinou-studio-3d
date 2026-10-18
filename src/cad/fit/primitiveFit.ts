/**
 * Least-squares analytic primitive fitting for mesh regions.
 * Workflow inspired by BlenderMesh2STEP / Reverse (semi-auto fit → editable CAD).
 * Clean-room TypeScript — does not include GPL source from those projects.
 */
import type { Vec3 } from "../types";
import {
  add,
  bboxDiagonal,
  dot,
  fitCircle2d,
  leastAlignedAxis,
  mean,
  orthonormalBasis,
  residualStats,
  scale,
  smallestPrincipalAxis,
  sub,
  unit,
  type Vec2,
} from "./math3";

export type FitKind = "plane" | "box" | "cylinder" | "sphere";
export type FitRole = "add" | "subtract";

export type FitResult = {
  kind: FitKind;
  role: FitRole;
  rms: number;
  maxError: number;
  relRms: number;
  summary: string;
  /** Kind-specific params in mm. */
  params: Record<string, number | Vec3>;
};

export type MeshRegion = {
  points: Vec3[];
  faceNormals: Vec3[];
  faceAreas: number[];
};

const REL_TOL = 0.04;

export function fitAuto(region: MeshRegion): FitResult | null {
  const candidates = [fitPlane(region), fitBox(region), fitCylinder(region), fitSphere(region)].filter(
    (f): f is FitResult => f !== null,
  );
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.relRms - b.relRms || a.rms - b.rms);
  const best = candidates[0];
  if (best.relRms > REL_TOL * 3) return null;
  return best;
}

export function fitPlane(region: MeshRegion): FitResult | null {
  const points = region.points;
  if (points.length < 3) return null;
  const { centroid, axis: normal0 } = smallestPrincipalAxis(points);
  let normal = normal0;
  if (region.faceNormals.length) {
    const avg = unit(mean(region.faceNormals));
    if (dot(avg, normal) < 0) normal = scale(normal, -1);
  }
  const signed = points.map((p) => dot(sub(p, centroid), normal));
  const { rms, maxAbs } = residualStats(signed);
  const scaleSize = bboxDiagonal(points);
  const { e1, e2 } = orthonormalBasis(normal);
  const u = points.map((p) => dot(sub(p, centroid), e1));
  const v = points.map((p) => dot(sub(p, centroid), e2));
  const halfU = (Math.max(...u) - Math.min(...u)) / 2;
  const halfV = (Math.max(...v) - Math.min(...v)) / 2;
  const params = {
    point: centroid,
    normal,
    halfU: Math.max(halfU, 1e-3),
    halfV: Math.max(halfV, 1e-3),
  };
  return make("plane", "add", rms, maxAbs, scaleSize, `Plano · ${fmt(params.halfU * 2)}×${fmt(params.halfV * 2)} mm`, params);
}

export function fitSphere(region: MeshRegion): FitResult | null {
  const points = region.points;
  if (points.length < 4) return null;
  // Algebraic: |p|² = 2c·p + (r²-|c|²)
  // Build overdetermined system with 4 unknowns via normal equations on [2x 2y 2z 1]
  const n = points.length;
  const AtA = zeros(4);
  const Atb = [0, 0, 0, 0];
  for (const p of points) {
    const row = [2 * p[0], 2 * p[1], 2 * p[2], 1];
    const rhs = p[0] * p[0] + p[1] * p[1] + p[2] * p[2];
    for (let i = 0; i < 4; i += 1) {
      Atb[i] += row[i] * rhs;
      for (let j = 0; j < 4; j += 1) AtA[i][j] += row[i] * row[j];
    }
  }
  const sol = solve4(AtA, Atb);
  if (!sol) return null;
  const center: Vec3 = [sol[0], sol[1], sol[2]];
  const radius = Math.sqrt(Math.max(sol[3] + dot(center, center), 0));
  if (radius < 1e-6) return null;
  const radial = points.map((p) => {
    const d = Math.hypot(p[0] - center[0], p[1] - center[1], p[2] - center[2]) - radius;
    return d;
  });
  const { rms, maxAbs } = residualStats(radial);
  const scaleSize = bboxDiagonal(points);
  // Degenerate: huge sphere on flat patch
  if (radius > scaleSize * 20) return null;
  return make("sphere", "add", rms, maxAbs, scaleSize, `Esfera · Ø${fmt(radius * 2)} mm`, { center, radius });
}

export function fitCylinder(region: MeshRegion): FitResult | null {
  const points = region.points;
  if (points.length < 6) return null;
  const axis =
    region.faceNormals.length >= 3 ? leastAlignedAxis(region.faceNormals) : smallestPrincipalAxis(points).axis;
  const { e1, e2, axis: ax } = orthonormalBasis(axis);
  const origin = mean(points);
  const uv: Vec2[] = points.map((p) => {
    const rel = sub(p, origin);
    return [dot(rel, e1), dot(rel, e2)];
  });
  const circle = fitCircle2d(uv);
  if (circle.radius < 1e-6) return null;
  const { rms, maxAbs } = residualStats(circle.residuals);
  const w = points.map((p) => dot(sub(p, origin), ax));
  const wMin = Math.min(...w);
  const wMax = Math.max(...w);
  const height = Math.max(wMax - wMin, 1e-3);
  const center = add(add(add(origin, scale(e1, circle.center[0])), scale(e2, circle.center[1])), scale(ax, (wMin + wMax) / 2));
  const base = add(center, scale(ax, -height / 2));
  const scaleSize = bboxDiagonal(points);
  if (circle.radius > scaleSize * 20) return null;
  return make(
    "cylinder",
    "add",
    rms,
    maxAbs,
    scaleSize,
    `Cilindro · Ø${fmt(circle.radius * 2)} × ${fmt(height)} mm`,
    { base, axis: ax, radius: circle.radius, height, center },
  );
}

export function fitBox(region: MeshRegion): FitResult | null {
  const points = region.points;
  if (points.length < 8) return null;
  // Oriented bbox via PCA axes
  const { centroid } = smallestPrincipalAxis(points);
  const covAxes = principalAxes(points, centroid);
  const [ex, ey, ez] = covAxes;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    const r = sub(p, centroid);
    const x = dot(r, ex);
    const y = dot(r, ey);
    const z = dot(r, ez);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const hx = (maxX - minX) / 2;
  const hy = (maxY - minY) / 2;
  const hz = (maxZ - minZ) / 2;
  if (hx < 1e-4 || hy < 1e-4 || hz < 1e-4) return null;
  const center = add(
    add(add(centroid, scale(ex, (minX + maxX) / 2)), scale(ey, (minY + maxY) / 2)),
    scale(ez, (minZ + maxZ) / 2),
  );
  // Residuals: distance outside OBB faces (0 inside)
  const residuals = points.map((p) => {
    const r = sub(p, center);
    const dx = Math.abs(dot(r, ex)) - hx;
    const dy = Math.abs(dot(r, ey)) - hy;
    const dz = Math.abs(dot(r, ez)) - hz;
    return Math.max(dx, dy, dz, 0);
  });
  const { rms, maxAbs } = residualStats(residuals);
  const scaleSize = bboxDiagonal(points);
  // Prefer axis-aligned for BOBINOU box feature
  const width = hx * 2;
  const depth = hy * 2;
  const height = hz * 2;
  const position: Vec3 = [center[0], center[1], center[2] - height / 2];
  return make("box", "add", rms, maxAbs, scaleSize, `Caixa · ${fmt(width)}×${fmt(depth)}×${fmt(height)} mm`, {
    width,
    depth,
    height,
    position,
    center,
  });
}

function principalAxes(points: Vec3[], centroid: Vec3): [Vec3, Vec3, Vec3] {
  // Use successive smallest/largest from covariance via repeated calls
  const { axis: n0 } = smallestPrincipalAxis(points);
  // Project out n0 and find next
  const projected = points.map((p) => {
    const r = sub(p, centroid);
    return sub(r, scale(n0, dot(r, n0)));
  });
  const { axis: n1 } = smallestPrincipalAxis(projected.map((p) => add(p, centroid)));
  const n2 = unit([
    n0[1] * n1[2] - n0[2] * n1[1],
    n0[2] * n1[0] - n0[0] * n1[2],
    n0[0] * n1[1] - n0[1] * n1[0],
  ]);
  // Order by variance descending for box dims
  const vars = [n0, n1, n2].map((axis) => {
    let s = 0;
    for (const p of points) {
      const d = dot(sub(p, centroid), axis);
      s += d * d;
    }
    return { axis, s };
  });
  vars.sort((a, b) => b.s - a.s);
  return [vars[0].axis, vars[1].axis, vars[2].axis];
}

function make(
  kind: FitKind,
  role: FitRole,
  rms: number,
  maxError: number,
  scaleSize: number,
  summary: string,
  params: Record<string, number | Vec3>,
): FitResult {
  return {
    kind,
    role,
    rms,
    maxError,
    relRms: rms / Math.max(scaleSize, 1e-9),
    summary,
    params,
  };
}

function fmt(value: number): string {
  return (Math.round(value * 10) / 10).toFixed(1);
}

function zeros(n: number): number[][] {
  return Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
}

function solve4(A: number[][], b: number[]): number[] | null {
  const m = A.map((row, i) => [...row, b[i]]);
  const n = 4;
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row;
    }
    if (Math.abs(m[pivot][col]) < 1e-12) return null;
    if (pivot !== col) [m[col], m[pivot]] = [m[pivot], m[col]];
    const div = m[col][col];
    for (let j = col; j <= n; j += 1) m[col][j] /= div;
    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const f = m[row][col];
      for (let j = col; j <= n; j += 1) m[row][j] -= f * m[col][j];
    }
  }
  return m.map((row) => row[n]);
}
