import { uid } from "./id";
import { CHAVEIRO_PERSONALIZADO_MESH } from "./meshes/chaveiro-personalizado";
import { PACIFICO_MESH } from "./meshes/pacifico";
import type { BakedMesh } from "./meshes/types";
import { loadCadFont, textProfiles, type CadFont } from "./textOutline";
import type { Feature } from "./types";

export type TemplateId = "keychain" | "frame" | "plate" | "cup" | "nameplate" | "sign" | "pacifico" | "chaveiro-personalizado";

export type TemplateParams = {
  width?: number;
  height?: number;
  thickness?: number;
  hole?: number;
  holeX?: number;
  border?: number;
  text?: string;
  textSize?: number;
  textDepth?: number;
  scale?: number;
  rotZ?: number;
};

export type TemplateField =
  | { key: keyof TemplateParams; label: string; kind: "number"; min: number; max: number; step?: number; suffix?: string }
  | { key: "text"; label: string; kind: "text"; maxLength?: number };

export type TemplateInfo = {
  id: TemplateId;
  name: string;
  blurb: string;
  category: "impressao" | "decoracao" | "texto";
  defaults: Required<Pick<TemplateParams, "width" | "height" | "thickness">> & TemplateParams;
  fields: TemplateField[];
};

export const TEMPLATE_CATALOG: TemplateInfo[] = [
  {
    id: "keychain",
    name: "Chaveiro",
    blurb: "Plaqueta com furo para argola. Ideal para nome ou logo depois.",
    category: "impressao",
    defaults: { width: 70, height: 28, thickness: 4, hole: 5, holeX: 26 },
    fields: [
      { key: "width", label: "Largura", kind: "number", min: 20, max: 120 },
      { key: "height", label: "Altura", kind: "number", min: 12, max: 60 },
      { key: "thickness", label: "Espessura", kind: "number", min: 2, max: 8, step: 0.5 },
      { key: "hole", label: "Furo", kind: "number", min: 3, max: 10, step: 0.5 },
    ],
  },
  {
    id: "plate",
    name: "Placa furada",
    blurb: "Chapa retangular com furo central — o cenário clássico de impressão.",
    category: "impressao",
    defaults: { width: 60, height: 40, thickness: 5, hole: 6 },
    fields: [
      { key: "width", label: "Largura", kind: "number", min: 20, max: 200 },
      { key: "height", label: "Altura", kind: "number", min: 15, max: 150 },
      { key: "thickness", label: "Espessura", kind: "number", min: 1, max: 20, step: 0.5 },
      { key: "hole", label: "Furo Ø", kind: "number", min: 2, max: 30, step: 0.5 },
    ],
  },
  {
    id: "frame",
    name: "Quadro",
    blurb: "Moldura com vão interno para foto ou display.",
    category: "decoracao",
    defaults: { width: 160, height: 110, thickness: 10, border: 14 },
    fields: [
      { key: "width", label: "Largura", kind: "number", min: 60, max: 300 },
      { key: "height", label: "Altura", kind: "number", min: 40, max: 240 },
      { key: "thickness", label: "Espessura", kind: "number", min: 4, max: 30 },
      { key: "border", label: "Borda", kind: "number", min: 6, max: 40 },
    ],
  },
  {
    id: "cup",
    name: "Vaso / cuba",
    blurb: "Bloco com casca e topo aberto — porta-caneta ou cachepô.",
    category: "decoracao",
    defaults: { width: 40, height: 30, thickness: 20 },
    fields: [
      { key: "width", label: "Largura", kind: "number", min: 20, max: 120 },
      { key: "height", label: "Prof.", kind: "number", min: 20, max: 120 },
      { key: "thickness", label: "Altura", kind: "number", min: 10, max: 80 },
    ],
  },
  {
    id: "nameplate",
    name: "Plaqueta com texto",
    blurb: "Base retangular com texto relevado. Personalize o nome.",
    category: "texto",
    defaults: { width: 80, height: 28, thickness: 3, text: "BOBINOU", textSize: 10, textDepth: 1.2 },
    fields: [
      { key: "text", label: "Texto", kind: "text", maxLength: 24 },
      { key: "textSize", label: "Altura do texto", kind: "number", min: 4, max: 24, step: 0.5 },
      { key: "width", label: "Largura da base", kind: "number", min: 30, max: 200 },
      { key: "height", label: "Altura da base", kind: "number", min: 12, max: 80 },
      { key: "thickness", label: "Espessura", kind: "number", min: 1.5, max: 10, step: 0.5 },
      { key: "textDepth", label: "Relevo", kind: "number", min: 0.4, max: 4, step: 0.2 },
    ],
  },
  {
    id: "sign",
    name: "Letreiro de palavra",
    blurb: "Base + texto em relevo, no espírito de um letreiro de mesa.",
    category: "texto",
    defaults: { width: 120, height: 36, thickness: 4, text: "CECILIA", textSize: 14, textDepth: 2 },
    fields: [
      { key: "text", label: "Palavra", kind: "text", maxLength: 20 },
      { key: "textSize", label: "Altura do texto", kind: "number", min: 6, max: 40, step: 0.5 },
      { key: "width", label: "Largura da base", kind: "number", min: 40, max: 280 },
      { key: "height", label: "Altura da base", kind: "number", min: 16, max: 100 },
      { key: "thickness", label: "Espessura da base", kind: "number", min: 2, max: 12, step: 0.5 },
      { key: "textDepth", label: "Altura do relevo", kind: "number", min: 0.6, max: 6, step: 0.2 },
    ],
  },
  {
    id: "pacifico",
    name: "Pacifico",
    blurb: "Modelo 3MF pronto para editar: escala, giro, mover, cortar altura e exportar STL.",
    category: "decoracao",
    defaults: {
      width: PACIFICO_MESH.size[0],
      height: PACIFICO_MESH.size[1],
      thickness: PACIFICO_MESH.size[2],
      scale: 1,
      rotZ: 0,
    },
    fields: [
      { key: "scale", label: "Escala", kind: "number", min: 0.2, max: 5, step: 0.05, suffix: "×" },
      { key: "rotZ", label: "Rotação Z", kind: "number", min: -180, max: 180, step: 5, suffix: "°" },
    ],
  },
  {
    id: "chaveiro-personalizado",
    name: "Chaveiro personalizado",
    blurb: "Chaveiro 3MF (~70×39×5 mm). Escala, gira, move e exporta STL para impressão.",
    category: "impressao",
    defaults: {
      width: CHAVEIRO_PERSONALIZADO_MESH.size[0],
      height: CHAVEIRO_PERSONALIZADO_MESH.size[1],
      thickness: CHAVEIRO_PERSONALIZADO_MESH.size[2],
      scale: 1,
      rotZ: 0,
    },
    fields: [
      { key: "scale", label: "Escala", kind: "number", min: 0.2, max: 5, step: 0.05, suffix: "×" },
      { key: "rotZ", label: "Rotação Z", kind: "number", min: -180, max: 180, step: 5, suffix: "°" },
    ],
  },
];

