import type { RectangleEntity, Vec3 } from "./types";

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
