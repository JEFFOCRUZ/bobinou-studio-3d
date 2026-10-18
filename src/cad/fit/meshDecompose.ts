/**
 * Whole-mesh → analytic primitives (plane/box/cylinder/sphere) with Add/Subtract roles.
 * Inspired by BlenderMesh2STEP reverse workflow; clean-room TS implementation.
 */
import { uid } from "../id";
import type { Feature, Vec3 } from "../types";
import { cross, dot, norm, sub, unit } from "./math3";
import { fitAuto, type FitResult, type MeshRegion } from "./primitiveFit";

export type DecomposeReport = {
  fits: FitResult[];
  features: Feature[];
  regions: number;
  coverage: number;
  summary: string;
  code: string;
};

const CREASE_DEG = 28;

/** Segment mesh by normal crease, fit each region, build editable features. */
export function decomposeMeshToPrimitives(
  positions: number[],
  indices: number[],
  name = "peca",
): DecomposeReport {
  const faces = buildFaces(positions, indices);
  if (faces.length === 0) {
    throw new Error("Malha sem triângulos para fit de primitivos.");
  }
  const regions = growRegions(faces, (CREASE_DEG * Math.PI) / 180);
  const fits: FitResult[] = [];
  for (const faceIds of regions) {
    if (faceIds.length < 4) continue;
    const region = regionFromFaces(faces, faceIds);
    const fit = fitAuto(region);
    if (!fit) continue;
    // Prefer cylinders/planes with decent relative RMS
    if (fit.relRms > 0.12 && fit.kind !== "box") continue;
    fits.push(fit);
  }

  // Also try whole-mesh box as base body when useful
  const allRegion = regionFromFaces(
    faces,
    faces.map((_, i) => i),
  );
  const wholeBox = fitAuto(allRegion);
  if (wholeBox?.kind === "box" && !fits.some((f) => f.kind === "box")) {
    fits.unshift(wholeBox);
  }

  assignSubtractRoles(fits);
  const features = featuresFromFits(fits, name);
  const code = cadCodeFromFits(fits);
  const covered = fits.length;
  const holeCount = fits.filter((f) => f.role === "subtract" && f.kind === "cylinder").length;
  const pocketCount = fits.filter((f) => f.role === "subtract" && f.kind === "box").length;
  const bossCount = fits.filter((f) => f.role === "add" && f.kind !== "box").length;
  const addKinds = fits.filter((f) => f.role === "add").map((f) => f.kind);
  const summary =
    fits.length === 0
      ? "Nenhum primitivo confiável — tente Gerar editável simples."
      : (holeCount > 0 || pocketCount > 0) && addKinds.includes("box")
        ? `Placa + ${holeCount} furo(s)${pocketCount ? ` + ${pocketCount} cavidade(s)` : ""}${bossCount ? ` + ${bossCount} boss` : ""} · ${regions.length} regiões.`
        : `Fit: ${fits.length} primitivo(s) em ${regions.length} região(ões) — ${fits.map((f) => f.kind).join(", ")}.`;

  return {
    fits,
    features,
    regions: regions.length,
    coverage: covered / Math.max(regions.length, 1),
    summary,
    code,
  };
}

type Face = {
  verts: [Vec3, Vec3, Vec3];
  normal: Vec3;
  centroid: Vec3;
  area: number;
  neighbors: number[];
};

function buildFaces(positions: number[], indices: number[]): Face[] {
  const faces: Face[] = [];
  const edgeMap = new Map<string, number[]>();

  for (let t = 0; t < indices.length; t += 3) {
    const i0 = indices[t];
    const i1 = indices[t + 1];
    const i2 = indices[t + 2];
    const a: Vec3 = [positions[i0 * 3], positions[i0 * 3 + 1], positions[i0 * 3 + 2]];
    const b: Vec3 = [positions[i1 * 3], positions[i1 * 3 + 1], positions[i1 * 3 + 2]];
    const c: Vec3 = [positions[i2 * 3], positions[i2 * 3 + 1], positions[i2 * 3 + 2]];
    const n = unit(cross(sub(b, a), sub(c, a)));
    const centroid: Vec3 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3];
    const area = norm(cross(sub(b, a), sub(c, a))) * 0.5;
    const id = faces.length;
    faces.push({ verts: [a, b, c], normal: n, centroid, area, neighbors: [] });
    for (const [u, v] of [
      [i0, i1],
      [i1, i2],
      [i2, i0],
    ] as const) {
      const key = u < v ? `${u},${v}` : `${v},${u}`;
      const list = edgeMap.get(key) ?? [];
      list.push(id);
      edgeMap.set(key, list);
    }
  }

  for (const list of edgeMap.values()) {
    if (list.length === 2) {
      faces[list[0]].neighbors.push(list[1]);
      faces[list[1]].neighbors.push(list[0]);
    }
  }
  return faces;
}

