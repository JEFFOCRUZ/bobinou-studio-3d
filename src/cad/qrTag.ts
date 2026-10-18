/**
 * Printable QR tag — base plate + raised modules (dual-body for AMS 3MF).
 * Inspired by flxn/qrcode2stl.
 */
import QRCode from "qrcode";
import { uid } from "./id";
import type { Feature, MeshImportFeature } from "./types";

export type QrTagParams = {
  content: string;
  /** Module size in mm. */
  moduleSize: number;
  /** Base plate thickness. */
  thickness: number;
  /** Raised QR height. */
  qrHeight: number;
  margin: number;
  hole: number;
  dualColor: boolean;
};

export const QR_TAG_DEFAULTS: QrTagParams = {
  content: "https://bobinou.studio",
  moduleSize: 1.2,
  thickness: 2.4,
  qrHeight: 0.8,
  margin: 3,
  hole: 4.5,
  dualColor: true,
};

export async function buildQrTag(
  params: Partial<QrTagParams> = {},
): Promise<{ name: string; features: Feature[]; summary: string }> {
  const p = { ...QR_TAG_DEFAULTS, ...params };
  const content = p.content.trim() || QR_TAG_DEFAULTS.content;
  const moduleSize = clamp(p.moduleSize, 0.6, 3);
  const thickness = clamp(p.thickness, 1.2, 8);
  const qrHeight = clamp(p.qrHeight, 0.4, 3);
  const margin = clamp(p.margin, 1, 12);
  const hole = Math.max(0, p.hole);

  const qr = QRCode.create(content, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const bits = qr.modules.data;
  const qrSpan = size * moduleSize;
  const holePad = hole > 0 ? hole + 3 : 0;
  const width = qrSpan + margin * 2 + holePad;
  const height = qrSpan + margin * 2;
  const plateCx = 0;
  const plateCy = 0;
  const qrOriginX = -qrSpan / 2 + (hole > 0 ? holePad / 2 : 0);
  const qrOriginY = -qrSpan / 2;

  const sketchId = uid();
  const bodyId = uid();
  const features: Feature[] = [
    {
      type: "sketch",
      id: sketchId,
      name: "Base do QR",
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: plateCx, centerY: plateCy, width, height }],
    },
    {
      type: "extrude",
      id: bodyId,
      name: "Placa QR",
      sketchId,
      distance: thickness,
      direction: 1,
      operation: "new",
    },
  ];

  if (hole > 0) {
    const holeX = plateCx - width / 2 + hole / 2 + Math.min(margin, 3);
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

  const mesh = modulesToMesh(bits, size, moduleSize, qrOriginX, qrOriginY, thickness, qrHeight);
  const qrMesh: MeshImportFeature = {
    type: "mesh-import",
    id: uid(),
    name: "Módulos QR",
    positions: mesh.positions,
    indices: mesh.indices,
    translation: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: 1,
  };
  features.push(qrMesh);

  // dualColor: leave as two bodies (plate B-Rep + mesh). Single color: still separate is fine for print.
  const summary = p.dualColor
    ? `QR ${size}×${size} · ${width.toFixed(0)}×${height.toFixed(0)}×${(thickness + qrHeight).toFixed(1)} mm — 2 corpos (AMS).`
    : `QR ${size}×${size} · ${width.toFixed(0)}×${height.toFixed(0)} mm.`;

  return { name: "Tag QR", features, summary };
}

function modulesToMesh(
  bits: Uint8Array | number[],
  size: number,
  moduleSize: number,
  originX: number,
  originY: number,
  z0: number,
  height: number,
): { positions: number[]; indices: number[] } {
  const positions: number[] = [];
  const indices: number[] = [];
  let base = 0;
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const dark = bits[row * size + col];
      if (!dark) continue;
      const x0 = originX + col * moduleSize;
      const y0 = originY + (size - 1 - row) * moduleSize;
      const x1 = x0 + moduleSize;
      const y1 = y0 + moduleSize;
      const z1 = z0 + height;
      // box 8 verts
      const verts = [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y1, z0],
        [x0, y1, z0],
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ];
      for (const v of verts) positions.push(v[0], v[1], v[2]);
      const faces = [
        [0, 1, 2, 0, 2, 3], // bottom
        [4, 6, 5, 4, 7, 6], // top
        [0, 4, 5, 0, 5, 1],
        [1, 5, 6, 1, 6, 2],
        [2, 6, 7, 2, 7, 3],
        [3, 7, 4, 3, 4, 0],
      ];
      for (const face of faces) {
        for (const i of face) indices.push(base + i);
      }
      base += 8;
    }
  }
  return { positions, indices };
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}
