/** Minimal 3D linear algebra for primitive fitting (no numeric deps). */
import type { Vec3 } from "../types";

export type Vec2 = [number, number];

export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function norm(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}

export function unit(a: Vec3): Vec3 {
  const n = norm(a);
  if (n < 1e-12) return [0, 0, 1];
  return [a[0] / n, a[1] / n, a[2] / n];
}

export function mean(points: Vec3[]): Vec3 {
  const out: Vec3 = [0, 0, 0];
  if (points.length === 0) return out;
  for (const p of points) {
    out[0] += p[0];
    out[1] += p[1];
    out[2] += p[2];
  }
  const inv = 1 / points.length;
  return [out[0] * inv, out[1] * inv, out[2] * inv];
}

export function bboxDiagonal(points: Vec3[]): number {
  if (points.length === 0) return 1;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const p of points) {
    min[0] = Math.min(min[0], p[0]);
    min[1] = Math.min(min[1], p[1]);
    min[2] = Math.min(min[2], p[2]);
    max[0] = Math.max(max[0], p[0]);
    max[1] = Math.max(max[1], p[1]);
    max[2] = Math.max(max[2], p[2]);
  }
  return Math.max(norm(sub(max, min)), 1e-9);
}

export function residualStats(values: number[]): { rms: number; maxAbs: number } {
  if (values.length === 0) return { rms: 0, maxAbs: 0 };
  let sum = 0;
  let maxAbs = 0;
  for (const v of values) {
    sum += v * v;
    maxAbs = Math.max(maxAbs, Math.abs(v));
  }
  return { rms: Math.sqrt(sum / values.length), maxAbs };
}

/** Smallest principal axis of a point cloud (plane normal / cylinder fallback). */
export function smallestPrincipalAxis(points: Vec3[]): { centroid: Vec3; axis: Vec3 } {
  const centroid = mean(points);
  const cov = covariance(points, centroid);
  const axis = smallestEigenvector(cov);
  return { centroid, axis };
}

/** Direction least represented in a set of vectors (cylinder axis from normals). */
export function leastAlignedAxis(vectors: Vec3[]): Vec3 {
  if (vectors.length === 0) return [0, 0, 1];
  const cov: Mat3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const v of vectors) {
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) cov[i][j] += v[i] * v[j];
    }
  }
  return smallestEigenvector(cov);
}

