import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { importCadRecodeProgram } from "../src/cad/cadquery/parseCadRecode";

describe("importCadRecodeProgram", () => {
  it("importa o exemplo completo do CAD-Recode (faces + extrude + union box)", () => {
    const code = readFileSync(resolve("third_party/cad-recode/examples/deepcad_00409751.cq.py"), "utf8");
    const report = importCadRecodeProgram(code, "deepcad");
    expect(report.faces).toBeGreaterThanOrEqual(3);
    expect(report.extrudes).toBe(1);
    expect(report.boxes).toBeGreaterThanOrEqual(1);
    expect(report.unions).toBeGreaterThanOrEqual(1);
    expect(report.features.some((f) => f.type === "sketch")).toBe(true);
    expect(report.features.some((f) => f.type === "extrude")).toBe(true);
    expect(report.features.some((f) => f.type === "boolean")).toBe(true);
    const sketch = report.features.find((f) => f.type === "sketch");
    expect(sketch && sketch.type === "sketch" ? sketch.entities.length : 0).toBeGreaterThan(8);
  });

  it("importa todos os .box e .hole", () => {
    const code = `
import cadquery as cq
r = cq.Workplane("XY").box(60, 40, 5)
r = r.faces(">Z").workplane().pushPoints([(10,10),(-10,-10)]).hole(6)
`;
    const report = importCadRecodeProgram(code);
    expect(report.boxes).toBe(1);
    expect(report.holes).toBe(2);
  });
});
