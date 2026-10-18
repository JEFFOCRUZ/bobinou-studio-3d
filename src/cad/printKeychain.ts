/**
 * Print-oriented name keychain builder (Tulzoo / Open Keychain / Exodaz ideas).
 * Plate + text, floating stroke envelope, batch layout, dual-body AMS split.
 */
import { uid } from "./id";
import { offsetLoops, strokeEnvelope, type StrokeJoin } from "./strokeOffset";
import { loadCadFont, textProfiles, type CadFont } from "./textOutline";
import type { Feature } from "./types";

export type LetterStyle = "raised" | "engraved";
export type HoleSide = "left" | "right";

export type PrintKeychainParams = {
  text: string;
  textSize: number;
  thickness: number;
  letterDepth: number;
  margin: number;
  hole: number;
  holeSide: HoleSide;
  style: LetterStyle;
  dualColor: boolean;
  /** No rectangular plate — body follows letter stroke (Exodaz floating). */
  floating: boolean;
  /** Stroke width around glyphs (mm). Used for floating envelope and optional letter thicken. */
  stroke: number;
  strokeJoin: StrokeJoin;
  /** XY offset when placing in a batch. */
  offsetX?: number;
  offsetY?: number;
};

export const PRINT_KEYCHAIN_DEFAULTS: PrintKeychainParams = {
  text: "BOBINOU",
  textSize: 12,
  thickness: 3,
  letterDepth: 1.2,
  margin: 3,
  hole: 4.5,
  holeSide: "left",
  style: "raised",
  dualColor: true,
  floating: false,
  stroke: 2.2,
  strokeJoin: "round",
};

export type PrintStarterId =
  | "name-keychain"
  | "name-keychain-engrave"
  | "floating-keychain"
  | "plate-hole"
  | "blank-keychain"
  | "nameplate"
  | "badge"
  | "frame"
  | "sign"
  | "cup"
  | "qr-tag";

export type PrintStarter = {
  id: PrintStarterId;
  name: string;
  blurb: string;
  group: "chaveiros" | "placas" | "casa" | "util";
  kind: "keychain-custom" | "template" | "qr";
  templateId?: "plate" | "keychain" | "nameplate" | "sign" | "frame" | "cup";
  params?: Partial<PrintKeychainParams>;
};

export const PRINT_STARTERS: PrintStarter[] = [
  {
    id: "name-keychain",
    name: "Chaveiro 2 cores",
    blurb: "Nome em relevo · 3MF AMS",
    group: "chaveiros",
    kind: "keychain-custom",
    params: { text: "NOME", dualColor: true, style: "raised", hole: 4.5, floating: false },
  },
  {
    id: "name-keychain-engrave",
    name: "Chaveiro gravado",
    blurb: "Nome entalhado · uma cor",
    group: "chaveiros",
    kind: "keychain-custom",
    params: { text: "NOME", dualColor: false, style: "engraved", hole: 4.5, floating: false },
  },
  {
    id: "floating-keychain",
    name: "Texto flutuante",
    blurb: "Stroke une as letras · sem placa",
    group: "chaveiros",
    kind: "keychain-custom",
    params: { text: "NOME", floating: true, stroke: 2.4, dualColor: false, style: "raised", hole: 4.5 },
  },
  {
    id: "blank-keychain",
    name: "Chaveiro liso",
    blurb: "Plaqueta + furo argola",
    group: "chaveiros",
    kind: "template",
    templateId: "keychain",
  },
  {
    id: "plate-hole",
    name: "Placa + furo",
    blurb: "60×40×5 · teste de impressão",
    group: "placas",
    kind: "template",
    templateId: "plate",
  },
  {
    id: "nameplate",
    name: "Plaqueta relevo",
    blurb: "Base + texto (1 cor)",
    group: "placas",
    kind: "template",
    templateId: "nameplate",
  },
  {
    id: "badge",
    name: "Crachá / tag",
    blurb: "Sem furo · mesa / visita",
    group: "placas",
    kind: "keychain-custom",
    params: {
      text: "VISITA",
      textSize: 10,
      thickness: 2.5,
      letterDepth: 1,
      margin: 4,
      hole: 0,
      style: "raised",
      dualColor: false,
      floating: false,
    },
  },
  {
    id: "qr-tag",
    name: "Tag QR",
    blurb: "Link/texto · 2 cores AMS",
    group: "util",
    kind: "qr",
  },
  {
    id: "sign",
    name: "Letreiro",
    blurb: "Palavra em relevo",
    group: "casa",
    kind: "template",
    templateId: "sign",
  },
  {
    id: "frame",
    name: "Moldura",
    blurb: "Quadro com vão",
    group: "casa",
    kind: "template",
    templateId: "frame",
  },
  {
    id: "cup",
    name: "Vaso / cuba",
    blurb: "Casca aberta · cachepô",
    group: "casa",
    kind: "template",
    templateId: "cup",
  },
];

