/**
 * Reverse engineering helpers:
 * - ReverseCAD-inspired mesh classification (MIT, Shugar86/reverscad)
 * - CAD-Recode-inspired mesh → CadQuery-like program → editable features
 *   (paper ICCV 2025; local heuristics only — no NC model weights)
 * Geometry uses BOBINOU/Replicad features.
 */
import { reconstructCadFromMesh, type CadRecodeResult } from "./cadRecode";
import { uid } from "./id";
import { meshVolumeEstimate } from "./objImport";
import type { Feature, Vec3 } from "./types";

export type ReverseStrategy = "box" | "cylinder" | "sphere" | "plate-holes" | "mesh";

export type ReverseAnalysis = {
  strategy: ReverseStrategy;
  confidence: number;
  bbox: { min: Vec3; max: Vec3 };
  size: Vec3;
  center: Vec3;
  meshVolume: number;
  boxVolume: number;
  fillRatio: number;
  triangles: number;
  summary: string;
  /** CadQuery-style program when reconstructed via CAD-Recode path. */
  code?: string;
  cad?: CadRecodeResult;
};

export function analyzeMeshForReverse(positions: number[], indices: number[], name = "peca"): ReverseAnalysis {
  if (positions.length < 9 || indices.length < 3) {
    throw new Error("A malha é pequena demais para reverter.");
  }

  const cad = reconstructCadFromMesh(positions, indices, name);

  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    min[0] = Math.min(min[0], positions[i]);
    min[1] = Math.min(min[1], positions[i + 1]);
    min[2] = Math.min(min[2], positions[i + 2]);
    max[0] = Math.max(max[0], positions[i]);
    max[1] = Math.max(max[1], positions[i + 1]);
    max[2] = Math.max(max[2], positions[i + 2]);
  }

  const size: Vec3 = [Math.max(max[0] - min[0], 1e-3), Math.max(max[1] - min[1], 1e-3), Math.max(max[2] - min[2], 1e-3)];
  const center: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const boxVolume = size[0] * size[1] * size[2];
  const meshVolume = Math.max(meshVolumeEstimate(positions, indices), 0);
  const fillRatio = meshVolume > 0 ? meshVolume / boxVolume : 0;
  const triangles = Math.floor(indices.length / 3);

  return {
    strategy: cad.strategy,
    confidence: cad.confidence,
    bbox: { min, max },
    size,
    center,
    meshVolume,
    boxVolume,
    fillRatio,
    triangles,
    summary: cad.summary,
    code: cad.code,
    cad,
  };
}

/** Build parametric features from analysis. Keeps mesh as fallback when strategy is mesh. */
export function featuresFromReverseAnalysis(
  analysis: ReverseAnalysis,
  mesh: { name: string; positions: number[]; indices: number[] },
  options: { keepMesh?: boolean } = {},
): Feature[] {
  const keepMesh = options.keepMesh ?? analysis.strategy === "mesh";

  if (analysis.cad?.features.length) {
    const features = [...analysis.cad.features];
    if (keepMesh && analysis.strategy === "mesh") {
      // already includes mesh
      return features;
    }
    if (keepMesh && analysis.strategy !== "mesh") {
      features.push({
        type: "mesh-import",
        id: uid(),
        name: `${mesh.name} (malha)`,
        positions: [...mesh.positions],
        indices: [...mesh.indices],
        translation: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: 1,
      });
    }
    return features;
  }

  // Fallback without cad payload
  const features: Feature[] = [];
  if (analysis.strategy === "box") {
    features.push({
      type: "box",
      id: uid(),
      name: mesh.name || "Caixa revertida",
      width: round1(analysis.size[0]),
      depth: round1(analysis.size[1]),
      height: round1(analysis.size[2]),
      position: [round1(analysis.center[0]), round1(analysis.center[1]), round1(analysis.bbox.min[2])],
      rotation: [0, 0, 0],
    });
  } else if (analysis.strategy === "cylinder") {
    const radius = Math.min(analysis.size[0], analysis.size[1]) / 2;
    features.push({
      type: "cylinder",
      id: uid(),
      name: mesh.name || "Cilindro revertido",
      radius: round1(radius),
      height: round1(analysis.size[2]),
      position: [round1(analysis.center[0]), round1(analysis.center[1]), round1(analysis.bbox.min[2])],
      rotation: [0, 0, 0],
    });
  } else if (analysis.strategy === "sphere") {
    features.push({
      type: "sphere",
      id: uid(),
      name: mesh.name || "Esfera revertida",
      radius: round1(Math.max(...analysis.size) / 2),
      position: [round1(analysis.center[0]), round1(analysis.center[1]), round1(analysis.bbox.min[2])],
    });
  }

  if (keepMesh || analysis.strategy === "mesh" || features.length === 0) {
    features.push({
      type: "mesh-import",
      id: uid(),
      name: mesh.name,
      positions: [...mesh.positions],
      indices: [...mesh.indices],
      translation: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: 1,
    });
  }

  return features;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
