import { readFileSync } from "node:fs";
import { parse } from "opentype.js";
import { beforeAll, describe, expect, it } from "vitest";
import { evaluateProject } from "../src/cad/kernel/rebuild";
import { buildPrintKeychainWithFont, PRINT_KEYCHAIN_DEFAULTS } from "../src/cad/printKeychain";
import { inspectPrint } from "../src/cad/print";
import type { CadFont } from "../src/cad/textOutline";
import type { ProjectFile } from "../src/cad/types";
import { initKernel } from "./kernel";

const font = parse(readFileSync(new URL("../src/cad/fonts/Lato-Regular.ttf", import.meta.url))) as CadFont;
const now = "2026-01-01T00:00:00.000Z";

function project(features: ProjectFile["features"], name = "Chaveiro"): ProjectFile {
  return {
    version: 1,
    id: "print-keychain-test",
    name,
    units: "mm",
    features,
    createdAt: now,
    updatedAt: now,
  };
}

describe("print keychain", () => {
  beforeAll(async () => {
    await initKernel();
  }, 120_000);

  it("builds a raised dual-color keychain with plate, hole, text and slice", () => {
    const built = buildPrintKeychainWithFont(
      { ...PRINT_KEYCHAIN_DEFAULTS, text: "ANA", dualColor: true, style: "raised" },
      font,
    );
    expect(built.features.some((f) => f.type === "sketch")).toBe(true);
    expect(built.features.some((f) => f.type === "extrude")).toBe(true);
    expect(built.features.some((f) => f.type === "hole")).toBe(true);
    expect(built.features.some((f) => f.type === "text" && f.operation === "add")).toBe(true);
    expect(built.features.some((f) => f.type === "slice" && f.keep === "both")).toBe(true);

    const result = evaluateProject(project(built.features, built.name));
    expect(result.errors).toEqual([]);
    expect(result.bodyCount).toBeGreaterThanOrEqual(2);
    expect(result.volume).toBeGreaterThan(100);
  });

  it("builds engraved single-body keychain without dual slice", () => {
    const built = buildPrintKeychainWithFont(
      { ...PRINT_KEYCHAIN_DEFAULTS, text: "BOB", style: "engraved", dualColor: true },
      font,
    );
    expect(built.features.some((f) => f.type === "text" && f.operation === "cut")).toBe(true);
    expect(built.features.some((f) => f.type === "slice")).toBe(false);

    const result = evaluateProject(project(built.features, built.name));
    expect(result.errors).toEqual([]);
    expect(result.bodyCount).toBe(1);
  });

  it("inspectPrint mentions dual-body AMS tip", () => {
    const built = buildPrintKeychainWithFont(
      { ...PRINT_KEYCHAIN_DEFAULTS, text: "OK", dualColor: true, style: "raised" },
      font,
    );
    const notes = inspectPrint(project(built.features, built.name), 500);
    expect(notes.some((n) => n.message.includes("AMS"))).toBe(true);
  });
});