export const PRINT_GROUPS: { id: PrintStarter["group"]; label: string }[] = [
  { id: "chaveiros", label: "Chaveiros" },
  { id: "placas", label: "Placas & tags" },
  { id: "util", label: "Utilitários" },
  { id: "casa", label: "Casa & decor" },
];

export async function buildPrintKeychain(
  params: Partial<PrintKeychainParams> = {},
): Promise<{ name: string; features: Feature[]; summary: string }> {
  const font = await loadCadFont();
  return buildPrintKeychainWithFont({ ...PRINT_KEYCHAIN_DEFAULTS, ...params }, font);
}

/** Batch: one name per line → pieces laid out on X. */
export async function buildPrintKeychainBatch(
  names: string[],
  params: Partial<PrintKeychainParams> = {},
): Promise<{ name: string; features: Feature[]; summary: string }> {
  const font = await loadCadFont();
  const clean = names.map((n) => n.trim()).filter(Boolean).slice(0, 24);
  if (clean.length === 0) throw new Error("Cole pelo menos um nome (um por linha).");
  const all: Feature[] = [];
  let cursorX = 0;
  const gap = 8;
  for (const text of clean) {
    const built = buildPrintKeychainWithFont({ ...PRINT_KEYCHAIN_DEFAULTS, ...params, text, offsetX: cursorX, offsetY: 0 }, font);
    all.push(...built.features);
    // Advance roughly by text length estimate
    const advance = Math.max(40, text.length * (params.textSize ?? 12) * 0.7 + 20);
    cursorX += advance + gap;
  }
  return {
    name: `Lote ${clean.length} chaveiros`,
    features: all,
    summary: `Lote de ${clean.length} chaveiro(s) alinhados na mesa (${cursorX.toFixed(0)} mm de vão).`,
  };
}

export function buildPrintKeychainWithFont(
  params: PrintKeychainParams,
  font: CadFont,
): { name: string; features: Feature[]; summary: string } {
  const text = params.text.trim() || "NOME";
  const textSize = clamp(params.textSize, 4, 40);
  const thickness = clamp(params.thickness, 1.5, 12);
  const letterDepth = clamp(params.letterDepth, 0.4, Math.min(4, thickness - 0.4));
  const margin = clamp(params.margin, 1.5, 20);
  const hole = Math.max(0, params.hole);
  const ox = params.offsetX ?? 0;
  const oy = params.offsetY ?? 0;
  const stroke = Math.max(0, params.stroke);
  let profiles = textProfiles(font, text, textSize, [ox, oy]);
  if (profiles.outers.length === 0) {
    throw new Error("Esse texto não gerou contorno. Tente outra palavra.");
  }

  if (params.floating) {
    return buildFloating(params, profiles.outers, text, thickness, hole, ox, oy, stroke);
  }

  if (stroke > 0.15 && params.style === "raised") {
    profiles = {
      outers: offsetLoops(profiles.outers, stroke / 2, params.strokeJoin),
      holes: profiles.holes,
    };
  }

  const bbox = loopsBBox(profiles.outers);
  const width = Math.max(bbox.maxX - bbox.minX + margin * 2 + (hole > 0 ? hole + 3 : 0), 16);
  const height = Math.max(bbox.maxY - bbox.minY + margin * 2, 12);
  const cx = (bbox.minX + bbox.maxX) / 2;
  const cy = (bbox.minY + bbox.maxY) / 2;
  const holeInset = hole > 0 ? hole / 2 + Math.min(margin, 3.5) : 0;
  const holeX =
    hole > 0 ? (params.holeSide === "left" ? cx - width / 2 + holeInset : cx + width / 2 - holeInset) : 0;

  const sketchId = uid();
  const bodyId = uid();
  const features: Feature[] = [
    {
      type: "sketch",
      id: sketchId,
      name: `Base ${text}`,
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: cx, centerY: cy, width, height }],
    },
    {
      type: "extrude",
      id: bodyId,
      name: `Placa ${text}`,
      sketchId,
      distance: thickness,
      direction: 1,
      operation: "new",
    },
  ];

  if (hole > 0) {
    features.push({
      type: "hole",
      id: uid(),
      name: "Furo da argola",
      diameter: hole,
      plane: "XY",
      origin: [0, 0, 0],
      position: [holeX, cy],
      through: true,
      depth: thickness,
      targetId: bodyId,
    });
  }

  features.push({
    type: "text",
    id: uid(),
    name: params.style === "engraved" ? `Texto gravado ${text}` : `Texto relevo ${text}`,
    text,
    size: textSize,
    depth: letterDepth,
    plane: "XY",
    position: [ox, oy],
    operation: params.style === "engraved" ? "cut" : "add",
    targetId: bodyId,
    outers: profiles.outers,
    holes: profiles.holes,
  });

  if (params.dualColor && params.style === "raised") {
    features.push({
      type: "slice",
      id: uid(),
      name: `Separar ${text} (2 cores)`,
      targetId: bodyId,
      height: thickness,
      keep: "both",
    });
  }

  const dual = params.dualColor && params.style === "raised";
  const summary = dual
    ? `Chaveiro “${text}” ${width.toFixed(0)}×${height.toFixed(0)}×${thickness} mm — 2 corpos AMS.`
    : `Chaveiro “${text}” ${width.toFixed(0)}×${height.toFixed(0)}×${thickness} mm.`;

  return { name: `Chaveiro ${text}`, features, summary };
}

