import { readFileSync } from "node:fs";
import { parse } from "opentype.js";
import { beforeAll, describe, expect, it } from "vitest";
import { alignLine, coincideStartToEnd } from "../src/cad/constraints";
import { pushRectangleFace } from "../src/cad/faceEdit";
import { inspectPrint } from "../src/cad/print";
import { lineWithLength, polygonLoop } from "../src/cad/sketch";
import { templateFeatures, textPlateFeatures } from "../src/cad/templates";
import { evaluateProject, projectToSTEP, projectToSTL } from "../src/cad/kernel/rebuild";
import { parseProjectFile, projectDocument } from "../src/persistence/file";
import { textProfiles, type CadFont } from "../src/cad/textOutline";
import { analyzeSTL, stampStlHeader } from "../src/cad/stl";
import type { ProjectFile, Vec3 } from "../src/cad/types";
import { initKernel } from "./kernel";

const now = "2026-01-01T00:00:00.000Z";

function project(features: ProjectFile["features"], name = "Placa"): ProjectFile {
  return {
    version: 1,
    id: "project-test",
    name,
    units: "mm",
    features,
    createdAt: now,
    updatedAt: now,
  };
}

function plate(width = 60, hole = 6): ProjectFile {
  return project([
    {
      type: "sketch",
      id: "sketch",
      name: "Esboço XY",
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: "rect", centerX: 0, centerY: 0, width, height: 40 }],
    },
    {
      type: "extrude",
      id: "extrude",
      name: "Extrusão",
      sketchId: "sketch",
      distance: 5,
      direction: 1,
      operation: "new",
    },
    {
      type: "hole",
      id: "hole",
      name: "Furo",
      diameter: hole,
      plane: "XY",
      origin: [0, 0, 0],
      position: [0, 0],
      through: true,
      depth: 5,
      targetId: "extrude",
    },
  ]);
}

function size(bbox: { min: Vec3; max: Vec3 }): Vec3 {
  return [bbox.max[0] - bbox.min[0], bbox.max[1] - bbox.min[1], bbox.max[2] - bbox.min[2]];
}

beforeAll(async () => {
  await initKernel();
});

