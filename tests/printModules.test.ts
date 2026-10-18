import { readFileSync } from "node:fs";
import { parse } from "opentype.js";
import { unzipSync, strFromU8 } from "fflate";
import { beforeAll, describe, expect, it } from "vitest";
import { evaluateProject } from "../src/cad/kernel/rebuild";
import { buildPrintKeychainWithFont, PRINT_KEYCHAIN_DEFAULTS } from "../src/cad/printKeychain";
import { buildPrintReport } from "../src/cad/printScore";
import { buildQrTag } from "../src/cad/qrTag";
import { strokeEnvelope, offsetLoops } from "../src/cad/strokeOffset";
import { textProfiles, type CadFont } from "../src/cad/textOutline";
import { write3mf } from "../src/cad/threeMfExport";
import type { ProjectFile } from "../src/cad/types";
import { initKernel } from "./kernel";

const font = parse(readFileSync(new URL("../src/cad/fonts/Lato-Regular.ttf", import.meta.url))) as CadFont;
const now = "2026-01-01T00:00:00.000Z";

function project(features: ProjectFile["features"], name = "Print"): ProjectFile {
  return { version: 1, id: "print-mod", name, units: "mm", features, createdAt: now, updatedAt: now };
}

describe("print modules pack", () => {
  beforeAll(async () => {
    await initKernel();
  }, 120_000);

  it("offsets and unions glyph stroke", () => {
    const profiles = textProfiles(font, "AB", 12, [0, 0]);
    expect(profiles.outers.length).toBeGreaterThan(0);
    const inflated = offsetLoops(profiles.outers, 1.1, "round");
    expect(inflated.length).toBeGreaterThan(0);
    const envelope = strokeEnvelope(profiles.outers, 2.2, "round");
    expect(envelope.length).toBeGreaterThan(0);
  });

  it("builds floating stroke keychain", () => {
    const built = buildPrintKeychainWithFont(
      { ...PRINT_KEYCHAIN_DEFAULTS, text: "HI", floating: true, stroke: 2.4, dualColor: false, hole: 4 },
      font,
    );
    expect(built.features.some((f) => f.type === "text" && f.operation === "new")).toBe(true);
    const result = evaluateProject(project(built.features, built.name));
    expect(result.errors).toEqual([]);
    expect(result.bodyCount).toBeGreaterThanOrEqual(1);
    expect(result.volume).toBeGreaterThan(50);
  });

  it("writes 3MF with AMS model_settings", () => {
    const positions = new Float32Array([0, 0, 0, 10, 0, 0, 0, 10, 0, 0, 0, 2, 10, 0, 2, 0, 10, 2]);
    const indices = new Uint32Array([0, 1, 2, 3, 5, 4]);
    const bytes = write3mf(
      [
        { name: "Base", positions, indices, extruder: 1 },
        { name: "Letras", positions, indices, extruder: 2 },
      ],
      { modelName: "ams-test", amsSlots: true },
    );
    const files = unzipSync(bytes);
    expect(files["Metadata/model_settings.config"]).toBeTruthy();
    const cfg = strFromU8(files["Metadata/model_settings.config"]);
    expect(cfg).toContain('key="extruder"');
    expect(cfg).toContain('value="2"');
  });

  it("builds QR tag with plate + mesh modules", async () => {
    const built = await buildQrTag({ content: "https://example.com", dualColor: true });
    expect(built.features.some((f) => f.type === "extrude")).toBe(true);
    expect(built.features.some((f) => f.type === "mesh-import")).toBe(true);
    const result = evaluateProject(project(built.features, built.name));
    expect(result.errors).toEqual([]);
    expect(result.bodyCount).toBeGreaterThanOrEqual(2);
  });

  it("scores printability", () => {
    const built = buildPrintKeychainWithFont(
      { ...PRINT_KEYCHAIN_DEFAULTS, text: "OK", dualColor: true, style: "raised", floating: false },
      font,
    );
    const report = buildPrintReport(project(built.features, built.name), 500);
    expect(report.score).toBeGreaterThanOrEqual(45);
    expect(report.notes.some((n) => n.message.includes("Score"))).toBe(true);
  });
});
