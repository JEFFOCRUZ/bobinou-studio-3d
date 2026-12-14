import { describe, expect, it } from "vitest";
import { generateOfflineScript } from "../src/sculta/ai";
import { runLocalCadAi } from "../src/sculta/localCadAi";

describe("Assistente local (sem API)", () => {
  it("gera caixa com cotas em português", () => {
    const result = runLocalCadAi(
      "Crie uma caixa de 100 mm de comprimento, 80 mm de largura e 40 mm de altura, com paredes de 2 mm e quatro furos de 3 mm",
    );
    expect(result.script).toContain('units("mm")');
    expect(result.script).toMatch(/box\(100,\s*80,\s*40\)/);
    expect(result.script).toMatch(/shell\(2/);
    expect(result.script).toMatch(/cut\(cyl\(1\.5/);
    // "furos de 3 mm" é diâmetro — devem ser 4 posições, não 3 furos
    expect(result.script).toMatch(/at=\[.*,.*,.*,.*\]/);
  });

  it("não confunde 'furos 3 mm' com 3 furos", () => {
    const result = runLocalCadAi("caixa 100x80x40 paredes 2 mm quatro furos 3 mm");
    expect(result.script).toMatch(/cut\(cyl\(1\.5/);
    const ats = result.script.match(/at=\[([^\]]+)\]/)?.[1] ?? "";
    expect(ats.split("(").length - 1).toBe(4);
  });

  it("gera esfera com diâmetro pedido", () => {
    const result = runLocalCadAi("Faça uma esfera de 30 mm");
    expect(result.script).toMatch(/sphere\(15/);
  });

  it("gera placa 80x40x5 com furos", () => {
    const result = runLocalCadAi("placa 80x40x5 mm com 4 furos de 6 mm");
    expect(result.script).toMatch(/box\(80,\s*40,\s*5\)/);
    expect(result.script).toMatch(/cut\(cyl\(3/);
  });

  it("edita altura do script atual", () => {
    const current = `units("mm")\ncaixa = box(100, 80, 40)\n  | shell(2, open_top=true)\n`;
    const result = runLocalCadAi("Aumente a altura para 60 mm", current);
    expect(result.script).toMatch(/box\(100,\s*80,\s*60\)/);
  });

  it("generateOfflineScript mantém compatibilidade", () => {
    const result = generateOfflineScript("cubo de 20 mm");
    expect(result.provider).toBe("local");
    expect(result.script).toMatch(/box\(20/);
  });
});
