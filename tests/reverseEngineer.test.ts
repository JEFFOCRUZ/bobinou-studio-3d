import { describe, expect, it } from "vitest";
import { analyzeMeshForReverse, featuresFromReverseAnalysis } from "../src/cad/reverseEngineer";
import { parseStlMesh } from "../src/cad/stlMesh";

function boxMesh(w: number, d: number, h: number) {
  // Unit cube scaled — 12 triangles via 8 corners is heavy; use two-triangle slabs isn't watertight enough.
  // Simple tetrahedron-free: generate positions of axis-aligned box as triangle soup (12 tris).
  const hx = w / 2;
  const hy = d / 2;
  const corners: [number, number, number][] = [
    [-hx, -hy, 0],
    [hx, -hy, 0],
    [hx, hy, 0],
    [-hx, hy, 0],
    [-hx, -hy, h],
    [hx, -hy, h],
    [hx, hy, h],
    [-hx, hy, h],
  ];
  const faces = [
    [0, 1, 2, 0, 2, 3],
    [4, 6, 5, 4, 7, 6],
    [0, 4, 5, 0, 5, 1],
    [1, 5, 6, 1, 6, 2],
    [2, 6, 7, 2, 7, 3],
    [3, 7, 4, 3, 4, 0],
  ];
  const positions: number[] = [];
  const indices: number[] = [];
  for (const face of faces) {
    for (let i = 0; i < face.length; i += 3) {
      const base = positions.length / 3;
      for (const idx of [face[i], face[i + 1], face[i + 2]]) {
        positions.push(...corners[idx]);
      }
      indices.push(base, base + 1, base + 2);
    }
  }
  return { positions, indices };
}

describe("reverseEngineer", () => {
  it("classifica caixa quase sólida como box", () => {
    const mesh = boxMesh(40, 30, 20);
    const analysis = analyzeMeshForReverse(mesh.positions, mesh.indices);
    expect(analysis.strategy).toBe("box");
    expect(analysis.size[0]).toBeCloseTo(40, 0);
    expect(analysis.size[1]).toBeCloseTo(30, 0);
    expect(analysis.size[2]).toBeCloseTo(20, 0);
    const features = featuresFromReverseAnalysis(analysis, { name: "caixa", ...mesh }, { keepMesh: false });
    expect(features[0].type).toBe("box");
  });

  it("lê STL binário mínimo", () => {
    // 1 triangle binary STL
    const buffer = new ArrayBuffer(84 + 50);
    const view = new DataView(buffer);
    view.setUint32(80, 1, true);
    // normal
    view.setFloat32(84, 0, true);
    view.setFloat32(88, 0, true);
    view.setFloat32(92, 1, true);
    // v0
    view.setFloat32(96, 0, true);
    view.setFloat32(100, 0, true);
    view.setFloat32(104, 0, true);
    // v1
    view.setFloat32(108, 10, true);
    view.setFloat32(112, 0, true);
    view.setFloat32(116, 0, true);
    // v2
    view.setFloat32(120, 0, true);
    view.setFloat32(124, 10, true);
    view.setFloat32(128, 0, true);
    const mesh = parseStlMesh(buffer, "tri.stl");
    expect(mesh.indices.length).toBe(3);
    expect(mesh.positions.length).toBeGreaterThanOrEqual(9);
  });
});
