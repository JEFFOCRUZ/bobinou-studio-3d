/**
 * CAD code reconstruction inspired by CAD-Recode (Rukhovich et al., ICCV 2025):
 * point cloud / mesh → CadQuery-style program → editable B-Rep features.
 *
 * Local heuristics only — does not ship or call the CAD-Recode neural weights
 * (CC-BY-NC). Paper: https://arxiv.org/abs/2412.14042
 */
import { uid } from "./id";
import { meshVolumeEstimate } from "./objImport";
import type { Feature, PlaneId, Vec3 } from "./types";

export type CadRecodeStrategy = "box" | "cylinder" | "sphere" | "plate-holes" | "mesh";

export type CadRecodeResult = {
  strategy: CadRecodeStrategy;
  confidence: number;
  code: string;
  features: Feature[];
  summary: string;
  pointCount: number;
  holes: { x: number; y: number; diameter: number }[];
};

const HOLE_DIAMETERS = [3, 4, 5, 6, 8, 10, 12, 16, 20];

/** Sample surface points from a triangle mesh (uniform-ish by triangle). */
export function sampleMeshPoints(positions: number[], indices: number[], count = 256): Vec3[] {
  const tris = Math.floor(indices.length / 3);
  if (tris === 0) return [];
  const points: Vec3[] = [];
  const step = Math.max(1, Math.floor(tris / count));
  for (let t = 0; t < tris && points.length < count; t += step) {
    const i0 = indices[t * 3] * 3;
    const i1 = indices[t * 3 + 1] * 3;
    const i2 = indices[t * 3 + 2] * 3;
    const a: Vec3 = [positions[i0], positions[i0 + 1], positions[i0 + 2]];
    const b: Vec3 = [positions[i1], positions[i1 + 1], positions[i1 + 2]];
    const c: Vec3 = [positions[i2], positions[i2 + 1], positions[i2 + 2]];
    // barycentric sample near triangle centroid
    const u = 0.33;
    const v = 0.33;
    points.push([
      a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v,
      a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v,
      a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v,
    ]);
  }
  return points;
}

