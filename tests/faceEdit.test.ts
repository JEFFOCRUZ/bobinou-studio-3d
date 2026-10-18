import { describe, expect, it } from "vitest";
import { pushBoxFace } from "../src/cad/faceEdit";
import type { BoxFeature } from "../src/cad/types";

function box(): BoxFeature {
  return {
    type: "box",
    id: "b",
    name: "Caixa",
    width: 40,
    depth: 30,
    height: 10,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
  };
}

describe("pushBoxFace", () => {
  it("cresce topo mantendo Z", () => {
    const patch = pushBoxFace(box(), [0, 0, 1], 5);
    expect(patch?.height).toBe(15);
    expect(patch?.position).toBeUndefined();
  });

  it("cresce face +X e desloca centro", () => {
    const patch = pushBoxFace(box(), [1, 0, 0], 4);
    expect(patch?.width).toBe(44);
    expect(patch?.position?.[0]).toBeCloseTo(2, 5);
  });

  it("cresce fundo e abaixa Z", () => {
    const patch = pushBoxFace(box(), [0, 0, -1], 3);
    expect(patch?.height).toBe(13);
    expect(patch?.position?.[2]).toBeCloseTo(-3, 5);
  });
});