export function orthonormalBasis(axisIn: Vec3): { e1: Vec3; e2: Vec3; axis: Vec3 } {
  const axis = unit(axisIn);
  const seed: Vec3 = Math.abs(axis[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const e1 = unit(cross(axis, seed));
  const e2 = unit(cross(axis, e1));
  return { e1, e2, axis };
}

/** Algebraic 2D circle fit. Returns center, radius, radial residuals. */
export function fitCircle2d(uv: Vec2[]): { center: Vec2; radius: number; residuals: number[] } {
  const n = uv.length;
  if (n < 3) return { center: [0, 0], radius: 0, residuals: [] };
  // Solve [2x 2y 1] [a b c]^T = x²+y²  with a=cx, b=cy, c=r²-cx²-cy²
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  let sx = 0;
  let sy = 0;
  let sxz = 0;
  let syz = 0;
  let sz = 0;
  let s1 = 0;
  for (const [x, y] of uv) {
    const z = x * x + y * y;
    sxx += 4 * x * x;
    sxy += 4 * x * y;
    syy += 4 * y * y;
    sx += 2 * x;
    sy += 2 * y;
    sxz += 2 * x * z;
    syz += 2 * y * z;
    sz += z;
    s1 += 1;
  }
  // Normal equations 3x3
  const A: Mat3 = [
    [sxx, sxy, sx],
    [sxy, syy, sy],
    [sx, sy, s1],
  ];
  const b: Vec3 = [sxz, syz, sz];
  const sol = solve3(A, b);
  if (!sol) return { center: [0, 0], radius: 0, residuals: [] };
  const cx = sol[0];
  const cy = sol[1];
  const radius = Math.sqrt(Math.max(sol[2] + cx * cx + cy * cy, 0));
  const residuals = uv.map(([x, y]) => Math.hypot(x - cx, y - cy) - radius);
  return { center: [cx, cy], radius, residuals };
}

/** Solve 3x3 linear system Ax=b (Gaussian elimination). */
export function solve3(Ain: Mat3, bIn: Vec3): Vec3 | null {
  const A: Mat3 = [
    [Ain[0][0], Ain[0][1], Ain[0][2]],
    [Ain[1][0], Ain[1][1], Ain[1][2]],
    [Ain[2][0], Ain[2][1], Ain[2][2]],
  ];
  const b: Vec3 = [bIn[0], bIn[1], bIn[2]];
  for (let col = 0; col < 3; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < 3; row += 1) {
      if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
    }
    if (Math.abs(A[pivot][col]) < 1e-12) return null;
    if (pivot !== col) {
      [A[col], A[pivot]] = [A[pivot], A[col]];
      [b[col], b[pivot]] = [b[pivot], b[col]];
    }
    const div = A[col][col];
    for (let j = col; j < 3; j += 1) A[col][j] /= div;
    b[col] /= div;
    for (let row = 0; row < 3; row += 1) {
      if (row === col) continue;
      const f = A[row][col];
      for (let j = col; j < 3; j += 1) A[row][j] -= f * A[col][j];
      b[row] -= f * b[col];
    }
  }
  return b;
}

type Mat3 = [[number, number, number], [number, number, number], [number, number, number]];

function covariance(points: Vec3[], centroid: Vec3): Mat3 {
  const c: Mat3 = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const p of points) {
    const d = sub(p, centroid);
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) c[i][j] += d[i] * d[j];
    }
  }
  return c;
}

/** Jacobi eigenvalue iteration — return eigenvector of smallest eigenvalue. */
function smallestEigenvector(cov: Mat3): Vec3 {
  let a: Mat3 = [
    [cov[0][0], cov[0][1], cov[0][2]],
    [cov[1][0], cov[1][1], cov[1][2]],
    [cov[2][0], cov[2][1], cov[2][2]],
  ];
  const v: Mat3 = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (let iter = 0; iter < 24; iter += 1) {
    let p = 0;
    let q = 1;
    let max = Math.abs(a[0][1]);
    if (Math.abs(a[0][2]) > max) {
      max = Math.abs(a[0][2]);
      p = 0;
      q = 2;
    }
    if (Math.abs(a[1][2]) > max) {
      max = Math.abs(a[1][2]);
      p = 1;
      q = 2;
    }
    if (max < 1e-14) break;
    const app = a[p][p];
    const aqq = a[q][q];
    const apq = a[p][q];
    const tau = (aqq - app) / (2 * apq);
    const t = Math.sign(tau) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;
    const newA: Mat3 = [
      [a[0][0], a[0][1], a[0][2]],
      [a[1][0], a[1][1], a[1][2]],
      [a[2][0], a[2][1], a[2][2]],
    ];
    newA[p][p] = app - t * apq;
    newA[q][q] = aqq + t * apq;
    newA[p][q] = 0;
    newA[q][p] = 0;
    for (let r = 0; r < 3; r += 1) {
      if (r === p || r === q) continue;
      const arp = a[r][p];
      const arq = a[r][q];
      newA[r][p] = c * arp - s * arq;
      newA[p][r] = newA[r][p];
      newA[r][q] = s * arp + c * arq;
      newA[q][r] = newA[r][q];
    }
    a = newA;
    for (let r = 0; r < 3; r += 1) {
      const vip = v[r][p];
      const viq = v[r][q];
      v[r][p] = c * vip - s * viq;
      v[r][q] = s * vip + c * viq;
    }
  }
  let best = 0;
  for (let i = 1; i < 3; i += 1) {
    if (a[i][i] < a[best][best]) best = i;
  }
  return unit([v[0][best], v[1][best], v[2][best]]);
}
