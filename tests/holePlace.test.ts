import { describe, expect, it } from "vitest";
import { placementFromFace } from "../src/cad/holePlace";
import { planeNormal } from "../src/cad/planes";

describe("placementFromFace", () => {
  it("coloca furo entrando pela face superior (+Z)", () => {
    const placed = placementFromFace([10, 5, 20], [0, 0, 1]);
    expect(placed.plane).toBe("XY");
    expect(placed.direction).toBe(-1);
    const n = planeNormal(placed.plane, placed.direction);
    expect(n[0]).toBeCloseTo(0);
    expect(n[1]).toBeCloseTo(0);
    expect(n[2]).toBeCloseTo(-1);
    expect(placed.position[0]).toBeCloseTo(10);
    expect(placed.position[1]).toBeCloseTo(5);
  });

  it("coloca furo entrando pela face lateral (+X)", () => {
    const placed = placementFromFace([40, 0, 10], [1, 0, 0]);
    expect(placed.plane).toBe("YZ");
    expect(placed.direction).toBe(-1);
  });
});