export function reconstructCadFromMesh(
  positions: number[],
  indices: number[],
  name = "peca",
): CadRecodeResult {
  if (positions.length < 9 || indices.length < 3) {
    throw new Error("A malha é pequena demais para reconstruir.");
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

  const size: Vec3 = [
    Math.max(max[0] - min[0], 1e-3),
    Math.max(max[1] - min[1], 1e-3),
    Math.max(max[2] - min[2], 1e-3),
  ];
  const center: Vec3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const boxVolume = size[0] * size[1] * size[2];
  const meshVolume = Math.max(meshVolumeEstimate(positions, indices), 0);
  const fillRatio = meshVolume > 0 ? meshVolume / boxVolume : 0;
  const points = sampleMeshPoints(positions, indices, 256);

  const thinAxis = thinnestAxis(size);
  const thickness = size[thinAxis];
  const isPlate = thickness / Math.max(...size) < 0.28 && thickness <= 20;

  let holes: { x: number; y: number; diameter: number }[] = [];
  if (isPlate) {
    holes = detectHolesOnPlate(positions, indices, min, max, thinAxis);
  }

  const sorted = [...size].sort((a, b) => a - b);
  const sphereLike = sorted[0] / sorted[2] > 0.85;
  const cylFill = Math.PI / 4;
  const sphereFill = (Math.PI * 4) / 3 / 8;
  const aspectXY = Math.min(size[0], size[1]) / Math.max(size[0], size[1]);

  let strategy: CadRecodeStrategy = "mesh";
  let confidence = 0.35;
  let features: Feature[] = [];
  let code = "";

  if (holes.length > 0 && isPlate) {
    strategy = "plate-holes";
    confidence = clamp01(0.55 + holes.length * 0.08);
    const built = featuresFromPlate(name, size, center, min, thinAxis, holes);
    features = built.features;
    code = built.code;
  } else if (sphereLike && fillRatio > sphereFill * 0.75 && fillRatio < sphereFill * 1.35) {
    strategy = "sphere";
    confidence = clamp01(1 - Math.abs(fillRatio - sphereFill) / sphereFill);
    const radius = round1(Math.max(...size) / 2);
    const position: Vec3 = [round1(center[0]), round1(center[1]), round1(min[2])];
    features = [{ type: "sphere", id: uid(), name: name || "Esfera", radius, position }];
    code = cadQuerySphere(radius, position);
  } else if (fillRatio > cylFill * 0.72 && fillRatio < cylFill * 1.28 && aspectXY >= 0.85) {
    strategy = "cylinder";
    confidence = clamp01(0.55 + (aspectXY - 0.85));
    const radius = round1(Math.min(size[0], size[1]) / 2);
    const height = round1(size[2]);
    const position: Vec3 = [round1(center[0]), round1(center[1]), round1(min[2])];
    features = [{ type: "cylinder", id: uid(), name: name || "Cilindro", radius, height, position, rotation: [0, 0, 0] }];
    code = cadQueryCylinder(radius, height, position);
  } else if (fillRatio >= 0.55 || isPlate) {
    strategy = "box";
    confidence = clamp01(0.45 + fillRatio * 0.4);
    const position: Vec3 = [round1(center[0]), round1(center[1]), round1(min[2])];
    const w = round1(size[0]);
    const d = round1(size[1]);
    const h = round1(size[2]);
    features = [{ type: "box", id: uid(), name: name || "Caixa", width: w, depth: d, height: h, position, rotation: [0, 0, 0] }];
    code = cadQueryBox(w, d, h, position);
  }

  if (features.length === 0) {
    strategy = "mesh";
    features = [
      {
        type: "mesh-import",
        id: uid(),
        name: name || "Malha",
        positions: [...positions],
        indices: [...indices],
        translation: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: 1,
      },
    ];
    code = `# Forma livre — malha mantida (${Math.floor(indices.length / 3)} tris)\n# Importe no BOBINOU como mesh-import.\n`;
  }

  return {
    strategy,
    confidence,
    code,
    features,
    summary: summarize(strategy, confidence, size, holes.length),
    pointCount: points.length,
    holes,
  };
}

/** Parse a small CadQuery-like subset into BOBINOU features. */
export function featuresFromCadQueryCode(code: string, name = "CadQuery"): Feature[] {
  const text = code.replace(/\r/g, "\n");
  const features: Feature[] = [];

  const box = text.match(/\.box\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)/);
  const rectExtrude = text.match(/\.rect\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)\.extrude\(\s*([-+\d.eE]+)\s*\)/);
  const circleExtrude = text.match(/\.circle\(\s*([-+\d.eE]+)\s*\)\.extrude\(\s*([-+\d.eE]+)\s*\)/);
  const cylinder = text.match(/\.cylinder\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)/);
  const sphere = text.match(/\.sphere\(\s*([-+\d.eE]+)\s*\)/);
  const origin = text.match(/origin\s*=\s*\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)/);
  const position: Vec3 = origin
    ? [num(origin[1]), num(origin[2]), num(origin[3])]
    : [0, 0, 0];

  const holeMatches = [...text.matchAll(/\.hole\(\s*([-+\d.eE]+)\s*(?:,\s*([-+\d.eE]+)\s*)?\)/g)];
  const pushHoleMatches = [...text.matchAll(/\.pushPoints\(\[(.*?)\]\)\.hole\(\s*([-+\d.eE]+)/gs)];

  if (rectExtrude) {
    const width = Math.abs(num(rectExtrude[1]));
    const height = Math.abs(num(rectExtrude[2]));
    const distance = Math.abs(num(rectExtrude[3]));
    const sketchId = uid();
    features.push({
      type: "sketch",
      id: sketchId,
      name: `${name} esboço`,
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: position[0], centerY: position[1], width, height }],
    });
    const extrudeId = uid();
    features.push({
      type: "extrude",
      id: extrudeId,
      name: `${name} extrusão`,
      sketchId,
      distance,
      direction: 1,
      operation: "new",
    });
    for (const match of holeMatches) {
      features.push({
        type: "hole",
        id: uid(),
        name: "Furo",
        diameter: Math.abs(num(match[1])),
        plane: "XY",
        origin: [0, 0, 0],
        position: [position[0], position[1]],
        through: true,
        depth: distance,
        targetId: extrudeId,
      });
    }
    return features;
  }

  if (box) {
    const width = Math.abs(num(box[1]));
    const depth = Math.abs(num(box[2]));
    const height = Math.abs(num(box[3]));
    const boxId = uid();
    features.push({
      type: "box",
      id: boxId,
      name,
      width,
      depth,
      height,
      position,
      rotation: [0, 0, 0],
    });
    for (const match of holeMatches) {
      features.push({
        type: "hole",
        id: uid(),
        name: "Furo",
        diameter: Math.abs(num(match[1])),
        plane: "XY",
        origin: [0, 0, 0],
        position: [position[0], position[1]],
        through: true,
        depth: height,
        targetId: boxId,
      });
    }
    // pushPoints([(x,y),...]).hole(d)
    for (const block of pushHoleMatches) {
      const diameter = Math.abs(num(block[2]));
      const pairs = [...block[1].matchAll(/\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)/g)];
      for (const pair of pairs) {
        features.push({
          type: "hole",
          id: uid(),
          name: "Furo",
          diameter,
          plane: "XY",
          origin: [0, 0, 0],
          position: [num(pair[1]), num(pair[2])],
          through: true,
          depth: height,
          targetId: boxId,
        });
      }
    }
    return features;
  }

  if (circleExtrude || cylinder) {
    const radius = circleExtrude ? Math.abs(num(circleExtrude[1])) : Math.abs(num(cylinder![2]));
    const height = circleExtrude ? Math.abs(num(circleExtrude[2])) : Math.abs(num(cylinder![1]));
    features.push({
      type: "cylinder",
      id: uid(),
      name,
      radius,
      height,
      position,
      rotation: [0, 0, 0],
    });
    return features;
  }

  if (sphere) {
    features.push({
      type: "sphere",
      id: uid(),
      name,
      radius: Math.abs(num(sphere[1])),
      position,
    });
    return features;
  }

  throw new Error("Código CadQuery não reconhecido. Use .box, .rect().extrude, .circle().extrude, .cylinder ou .sphere.");
}

