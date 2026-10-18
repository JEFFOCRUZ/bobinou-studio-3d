/**
 * Reverse engineering helpers inspired by ReverseCAD (MIT, Shugar86/reverscad):
 * analyze a triangle mesh and rebuild editable parametric features.
 * Geometry uses BOBINOU/Replicad features — not ReverseCAD's build123d backend.
 */
import { uid } from "./id";
import { meshVolumeEstimate } from "./objImport";
import type { Feature, Vec3 } from "./types";

export type ReverseStrategy = "box" | "cylinder" | "sphere" | "mesh";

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
};

export function analyzeMeshForReverse(positions: number[], indices: number[]): ReverseAnalysis {
  if (positions.length < 9 || indices.length < 3) {
    throw new Error("A malha é pequena demais para reverter.");
  }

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

  const sorted = [...size].sort((a, b) => a - b);
  const aspectXY = Math.min(size[0], size[1]) / Math.max(size[0], size[1]);
  const aspectXZ = Math.min(size[0], size[2]) / Math.max(size[0], size[2]);
  const aspectYZ = Math.min(size[1], size[2]) / Math.max(size[1], size[2]);
  const maxAspect = Math.max(aspectXY, aspectXZ, aspectYZ);
  const sphereLike = sorted[0] / sorted[2] > 0.85;
  const cylFill = Math.PI / 4;
  const sphereFill = (Math.PI * 4) / 3 / 8; // sphere in cube ≈ 0.524

  let strategy: ReverseStrategy = "mesh";
  let confidence = 0.35;

  if (sphereLike && fillRatio > sphereFill * 0.75 && fillRatio < sphereFill * 1.35) {
    strategy = "sphere";
    confidence = clamp01(1 - Math.abs(fillRatio - sphereFill) / sphereFill);
  } else if (fillRatio > cylFill * 0.72 && fillRatio < cylFill * 1.28) {
    // Cylinder: two axes similar, third is height
    if (aspectXY >= 0.85 && size[2] / Math.max(size[0], size[1]) >= 0.35) {
      strategy = "cylinder";
      confidence = clamp01(0.55 + (aspectXY - 0.85) + (1 - Math.abs(fillRatio - cylFill) / cylFill) * 0.35);
    } else if (aspectXZ >= 0.85 && size[1] / Math.max(size[0], size[2]) >= 0.35) {
      strategy = "cylinder";
      confidence = clamp01(0.5 + aspectXZ * 0.3);
    } else if (aspectYZ >= 0.85 && size[0] / Math.max(size[1], size[2]) >= 0.35) {
      strategy = "cylinder";
      confidence = clamp01(0.5 + aspectYZ * 0.3);
    }
  }

  if (strategy === "mesh" && fillRatio >= 0.78) {
    strategy = "box";
    confidence = clamp01(0.45 + (fillRatio - 0.78) * 2 + maxAspect * 0.2);
  }

  if (strategy === "mesh" && fillRatio >= 0.55) {
    // Prefer editable box over raw mesh when volume is reasonably solid
    strategy = "box";
    confidence = clamp01(0.4 + fillRatio * 0.3);
  }

  const summary = summarize(strategy, confidence, size, fillRatio, triangles);
  return { strategy, confidence, bbox: { min, max }, size, center, meshVolume, boxVolume, fillRatio, triangles, summary };
}

/** Build parametric features from analysis. Keeps mesh as fallback when strategy is mesh. */
export function featuresFromReverseAnalysis(
  analysis: ReverseAnalysis,
  mesh: { name: string; positions: number[]; indices: number[] },
  options: { keepMesh?: boolean } = {},
): Feature[] {
  const keepMesh = options.keepMesh ?? analysis.strategy === "mesh";
  const features: Feature[] = [];

  if (analysis.strategy === "box") {
    features.push({
      type: "box",
      id: uid(),
      name: mesh.name || "Caixa revertida",
      width: round1(analysis.size[0]),
      depth: round1(analysis.size[1]),
      height: round1(analysis.size[2]),
      position: [
        round1(analysis.center[0]),
        round1(analysis.center[1]),
        round1(analysis.bbox.min[2]),
      ],
      rotation: [0, 0, 0],
    });
  } else if (analysis.strategy === "cylinder") {
    const axis = dominantAxis(analysis.size);
    const radius =
      axis === 2
        ? Math.min(analysis.size[0], analysis.size[1]) / 2
        : axis === 1
          ? Math.min(analysis.size[0], analysis.size[2]) / 2
          : Math.min(analysis.size[1], analysis.size[2]) / 2;
    const height = analysis.size[axis];
    features.push({
      type: "cylinder",
      id: uid(),
      name: mesh.name || "Cilindro revertido",
      radius: round1(radius),
      height: round1(height),
      position: [
        round1(analysis.center[0]),
        round1(analysis.center[1]),
        round1(analysis.bbox.min[2]),
      ],
      rotation:
        axis === 2
          ? [0, 0, 0]
          : axis === 1
            ? [90, 0, 0]
            : [0, 90, 0],
    });
  } else if (analysis.strategy === "sphere") {
    const radius = Math.max(...analysis.size) / 2;
    features.push({
      type: "sphere",
      id: uid(),
      name: mesh.name || "Esfera revertida",
      radius: round1(radius),
      position: [
        round1(analysis.center[0]),
        round1(analysis.center[1]),
        round1(analysis.bbox.min[2]),
      ],
    });
  }

  if (keepMesh || analysis.strategy === "mesh") {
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

  if (features.length === 0) {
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

function dominantAxis(size: Vec3): 0 | 1 | 2 {
  if (size[2] >= size[0] && size[2] >= size[1]) return 2;
  if (size[1] >= size[0]) return 1;
  return 0;
}

function summarize(strategy: ReverseStrategy, confidence: number, size: Vec3, fill: number, triangles: number): string {
  const dims = `${size[0].toFixed(1)} × ${size[1].toFixed(1)} × ${size[2].toFixed(1)} mm`;
  const pct = Math.round(confidence * 100);
  if (strategy === "box") return `Caixa ${dims} (${pct}% confiança, preenchimento ${(fill * 100).toFixed(0)}%, ${triangles} tris).`;
  if (strategy === "cylinder") return `Cilindro ≈ ${dims} (${pct}% confiança).`;
  if (strategy === "sphere") return `Esfera ≈ Ø${Math.max(...size).toFixed(1)} mm (${pct}% confiança).`;
  return `Malha ${dims} — forma livre mantida (${triangles} tris).`;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
