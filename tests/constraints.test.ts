import { describe, expect, it } from "vitest";
import {
  alignLine,
  autoConstraintsForNewLine,
  solveSketch,
} from "../src/cad/constraints";
import type { LineEntity, SketchConstraint } from "../src/cad/types";

function line(id: string, x1: number, y1: number, x2: number, y2: number): LineEntity {
  return { kind: "line", id, x1, y1, x2, y2 };
}

describe("constraint solver", () => {
  it("mantém horizontal ao editar comprimento", () => {
    const entities = [line("a", 0, 0, 10, 0.2)];
    const constraints: SketchConstraint[] = [
      { id: "h", type: "horizontal", entityId: "a" },
      { id: "l", type: "length", entityId: "a", value: 20 },
    ];
    const next = solveSketch(entities, constraints);
    const a = next[0] as LineEntity;
    expect(a.y2).toBeCloseTo(a.y1, 5);
    expect(Math.hypot(a.x2 - a.x1, a.y2 - a.y1)).toBeCloseTo(20, 5);
  });

  it("coincide pontas e propaga", () => {
    const entities = [line("a", 0, 0, 10, 0), line("b", 11, 1, 20, 1)];
    const constraints: SketchConstraint[] = [
      { id: "c", type: "coincident", a: { entityId: "a", end: "end" }, b: { entityId: "b", end: "start" } },
    ];
    const next = solveSketch(entities, constraints);
    const a = next.find((e) => e.id === "a") as LineEntity;
    const b = next.find((e) => e.id === "b") as LineEntity;
    expect(b.x1).toBeCloseTo(a.x2, 5);
    expect(b.y1).toBeCloseTo(a.y2, 5);
  });

  it("paralelo iguala direção", () => {
    const entities = [line("a", 0, 0, 10, 0), line("b", 0, 5, 6, 8)];
    const constraints: SketchConstraint[] = [{ id: "p", type: "parallel", aId: "a", bId: "b" }];
    const next = solveSketch(entities, constraints);
    const b = next.find((e) => e.id === "b") as LineEntity;
    expect(Math.abs(b.y2 - b.y1)).toBeLessThan(0.05);
  });

  it("auto H/V e coincidência em linha nova", () => {
    const existing = [line("a", 0, 0, 10, 0)];
    const draft = line("b", 10.2, 0.1, 20, 0.1);
    const autos = autoConstraintsForNewLine(existing, draft, []);
    expect(autos.some((c) => c.type === "horizontal")).toBe(true);
    expect(autos.some((c) => c.type === "coincident")).toBe(true);
  });

  it("alignLine vertical", () => {
    const a = line("a", 0, 0, 3, 4);
    const next = alignLine(a, "vertical");
    expect(next.x2).toBe(0);
    expect(Math.abs(next.y2 - 0)).toBeCloseTo(5, 5);
  });
});
