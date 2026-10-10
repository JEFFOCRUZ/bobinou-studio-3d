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

/** Map a picked face normal + point to a hole plane that cuts into the solid. */
export function placementFromFace(anchor: Vec3, outward: Vec3): HolePlacement {
  const plane = dominantPlane(outward);
  const planeN = planeNormal(plane, 1);
  // Cutter must go into the solid (−outward).
  const direction: 1 | -1 = dot(planeN, outward) > 0 ? -1 : 1;
  const origin: Vec3 = [0, 0, 0];
  const position = worldToPlane(plane, origin, anchor);
  const normal = planeNormal(plane, direction);
  return { plane, origin, position, direction, normal, anchor };
}

function dominantPlane(normal: Vec3): PlaneId {
  const ax = Math.abs(normal[0]);
  const ay = Math.abs(normal[1]);
  const az = Math.abs(normal[2]);
  if (az >= ax && az >= ay) return "XY";
  if (ay >= ax) return "XZ";
  return "YZ";
}
