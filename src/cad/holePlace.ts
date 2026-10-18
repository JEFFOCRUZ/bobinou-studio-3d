import { dot, planeNormal, worldToPlane } from "./planes";
import type { PlaneId, Vec3 } from "./types";

export type HolePlacement = {
  plane: PlaneId;
  origin: Vec3;
  position: [number, number];
  direction: 1 | -1;
  normal: Vec3;
  anchor: Vec3;
};

export type FaceSketchPlacement = {
  plane: PlaneId;
  origin: Vec3;
  normal: Vec3;
};

/** Map a picked face normal + point to a hole plane that cuts into the solid. */
export function placementFromFace(anchor: Vec3, outward: Vec3): HolePlacement {
  const plane = dominantPlane(outward);
  const planeN = planeNormal(plane, 1);
  // Cutter must go into the solid (−outward).
  const direction: 1 | -1 = dot(planeN, outward) > 0 ? -1 : 1;
  const origin = sketchOriginOnPlane(plane, anchor);
  const position = worldToPlane(plane, origin, anchor);
  const normal = planeNormal(plane, direction);
  return { plane, origin, position, direction, normal, anchor };
}

/** Workplane for sketching on a solid face (axis-aligned approximation). */
export function sketchPlacementFromFace(anchor: Vec3, outward: Vec3): FaceSketchPlacement {
  const plane = dominantPlane(outward);
  const origin = sketchOriginOnPlane(plane, anchor);
  return { plane, origin, normal: outward };
}

/** Origin of the UV frame so the face lies on the sketch plane. */
export function sketchOriginOnPlane(plane: PlaneId, anchor: Vec3): Vec3 {
  if (plane === "XY") return [0, 0, anchor[2]];
  if (plane === "XZ") return [0, anchor[1], 0];
  return [anchor[0], 0, 0];
}

export function dominantPlane(normal: Vec3): PlaneId {
  const ax = Math.abs(normal[0]);
  const ay = Math.abs(normal[1]);
  const az = Math.abs(normal[2]);
  if (az >= ax && az >= ay) return "XY";
  if (ay >= ax) return "XZ";
  return "YZ";
}
