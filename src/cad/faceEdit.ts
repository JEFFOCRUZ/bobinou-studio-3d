import type { BoxFeature, RectangleEntity, Vec3 } from "./types";

export function pushRectangleFace(
  rect: RectangleEntity,
  axis: "x" | "y",
  faceSign: 1 | -1,
  delta: number,
): { width?: number; height?: number; centerX?: number; centerY?: number } | null {
  const size = axis === "x" ? rect.width : rect.height;
  const center = axis === "x" ? rect.centerX : rect.centerY;
  const opposite = center - faceSign * (size / 2);
  const face = center + faceSign * (size / 2);
  const nextFace = face + delta;
  const nextSize = Math.abs(nextFace - opposite);
  if (nextSize < 0.5) return null;
  const nextCenter = (nextFace + opposite) / 2;
  if (axis === "x") return { width: nextSize, centerX: nextCenter };
  return { height: nextSize, centerY: nextCenter };
}

export function lateralPatch(rect: RectangleEntity, normal: Vec3, delta: number) {
  if (Math.abs(normal[2]) >= 0.6) return null;
  if (Math.abs(normal[0]) >= Math.abs(normal[1]) && Math.abs(normal[0]) >= 0.6) {
    return pushRectangleFace(rect, "x", normal[0] > 0 ? 1 : -1, delta);
  }
  if (Math.abs(normal[1]) >= 0.6) return pushRectangleFace(rect, "y", normal[1] > 0 ? 1 : -1, delta);
  return null;
}

/**
 * Grow/shrink a box along the face normal while keeping the opposite face fixed.
 * `position` is the box bottom-center (makeBaseBox convention in this project).
 */
export function pushBoxFace(
  box: BoxFeature,
  normal: Vec3,
  delta: number,
): { width?: number; depth?: number; height?: number; position?: Vec3 } | null {
  const ax = Math.abs(normal[0]);
  const ay = Math.abs(normal[1]);
  const az = Math.abs(normal[2]);
  const round = (n: number) => Math.max(0.5, Math.round(n * 10) / 10);

  if (az >= ax && az >= ay && az >= 0.6) {
    const sign = normal[2] >= 0 ? 1 : -1;
    if (sign > 0) {
      // Top face: grow height upward (position Z stays).
      return { height: round(box.height + delta) };
    }
    // Bottom face: grow downward — increase height and lower Z.
    const nextH = round(box.height + delta);
    const grown = nextH - box.height;
    return {
      height: nextH,
      position: [box.position[0], box.position[1], box.position[2] - grown],
    };
  }

  if (ax >= ay && ax >= 0.6) {
    const sign = normal[0] >= 0 ? 1 : -1;
    const nextW = round(box.width + delta);
    const grown = nextW - box.width;
    return {
      width: nextW,
      position: [box.position[0] + (sign * grown) / 2, box.position[1], box.position[2]],
    };
  }

  if (ay >= 0.6) {
    const sign = normal[1] >= 0 ? 1 : -1;
    const nextD = round(box.depth + delta);
    const grown = nextD - box.depth;
    return {
      depth: nextD,
      position: [box.position[0], box.position[1] + (sign * grown) / 2, box.position[2]],
    };
  }

  return null;
}
