import { describe, expect, it } from "vitest";
import { sketchOriginOnPlane, sketchPlacementFromFace } from "../src/cad/holePlace";
import { featuresFromFits } from "../src/cad/fit/meshDecompose";
import type { FitResult } from "../src/cad/fit/primitiveFit";
import type { Vec3 } from "../src/cad/types";

describe("esboço na face", () => {
  it("coloca origem no plano da face", () => {
    const placed = sketchPlacementFromFace([12, 8, 5], [0, 0, 1]);
    expect(placed.plane).toBe("XY");
    expect(placed.origin).toEqual([0, 0, 5]);
    expect(sketchOriginOnPlane("XZ", [1, 4, 2])).toEqual([0, 4, 0]);
    expect(sketchOriginOnPlane("YZ", [3, 0, 0])).toEqual([3, 0, 0]);
  });
});

describe("reverse placa + furos", () => {
  it("gera sketch → extrude → holes editáveis", () => {
    const box: FitResult = {
      kind: "box",
      role: "add",
      rms: 0.01,
      maxError: 0.02,
      relRms: 0.01,
      summary: "caixa",
      params: { width: 60, depth: 40, height: 5, position: [0, 0, 0] as Vec3, center: [0, 0, 2.5] as Vec3 },
    };
    const hole: FitResult = {
      kind: "cylinder",
      role: "subtract",
      rms: 0.01,
      maxError: 0.02,
      relRms: 0.01,
      summary: "furo",
      params: {
        radius: 3,
        height: 5,
        center: [10, 0, 2.5] as Vec3,
        base: [10, 0, 0] as Vec3,
        axis: [0, 0, 1] as Vec3,
      },
    };
    const features = featuresFromFits([box, hole], "placa");
    expect(features.some((f) => f.type === "sketch")).toBe(true);
    expect(features.some((f) => f.type === "extrude")).toBe(true);
    expect(features.filter((f) => f.type === "hole")).toHaveLength(1);
    const extrude = features.find((f) => f.type === "extrude");
    const holeFeat = features.find((f) => f.type === "hole");
    expect(extrude && holeFeat && holeFeat.type === "hole" && holeFeat.targetId === extrude.id).toBe(true);
  });
});
