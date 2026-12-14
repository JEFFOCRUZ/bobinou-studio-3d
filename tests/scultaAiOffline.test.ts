import { describe, expect, it } from "vitest";
import { generateOfflineScript } from "../src/sculta/ai";

describe("IA offline (sem chave)", () => {
  it("gera caixa oca a partir de português", () => {
    const result = generateOfflineScript(
      "Crie uma caixa de 100 mm com paredes de 2 mm e furos",
    );
    expect(result.provider).toBe("offline");
    expect(result.script).toContain('units("mm")');
    expect(result.script).toMatch(/box\(/);
    expect(result.script).toMatch(/shell\(/);
  });

  it("gera esfera com diâmetro pedido", () => {
    const result = generateOfflineScript("Faça uma esfera de 30 mm");
    expect(result.script).toMatch(/sphere\(15/);
  });

  it("gera placa com furos", () => {
    const result = generateOfflineScript("placa com quatro furos");
    expect(result.script).toMatch(/cut\(cyl/);
  });
});