describe("cenário obrigatório de impressão", () => {
  it("extruda 60 × 40 × 5 mm e abre um furo passante de 6 mm", () => {
    const result = evaluateProject(plate());
    const expected = 60 * 40 * 5 - Math.PI * 3 * 3 * 5;
    expect(result.errors).toEqual([]);
    expect(result.bodyCount).toBe(1);
    expect(result.volume).toBeCloseTo(expected, 6);
    expect(result.bbox).not.toBeNull();
    expect(size(result.bbox!)).toEqual([60, 40, 5]);
  });

  it("grava o projeto em .bobinou.json e reabre com o mesmo volume", () => {
    const source = project(templateFeatures("keychain"), "Chaveiro");
    const opened = parseProjectFile(JSON.stringify(projectDocument(source)));
    expect(opened.format).toBe("bobinou-studio");
    expect(opened.name).toBe("Chaveiro");
    expect(evaluateProject(opened).volume).toBeCloseTo(evaluateProject(source).volume, 6);
    expect(() => parseProjectFile("{")).toThrow(/JSON/);
  });

  it("monta um chaveiro e um quadro com volume de impressão", () => {
    const keychain = evaluateProject(project(templateFeatures("keychain"), "Chaveiro"));
    expect(keychain.errors).toEqual([]);
    expect(keychain.volume).toBeCloseTo(70 * 28 * 4 - Math.PI * 2.5 * 2.5 * 4, 4);
    expect(keychain.bbox && keychain.bbox.max[0] - keychain.bbox.min[0]).toBeCloseTo(70, 4);

    const frame = evaluateProject(project(templateFeatures("frame"), "Quadro"));
    expect(frame.errors).toEqual([]);
    expect(frame.volume).toBeCloseTo(160 * 110 * 10 - 132 * 82 * 10, 4);
    expect(frame.bbox && frame.bbox.max[2] - frame.bbox.min[2]).toBeCloseTo(10, 4);

    const custom = evaluateProject(project(templateFeatures("keychain", { width: 50, height: 20, thickness: 3, hole: 4 }), "Chaveiro"));
    expect(custom.errors).toEqual([]);
    expect(custom.volume).toBeCloseTo(50 * 20 * 3 - Math.PI * 2 * 2 * 3, 3);
  });

  it("gera placa, vaso e letreiro a partir do catálogo de modelos", () => {
    const plate = evaluateProject(project(templateFeatures("plate"), "Placa"));
    expect(plate.errors).toEqual([]);
    expect(plate.volume).toBeCloseTo(60 * 40 * 5 - Math.PI * 3 * 3 * 5, 4);

    const cup = evaluateProject(project(templateFeatures("cup", { width: 40, height: 30, thickness: 20 }), "Vaso"));
    expect(cup.errors).toEqual([]);
    expect(cup.volume).toBeLessThan(40 * 30 * 20);
    expect(cup.volume).toBeGreaterThan(500);

    const font = parse(readFileSync(new URL("../src/cad/fonts/Lato-Regular.ttf", import.meta.url))) as CadFont;
    const sign = textPlateFeatures("sign", { text: "ANA", width: 80, height: 28, thickness: 3, textSize: 10, textDepth: 1.5 }, font);
    const result = evaluateProject(project(sign, "Letreiro"));
    expect(result.errors).toEqual([]);
    expect(result.bodyCount).toBe(1);
    expect(result.volume).toBeGreaterThan(80 * 28 * 3);
  });

  it("extruda um retângulo com círculo interno preservando o furo", () => {
    const result = evaluateProject(
      project([
        {
          type: "sketch",
          id: "sketch",
          name: "Placa furada",
          plane: "XY",
          origin: [0, 0, 0],
          entities: [
            { kind: "rectangle", id: "rect", centerX: 0, centerY: 0, width: 60, height: 40 },
            { kind: "circle", id: "hole", cx: 0, cy: 0, radius: 3 },
          ],
        },
        { type: "extrude", id: "extrude", name: "Extrusão", sketchId: "sketch", distance: 5, direction: 1, operation: "new" },
      ]),
    );
    expect(result.errors).toEqual([]);
    expect(result.volume).toBeCloseTo(60 * 40 * 5 - Math.PI * 9 * 5, 4);
  });

  it("reconstrói a placa de fabricação ao mudar a largura", () => {
    const base = project([
      {
        type: "sketch",
        id: "sketch",
        name: "Placa",
        plane: "XY",
        origin: [0, 0, 0],
        entities: [{ kind: "rectangle", id: "rect", centerX: 0, centerY: 0, width: 80, height: 40 }],
      },
      { type: "extrude", id: "extrude", name: "Extrusão", sketchId: "sketch", distance: 5, direction: 1, operation: "new" },
      { type: "hole", id: "h1", name: "Furo", diameter: 6, plane: "XY", origin: [0, 0, 0], position: [-30, -12], through: true, depth: 5, targetId: "extrude" },
      { type: "hole", id: "h2", name: "Furo", diameter: 6, plane: "XY", origin: [0, 0, 0], position: [30, -12], through: true, depth: 5, targetId: "extrude" },
      { type: "hole", id: "h3", name: "Furo", diameter: 6, plane: "XY", origin: [0, 0, 0], position: [-30, 12], through: true, depth: 5, targetId: "extrude" },
      { type: "hole", id: "h4", name: "Furo", diameter: 6, plane: "XY", origin: [0, 0, 0], position: [30, 12], through: true, depth: 5, targetId: "extrude" },
      { type: "fillet", id: "edge", name: "Borda", targetId: "extrude", radius: 2, anchor: [0, -20, 0] },
    ]);
    const first = evaluateProject(base);
    const fourHoles = 80 * 40 * 5 - 4 * Math.PI * 9 * 5;
    expect(first.errors).toEqual([]);
    expect(first.volume).toBeLessThan(fourHoles);
    expect(first.volume).toBeGreaterThan(fourHoles - 120);

    const reopened = JSON.parse(JSON.stringify(base)) as ProjectFile;
    const sketch = reopened.features[0];
    if (sketch.type !== "sketch" || sketch.entities[0].kind !== "rectangle") throw new Error("esboço inválido");
    sketch.entities[0].width = 100;
    const edited = evaluateProject(reopened);
    const widened = 100 * 40 * 5 - 4 * Math.PI * 9 * 5;
    expect(edited.errors).toEqual([]);
    expect(edited.volume).toBeLessThan(widened);
    expect(edited.volume).toBeGreaterThan(widened - 150);
    expect(edited.bbox && edited.bbox.max[0] - edited.bbox.min[0]).toBeCloseTo(100, 3);
  });

  it("preserva o modelo ao serializar e edita a largura", () => {
    const saved = JSON.parse(JSON.stringify(plate())) as ProjectFile;
    const reopened = evaluateProject(saved);
    expect(reopened.volume).toBeCloseTo(60 * 40 * 5 - Math.PI * 9 * 5, 6);

    const sketch = saved.features[0];
    if (sketch.type !== "sketch" || sketch.entities[0].kind !== "rectangle") throw new Error("esboço inválido");
    sketch.entities[0].width = 80;
    const edited = evaluateProject(saved);
    const editedVolume = 80 * 40 * 5 - Math.PI * 9 * 5;
    expect(edited.errors).toEqual([]);
    expect(edited.volume).toBeCloseTo(editedVolume, 6);
    expect(size(edited.bbox!)).toEqual([80, 40, 5]);
  });

  it("exporta um STL binário fechado com as dimensões da peça", async () => {
    const raw = await projectToSTL(plate());
    const stl = analyzeSTL(stampStlHeader(raw));
    const expected = 60 * 40 * 5 - Math.PI * 9 * 5;
    expect(stl.format).toBe("binary");
    expect(stl.triangles).toBeGreaterThan(10);
    expect(stl.watertight).toBe(true);
    expect(stl.openEdges).toBe(0);
    expect(stl.size[0]).toBeCloseTo(60, 1);
    expect(stl.size[1]).toBeCloseTo(40, 1);
    expect(stl.size[2]).toBeCloseTo(5, 1);
    expect(stl.meshVolume).toBeCloseTo(expected, 0);
    expect(new TextDecoder().decode(stampStlHeader(raw).slice(0, 24))).toContain("BOBINOU");
  });

  it("prepara a exportação STEP", async () => {
    const step = await projectToSTEP(plate());
    const text = new TextDecoder().decode(step.slice(0, 32));
    expect(text.startsWith("ISO-10303-21")).toBe(true);
  });
});

