import type { Vec3 } from "./types";

/** Parse binary or ASCII STL into a triangle mesh (mm). Inspired by ReverseCAD load path. */
export function parseStlMesh(buffer: ArrayBuffer, fileName = "scan.stl"): {
  name: string;
  positions: number[];
  indices: number[];
} {
  const data = new Uint8Array(buffer);
  const triangles = isBinary(data) ? readBinary(data) : readAscii(new TextDecoder().decode(data));
  if (triangles.length === 0) throw new Error("O STL não tem triângulos.");

  const positions: number[] = [];
  const indices: number[] = [];
  const keyIndex = new Map<string, number>();

  const push = (point: Vec3): number => {
    const key = `${Math.round(point[0] * 1e4)},${Math.round(point[1] * 1e4)},${Math.round(point[2] * 1e4)}`;
    const existing = keyIndex.get(key);
    if (existing != null) return existing;
    const index = positions.length / 3;
    positions.push(point[0], point[1], point[2]);
    keyIndex.set(key, index);
    return index;
  };

  for (const [a, b, c] of triangles) {
    indices.push(push(a), push(b), push(c));
  }

  const base = fileName.replace(/\.[^.]+$/, "") || "scan";
  return { name: base, positions, indices };
}

type Triangle = [Vec3, Vec3, Vec3];

function isBinary(data: Uint8Array): boolean {
  if (data.length < 84) return false;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const count = view.getUint32(80, true);
  return count >= 0 && 84 + count * 50 === data.length;
}

function readBinary(data: Uint8Array): Triangle[] {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const count = view.getUint32(80, true);
  const triangles: Triangle[] = [];
  for (let i = 0; i < count; i += 1) {
    const offset = 84 + i * 50;
    const v = (index: number): Vec3 => [
      view.getFloat32(offset + 12 + index * 12, true),
      view.getFloat32(offset + 16 + index * 12, true),
      view.getFloat32(offset + 20 + index * 12, true),
    ];
    triangles.push([v(0), v(1), v(2)]);
  }
  return triangles;
}

function readAscii(text: string): Triangle[] {
  const found = [...text.matchAll(/vertex\s+([-+eE0-9.]+)\s+([-+eE0-9.]+)\s+([-+eE0-9.]+)/g)].map(
    (match) => [Number(match[1]), Number(match[2]), Number(match[3])] as Vec3,
  );
  const triangles: Triangle[] = [];
  for (let i = 0; i + 2 < found.length; i += 3) triangles.push([found[i], found[i + 1], found[i + 2]]);
  return triangles;
}