function growRegions(faces: Face[], creaseRad: number): number[][] {
  const visited = new Uint8Array(faces.length);
  const regions: number[][] = [];
  for (let seed = 0; seed < faces.length; seed += 1) {
    if (visited[seed]) continue;
    const stack = [seed];
    visited[seed] = 1;
    const region = [seed];
    while (stack.length) {
      const cur = stack.pop()!;
      const n0 = faces[cur].normal;
      for (const nb of faces[cur].neighbors) {
        if (visited[nb]) continue;
        const ang = Math.acos(Math.max(-1, Math.min(1, dot(n0, faces[nb].normal))));
        if (ang > creaseRad) continue;
        visited[nb] = 1;
        stack.push(nb);
        region.push(nb);
      }
    }
    regions.push(region);
  }
  regions.sort((a, b) => b.length - a.length);
  return regions;
}

function regionFromFaces(faces: Face[], ids: number[]): MeshRegion {
  const points: Vec3[] = [];
  const faceNormals: Vec3[] = [];
  const faceAreas: number[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    const face = faces[id];
    faceNormals.push(face.normal);
    faceAreas.push(face.area);
    for (const v of face.verts) {
      const key = `${v[0].toFixed(4)},${v[1].toFixed(4)},${v[2].toFixed(4)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      points.push(v);
    }
  }
  return { points, faceNormals, faceAreas };
}

/** Smaller cylinders → holes; nested smaller boxes → pockets (subtract). */
function assignSubtractRoles(fits: FitResult[]): void {
  const boxes = fits.filter((f) => f.kind === "box");
  const primary = boxes[0];
  const boxSize = primary
    ? Math.max(Number(primary.params.width), Number(primary.params.depth), Number(primary.params.height))
    : 0;
  for (const fit of fits) {
    if (fit.kind === "cylinder") {
      const radius = Number(fit.params.radius);
      if (boxSize > 0 && radius * 2 < boxSize * 0.55) {
        fit.role = "subtract";
        fit.summary = `Furo · Ø${(radius * 2).toFixed(1)} mm (subtract)`;
      }
      continue;
    }
    if (fit.kind !== "box" || fit === primary || !primary) continue;
    const w = Number(fit.params.width);
    const d = Number(fit.params.depth);
    const h = Number(fit.params.height);
    const pw = Number(primary.params.width);
    const pd = Number(primary.params.depth);
    const ph = Number(primary.params.height);
    // Nested pocket: footprint clearly smaller and not taller than the plate.
    if (w < pw * 0.75 && d < pd * 0.75 && h <= ph * 1.05) {
      fit.role = "subtract";
      fit.summary = `Cavidade ${w.toFixed(0)}×${d.toFixed(0)}×${h.toFixed(0)} mm (pocket)`;
    }
  }
}

export function featuresFromFits(fits: FitResult[], name: string): Feature[] {
  const features: Feature[] = [];
  let baseId: string | null = null;

  const holes = fits.filter((f) => f.role === "subtract" && f.kind === "cylinder");
  const pockets = fits.filter((f) => f.role === "subtract" && f.kind === "box");
  const box = fits.find((f) => f.kind === "box" && f.role === "add");

  // Paramesh-style: plate as sketch → extrude → holes / pockets / bosses.
  if (box && (holes.length > 0 || pockets.length > 0)) {
    const width = round1(Number(box.params.width));
    const depth = round1(Number(box.params.depth));
    const height = round1(Number(box.params.height));
    const position = (box.params.position as Vec3).map(round1) as Vec3;
    const sketchId = uid();
    const extrudeId = uid();
    // fitBox.position = [centerX, centerY, zBottom]; makeBaseBox is centered on XY.
    const cx = position[0];
    const cy = position[1];
    features.push({
      type: "sketch",
      id: sketchId,
      name: `${name} · perfil`,
      plane: "XY",
      origin: [0, 0, position[2]],
      entities: [{ kind: "rectangle", id: uid(), centerX: cx, centerY: cy, width, height: depth }],
      constraints: [],
    });
    features.push({
      type: "extrude",
      id: extrudeId,
      name: `${name} · placa`,
      sketchId,
      distance: height,
      direction: 1,
      operation: "new",
    });
    baseId = extrudeId;
    for (const fit of holes) {
      const radius = Number(fit.params.radius);
      const center = fit.params.center as Vec3;
      features.push({
        type: "hole",
        id: uid(),
        name: `Furo Ø${(radius * 2).toFixed(1)}`,
        diameter: round1(radius * 2),
        plane: "XY",
        origin: [0, 0, position[2]],
        position: [round1(center[0]), round1(center[1])],
        through: true,
        depth: height,
        targetId: extrudeId,
      });
    }
    for (const fit of pockets) {
      appendPocketCut(features, fit, extrudeId, position[2], name);
    }
    // Remaining add solids (extra bosses) fused onto the plate.
    for (const fit of fits) {
      if (fit === box || fit.role === "subtract") continue;
      appendBoss(features, fit, name, extrudeId);
    }
    return features;
  }

  // Prefer a box or large cylinder as base
  const ordered = [...fits].sort((a, b) => {
    const score = (f: FitResult) => {
      if (f.role === "subtract") return -1;
      if (f.kind === "box") return 3;
      if (f.kind === "cylinder" && f.role === "add") return 2;
      if (f.kind === "sphere") return 1;
      return 0;
    };
    return score(b) - score(a);
  });

  for (const fit of ordered) {
    if (fit.role === "subtract" && fit.kind === "cylinder" && baseId) {
      const radius = Number(fit.params.radius);
      const height = Number(fit.params.height);
      const center = fit.params.center as Vec3;
      features.push({
        type: "hole",
        id: uid(),
        name: `Furo Ø${(radius * 2).toFixed(1)}`,
        diameter: round1(radius * 2),
        plane: "XY",
        origin: [0, 0, 0],
        position: [round1(center[0]), round1(center[1])],
        through: true,
        depth: round1(height),
        targetId: baseId,
      });
      continue;
    }

    const id = appendPrimitive(features, fit, name, baseId);
    if (id && !baseId) baseId = id;
  }

  if (features.length === 0) {
    const any = fits.find((f) => f.role === "add");
    if (any) appendPrimitive(features, any, name, null);
  }

  return features;
}

function appendPrimitive(features: Feature[], fit: FitResult, name: string, baseId: string | null): string | null {
  if (fit.kind === "box" && fit.role === "add") {
    const id = uid();
    features.push({
      type: "box",
      id,
      name: baseId ? `${name} caixa` : name,
      width: round1(Number(fit.params.width)),
      depth: round1(Number(fit.params.depth)),
      height: round1(Number(fit.params.height)),
      position: (fit.params.position as Vec3).map(round1) as Vec3,
      rotation: [0, 0, 0],
    });
    return id;
  }
  if (fit.kind === "cylinder" && fit.role === "add") {
    const id = uid();
    const base = fit.params.base as Vec3;
    features.push({
      type: "cylinder",
      id,
      name: baseId ? `${name} cilindro` : name,
      radius: round1(Number(fit.params.radius)),
      height: round1(Number(fit.params.height)),
      position: [round1(base[0]), round1(base[1]), round1(base[2])],
      rotation: [0, 0, 0],
    });
    return id;
  }
  if (fit.kind === "sphere" && fit.role === "add") {
    const id = uid();
    const center = fit.params.center as Vec3;
    const radius = Number(fit.params.radius);
    features.push({
      type: "sphere",
      id,
      name: baseId ? `${name} esfera` : name,
      radius: round1(radius),
      position: [round1(center[0]), round1(center[1]), round1(center[2] - radius)],
    });
    return id;
  }
  return null;
}

/** Rectangular pocket as sketch → extrude cut into the plate. */
function appendPocketCut(features: Feature[], fit: FitResult, targetId: string, plateZ: number, name: string): void {
  const width = round1(Number(fit.params.width));
  const depth = round1(Number(fit.params.depth));
  const height = round1(Number(fit.params.height));
  const position = (fit.params.position as Vec3).map(round1) as Vec3;
  const sketchId = uid();
  features.push({
    type: "sketch",
    id: sketchId,
    name: `${name} · cavidade`,
    plane: "XY",
    origin: [0, 0, Math.max(plateZ, position[2])],
    entities: [
      {
        kind: "rectangle",
        id: uid(),
        centerX: position[0],
        centerY: position[1],
        width,
        height: depth,
      },
    ],
    constraints: [],
  });
  features.push({
    type: "extrude",
    id: uid(),
    name: `Cavidade ${width}×${depth}`,
    sketchId,
    distance: Math.max(0.5, height),
    direction: 1,
    operation: "cut",
    targetId,
  });
}

/** Boss fused onto the plate (boolean add). */
function appendBoss(features: Feature[], fit: FitResult, name: string, baseId: string): void {
  const toolId = appendPrimitive(features, fit, name, baseId);
  if (!toolId) return;
  features.push({
    type: "boolean",
    id: uid(),
    name: "Boss",
    operation: "fuse",
    targetId: baseId,
    toolId,
  });
}

function cadCodeFromFits(fits: FitResult[]): string {
  const lines = ["import cadquery as cq", "# Fit de primitivos (estilo BlenderMesh2STEP / Reverse)"];
  let first = true;
  for (const fit of fits) {
    if (fit.kind === "box" && fit.role === "add") {
      const w = Number(fit.params.width);
      const d = Number(fit.params.depth);
      const h = Number(fit.params.height);
      const p = fit.params.position as Vec3;
      lines.push(
        first
          ? `r = cq.Workplane("XY", origin=(${fmt(p[0])}, ${fmt(p[1])}, ${fmt(p[2])})).box(${fmt(w)}, ${fmt(d)}, ${fmt(h)})`
          : `r = r.union(cq.Workplane("XY", origin=(${fmt(p[0])}, ${fmt(p[1])}, ${fmt(p[2])})).box(${fmt(w)}, ${fmt(d)}, ${fmt(h)}))`,
      );
      first = false;
    } else if (fit.kind === "cylinder" && fit.role === "add") {
      const r = Number(fit.params.radius);
      const h = Number(fit.params.height);
      const b = fit.params.base as Vec3;
      lines.push(
        first
          ? `r = cq.Workplane("XY", origin=(${fmt(b[0])}, ${fmt(b[1])}, ${fmt(b[2])})).cylinder(${fmt(h)}, ${fmt(r)})`
          : `r = r.union(cq.Workplane("XY", origin=(${fmt(b[0])}, ${fmt(b[1])}, ${fmt(b[2])})).cylinder(${fmt(h)}, ${fmt(r)}))`,
      );
      first = false;
    } else if (fit.kind === "cylinder" && fit.role === "subtract") {
      const r = Number(fit.params.radius);
      const c = fit.params.center as Vec3;
      lines.push(`r = r.faces(">Z").workplane().center(${fmt(c[0])}, ${fmt(c[1])}).hole(${fmt(r * 2)})`);
    } else if (fit.kind === "sphere" && fit.role === "add") {
      const r = Number(fit.params.radius);
      const c = fit.params.center as Vec3;
      lines.push(
        first
          ? `r = cq.Workplane("XY", origin=(${fmt(c[0])}, ${fmt(c[1])}, ${fmt(c[2])})).sphere(${fmt(r)})`
          : `r = r.union(cq.Workplane("XY", origin=(${fmt(c[0])}, ${fmt(c[1])}, ${fmt(c[2])})).sphere(${fmt(r)}))`,
      );
      first = false;
    }
  }
  if (lines.length === 2) lines.push("# (nenhum primitivo sólido gerado)");
  return lines.join("\n");
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function fmt(value: number): string {
  return round1(value).toFixed(1);
}