export function templateInfo(kind: TemplateId): TemplateInfo {
  return TEMPLATE_CATALOG.find((item) => item.id === kind)!;
}

export function templateName(kind: TemplateId): string {
  return templateInfo(kind).name;
}

/** Sync builder for templates that do not need the font (keeps existing tests). */
export function templateFeatures(kind: TemplateId, params: TemplateParams = {}): Feature[] {
  if (kind === "keychain") return keychain(params);
  if (kind === "frame") return frame(params);
  if (kind === "plate") return plate(params);
  if (kind === "cup") return cup(params);
  if (kind === "pacifico") return meshTemplate(PACIFICO_MESH, params);
  if (kind === "chaveiro-personalizado") return meshTemplate(CHAVEIRO_PERSONALIZADO_MESH, params);
  throw new Error(`O modelo “${kind}” precisa de buildTemplate (fonte de texto).`);
}

export async function buildTemplate(
  kind: TemplateId,
  params: TemplateParams = {},
): Promise<{ name: string; features: Feature[]; summary: string }> {
  const info = templateInfo(kind);
  const merged = { ...info.defaults, ...params };
  if (kind === "nameplate" || kind === "sign") {
    const font = await loadCadFont();
    const features = textPlateFeatures(kind, merged, font);
    return { name: info.name, features, summary: summaryFor(kind, merged) };
  }
  return { name: info.name, features: templateFeatures(kind, merged), summary: summaryFor(kind, merged) };
}

