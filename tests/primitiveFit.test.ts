import { describe, expect, it } from "vitest";
import { decomposeMeshToPrimitives } from "../src/cad/fit/meshDecompose";
import { fitCylinder, fitSphere, type MeshRegion } from "../src/cad/fit/primitiveFit";
import type { Vec3 } from "../src/cad/types";

function sampleSphere(radius: number, n = 80): MeshRegion {
  const points: Vec3[] = [];
  const faceNormals: Vec3[] = [];
  for (let i = 0; i < n; i += 1) {
    const u = (i + 0.5) / n;
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * ((i % 17) / 17) - 1);
    const x = radius * Math.sin(phi) * Math.cos(theta);
    const y = radius * Math.sin(phi) * Math.sin(theta);
    const z = radius * Math.cos(phi);
    const p: Vec3 = [x, y, z];
    points.push(p);
    const len = Math.hypot(x, y, z) || 1;
    faceNormals.push([x / len, y / len, z / len]);
  }
  return { points, faceNormals, faceAreas: faceNormals.map(() => 1) };
}

function sampleCylinder(radius: number, height: number, n = 60): MeshRegion {
  const points: Vec3[] = [];
  const faceNormals: Vec3[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = (2 * Math.PI * i) / n;
    const z = ((i % 10) / 9) * height;
    points.push([radius * Math.cos(a), radius * Math.sin(a), z]);
    faceNormals.push([Math.cos(a), Math.sin(a), 0]);
  }
  return { points, faceNormals, faceAreas: faceNormals.map(() => 1) };
}

function boxMesh(w: number, d: number, h: number) {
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
      for (const idx of [face[i], face[i + 1], face[i + 2]]) positions.push(...corners[idx]);
      indices.push(base, base + 1, base + 2);
    }
  }
  return { positions, indices };
}

describe("primitiveFit", () => {
  it("ajusta esfera", () => {
    const fit = fitSphere(sampleSphere(10));
    expect(fit).not.toBeNull();
    expect(fit!.kind).toBe("sphere");
    expect(Number(fit!.params.radius)).toBeCloseTo(10, 0);
  });

  it("ajusta cilindro", () => {
    const fit = fitCylinder(sampleCylinder(5, 20));
    expect(fit).not.toBeNull();
    expect(fit!.kind).toBe("cylinder");
    expect(Number(fit!.params.radius)).toBeCloseTo(5, 0);
    expect(Number(fit!.params.height)).toBeGreaterThan(15);
  });

  it("decompõe caixa em primitivos/features", () => {
    const mesh = boxMesh(40, 30, 10);
    const report = decomposeMeshToPrimitives(mesh.positions, mesh.indices, "caixa");
    expect(report.fits.length).toBeGreaterThan(0);
    expect(report.features.length).toBeGreaterThan(0);
    expect(report.code).toContain("cadquery");
  });
});
