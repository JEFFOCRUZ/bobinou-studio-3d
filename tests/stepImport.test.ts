import { describe, expect, it } from "vitest";
import { base64ToBytes, bytesToBase64, looksLikeStep } from "../src/cad/stepImport";

describe("stepImport helpers", () => {
  it("round-trip base64", () => {
    const src = new TextEncoder().encode("ISO-10303-21;\nHEADER;");
    const b64 = bytesToBase64(src);
    const back = base64ToBytes(b64);
    expect(new TextDecoder().decode(back)).toBe("ISO-10303-21;\nHEADER;");
  });

  it("detecta cabeçalho STEP", () => {
    expect(looksLikeStep(new TextEncoder().encode("ISO-10303-21;HEADER"))).toBe(true);
    expect(looksLikeStep(new TextEncoder().encode("not a step"))).toBe(false);
  });
});