function featuresFromPlate(
  name: string,
  size: Vec3,
  center: Vec3,
  min: Vec3,
  thinAxis: 0 | 1 | 2,
  holes: { x: number; y: number; diameter: number }[],
): { features: Feature[]; code: string } {
  // Map plate to XY extrusion: thin axis becomes height
  let width: number;
  let depth: number;
  let height: number;
  let plane: PlaneId = "XY";
  if (thinAxis === 2) {
    width = size[0];
    depth = size[1];
    height = size[2];
    plane = "XY";
  } else if (thinAxis === 1) {
    width = size[0];
    depth = size[2];
    height = size[1];
    plane = "XZ";
  } else {
    width = size[1];
    depth = size[2];
    height = size[0];
    plane = "YZ";
  }

  const sketchId = uid();
  const extrudeId = uid();
  const cx = round1(center[0]);
  const cy = round1(center[1]);
  const w = round1(width);
  const d = round1(depth);
  const h = round1(height);

  const features: Feature[] = [
    {
      type: "sketch",
      id: sketchId,
      name: `${name} perfil`,
      plane,
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: cx, centerY: cy, width: w, height: d }],
    },
    {
      type: "extrude",
      id: extrudeId,
      name: `${name} extrusão`,
      sketchId,
      distance: h,
      direction: 1,
      operation: "new",
    },
  ];

  for (const hole of holes) {
    features.push({
      type: "hole",
      id: uid(),
      name: `Furo Ø${hole.diameter}`,
      diameter: hole.diameter,
      plane,
      origin: [0, 0, 0],
      position: [round1(hole.x), round1(hole.y)],
      through: true,
      depth: h,
      targetId: extrudeId,
    });
  }

  const points = holes.map((hole) => `(${round1(hole.x)}, ${round1(hole.y)})`).join(", ");
  const code = [
    "import cadquery as cq",
    `# BOBINOU STUDIO 3D — reconstrução local (estilo CAD-Recode)`,
    `r = (cq.Workplane("XY", origin=(${cx}, ${cy}, ${round1(min[2])}))`,
    `      .rect(${w}, ${d})`,
    `      .extrude(${h})`,
    holes.length
      ? `      .faces(">Z").workplane()` +
        `\n      .pushPoints([${points}])` +
        `\n      .hole(${holes[0].diameter}))`
      : ")",
  ].join("\n");

  return { features, code };
}

