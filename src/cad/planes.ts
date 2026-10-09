import type { BBox, PlaneId, Vec3 } from "./types";

export function planeNormal(plane: PlaneId, direction: 1 | -1 = 1): Vec3 {
  const base: Vec3 = plane === "XY" ? [0, 0, 1] : plane === "XZ" ? [0, 1, 0] : [1, 0, 0];
  return [base[0] * direction, base[1] * direction, base[2] * direction];
}

export function planeToWorld(plane: PlaneId, origin: Vec3, uv: [number, number]): Vec3 {
  const [u, v] = uv;
  if (plane === "XY") return [origin[0] + u, origin[1] + v, origin[2]];
  if (plane === "XZ") return [origin[0] + u, origin[1], origin[2] + v];
  return [origin[0], origin[1] + u, origin[2] + v];
}

export function worldToPlane(plane: PlaneId, origin: Vec3, world: Vec3): [number, number] {
  if (plane === "XY") return [world[0] - origin[0], world[1] - origin[1]];
  if (plane === "XZ") return [world[0] - origin[0], world[2] - origin[2]];
  return [world[1] - origin[1], world[2] - origin[2]];
}

export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function scale(a: Vec3, k: number): Vec3 {
  return [a[0] * k, a[1] * k, a[2] * k];
}

export function bboxSize(bbox: BBox): Vec3 {
  return [bbox.max[0] - bbox.min[0], bbox.max[1] - bbox.min[1], bbox.max[2] - bbox.min[2]];
}

export function projectBBox(bounds: [Vec3, Vec3], normal: Vec3): { min: number; max: number } {
  const [a, b] = bounds;
  let min = Infinity;
  let max = -Infinity;
  for (const x of [a[0], b[0]]) {
    for (const y of [a[1], b[1]]) {
      for (const z of [a[2], b[2]]) {
        const value = x * normal[0] + y * normal[1] + z * normal[2];
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    }
  }
  return { min, max };
}

export function snapMm(value: number, step = 1): number {
  return Math.round(value / step) * step;
}
