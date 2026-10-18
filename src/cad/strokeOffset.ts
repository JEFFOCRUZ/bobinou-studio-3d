/**
 * 2D polygon offset / union via clipper-lib (Exodaz-style text stroke).
 */
import ClipperLib from "clipper-lib";

export type StrokeJoin = "round" | "bevel" | "miter";

type Loop = [number, number][];

const SCALE = 1000; // mm → clipper integer units

/** Offset closed loops outward (positive) or inward (negative). */
export function offsetLoops(loops: Loop[], deltaMm: number, join: StrokeJoin = "round"): Loop[] {
  if (loops.length === 0 || Math.abs(deltaMm) < 1e-9) return loops.map((loop) => loop.map(([x, y]) => [x, y] as [number, number]));
  const paths = loopsToPaths(loops);
  const co = new ClipperLib.ClipperOffset(2, 0.25 * SCALE);
  const jt =
    join === "bevel" ? ClipperLib.JoinType.jtBevel : join === "miter" ? ClipperLib.JoinType.jtMiter : ClipperLib.JoinType.jtRound;
  co.AddPaths(paths, jt, ClipperLib.EndType.etClosedPolygon);
  const solution = new ClipperLib.Paths();
  co.Execute(solution, deltaMm * SCALE);
  return pathsToLoops(solution);
}

/** Boolean union of closed loops (fills gaps between letters when stroked). */
export function unionLoops(loops: Loop[]): Loop[] {
  if (loops.length <= 1) return loops.map((loop) => loop.map(([x, y]) => [x, y] as [number, number]));
  const clipper = new ClipperLib.Clipper();
  const paths = loopsToPaths(loops);
  clipper.AddPaths(paths, ClipperLib.PolyType.ptSubject, true);
  const solution = new ClipperLib.Paths();
  clipper.Execute(ClipperLib.ClipType.ctUnion, solution, ClipperLib.PolyFillType.pftNonZero, ClipperLib.PolyFillType.pftNonZero);
  return pathsToLoops(solution);
}

/**
 * Stroke envelope around glyph outers: offset by stroke/2 then union.
 * Result is a connected plate that follows the letter outlines (floating text).
 */
export function strokeEnvelope(outers: Loop[], strokeMm: number, join: StrokeJoin = "round"): Loop[] {
  const delta = Math.max(strokeMm, 0.2) / 2;
  const inflated = offsetLoops(outers, delta, join);
  return unionLoops(inflated.length > 0 ? inflated : outers);
}

type IntPoint = { X: number; Y: number };
type Paths = IntPoint[][];

function loopsToPaths(loops: Loop[]): Paths {
  return loops
    .filter((loop) => loop.length >= 3)
    .map((loop) => loop.map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) })));
}

function pathsToLoops(paths: Paths): Loop[] {
  const loops: Loop[] = [];
  for (const path of paths) {
    if (!path || path.length < 3) continue;
    const loop: Loop = path.map((p: IntPoint) => [p.X / SCALE, p.Y / SCALE]);
    const [fx, fy] = loop[0];
    const [lx, ly] = loop[loop.length - 1];
    if (Math.hypot(fx - lx, fy - ly) > 1e-6) loop.push([fx, fy]);
    loops.push(loop);
  }
  return loops;
}
