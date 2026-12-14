import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { evalPipe, exportMesh, loadSculta } from "sculta-3d";
import { describe, expect, it } from "vitest";
import { runLocalCadAi } from "../src/sculta/localCadAi";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wasm = readFileSync(join(root, "node_modules/sculta-3d/wasm/sculta.wasm"));

describe("Assistente local → Sculta WASM (E2E)", () => {
  it("cubo, esfera, caixa, placa e tubo saem WT=ok com STL/3MF", async () => {
    await loadSculta(wasm);
    const prompts = [
      "cubo de 20 mm",
      "esfera de 30 mm",
      "caixa 100x80x40 paredes 2 mm quatro furos 3 mm",
      "placa 80x40x5 com 4 furos de 6 mm",
      "tubo 30 mm externo 24 interno altura 40",
    ];
    for (const prompt of prompts) {
      const { script } = runLocalCadAi(prompt);
      const obs = await evalPipe(script, { strict: true, unit: "mm", wasm });
      expect(obs.ok, prompt).toBe(true);
      const part = Object.values(obs.parts)[0];
      expect(part.watertight, prompt).toBe(true);
      expect(part.non_manifold_edges, prompt).toBe(0);
      const stl = await exportMesh(script, "stl", { strict: true, unit: "mm", scene: true, wasm });
      const threemf = await exportMesh(script, "3mf", { strict: true, unit: "mm", scene: true, wasm });
      expect(stl.byteLength, prompt).toBeGreaterThan(100);
      expect(threemf.byteLength, prompt).toBeGreaterThan(100);
    }
  });

  it("edição por conversa altera altura e permanece válida", async () => {
    await loadSculta(wasm);
    const first = runLocalCadAi("caixa 100x80x40 paredes 2 mm");
    const edited = runLocalCadAi("Aumente a altura para 60 mm", first.script);
    expect(edited.script).toMatch(/box\(100,\s*80,\s*60\)/);
    const obs = await evalPipe(edited.script, { strict: true, unit: "mm", wasm });
    expect(obs.ok).toBe(true);
    const part = Object.values(obs.parts)[0];
    expect(part.size[2]).toBeCloseTo(60, 0);
  });
});
