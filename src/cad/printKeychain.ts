/**
 * Print-oriented name keychain builder (Tulzoo / Open Keychain / Exodaz ideas).
 * Parametric feature tree → B-Rep; optional dual-body split for AMS/MMU 3MF.
 */
import { uid } from "./id";
import { loadCadFont, textProfiles, type CadFont } from "./textOutline";
import type { Feature } from "./types";

export type LetterStyle = "raised" | "engraved";
export type HoleSide = "left" | "right";

export type PrintKeychainParams = {
  text: string;
  textSize: number;
  /** Base plate thickness (mm). */
  thickness: number;
  /** Letter relief / engraving depth (mm). */
  letterDepth: number;
  /** Padding around glyph bbox (mm). */
  margin: number;
  hole: number;
  holeSide: HoleSide;
  style: LetterStyle;
  /**
   * When true and style is raised, append a slice so 3MF exports base + letters
   * as two objects (multi-color AMS / pause-and-swap).
   */
  dualColor: boolean;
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
};

export type PrintStarterId =
  | "name-keychain"
  | "name-keychain-engrave"
  | "plate-hole"
  | "blank-keychain"
  | "nameplate"
  | "badge"
  | "frame"
  | "sign"
  | "cup";

export type PrintStarter = {
  id: PrintStarterId;
  name: string;
  blurb: string;
  /** Group for catalog layout. */
  group: "chaveiros" | "placas" | "casa";
  /** Suggested one-click defaults for the customizer or template. */
  kind: "keychain-custom" | "template";
  templateId?: "plate" | "keychain" | "nameplate" | "sign" | "frame" | "cup";
  params?: Partial<PrintKeychainParams>;
};

/** Ready print modules — one click → parametric solid on the table. */
export const PRINT_STARTERS: PrintStarter[] = [
  {
    id: "name-keychain",
    name: "Chaveiro 2 cores",
    blurb: "Nome em relevo · 3MF AMS",
    group: "chaveiros",
    kind: "keychain-custom",
    params: { text: "NOME", dualColor: true, style: "raised", hole: 4.5 },
  },
  {
    id: "name-keychain-engrave",
    name: "Chaveiro gravado",
    blurb: "Nome entalhado · uma cor",
    group: "chaveiros",
    kind: "keychain-custom",
    params: { text: "NOME", dualColor: false, style: "engraved", hole: 4.5 },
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
    },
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
  { id: "casa", label: "Casa & decor" },
];

export async function buildPrintKeychain(
  params: Partial<PrintKeychainParams> = {},
): Promise<{ name: string; features: Feature[]; summary: string }> {
  const font = await loadCadFont();
  return buildPrintKeychainWithFont({ ...PRINT_KEYCHAIN_DEFAULTS, ...params }, font);
}

/** Sync builder for tests that already have a CadFont. */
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
  const profiles = textProfiles(font, text, textSize, [0, 0]);
  if (profiles.outers.length === 0) {
    throw new Error("Esse texto não gerou contorno. Tente outra palavra.");
  }

  const bbox = loopsBBox(profiles.outers);
  const width = Math.max(bbox.maxX - bbox.minX + margin * 2 + (hole > 0 ? hole + 3 : 0), 16);
  const height = Math.max(bbox.maxY - bbox.minY + margin * 2, 12);
  const cx = (bbox.minX + bbox.maxX) / 2;
  const cy = (bbox.minY + bbox.maxY) / 2;

  // Shift plate so text stays centered; hole sits on the chosen side.
  const holeInset = hole > 0 ? hole / 2 + Math.min(margin, 3.5) : 0;
  const plateCx = cx;
  const plateCy = cy;
  const holeX =
    hole > 0
      ? params.holeSide === "left"
        ? plateCx - width / 2 + holeInset
        : plateCx + width / 2 - holeInset
      : 0;

  const sketchId = uid();
  const bodyId = uid();
  const textId = uid();
  const features: Feature[] = [
    {
      type: "sketch",
      id: sketchId,
      name: "Base do chaveiro",
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: plateCx, centerY: plateCy, width, height }],
    },
    {
      type: "extrude",
      id: bodyId,
      name: "Placa",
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
      position: [holeX, plateCy],
      through: true,
      depth: thickness,
      targetId: bodyId,
    });
  }

  features.push({
    type: "text",
    id: textId,
    name: params.style === "engraved" ? "Texto gravado" : "Texto relevo",
    text,
    size: textSize,
    depth: letterDepth,
    plane: "XY",
    position: [0, 0],
    operation: params.style === "engraved" ? "cut" : "add",
    targetId: bodyId,
    outers: profiles.outers,
    holes: profiles.holes,
  });

  if (params.dualColor && params.style === "raised") {
    features.push({
      type: "slice",
      id: uid(),
      name: "Separar base / letras (2 cores)",
      targetId: bodyId,
      height: thickness,
      keep: "both",
    });
  }

  const dual = params.dualColor && params.style === "raised";
  const styleLabel = params.style === "engraved" ? "gravado" : "relevo";
  const summary = dual
    ? `Chaveiro “${text}” ${width.toFixed(0)}×${height.toFixed(0)}×${thickness} mm — 2 corpos para 3MF (AMS).`
    : `Chaveiro “${text}” ${width.toFixed(0)}×${height.toFixed(0)}×${thickness} mm, texto ${styleLabel}.`;

  return { name: `Chaveiro ${text}`, features, summary };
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
