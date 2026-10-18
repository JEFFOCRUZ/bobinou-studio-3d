import type { Vec3 } from "./types";

export type StlReport = {
  format: "binary" | "ascii";
  triangles: number;
  bbox: { min: Vec3; max: Vec3 };
  size: Vec3;
  watertight: boolean;
  openEdges: number;
  nonManifoldEdges: number;
  degenerate: number;
  meshVolume: number;
};

export function analyzeSTL(data: Uint8Array): StlReport {
  const triangles = readTriangles(data);
  return report(triangles.format, triangles.vertices);
}

export function stampStlHeader(data: Uint8Array, label = "BOBINOU STUDIO CAD units=mm"): Uint8Array {
  if (data.length < 84) return data;
  const copy = new Uint8Array(data);
  copy.fill(0, 0, 80);
  const encoded = new TextEncoder().encode(label).slice(0, 79);
  copy.set(encoded, 0);
  return copy;
}

type Triangle = [Vec3, Vec3, Vec3];

function readTriangles(data: Uint8Array): { format: "binary" | "ascii"; vertices: Triangle[] } {
  if (isBinary(data)) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const count = view.getUint32(80, true);
    const vertices: Triangle[] = [];
    for (let i = 0; i < count; i += 1) {
      const offset = 84 + i * 50;
      const v = (index: number): Vec3 => [
        view.getFloat32(offset + 12 + index * 12, true),
        view.getFloat32(offset + 16 + index * 12, true),
        view.getFloat32(offset + 20 + index * 12, true),
      ];
      vertices.push([v(0), v(1), v(2)]);
    }
    return { format: "binary", vertices };
  }
  return { format: "ascii", vertices: readAscii(new TextDecoder().decode(data)) };
}

function isBinary(data: Uint8Array): boolean {
  if (data.length < 84) return false;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const count = view.getUint32(80, true);
  return count >= 0 && 84 + count * 50 === data.length;
}

function readAscii(text: string): Triangle[] {
  const vertices: Triangle[] = [];
  const pattern = /vertex\s+([-+eE0-9.]+)\s+([-+eE0-9.]+)\s+([-+eE0-9.]+)/g;
  const found = [...text.matchAll(pattern)].map((match) => [Number(match[1]), Number(match[2]), Number(match[3])] as Vec3);
  for (let i = 0; i + 2 < found.length; i += 3) vertices.push([found[i], found[i + 1], found[i + 2]]);
  return vertices;
}

function report(format: "binary" | "ascii", triangles: Triangle[]): StlReport {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  let meshVolume = 0;
  let degenerate = 0;
  const edges = new Map<string, number>();

  for (const [a, b, c] of triangles) {
    for (const point of [a, b, c]) {
      for (let axis = 0; axis < 3; axis += 1) {
        min[axis] = Math.min(min[axis], point[axis]);
        max[axis] = Math.max(max[axis], point[axis]);
      }
    }
    const area = triangleArea(a, b, c);
    if (area < 1e-8) {
      degenerate += 1;
      continue;
    }
    meshVolume += scalarTriple(a, b, c) / 6;
    countEdge(edges, a, b);
    countEdge(edges, b, c);
    countEdge(edges, c, a);
  }

  let openEdges = 0;
  let nonManifoldEdges = 0;
  for (const count of edges.values()) {
    if (count === 1) openEdges += 1;
    else if (count !== 2) nonManifoldEdges += 1;
  }

  const empty = triangles.length === 0;
  const bbox = {
    min: empty ? ([0, 0, 0] as Vec3) : min,
    max: empty ? ([0, 0, 0] as Vec3) : max,
  };

  return {
    format,
    triangles: triangles.length,
    bbox,
    size: [bbox.max[0] - bbox.min[0], bbox.max[1] - bbox.min[1], bbox.max[2] - bbox.min[2]],
    watertight: triangles.length > 0 && openEdges === 0 && nonManifoldEdges === 0,
    openEdges,
    nonManifoldEdges,
    degenerate,
    meshVolume: Math.abs(meshVolume),
  };
}

function countEdge(edges: Map<string, number>, a: Vec3, b: Vec3): void {
  const ka = quantize(a);
  const kb = quantize(b);
  const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
  edges.set(key, (edges.get(key) ?? 0) + 1);
}

function quantize(point: Vec3): string {
  const q = (value: number) => Math.round(value * 10000);
  return `${q(point[0])},${q(point[1])},${q(point[2])}`;
}

function scalarTriple(a: Vec3, b: Vec3, c: Vec3): number {
  return a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
}

function triangleArea(a: Vec3, b: Vec3, c: Vec3): number {
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac: Vec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const cross: Vec3 = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ];
  return 0.5 * Math.hypot(cross[0], cross[1], cross[2]);
}
