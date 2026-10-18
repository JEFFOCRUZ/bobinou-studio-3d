import { describe, expect, it } from "vitest";
import { softAxisSnap, snapUv, sketchEdgesFromEntities } from "../src/cad/snap";
import type { SketchEntity } from "../src/cad/types";

describe("snapUv", () => {
  it("preferência: vértice > meio > aresta > grade", () => {
    const vertices: [number, number][] = [[10, 10]];
    const mids: [number, number][] = [[5, 0]];
    const edges: [[number, number], [number, number]][] = [
      [
        [0, 0],
        [20, 0],
      ],
    ];
    const nearVertex = snapUv([10.4, 10.3], { vertices, mids, edges, grid: 1, tol: 1.25 });
    expect(nearVertex.kind).toBe("vertex");
    expect(nearVertex.uv).toEqual([10, 10]);

    // Perpendicular to the midpoint: same distance to edge projection and mid → mid wins by priority.
    const nearMid = snapUv([5, 0.5], { vertices: [], mids, edges, grid: 1, tol: 1.25 });
    expect(nearMid.kind).toBe("mid");
    expect(nearMid.uv).toEqual([5, 0]);

    const nearEdge = snapUv([8, 0.5], { vertices: [], mids: [], edges, grid: 1, tol: 1.25 });
    expect(nearEdge.kind).toBe("edge");
    expect(nearEdge.uv[1]).toBeCloseTo(0, 5);

    const grid = snapUv([3.4, 7.6], { vertices: [], mids: [], edges: [], grid: 1, tol: 1.25 });
    expect(grid.kind).toBe("grid");
    expect(grid.uv).toEqual([3, 8]);
  });

  it("softAxisSnap alinha H/V", () => {
    expect(softAxisSnap([0, 0], [12, 0.4])).toEqual([12, 0]);
    expect(softAxisSnap([0, 0], [0.3, 9])).toEqual([0, 9]);
    expect(softAxisSnap([0, 0], [5, 5])).toEqual([5, 5]);
  });

  it("sketchEdgesFromEntities coleta cantos e mids de retângulo", () => {
    const entities: SketchEntity[] = [
      { kind: "rectangle", id: "r", centerX: 0, centerY: 0, width: 20, height: 10 },
      { kind: "line", id: "l", x1: 0, y1: 0, x2: 5, y2: 0 },
    ];
    const geom = sketchEdgesFromEntities(entities);
    expect(geom.edges.length).toBeGreaterThanOrEqual(5);
    expect(geom.mids.some((m) => Math.abs(m[0] - 2.5) < 1e-9 && Math.abs(m[1]) < 1e-9)).toBe(true);
  });
});