function detectHolesOnPlate(
  positions: number[],
  indices: number[],
  min: Vec3,
  max: Vec3,
  thinAxis: 0 | 1 | 2,
): { x: number; y: number; diameter: number }[] {
  const uAxis = thinAxis === 0 ? 1 : 0;
  const vAxis = thinAxis === 2 ? 1 : 2;
  const u0 = min[uAxis];
  const v0 = min[vAxis];
  const uSize = Math.max(max[uAxis] - min[uAxis], 1e-3);
  const vSize = Math.max(max[vAxis] - min[vAxis], 1e-3);
  const res = 48;
  const occupied = new Uint8Array(res * res);

  // Mark cells that have vertices nearby
  for (let i = 0; i < positions.length; i += 3) {
    const u = (positions[i + uAxis] - u0) / uSize;
    const v = (positions[i + vAxis] - v0) / vSize;
    const gu = Math.min(res - 1, Math.max(0, Math.floor(u * res)));
    const gv = Math.min(res - 1, Math.max(0, Math.floor(v * res)));
    occupied[gv * res + gu] = 1;
  }

  // Also stamp triangle edges coarsely
  for (let t = 0; t < indices.length; t += 3) {
    for (const idx of [indices[t], indices[t + 1], indices[t + 2]]) {
      const i = idx * 3;
      const u = (positions[i + uAxis] - u0) / uSize;
      const v = (positions[i + vAxis] - v0) / vSize;
      const gu = Math.min(res - 1, Math.max(0, Math.floor(u * res)));
      const gv = Math.min(res - 1, Math.max(0, Math.floor(v * res)));
      occupied[gv * res + gu] = 1;
    }
  }

  // Dilate a little so thin walls close
  const dilated = occupied.slice();
  for (let y = 1; y < res - 1; y += 1) {
    for (let x = 1; x < res - 1; x += 1) {
      if (occupied[y * res + x]) continue;
      let n = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (occupied[(y + dy) * res + (x + dx)]) n += 1;
        }
      }
      if (n >= 6) dilated[y * res + x] = 1;
    }
  }

  // Flood-fill empty interior regions (not touching border)
  const seen = new Uint8Array(res * res);
  const holes: { x: number; y: number; diameter: number }[] = [];
  const cellU = uSize / res;
  const cellV = vSize / res;

  for (let y = 2; y < res - 2; y += 1) {
    for (let x = 2; x < res - 2; x += 1) {
      const i = y * res + x;
      if (dilated[i] || seen[i]) continue;
      const stack = [i];
      seen[i] = 1;
      let touchesBorder = false;
      let count = 0;
      let sumX = 0;
      let sumY = 0;
      while (stack.length) {
        const cur = stack.pop()!;
        const cx = cur % res;
        const cy = (cur / res) | 0;
        if (cx <= 1 || cy <= 1 || cx >= res - 2 || cy >= res - 2) touchesBorder = true;
        count += 1;
        sumX += cx;
        sumY += cy;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= res || ny >= res) continue;
          const ni = ny * res + nx;
          if (seen[ni] || dilated[ni]) continue;
          seen[ni] = 1;
          stack.push(ni);
        }
      }
      if (touchesBorder || count < 4 || count > res * res * 0.35) continue;
      const area = count * cellU * cellV;
      const diameter = round1(2 * Math.sqrt(area / Math.PI));
      const snapped = snapDiameter(diameter);
      if (snapped < 2.5 || snapped > Math.min(uSize, vSize) * 0.6) continue;
      const mx = u0 + ((sumX / count) + 0.5) * cellU;
      const my = v0 + ((sumY / count) + 0.5) * cellV;
      // map back to XY-ish sketch coords for thinAxis===2 (common plates)
      if (thinAxis === 2) holes.push({ x: mx, y: my, diameter: snapped });
      else if (thinAxis === 1) holes.push({ x: mx, y: my, diameter: snapped });
      else holes.push({ x: mx, y: my, diameter: snapped });
    }
  }

  // Deduplicate overlapping holes
  const unique: typeof holes = [];
  for (const hole of holes.sort((a, b) => b.diameter - a.diameter)) {
    if (unique.some((other) => Math.hypot(other.x - hole.x, other.y - hole.y) < (other.diameter + hole.diameter) * 0.35)) {
      continue;
    }
    unique.push(hole);
  }
  return unique.slice(0, 8);
}

