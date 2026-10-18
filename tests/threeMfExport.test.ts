import { describe, expect, it } from "vitest";
import { unzipSync, strFromU8 } from "fflate";
import { write3mf } from "../src/cad/threeMfExport";

describe("write3mf", () => {
  it("gera ZIP com modelo 3MF válido", () => {
    const positions = new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0]);
    const indices = new Uint32Array([0, 1, 2]);
    const bytes = write3mf([{ name: "placa", positions, indices }], "teste");
    const files = unzipSync(bytes);
    expect(files["[Content_Types].xml"]).toBeTruthy();
    expect(files["3D/3dmodel.model"]).toBeTruthy();
    const xml = strFromU8(files["3D/3dmodel.model"]);
    expect(xml).toContain('unit="millimeter"');
    expect(xml).toContain("BOBINOU STUDIO CAD");
    expect(xml).toContain("<triangle");
    expect(xml).toContain('name="placa"');
  });
});
