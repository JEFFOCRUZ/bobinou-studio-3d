import { describe, expect, it } from "vitest";
import { featuresFromCadQueryCode, reconstructCadFromMesh } from "../src/cad/cadRecode";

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
      for (const idx of [face[i], face[i + 1], face[i + 2]]) {
        positions.push(...corners[idx]);
      }
      indices.push(base, base + 1, base + 2);
    }
  }
  return { positions, indices };
}

describe("cadRecode", () => {
  it("gera código CadQuery para caixa sólida", () => {
    const mesh = boxMesh(60, 40, 5);
    const result = reconstructCadFromMesh(mesh.positions, mesh.indices, "placa");
    expect(result.code).toContain("cadquery");
    expect(result.code).toMatch(/\.box\(|\.rect\(/);
    expect(result.features.length).toBeGreaterThan(0);
    expect(["box", "plate-holes"]).toContain(result.strategy);
  });

  it("parseia .box e .hole do CadQuery", () => {
    const code = `
import cadquery as cq
r = cq.Workplane("XY", origin=(0, 0, 0)).box(60, 40, 5).faces(">Z").workplane().hole(6)
`;
    const features = featuresFromCadQueryCode(code, "demo");
    expect(features.some((f) => f.type === "box")).toBe(true);
    expect(features.some((f) => f.type === "hole")).toBe(true);
    const hole = features.find((f) => f.type === "hole");
    expect(hole && hole.type === "hole" ? hole.diameter : 0).toBe(6);
  });

  it("parseia rect().extrude()", () => {
    const code = `r = cq.Workplane("XY").rect(80, 40).extrude(5)`;
    const features = featuresFromCadQueryCode(code);
    expect(features[0].type).toBe("sketch");
    expect(features[1].type).toBe("extrude");
  });
});