function buildFloating(
  params: PrintKeychainParams,
  outers: [number, number][][],
  text: string,
  thickness: number,
  hole: number,
  ox: number,
  oy: number,
  stroke: number,
): { name: string; features: Feature[]; summary: string } {
  const envelope = strokeEnvelope(outers, Math.max(stroke, 1.2), params.strokeJoin);
  if (envelope.length === 0) throw new Error("Stroke não gerou contorno flutuante.");
  const bbox = loopsBBox(envelope);
  const bodyId = uid();
  const features: Feature[] = [
    {
      type: "text",
      id: bodyId,
      name: `Flutuante ${text}`,
      text,
      size: params.textSize,
      depth: thickness,
      plane: "XY",
      position: [ox, oy],
      operation: "new",
      outers: envelope,
      holes: [],
    },
  ];
  if (hole > 0) {
    const holeX =
      params.holeSide === "left"
        ? bbox.minX - hole / 2 - 0.8
        : bbox.maxX + hole / 2 + 0.8;
    const holeY = (bbox.minY + bbox.maxY) / 2;
    // Ear: small rectangle fused via another text? Use hole cut — needs material around hole.
    // Add a small circular ear by extending: punch hole only if inside envelope; else add box ear.
    const earW = hole + 4;
    const earH = hole + 4;
    const earCx = holeX;
    const sketchId = uid();
    const earId = uid();
    features.push(
      {
        type: "sketch",
        id: sketchId,
        name: "Orelha argola",
        plane: "XY",
        origin: [0, 0, 0],
        entities: [{ kind: "rectangle", id: uid(), centerX: earCx, centerY: holeY, width: earW, height: earH }],
      },
      {
        type: "extrude",
        id: earId,
        name: "Orelha",
        sketchId,
        distance: thickness,
        direction: 1,
        operation: "add",
        targetId: bodyId,
      },
      {
        type: "hole",
        id: uid(),
        name: "Furo da argola",
        diameter: hole,
        plane: "XY",
        origin: [0, 0, 0],
        position: [earCx, holeY],
        through: true,
        depth: thickness,
        targetId: bodyId,
      },
    );
  }
  const w = bbox.maxX - bbox.minX;
  const h = bbox.maxY - bbox.minY;
  return {
    name: `Flutuante ${text}`,
    features,
    summary: `Texto flutuante “${text}” ~${w.toFixed(0)}×${h.toFixed(0)}×${thickness} mm (stroke ${stroke.toFixed(1)} mm).`,
  };
}

function loopsBBox(loops: [number, number][][]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const loop of loops) {
    for (const [x, y] of loop) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return { minX, minY, maxX, maxY };
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