function summaryFor(kind: TemplateId, p: TemplateParams): string {
  if (kind === "keychain") return `Chaveiro ${p.width} × ${p.height} × ${p.thickness} mm, furo Ø${p.hole} mm.`;
  if (kind === "plate") return `Placa ${p.width} × ${p.height} × ${p.thickness} mm com furo Ø${p.hole} mm.`;
  if (kind === "frame") return `Quadro ${p.width} × ${p.height} mm, borda ${p.border} mm, ${p.thickness} mm de espessura.`;
  if (kind === "cup") return `Vaso ${p.width} × ${p.height} × ${p.thickness} mm com casca e topo aberto.`;
  if (kind === "nameplate") return `Plaqueta “${p.text}” com relevo de ${p.textDepth} mm.`;
  if (kind === "pacifico" || kind === "chaveiro-personalizado") {
    const mesh = kind === "pacifico" ? PACIFICO_MESH : CHAVEIRO_PERSONALIZADO_MESH;
    const scale = p.scale ?? 1;
    const w = ((p.width ?? mesh.size[0]) * scale).toFixed(1);
    const d = ((p.height ?? mesh.size[1]) * scale).toFixed(1);
    const h = ((p.thickness ?? mesh.size[2]) * scale).toFixed(1);
    return `${mesh.name} ${w} × ${d} × ${h} mm (escala ${scale}×). Arraste, gire ou corte a altura.`;
  }
  return `Letreiro “${p.text}” — base ${p.width} × ${p.height} mm, relevo ${p.textDepth} mm.`;
}

function meshTemplate(mesh: BakedMesh, params: TemplateParams): Feature[] {
  const scale = params.scale ?? 1;
  const rotZ = params.rotZ ?? 0;
  return [
    {
      type: "mesh-import",
      id: uid(),
      name: mesh.name,
      positions: [...mesh.positions],
      indices: [...mesh.indices],
      translation: [0, 0, 0],
      rotation: [0, 0, rotZ],
      scale,
    },
  ];
}

function keychain(params: TemplateParams): Feature[] {
  const width = params.width ?? 70;
  const height = params.height ?? 28;
  const thickness = params.thickness ?? 4;
  const hole = params.hole ?? 5;
  const holeX = params.holeX ?? Math.max(width / 2 - hole - 4, width * 0.35);
  const sketchId = uid();
  const extrudeId = uid();
  return [
    {
      type: "sketch",
      id: sketchId,
      name: "Chapa do chaveiro",
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: 0, centerY: 0, width, height }],
    },
    {
      type: "extrude",
      id: extrudeId,
      name: "Extrusão",
      sketchId,
      distance: thickness,
      direction: 1,
      operation: "new",
    },
    {
      type: "hole",
      id: uid(),
      name: "Furo da argola",
      diameter: hole,
      plane: "XY",
      origin: [0, 0, 0],
      position: [holeX, 0],
      through: true,
      depth: thickness,
      targetId: extrudeId,
    },
  ];
}

