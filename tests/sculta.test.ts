import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { evalPipe, exportMesh, loadSculta } from "sculta-3d";
import { describe, expect, it } from "vitest";
import { parseStlMesh } from "../src/cad/stlMesh";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wasmPath = join(root, "node_modules/sculta-3d/wasm/sculta.wasm");

describe("Sculta WASM (motor real)", () => {
  it("avalia cubo 20×20×20 mm e exporta STL fechado", async () => {
    const wasm = readFileSync(wasmPath);
    await loadSculta(wasm);
    const script = `units("mm")\ncubo = box(20, 20, 20)`;
    const obs = await evalPipe(script, { strict: true, unit: "mm", wasm });
    expect(obs.ok).toBe(true);
    const part = Object.values(obs.parts)[0];
    expect(part.watertight).toBe(true);
    expect(part.non_manifold_edges).toBe(0);
    expect(part.volume).toBeCloseTo(8000, 3);
    expect(part.size[0]).toBeCloseTo(20, 3);

    const stl = await exportMesh(script, "stl", { strict: true, unit: "mm", scene: true, wasm });
    const mesh = parseStlMesh(stl.buffer.slice(stl.byteOffset, stl.byteOffset + stl.byteLength), "cubo.stl");
    expect(mesh.indices.length).toBeGreaterThan(0);
    expect(mesh.positions.length).toBeGreaterThan(0);
  });

  it("avalia esfera Ø30 mm", async () => {
    const wasm = readFileSync(wasmPath);
    const script = `units("mm")\nbola = sphere(15, segs=32)`;
    const obs = await evalPipe(script, { strict: true, unit: "mm", wasm });
    expect(obs.ok).toBe(true);
    const part = Object.values(obs.parts)[0];
    expect(part.watertight).toBe(true);
    expect(part.size[0]).toBeCloseTo(30, 1);
  });

  it("avalia placa com quatro furos e exporta 3MF", async () => {
    const wasm = readFileSync(wasmPath);
    const script = `units("mm")
placa = box(80, 40, 5)
  | cut(cyl(3, 12), at=[(-30,-12,0), (-30,12,0), (30,-12,0), (30,12,0)])
`;
    const obs = await evalPipe(script, { strict: true, unit: "mm", wasm });
    expect(obs.ok).toBe(true);
    const part = Object.values(obs.parts)[0];
    expect(part.watertight).toBe(true);
    expect(part.genus).toBeGreaterThanOrEqual(4);

    const threemf = await exportMesh(script, "3mf", { strict: true, unit: "mm", scene: true, wasm });
    expect(threemf.byteLength).toBeGreaterThan(100);
  });

  it("avalia caixa oca com shell", async () => {
    const wasm = readFileSync(wasmPath);
    const script = `units("mm")
caixa = box(100, 80, 40)
  | shell(2, open_top=true)
`;
    const obs = await evalPipe(script, { strict: true, unit: "mm", wasm });
    expect(obs.ok).toBe(true);
    const part = Object.values(obs.parts)[0];
    expect(part.watertight).toBe(true);
    expect(part.volume).toBeLessThan(100 * 80 * 40);
  });

  it("avalia caixa oca com 4 furos no fundo (exemplo do painel)", async () => {
    const wasm = readFileSync(wasmPath);
    const script = `units("mm")
caixa = box(100, 80, 40)
  | shell(2, open_top=true)
  | cut(cyl(1.5, 60), at=[(-40,-30,0), (-40,30,0), (40,-30,0), (40,30,0)])
`;
    const obs = await evalPipe(script, { strict: true, unit: "mm", wasm });
    expect(obs.ok).toBe(true);
    const part = Object.values(obs.parts)[0];
    expect(part.watertight).toBe(true);
    expect(part.genus).toBeGreaterThanOrEqual(4);
  });
});