function snapDiameter(value: number): number {
  let best = HOLE_DIAMETERS[0];
  let bestDist = Math.abs(value - best);
  for (const d of HOLE_DIAMETERS) {
    const dist = Math.abs(value - d);
    if (dist < bestDist) {
      best = d;
      bestDist = dist;
    }
  }
  // Keep measured size if far from catalog
  if (bestDist > 2.5) return round1(value);
  return best;
}

function thinnestAxis(size: Vec3): 0 | 1 | 2 {
  if (size[2] <= size[0] && size[2] <= size[1]) return 2;
  if (size[1] <= size[0]) return 1;
  return 0;
}

function cadQueryBox(w: number, d: number, h: number, position: Vec3): string {
  return [
    "import cadquery as cq",
    `r = cq.Workplane("XY", origin=(${position[0]}, ${position[1]}, ${position[2]})).box(${w}, ${d}, ${h})`,
  ].join("\n");
}

function cadQueryCylinder(radius: number, height: number, position: Vec3): string {
  return [
    "import cadquery as cq",
    `r = cq.Workplane("XY", origin=(${position[0]}, ${position[1]}, ${position[2]})).cylinder(${height}, ${radius})`,
  ].join("\n");
}

function cadQuerySphere(radius: number, position: Vec3): string {
  return [
    "import cadquery as cq",
    `r = cq.Workplane("XY", origin=(${position[0]}, ${position[1]}, ${position[2]})).sphere(${radius})`,
  ].join("\n");
}

function summarize(strategy: CadRecodeStrategy, confidence: number, size: Vec3, holeCount: number): string {
  const dims = `${size[0].toFixed(1)} × ${size[1].toFixed(1)} × ${size[2].toFixed(1)} mm`;
  const pct = Math.round(confidence * 100);
  if (strategy === "plate-holes") return `Placa ${dims} com ${holeCount} furo(s) — código CAD gerado (${pct}%).`;
  if (strategy === "box") return `Caixa ${dims} → código CadQuery (${pct}%).`;
  if (strategy === "cylinder") return `Cilindro ≈ ${dims} → código CadQuery (${pct}%).`;
  if (strategy === "sphere") return `Esfera ≈ Ø${Math.max(...size).toFixed(1)} mm → código CadQuery (${pct}%).`;
  return `Malha ${dims} — forma livre mantida.`;
}

function num(value: string): number {
  return Number(value);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}