describe("operações CAD", () => {
  it("extruda um perfil fechado feito de linhas", () => {
    const result = evaluateProject(
      project([
        {
          type: "sketch",
          id: "sketch",
          name: "Linhas",
          plane: "XY",
          origin: [0, 0, 0],
          entities: [
            { kind: "line", id: "a", x1: 0, y1: 0, x2: 60, y2: 0 },
            { kind: "line", id: "b", x1: 60, y1: 0, x2: 60, y2: 40 },
            { kind: "line", id: "c", x1: 60, y1: 40, x2: 0, y2: 40 },
            { kind: "line", id: "d", x1: 0, y1: 40, x2: 0, y2: 0 },
          ],
        },
        { type: "extrude", id: "ex", name: "Extrusão", sketchId: "sketch", distance: 5, direction: 1, operation: "new" },
      ]),
    );
    expect(result.errors).toEqual([]);
    expect(result.volume).toBeCloseTo(12000, 4);
    expect(size(result.bbox!)).toEqual([60, 40, 5]);
  });

  it("cria cubo, cilindro e esfera nas medidas pedidas", () => {
    const box = evaluateProject(
      project([{ type: "box", id: "b", name: "Cubo", width: 10, depth: 20, height: 30, position: [0, 0, 0], rotation: [0, 0, 0] }]),
    );
    expect(box.volume).toBeCloseTo(6000, 4);
    expect(size(box.bbox!)).toEqual([10, 20, 30]);

    const cylinder = evaluateProject(
      project([{ type: "cylinder", id: "c", name: "Cilindro", radius: 5, height: 10, position: [0, 0, 0], rotation: [0, 0, 0] }]),
    );
    expect(cylinder.volume).toBeCloseTo(Math.PI * 25 * 10, 4);

    const sphere = evaluateProject(project([{ type: "sphere", id: "s", name: "Esfera", radius: 10, position: [0, 0, 0] }]));
    expect(sphere.volume).toBeCloseTo((4 / 3) * Math.PI * 1000, 3);
    expect(sphere.bbox?.min[2]).toBeGreaterThanOrEqual(-1e-4);
  });

  it("subtrai um sólido de outro e extruda no plano XZ", () => {
    const cut = evaluateProject(
      project([
        { type: "box", id: "box", name: "Base", width: 20, depth: 20, height: 10, position: [0, 0, 0], rotation: [0, 0, 0] },
        { type: "cylinder", id: "tool", name: "Punção", radius: 3, height: 12, position: [0, 0, -1], rotation: [0, 0, 0] },
        { type: "boolean", id: "cut", name: "Subtração", operation: "cut", targetId: "box", toolId: "tool" },
      ]),
    );
    expect(cut.errors).toEqual([]);
    expect(cut.bodyCount).toBe(1);
    expect(cut.volume).toBeLessThan(4000);
    expect(cut.volume).toBeGreaterThan(3000);

    const side = evaluateProject(
      project([
        {
          type: "sketch",
          id: "sketch",
          name: "XZ",
          plane: "XZ",
          origin: [0, 0, 0],
          entities: [{ kind: "rectangle", id: "rect", centerX: 0, centerY: 0, width: 60, height: 40 }],
        },
        { type: "extrude", id: "ex", name: "Extrusão", sketchId: "sketch", distance: 5, direction: 1, operation: "new" },
      ]),
    );
    expect(side.errors).toEqual([]);
    expect(side.bbox).toEqual({ min: [-30, 0, -20], max: [30, 5, 20] });
  });

  it("empurra a face lateral e mantém a face oposta", () => {
    const rect = { kind: "rectangle" as const, id: "r", centerX: 0, centerY: 0, width: 60, height: 40 };
    const patch = pushRectangleFace(rect, "x", 1, 10);
    expect(patch).toEqual({ width: 70, centerX: 5 });
    const plate = project([
      {
        type: "sketch",
        id: "sketch",
        name: "Placa",
        plane: "XY",
        origin: [0, 0, 0],
        entities: [{ ...rect, ...patch }],
      },
      { type: "extrude", id: "extrude", name: "Extrusão", sketchId: "sketch", distance: 5, direction: 1, operation: "new" },
    ]);
    const result = evaluateProject(plate);
    expect(result.errors).toEqual([]);
    expect(result.volume).toBeCloseTo(70 * 40 * 5, 3);
    expect(result.bbox?.min[0]).toBeCloseTo(-30, 3);
    expect(result.bbox?.max[0]).toBeCloseTo(40, 3);
  });

  it("extruda elipse e setor e faz loft entre dois círculos", () => {
    const ellipse = evaluateProject(
      project([
        {
          type: "sketch",
          id: "sketch",
          name: "Elipse",
          plane: "XY",
          origin: [0, 0, 0],
          entities: [{ kind: "ellipse", id: "e", cx: 0, cy: 0, major: 15, minor: 8 }],
        },
        { type: "extrude", id: "extrude", name: "Extrusão", sketchId: "sketch", distance: 4, direction: 1, operation: "new" },
      ]),
    );
    expect(ellipse.errors).toEqual([]);
    expect(ellipse.volume).toBeCloseTo(Math.PI * 15 * 8 * 4, 0);

    const sector = evaluateProject(
      project([
        {
          type: "sketch",
          id: "sketch",
          name: "Arco",
          plane: "XY",
          origin: [0, 0, 0],
          entities: [{ kind: "arc", id: "a", cx: 0, cy: 0, radius: 10, startAngle: 0, endAngle: 90 }],
        },
        { type: "extrude", id: "extrude", name: "Extrusão", sketchId: "sketch", distance: 4, direction: 1, operation: "new" },
      ]),
    );
    expect(sector.errors).toEqual([]);
    expect(Math.abs(sector.volume - 0.5 * 100 * (Math.PI / 2) * 4)).toBeLessThan(1);

    const lofted = evaluateProject(
      project([
        {
          type: "sketch",
          id: "base",
          name: "Base",
          plane: "XY",
          origin: [0, 0, 0],
          entities: [{ kind: "circle", id: "c1", cx: 0, cy: 0, radius: 10 }],
        },
        {
          type: "sketch",
          id: "top",
          name: "Topo",
          plane: "XY",
          origin: [0, 0, 20],
          entities: [{ kind: "circle", id: "c2", cx: 0, cy: 0, radius: 5 }],
        },
        { type: "loft", id: "loft", name: "Loft", baseSketchId: "base", topSketchId: "top" },
      ]),
    );
    expect(lofted.errors).toEqual([]);
    expect(lofted.volume).toBeCloseTo((Math.PI * 20 * (100 + 50 + 25)) / 3, 0);
  });

  it("extruda um hexágono, repete em círculo e avisa furo pequeno", () => {
    const hex = polygonLoop(0, 0, 10, 6);
    const area = Math.abs(hex.reduce((sum, point, index) => {
      const next = hex[(index + 1) % hex.length];
      return sum + point[0] * next[1] - next[0] * point[1];
    }, 0) / 2);
    const extruded = evaluateProject(
      project([
        {
          type: "sketch",
          id: "sketch",
          name: "Hex",
          plane: "XY",
          origin: [0, 0, 0],
          entities: [{ kind: "polygon", id: "poly", cx: 0, cy: 0, radius: 10, sides: 6 }],
        },
        { type: "extrude", id: "extrude", name: "Extrusão", sketchId: "sketch", distance: 5, direction: 1, operation: "new" },
      ]),
    );
    expect(extruded.errors).toEqual([]);
    expect(extruded.volume).toBeCloseTo(area * 5, 1);

    const around = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 8, depth: 8, height: 8, position: [20, 0, 0], rotation: [0, 0, 0] },
        { type: "circular-pattern", id: "ring", name: "Circular", targetId: "box", axis: "Z", count: 4 },
      ]),
    );
    expect(around.errors).toEqual([]);
    expect(around.volume).toBeCloseTo(8 * 8 * 8 * 4, 1);

    const notes = inspectPrint(
      project([{ type: "hole", id: "h", name: "Furo", diameter: 1, plane: "XY", origin: [0, 0, 0], position: [0, 0], through: true, depth: 5, targetId: "x" }]),
      100,
    );
    expect(notes.some((note) => note.level === "warn" && note.message.includes("1 furo"))).toBe(true);
  });

  it("suprime um furo e obedece o comprimento de uma linha", () => {
    const plate = project([
      {
        type: "sketch",
        id: "sketch",
        name: "Placa",
        plane: "XY",
        origin: [0, 0, 0],
        entities: [{ kind: "rectangle", id: "rect", centerX: 0, centerY: 0, width: 40, height: 20 }],
      },
      { type: "extrude", id: "extrude", name: "Extrusão", sketchId: "sketch", distance: 5, direction: 1, operation: "new" },
      { type: "hole", id: "hole", name: "Furo", diameter: 6, plane: "XY", origin: [0, 0, 0], position: [0, 0], through: true, depth: 5, targetId: "extrude", suppressed: true },
    ]);
    const result = evaluateProject(plate);
    expect(result.errors).toEqual([]);
    expect(result.volume).toBeCloseTo(40 * 20 * 5, 4);

    const line = { kind: "line" as const, id: "l", x1: 0, y1: 0, x2: 3, y2: 4 };
    const resized = lineWithLength(line, 10);
    expect(Math.hypot(resized.x2 - line.x1, resized.y2 - line.y1)).toBeCloseTo(10, 6);
    expect(resized.x2 / 3).toBeCloseTo(resized.y2 / 4, 6);

    const flat = alignLine(line, "horizontal");
    expect(flat).toEqual({ x2: 5, y2: 0 });
    expect(Math.hypot(flat.x2, flat.y2)).toBeCloseTo(5, 6);
    const upright = alignLine(line, "vertical");
    expect(upright).toEqual({ x2: 0, y2: 5 });
    const joined = coincideStartToEnd(line, { kind: "line", id: "b", x1: 10, y1: 1, x2: 14, y2: 1 });
    expect(joined).toEqual({ x1: 3, y1: 4, x2: 7, y2: 4 });
  });

  it("revolve, espelha e repete um sólido", () => {
    const revolved = evaluateProject(
      project([
        {
          type: "sketch",
          id: "sketch",
          name: "Perfil",
          plane: "XZ",
          origin: [0, 0, 0],
          entities: [{ kind: "rectangle", id: "rect", centerX: 20, centerY: 0, width: 10, height: 6 }],
        },
        { type: "revolve", id: "rev", name: "Revolução", sketchId: "sketch", axis: "Z", angle: 360 },
      ]),
    );
    expect(revolved.errors).toEqual([]);
    expect(revolved.volume).toBeCloseTo(60 * 2 * Math.PI * 20, 0);

    const mirrored = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 10, depth: 10, height: 10, position: [20, 0, 0], rotation: [0, 0, 0] },
        { type: "mirror", id: "mirror", name: "Espelho", targetId: "box", plane: "YZ", keepOriginal: true },
      ]),
    );
    expect(mirrored.errors).toEqual([]);
    expect(mirrored.volume).toBeCloseTo(2000, 2);
    expect(mirrored.bbox?.min[0]).toBeLessThan(0);
    expect(mirrored.bbox?.max[0]).toBeGreaterThan(0);

    const repeated = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 10, depth: 10, height: 10, position: [0, 0, 0], rotation: [0, 0, 0] },
        { type: "pattern", id: "pat", name: "Padrão", targetId: "box", axis: "X", count: 3, spacing: 30 },
      ]),
    );
    expect(repeated.errors).toEqual([]);
    expect(repeated.volume).toBeCloseTo(3000, 2);
    expect(repeated.bbox && repeated.bbox.max[0] - repeated.bbox.min[0]).toBeCloseTo(70, 2);
  });

  it("abre um vaso com casca e topo removido", () => {
    const result = evaluateProject(
      project([
        { type: "cylinder", id: "cup", name: "Copo", radius: 20, height: 16, position: [0, 0, 0], rotation: [0, 0, 0] },
        { type: "shell", id: "shell", name: "Casca", targetId: "cup", thickness: 2, openTop: true },
      ]),
    );
    expect(result.errors).toEqual([]);
    expect(result.volume).toBeLessThan(Math.PI * 20 * 20 * 16);
    expect(result.volume).toBeGreaterThan(1000);
    expect(result.bbox?.max[2]).toBeCloseTo(16, 1);
  });

  it("aplica filete e chanfro sem perder o sólido", () => {
    const fillet = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 20, depth: 20, height: 10, position: [0, 0, 0], rotation: [0, 0, 0] },
        { type: "fillet", id: "fillet", name: "Filete", targetId: "box", radius: 1 },
      ]),
    );
    expect(fillet.errors).toEqual([]);
    expect(fillet.volume).toBeLessThan(4000);
    expect(fillet.volume).toBeGreaterThan(3500);

    const chamfer = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 20, depth: 20, height: 10, position: [0, 0, 0], rotation: [0, 0, 0] },
        { type: "chamfer", id: "chamfer", name: "Chanfro", targetId: "box", distance: 1 },
      ]),
    );
    expect(chamfer.errors).toEqual([]);
    expect(chamfer.volume).toBeLessThan(4000);
  });

  it("cria cubo, abre casca e aplica chanfro", () => {
    const solid = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 40, depth: 30, height: 20, position: [0, 0, 0], rotation: [0, 0, 0] },
      ]),
    );
    expect(solid.errors).toEqual([]);
    expect(solid.volume).toBeCloseTo(40 * 30 * 20, 4);

    const shelled = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 40, depth: 30, height: 20, position: [0, 0, 0], rotation: [0, 0, 0] },
        { type: "shell", id: "shell", name: "Casca", targetId: "box", thickness: 2, openTop: true },
      ]),
    );
    expect(shelled.errors).toEqual([]);
    expect(shelled.volume).toBeLessThan(solid.volume);
    expect(shelled.volume).toBeGreaterThan(1000);

    // Chanfro em todas as arestas após casca aberta costuma falhar no OCCT;
    // uma aresta do topo externo (âncora) é o caminho estável no editor.
    const finished = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 40, depth: 30, height: 20, position: [0, 0, 0], rotation: [0, 0, 0] },
        { type: "shell", id: "shell", name: "Casca", targetId: "box", thickness: 2, openTop: true },
        { type: "chamfer", id: "chamfer", name: "Chanfro", targetId: "box", distance: 0.8, anchor: [0, -15, 20] },
      ]),
    );
    expect(finished.errors).toEqual([]);
    expect(finished.bodyCount).toBe(1);
    expect(finished.volume).toBeLessThan(shelled.volume);
    expect(finished.volume).toBeGreaterThan(800);
  });

  it("arredonda só a borda clicada e grava um texto", () => {
    const font = parse(readFileSync(new URL("../src/cad/fonts/Lato-Regular.ttf", import.meta.url))) as CadFont;
    const profiles = textProfiles(font, "A", 8, [0, 0]);
    const edge = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 20, depth: 20, height: 10, position: [0, 0, 0], rotation: [0, 0, 0] },
        { type: "fillet", id: "fillet", name: "Borda", targetId: "box", radius: 1, anchor: [0, -10, 0] },
      ]),
    );
    expect(edge.errors).toEqual([]);
    expect(edge.volume).toBeLessThan(4000);
    expect(edge.volume).toBeGreaterThan(3980);

    const engraved = evaluateProject(
      project([
        { type: "box", id: "box", name: "Placa", width: 60, depth: 40, height: 5, position: [0, 0, 0], rotation: [0, 0, 0] },
        { type: "text", id: "text", name: "Texto", text: "A", size: 8, depth: 1, plane: "XY", position: [0, 0], operation: "cut", targetId: "box", outers: profiles.outers, holes: profiles.holes },
      ]),
    );
    expect(engraved.errors).toEqual([]);
    expect(engraved.volume).toBeLessThan(60 * 40 * 5);
    expect(engraved.volume).toBeGreaterThan(60 * 40 * 5 - 80);
  });

  it("recusa extrusão sem perfil e mantém o restante do modelo", () => {
    const result = evaluateProject(
      project([
        {
          type: "sketch",
          id: "open",
          name: "Aberto",
          plane: "XY",
          origin: [0, 0, 0],
          entities: [{ kind: "line", id: "only", x1: 0, y1: 0, x2: 10, y2: 0 }],
        },
        { type: "extrude", id: "bad", name: "Extrusão", sketchId: "open", distance: 5, direction: 1, operation: "new" },
        { type: "box", id: "box", name: "Cubo", width: 8, depth: 8, height: 8, position: [0, 0, 0], rotation: [0, 0, 0] },
      ]),
    );
    expect(result.errors.map((error) => error.featureId)).toEqual(["bad"]);
    expect(result.volume).toBeCloseTo(512, 4);
  });

  it("corta o sólido numa altura Z mantendo a parte de baixo", () => {
    const result = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 20, depth: 20, height: 20, position: [0, 0, 0], rotation: [0, 0, 0] },
        { type: "slice", id: "slice", name: "Corte", targetId: "box", height: 8, keep: "below" },
      ]),
    );
    expect(result.errors).toEqual([]);
    expect(result.volume).toBeCloseTo(20 * 20 * 8, 1);
    expect(result.bbox?.max[2]).toBeCloseTo(8, 1);
  });

  it("divide o corpo em dois na altura Z", () => {
    const result = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 20, depth: 20, height: 20, position: [0, 0, 0], rotation: [0, 0, 0] },
        { type: "slice", id: "split", name: "Dividir", targetId: "box", height: 8, keep: "both" },
      ]),
    );
    expect(result.errors).toEqual([]);
    expect(result.bodyCount).toBe(2);
    expect(result.volume).toBeCloseTo(20 * 20 * 20, 0);
  });

  it("fura com direção para dentro da face", () => {
    const result = evaluateProject(
      project([
        { type: "box", id: "box", name: "Cubo", width: 40, depth: 40, height: 20, position: [0, 0, 0], rotation: [0, 0, 0] },
        {
          type: "hole",
          id: "hole",
          name: "Furo",
          diameter: 8,
          plane: "XY",
          origin: [0, 0, 0],
          position: [0, 0],
          through: false,
          depth: 10,
          targetId: "box",
          direction: -1,
        },
      ]),
    );
    expect(result.errors).toEqual([]);
    expect(result.bodyCount).toBe(1);
    expect(result.volume).toBeLessThan(40 * 40 * 20);
  });

  it("gera o modelo Pacifico editável a partir do 3MF embutido", async () => {
    const { templateFeatures } = await import("../src/cad/templates");
    const features = templateFeatures("pacifico", { scale: 0.5, rotZ: 90 });
    expect(features).toHaveLength(1);
    expect(features[0].type).toBe("mesh-import");
    const result = evaluateProject(project(features));
    expect(result.errors).toEqual([]);
    expect(result.bodyCount).toBe(1);
    expect(result.bbox).not.toBeNull();
    expect(result.bbox!.max[2] - result.bbox!.min[2]).toBeCloseTo(34 * 0.5, 0);
  });

  it("gera o chaveiro personalizado 3MF editável", async () => {
    const { templateFeatures } = await import("../src/cad/templates");
    const features = templateFeatures("chaveiro-personalizado", { scale: 1, rotZ: 0 });
    expect(features).toHaveLength(1);
    expect(features[0].type).toBe("mesh-import");
    if (features[0].type !== "mesh-import") return;
    expect(features[0].indices.length).toBeGreaterThan(1000);
    const result = evaluateProject(project(features));
    expect(result.errors).toEqual([]);
    expect(result.bodyCount).toBe(1);
    expect(result.bbox!.max[2] - result.bbox!.min[2]).toBeCloseTo(5, 0);
  });

  it("importa OBJ como malha e exporta STL", async () => {
    const { parseObj } = await import("../src/cad/objImport");
    const mesh = parseObj(`
v 0 0 0
v 10 0 0
v 10 10 0
v 0 10 0
v 0 0 5
v 10 0 5
v 10 10 5
v 0 10 5
f 1 2 3 4
f 5 8 7 6
f 1 5 6 2
f 2 6 7 3
f 3 7 8 4
f 4 8 5 1
`, "bloco.obj");
    expect(mesh.positions.length).toBeGreaterThan(0);
    expect(mesh.indices.length).toBeGreaterThanOrEqual(12);
    const result = evaluateProject(
      project([
        {
          type: "mesh-import",
          id: "mesh",
          name: mesh.name,
          positions: mesh.positions,
          indices: mesh.indices,
          translation: [0, 0, 0],
          rotation: [0, 0, 0],
        },
      ]),
    );
    expect(result.bodyCount).toBe(1);
    expect(result.volume).toBeGreaterThan(0);
    const stl = await projectToSTL(
      project([
        {
          type: "mesh-import",
          id: "mesh",
          name: mesh.name,
          positions: mesh.positions,
          indices: mesh.indices,
          translation: [0, 0, 0],
          rotation: [0, 0, 0],
        },
      ]),
    );
    expect(stl.byteLength).toBeGreaterThan(84);
  });
});