function plate(params: TemplateParams): Feature[] {
  const width = params.width ?? 60;
  const height = params.height ?? 40;
  const thickness = params.thickness ?? 5;
  const hole = params.hole ?? 6;
  const sketchId = uid();
  const extrudeId = uid();
  return [
    {
      type: "sketch",
      id: sketchId,
      name: "Esboço da placa",
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: 0, centerY: 0, width, height }],
    },
    {
      type: "extrude",
      id: extrudeId,
      name: "Extrusão",
      sketchId,
      distance: thickness,
      direction: 1,
      operation: "new",
    },
    {
      type: "hole",
      id: uid(),
      name: "Furo",
      diameter: hole,
      plane: "XY",
      origin: [0, 0, 0],
      position: [0, 0],
      through: true,
      depth: thickness,
      targetId: extrudeId,
    },
  ];
}

function frame(params: TemplateParams): Feature[] {
  const width = params.width ?? 160;
  const height = params.height ?? 110;
  const thickness = params.thickness ?? 10;
  const border = params.border ?? 14;
  const innerW = Math.max(width - border * 2, 10);
  const innerH = Math.max(height - border * 2, 10);
  const outerId = uid();
  const innerId = uid();
  const bodyId = uid();
  return [
    {
      type: "sketch",
      id: outerId,
      name: "Contorno do quadro",
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: 0, centerY: 0, width, height }],
    },
    {
      type: "extrude",
      id: bodyId,
      name: "Espessura",
      sketchId: outerId,
      distance: thickness,
      direction: 1,
      operation: "new",
    },
    {
      type: "sketch",
      id: innerId,
      name: "Vão do quadro",
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: 0, centerY: 0, width: innerW, height: innerH }],
    },
    {
      type: "extrude",
      id: uid(),
      name: "Abertura",
      sketchId: innerId,
      distance: thickness,
      direction: 1,
      operation: "cut",
      targetId: bodyId,
    },
  ];
}

function cup(params: TemplateParams): Feature[] {
  const width = params.width ?? 40;
  const depth = params.height ?? 30;
  const height = params.thickness ?? 20;
  const wall = Math.min(2, Math.min(width, depth) / 8);
  const boxId = uid();
  return [
    {
      type: "box",
      id: boxId,
      name: "Bloco",
      width,
      depth,
      height,
      position: [0, 0, 0],
      rotation: [0, 0, 0],
    },
    {
      type: "shell",
      id: uid(),
      name: "Casca",
      targetId: boxId,
      thickness: wall,
      openTop: true,
    },
  ];
}

/** Sync text+plate builder for tests that already have a CadFont. */
export function textPlateFeatures(kind: "nameplate" | "sign", params: TemplateParams, font: CadFont): Feature[] {
  const text = (params.text ?? "BOBINOU").trim() || "BOBINOU";
  const textSize = params.textSize ?? (kind === "sign" ? 14 : 10);
  const textDepth = params.textDepth ?? (kind === "sign" ? 2 : 1.2);
  const width = params.width ?? (kind === "sign" ? 120 : 80);
  const height = params.height ?? (kind === "sign" ? 36 : 28);
  const thickness = params.thickness ?? (kind === "sign" ? 4 : 3);
  const profiles = textProfiles(font, text, textSize, [0, 0]);
  if (profiles.outers.length === 0) throw new Error("Esse texto não gerou contorno. Tente outra palavra.");

  const sketchId = uid();
  const bodyId = uid();
  return [
    {
      type: "sketch",
      id: sketchId,
      name: "Base",
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: 0, centerY: 0, width, height }],
    },
    {
      type: "extrude",
      id: bodyId,
      name: "Base",
      sketchId,
      distance: thickness,
      direction: 1,
      operation: "new",
    },
    {
      type: "text",
      id: uid(),
      name: kind === "sign" ? "Letreiro" : "Texto",
      text,
      size: textSize,
      depth: textDepth,
      plane: "XY",
      position: [0, 0],
      operation: "add",
      targetId: bodyId,
      outers: profiles.outers,
      holes: profiles.holes,
    },
  ];
}
