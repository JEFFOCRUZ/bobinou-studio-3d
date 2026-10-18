import {
  draw,
  drawCircle,
  drawEllipse,
  drawRectangle,
  FaceFinder,
  importSTEP,
  topMost,
  type EdgeFinder,
  makeBaseBox,
  makeCompound,
  makeCylinder,
  makeSphere,
  measureVolume,
  type AnyShape,
  type Shape3D,
} from "replicad";
import { add, dot, planeNormal, planeToWorld, projectBBox, scale } from "../planes";
import { arcSector, closedLoops, polygonLoop } from "../sketch";
import { base64ToBytes } from "../stepImport";
import type {
  BodyMesh,
  BooleanFeature,
  BoxFeature,
  ChamferFeature,
  CircleEntity,
  CircularPatternFeature,
  CylinderFeature,
  EvalResult,
  ExtrudeFeature,
  FeatureError,
  FilletFeature,
  HoleFeature,
  ProjectFile,
  RebuildResult,
  RectangleEntity,
  MirrorFeature,
  PatternFeature,
  RevolveFeature,
  ShellFeature,
  SketchFeature,
  SphereFeature,
  SliceFeature,
  StepImportFeature,
  MeshImportFeature,
  TextFeature,
  TransformFeature,
  Vec3,
} from "../types";
import { meshNormals, meshVolumeEstimate, transformMesh } from "../objImport";
import { pointInLoop } from "../textOutline";

/** Cached STEP solids keyed by feature id + data fingerprint. */
const stepShapeCache = new Map<string, Shape3D>();

type Profile = {
  solid: Shape3D;
  area: number;
  probe: [number, number];
  contains: (point: [number, number]) => boolean;
};

const DISPLAY_MESH = { tolerance: 0.08, angularTolerance: 0.22 };
const EXPORT_MESH = { tolerance: 0.02, angularTolerance: 0.12, binary: true as const };

type Body = {
  featureId: string;
  name: string;
  featureIds: string[];
  shape: Shape3D;
};

type Build = {
  bodies: Body[];
  errors: FeatureError[];
};

function message(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return "A operação geométrica falhou.";
}

function asSolid(shape: AnyShape | Shape3D, failure: string): Shape3D {
  if (shape && typeof (shape as Shape3D).boundingBox !== "undefined" && typeof (shape as Shape3D).fuse === "function") {
    return shape as Shape3D;
  }
  throw new Error(failure);
}

function extrudeDrawing(
  drawing: { sketchOnPlane: (plane: SketchFeature["plane"], origin: Vec3) => { extrude: (distance: number, config?: { extrusionDirection?: Vec3 }) => AnyShape } },
  sketch: SketchFeature,
  distance: number,
  direction: Vec3,
): Shape3D {
  const sketched = drawing.sketchOnPlane(sketch.plane, sketch.origin);
  return asSolid(sketched.extrude(distance, { extrusionDirection: direction }), "A extrusão não gerou um sólido.");
}

function extrudeRectangle(entity: RectangleEntity, sketch: SketchFeature, distance: number, direction: Vec3): Shape3D {
  if (entity.width <= 0 || entity.height <= 0) throw new Error("O retângulo precisa de largura e altura positivas.");
  const drawing = drawRectangle(entity.width, entity.height).translate(entity.centerX, entity.centerY);
  return extrudeDrawing(drawing, sketch, distance, direction);
}

function extrudeCircle(entity: CircleEntity, sketch: SketchFeature, distance: number, direction: Vec3): Shape3D {
  if (entity.radius <= 0) throw new Error("O círculo precisa de um raio positivo.");
  const drawing = drawCircle(entity.radius).translate(entity.cx, entity.cy);
  return extrudeDrawing(drawing, sketch, distance, direction);
}

function cleanLoop(loop: [number, number][]): [number, number][] {
  const cleaned: [number, number][] = [];
  for (const point of loop) {
    const previous = cleaned.at(-1);
    if (previous && Math.hypot(point[0] - previous[0], point[1] - previous[1]) < 0.05) continue;
    cleaned.push(point);
  }
  if (cleaned.length > 3) {
    const first = cleaned[0];
    const last = cleaned.at(-1)!;
    if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.05) cleaned.pop();
  }
  return cleaned;
}

function extrudeLoop(loop: [number, number][], sketch: SketchFeature, distance: number, direction: Vec3): Shape3D {
  let pen = draw(loop[0]);
  for (let i = 1; i < loop.length; i += 1) pen = pen.lineTo(loop[i]);
  return extrudeDrawing(pen.close(), sketch, distance, direction);
}

function extrudeSketch(sketch: SketchFeature, feature: ExtrudeFeature): Shape3D {
  const distance = Math.abs(feature.distance);
  if (distance <= 0) throw new Error("A distância de extrusão deve ser maior que zero.");
  const direction = planeNormal(sketch.plane, feature.direction);
  const profiles: Profile[] = [];

  for (const entity of sketch.entities) {
    if (entity.kind === "rectangle") {
      profiles.push({
        solid: extrudeRectangle(entity, sketch, distance, direction),
        area: entity.width * entity.height,
        probe: [entity.centerX, entity.centerY],
        contains: ([x, y]) => Math.abs(x - entity.centerX) < entity.width / 2 - 0.01 && Math.abs(y - entity.centerY) < entity.height / 2 - 0.01,
      });
    }
    if (entity.kind === "circle") {
      profiles.push({
        solid: extrudeCircle(entity, sketch, distance, direction),
        area: Math.PI * entity.radius * entity.radius,
        probe: [entity.cx, entity.cy],
        contains: ([x, y]) => Math.hypot(x - entity.cx, y - entity.cy) < entity.radius - 0.01,
      });
    }
    if (entity.kind === "ellipse") {
      const solid = extrudeDrawing(drawEllipse(entity.major, entity.minor).translate(entity.cx, entity.cy), sketch, distance, direction);
      profiles.push({
        solid,
        area: Math.PI * entity.major * entity.minor,
        probe: [entity.cx, entity.cy],
        contains: ([x, y]) => ((x - entity.cx) / entity.major) ** 2 + ((y - entity.cy) / entity.minor) ** 2 < 0.98,
      });
    }
    if (entity.kind === "arc") {
      const loop = arcSector(entity.cx, entity.cy, entity.radius, entity.startAngle, entity.endAngle);
      profiles.push({
        solid: extrudeLoop(loop, sketch, distance, direction),
        area: Math.abs(loopArea(loop)),
        probe: loopCentroid(loop),
        contains: (point) => pointInLoop(point, loop),
      });
    }
    if (entity.kind === "polygon") {
      const loop = polygonLoop(entity.cx, entity.cy, entity.radius, entity.sides);
      profiles.push({
        solid: extrudeLoop(loop, sketch, distance, direction),
        area: Math.abs(loopArea(loop)),
        probe: [entity.cx, entity.cy],
        contains: (point) => pointInLoop(point, loop),
      });
    }
  }

  const lines = sketch.entities.filter((entity) => entity.kind === "line");
  for (const loop of closedLoops(lines)) {
    const probe = loopCentroid(loop);
    profiles.push({
      solid: extrudeLoop(loop, sketch, distance, direction),
      area: Math.abs(loopArea(loop)),
      probe,
      contains: (point) => pointInLoop(point, loop),
    });
  }

  if (profiles.length === 0) throw new Error("O esboço não tem um perfil fechado.");
  return combineProfiles(profiles);
}

function loopCentroid(loop: [number, number][]): [number, number] {
  const sum = loop.reduce((acc, [x, y]) => [acc[0] + x, acc[1] + y], [0, 0]);
  return [sum[0] / loop.length, sum[1] / loop.length];
}

function loopArea(loop: [number, number][]): number {
  let area = 0;
  for (let i = 0; i < loop.length; i += 1) {
    const [x1, y1] = loop[i];
    const [x2, y2] = loop[(i + 1) % loop.length];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

function combineProfiles(profiles: Profile[]): Shape3D {
  const sorted = [...profiles].sort((a, b) => b.area - a.area);
  const outers: Shape3D[] = [];
  const holes: { solid: Shape3D; probe: [number, number] }[] = [];
  sorted.forEach((profile, index) => {
    const inside = sorted.slice(0, index).some((outer) => outer.contains(profile.probe));
    if (inside) holes.push(profile);
    else outers.push(profile.solid);
  });
  if (outers.length === 0) throw new Error("O esboço não tem um perfil externo fechado.");
  let shape = outers.slice(1).reduce((body, next) => body.fuse(next), outers[0]);
  for (const hole of holes) shape = shape.cut(hole.solid);
  return shape;
}

function place(shape: Shape3D, position: Vec3, rotation: Vec3): Shape3D {
  let next = shape;
  const pivot: Vec3 = [0, 0, 0];
  if (rotation[0]) next = next.rotate(rotation[0], pivot, [1, 0, 0]);
  if (rotation[1]) next = next.rotate(rotation[1], pivot, [0, 1, 0]);
  if (rotation[2]) next = next.rotate(rotation[2], pivot, [0, 0, 1]);
  if (position.some((value) => value !== 0)) next = next.translate(position);
  return next;
}

function makePrimitive(feature: BoxFeature | CylinderFeature | SphereFeature): Shape3D {
  if (feature.type === "box") {
    if (feature.width <= 0 || feature.depth <= 0 || feature.height <= 0) {
      throw new Error("O cubo precisa de medidas positivas.");
    }
    return place(makeBaseBox(feature.width, feature.depth, feature.height), feature.position, feature.rotation);
  }
  if (feature.type === "cylinder") {
    if (feature.radius <= 0 || feature.height <= 0) throw new Error("O cilindro precisa de raio e altura positivos.");
    return place(makeCylinder(feature.radius, feature.height, [0, 0, 0], [0, 0, 1]), feature.position, feature.rotation);
  }
  if (feature.radius <= 0) throw new Error("A esfera precisa de um raio positivo.");
  return makeSphere(feature.radius).translate([feature.position[0], feature.position[1], feature.position[2] + feature.radius]);
}

function lastBody(bodies: Body[], targetId?: string): Body {
  const body = targetId ? bodies.find((item) => item.featureId === targetId) : bodies[bodies.length - 1];
  if (!body) throw new Error("Não há sólido para esta operação.");
  return body;
}

function holeCutter(feature: HoleFeature, target: Shape3D): Shape3D {
  if (feature.diameter <= 0) throw new Error("O diâmetro do furo deve ser maior que zero.");
  const normal = planeNormal(feature.plane, feature.direction ?? 1);
  const anchor = planeToWorld(feature.plane, feature.origin, feature.position);
  if (feature.through) {
    const { min, max } = projectBBox(target.boundingBox.bounds, normal);
    const margin = 0.5;
    const depth = max - min + margin * 2;
    const start = add(anchor, scale(normal, min - margin - dot(anchor, normal)));
    return makeCylinder(feature.diameter / 2, depth, start, normal);
  }
  if (feature.depth <= 0) throw new Error("A profundidade do furo deve ser maior que zero.");
  const start = add(anchor, scale(normal, -0.05));
  return makeCylinder(feature.diameter / 2, feature.depth + 0.05, start, normal);
}

function applyBoolean(bodies: Body[], feature: BooleanFeature): void {
  const target = bodies.find((body) => body.featureId === feature.targetId);
  const tool = bodies.find((body) => body.featureId === feature.toolId);
  if (!target || !tool || target === tool) throw new Error("A operação booleana precisa de dois sólidos.");
  const result =
    feature.operation === "fuse"
      ? target.shape.fuse(tool.shape)
      : feature.operation === "cut"
        ? target.shape.cut(tool.shape)
        : target.shape.intersect(tool.shape);
  target.shape = result;
  target.featureIds.push(feature.id, ...tool.featureIds);
  const index = bodies.findIndex((body) => body.featureId === tool.featureId);
  if (index >= 0) bodies.splice(index, 1);
}

function applyTransform(bodies: Body[], feature: TransformFeature): void {
  const target = lastBody(bodies, feature.targetId);
  const center = target.shape.boundingBox.center;
  let shape = target.shape;
  if (feature.rotation[0]) shape = shape.rotate(feature.rotation[0], center, [1, 0, 0]);
  if (feature.rotation[1]) shape = shape.rotate(feature.rotation[1], center, [0, 1, 0]);
  if (feature.rotation[2]) shape = shape.rotate(feature.rotation[2], center, [0, 0, 1]);
  if (feature.translation.some((value) => value !== 0)) shape = shape.translate(feature.translation);
  target.shape = shape;
  target.featureIds.push(feature.id);
}

function applyFillet(bodies: Body[], feature: FilletFeature | ChamferFeature): void {
  const target = lastBody(bodies, feature.targetId);
  const amount = feature.type === "fillet" ? feature.radius : feature.distance;
  if (amount <= 0) throw new Error(feature.type === "fillet" ? "O raio do filete deve ser maior que zero." : "A distância do chanfro deve ser maior que zero.");
  const filter = feature.anchor
    ? (finder: EdgeFinder) => finder.near(feature.anchor as Vec3, 0.75)
    : undefined;
  try {
    target.shape = feature.type === "fillet" ? target.shape.fillet(amount, filter) : target.shape.chamfer(amount, filter);
  } catch (error) {
    const tip =
      feature.type === "fillet"
        ? `Filete de ${amount} mm não cabe nesta aresta — reduza o raio ou escolha outra borda.`
        : `Chanfro de ${amount} mm não cabe nesta aresta — reduza a distância.`;
    throw new Error(error instanceof Error && error.message ? `${tip} (${error.message})` : tip);
  }
  target.featureIds.push(feature.id);
}

export async function prepareStepImports(project: ProjectFile): Promise<void> {
  for (const feature of project.features) {
    if (feature.type !== "step-import" || feature.suppressed) continue;
    const key = `${feature.id}:${feature.data.length}:${feature.data.slice(0, 48)}`;
    if (stepShapeCache.has(key)) {
      stepShapeCache.set(feature.id, stepShapeCache.get(key)!);
      continue;
    }
    const bytes = base64ToBytes(feature.data);
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: "application/STEP" });
    const shape = await importSTEP(blob);
    const solid = asSolid(shape, "O STEP não contém um sólido B-Rep válido.");
    const placed = place(solid, feature.translation, feature.rotation);
    stepShapeCache.set(key, placed);
    stepShapeCache.set(feature.id, placed);
  }
}

function stepImportShape(feature: StepImportFeature): Shape3D {
  const shape = stepShapeCache.get(feature.id);
  if (!shape) throw new Error("STEP ainda não foi carregado. Aguarde o kernel.");
  return shape;
}

function axisVector(axis: "X" | "Y" | "Z"): Vec3 {
  if (axis === "X") return [1, 0, 0];
  if (axis === "Y") return [0, 1, 0];
  return [0, 0, 1];
}

function loftCircles(base: SketchFeature, top: SketchFeature): Shape3D {
  const baseCircle = base.entities.find((entity) => entity.kind === "circle");
  const topCircle = top.entities.find((entity) => entity.kind === "circle");
  if (!baseCircle || baseCircle.kind !== "circle" || !topCircle || topCircle.kind !== "circle") {
    throw new Error("O loft pede um círculo em cada esboço.");
  }
  const start = drawCircle(baseCircle.radius).translate(baseCircle.cx, baseCircle.cy).sketchOnPlane(base.plane, base.origin);
  const end = drawCircle(topCircle.radius).translate(topCircle.cx, topCircle.cy).sketchOnPlane(top.plane, top.origin);
  const lofted = (start as unknown as { loftWith: (other: unknown) => AnyShape }).loftWith(end);
  return asSolid(lofted, "O loft não gerou um sólido. Use dois círculos em planos paralelos.");
}

function revolveSketch(sketch: SketchFeature, feature: RevolveFeature): Shape3D {
  const entity = sketch.entities.find((item) => item.kind === "rectangle" || item.kind === "circle");
  if (!entity) throw new Error("A revolução precisa de um retângulo ou círculo que não cruze o eixo.");
  if (feature.angle <= 0 || feature.angle > 360) throw new Error("O ângulo deve estar entre 0 e 360 graus.");
  const drawing = entity.kind === "rectangle"
    ? drawRectangle(entity.width, entity.height).translate(entity.centerX, entity.centerY)
    : drawCircle(entity.radius).translate(entity.cx, entity.cy);
  const sketched = drawing.sketchOnPlane(sketch.plane, sketch.origin);
  return asSolid(sketched.revolve(axisVector(feature.axis), { origin: [0, 0, 0], angle: feature.angle }), "A revolução não gerou um sólido. Afaste o perfil do eixo.");
}

function applyMirror(bodies: Body[], feature: MirrorFeature): void {
  const target = lastBody(bodies, feature.targetId);
  const mirrored = target.shape.clone().mirror(feature.plane, [0, 0, 0]);
  target.shape = feature.keepOriginal ? target.shape.fuse(mirrored) : mirrored;
  target.featureIds.push(feature.id);
}

function applyPattern(bodies: Body[], feature: PatternFeature): void {
  const target = lastBody(bodies, feature.targetId);
  if (feature.count < 2) throw new Error("O padrão precisa de pelo menos duas cópias.");
  if (feature.spacing === 0) throw new Error("O espaçamento não pode ser zero.");
  const step = scale(axisVector(feature.axis), feature.spacing);
  const seed = target.shape.clone();
  let shape = target.shape;
  for (let index = 1; index < feature.count; index += 1) {
    const copy = seed.clone().translate(scale(step, index));
    shape = shape.fuse(copy);
  }
  target.shape = shape;
  target.featureIds.push(feature.id);
}

function applyCircularPattern(bodies: Body[], feature: CircularPatternFeature): void {
  const target = lastBody(bodies, feature.targetId);
  if (feature.count < 2) throw new Error("O padrão circular precisa de pelo menos duas cópias.");
  const seed = target.shape.clone();
  let shape = target.shape;
  const step = 360 / feature.count;
  for (let index = 1; index < feature.count; index += 1) {
    shape = shape.fuse(seed.clone().rotate(step * index, [0, 0, 0], axisVector(feature.axis)));
  }
  target.shape = shape;
  target.featureIds.push(feature.id);
}

function applyShell(bodies: Body[], feature: ShellFeature): void {
  const target = lastBody(bodies, feature.targetId);
  if (feature.thickness <= 0) throw new Error("A espessura da casca deve ser maior que zero.");
  const shape = target.shape;
  const finder = new FaceFinder();
  if (feature.openTop) finder.when(topMost(shape)).parallelTo("XY");
  target.shape = shape.shell({ thickness: feature.thickness, filter: finder });
  target.featureIds.push(feature.id);
}

function applyText(bodies: Body[], feature: TextFeature): void {
  const text = feature.text.trim();
  if (!text) throw new Error("Digite o texto.");
  if (feature.size <= 0 || feature.depth <= 0) throw new Error("Altura e profundidade do texto devem ser maiores que zero.");
  const profiles = { outers: feature.outers, holes: feature.holes };
  if (profiles.outers.length === 0) throw new Error("Esse texto não gerou contorno.");
  const sketch: SketchFeature = { type: "sketch", id: feature.id, name: feature.name, plane: feature.plane, origin: [0, 0, 0], entities: [] };
  const direction = planeNormal(feature.plane, 1);
  let shape: Shape3D | null = null;
  for (const outer of profiles.outers) {
    let letter = extrudeLoop(cleanLoop(outer), sketch, feature.depth, direction);
    for (const hole of profiles.holes) {
      if (!pointInLoop(hole[0], outer)) continue;
      letter = letter.cut(extrudeLoop(cleanLoop(hole), sketch, feature.depth, direction));
    }
    shape = shape ? shape.fuse(letter) : letter;
  }
  if (!shape) throw new Error("Esse texto não gerou contorno.");

  const border = feature.border ?? 0;
  if (border > 0 && (feature.operation === "new" || bodies.length === 0)) {
    const plate = textBorderPlate(feature, border);
    const [pMin, pMax] = plate.boundingBox.bounds;
    const plateTop = Math.max(pMin[2], pMax[2]);
    shape = plate.fuse(shape.translate(scale(direction, plateTop)));
    bodies.push({ featureId: feature.id, name: feature.name, featureIds: [feature.id], shape });
    return;
  }

  if (feature.operation === "new" || bodies.length === 0) {
    bodies.push({ featureId: feature.id, name: feature.name, featureIds: [feature.id], shape });
    return;
  }
  const target = lastBody(bodies, feature.targetId);
  const { max } = projectBBox(target.shape.boundingBox.bounds, direction);
  const lift = feature.operation === "cut" ? max - feature.depth : max;
  shape = shape.translate(scale(direction, lift));
  target.shape = feature.operation === "cut" ? target.shape.cut(shape) : target.shape.fuse(shape);
  target.featureIds.push(feature.id);
}

function textBorderPlate(feature: TextFeature, border: number): Shape3D {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const loop of feature.outers) {
    for (const [x, y] of loop) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  const width = Math.max(maxX - minX + border * 2, 8);
  const height = Math.max(maxY - minY + border * 2, 8);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const thickness = Math.max(feature.depth * 2, 2.5);
  let plate = makeBaseBox(width, height, thickness).translate([cx, cy, 0]);
  const hole = feature.borderHole ?? 0;
  if (hole > 0) {
    const holeX = cx - width / 2 + hole / 2 + Math.min(border, 4);
    plate = plate.cut(makeCylinder(hole / 2, thickness + 1, [holeX, cy, -0.5], [0, 0, 1]));
  }
  return plate;
}

function applySlice(bodies: Body[], feature: SliceFeature): void {
  const target = lastBody(bodies, feature.targetId);
  if (!Number.isFinite(feature.height)) throw new Error("Informe a altura do corte.");
  const [min, max] = target.shape.boundingBox.bounds;
  const margin = 8;
  const w = Math.max(max[0] - min[0], 1) + margin * 2;
  const d = Math.max(max[1] - min[1], 1) + margin * 2;
  const cx = (min[0] + max[0]) / 2;
  const cy = (min[1] + max[1]) / 2;
  // makeBaseBox is centered on XY with bottom at Z=0.
  const aboveCutter = () => {
    const top = feature.height;
    const h = Math.max(max[2] - top, 0.05) + margin;
    return makeBaseBox(w, d, h).translate([cx, cy, top]);
  };
  const belowCutter = () => {
    const bottom = feature.height;
    const h = Math.max(bottom - min[2], 0.05) + margin;
    return makeBaseBox(w, d, h).translate([cx, cy, bottom - h]);
  };
  if (feature.keep === "both") {
    const original = target.shape;
    const below = original.cut(aboveCutter());
    const above = original.cut(belowCutter());
    target.shape = below;
    target.featureIds.push(feature.id);
    bodies.push({
      featureId: `${feature.id}:above`,
      name: `${target.name} (cima)`,
      featureIds: [...target.featureIds.filter((id) => id !== feature.id), feature.id],
      shape: above,
    });
    return;
  }
  if (feature.keep === "below") {
    target.shape = target.shape.cut(aboveCutter());
  } else {
    target.shape = target.shape.cut(belowCutter());
  }
  target.featureIds.push(feature.id);
}

function meshImportBody(feature: MeshImportFeature): BodyMesh {
  const positions = transformMesh(feature.positions, feature.translation, feature.rotation, feature.scale ?? 1);
  const normals = meshNormals(positions, feature.indices);
  return {
    featureId: feature.id,
    name: feature.name,
    featureIds: [feature.id],
    positions: Float32Array.from(positions),
    normals,
    indices: Uint32Array.from(feature.indices),
    faceGroups: [{ start: 0, count: feature.indices.length, faceId: 0 }],
    edgePositions: new Float32Array(0),
    edgeIds: new Int32Array(0),
  };
}

function meshImportBBox(feature: MeshImportFeature): { min: Vec3; max: Vec3 } {
  const positions = transformMesh(feature.positions, feature.translation, feature.rotation, feature.scale ?? 1);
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
  return { min, max };
}

function commitExtrude(bodies: Body[], feature: ExtrudeFeature, shape: Shape3D): void {
  if (feature.operation === "new" || bodies.length === 0) {
    bodies.push({ featureId: feature.id, name: feature.name, featureIds: [feature.id, feature.sketchId], shape });
    return;
  }
  const target = lastBody(bodies, feature.targetId);
  target.shape = feature.operation === "add" ? target.shape.fuse(shape) : target.shape.cut(shape);
  target.featureIds.push(feature.id, feature.sketchId);
}

export function buildProject(project: ProjectFile): Build {
  const sketches = new Map<string, SketchFeature>();
  const bodies: Body[] = [];
  const errors: FeatureError[] = [];

  for (const feature of project.features) {
    if (feature.suppressed) continue;
    try {
      switch (feature.type) {
        case "sketch":
          sketches.set(feature.id, feature);
          break;
        case "box":
        case "cylinder":
        case "sphere":
          bodies.push({
            featureId: feature.id,
            name: feature.name,
            featureIds: [feature.id],
            shape: makePrimitive(feature),
          });
          break;
        case "extrude": {
          const sketch = sketches.get(feature.sketchId);
          if (!sketch) throw new Error("Esboço não encontrado.");
          commitExtrude(bodies, feature, extrudeSketch(sketch, feature));
          break;
        }
        case "hole": {
          const target = lastBody(bodies, feature.targetId);
          target.shape = target.shape.cut(holeCutter(feature, target.shape));
          target.featureIds.push(feature.id);
          break;
        }
        case "boolean":
          applyBoolean(bodies, feature);
          break;
        case "transform":
          applyTransform(bodies, feature);
          break;
        case "fillet":
        case "chamfer":
          applyFillet(bodies, feature);
          break;
        case "loft": {
          const base = sketches.get(feature.baseSketchId);
          const top = sketches.get(feature.topSketchId);
          if (!base || !top) throw new Error("Esboço do loft não encontrado.");
          bodies.push({ featureId: feature.id, name: feature.name, featureIds: [feature.id, feature.baseSketchId, feature.topSketchId], shape: loftCircles(base, top) });
          break;
        }
        case "revolve": {
          const sketch = sketches.get(feature.sketchId);
          if (!sketch) throw new Error("Esboço não encontrado.");
          bodies.push({ featureId: feature.id, name: feature.name, featureIds: [feature.id, feature.sketchId], shape: revolveSketch(sketch, feature) });
          break;
        }
        case "mirror":
          applyMirror(bodies, feature);
          break;
        case "pattern":
          applyPattern(bodies, feature);
          break;
        case "circular-pattern":
          applyCircularPattern(bodies, feature);
          break;
        case "shell":
          applyShell(bodies, feature);
          break;
        case "text":
          applyText(bodies, feature);
          break;
        case "slice":
          applySlice(bodies, feature);
          break;
        case "mesh-import":
          // Handled in meshProject — no B-Rep solid.
          break;
        case "step-import":
          bodies.push({
            featureId: feature.id,
            name: feature.name,
            featureIds: [feature.id],
            shape: stepImportShape(feature),
          });
          break;
        default:
          break;
      }
    } catch (error) {
      errors.push({ featureId: feature.id, message: message(error) });
    }
  }

  return { bodies, errors };
}

function combinedBounds(bodies: Body[]): EvalResult["bbox"] {
  if (bodies.length === 0) return null;
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const body of bodies) {
    const [a, b] = body.shape.boundingBox.bounds;
    for (let axis = 0; axis < 3; axis += 1) {
      min[axis] = Math.min(min[axis], a[axis], b[axis]);
      max[axis] = Math.max(max[axis], a[axis], b[axis]);
    }
  }
  return { min, max };
}

export function evaluateProject(project: ProjectFile): EvalResult {
  const built = buildProject(project);
  const imports = meshImports(project);
  let volume = built.bodies.reduce((sum, body) => sum + measureVolume(body.shape), 0);
  let bbox = combinedBounds(built.bodies);
  const bodyIds = built.bodies.map((body) => body.featureId);
  for (const feature of imports) {
    const mesh = meshImportBody(feature);
    volume += meshVolumeEstimate([...mesh.positions], [...mesh.indices]);
    bbox = mergeBBox(bbox, meshImportBBox(feature));
    bodyIds.push(feature.id);
  }
  return {
    bbox,
    volume,
    errors: built.errors,
    bodyCount: bodyIds.length,
    bodyIds,
  };
}

function edgeSegments(lines: number[], groups: { start: number; count: number; edgeId: number }[]): {
  positions: Float32Array;
  ids: Int32Array;
} {
  const positions: number[] = [];
  const ids: number[] = [];
  for (const group of groups) {
    for (let i = 0; i < group.count - 1; i += 1) {
      const a = (group.start + i) * 3;
      const b = (group.start + i + 1) * 3;
      positions.push(lines[a], lines[a + 1], lines[a + 2], lines[b], lines[b + 1], lines[b + 2]);
      ids.push(group.edgeId);
    }
  }
  return { positions: Float32Array.from(positions), ids: Int32Array.from(ids) };
}

function meshImports(project: ProjectFile): MeshImportFeature[] {
  return project.features.filter((feature): feature is MeshImportFeature => feature.type === "mesh-import" && !feature.suppressed);
}

function mergeBBox(a: { min: Vec3; max: Vec3 } | null, b: { min: Vec3; max: Vec3 }): { min: Vec3; max: Vec3 } {
  if (!a) return { min: [...b.min] as Vec3, max: [...b.max] as Vec3 };
  return {
    min: [Math.min(a.min[0], b.min[0]), Math.min(a.min[1], b.min[1]), Math.min(a.min[2], b.min[2])],
    max: [Math.max(a.max[0], b.max[0]), Math.max(a.max[1], b.max[1]), Math.max(a.max[2], b.max[2])],
  };
}

export function meshProject(project: ProjectFile): RebuildResult {
  const built = buildProject(project);
  const bodies: BodyMesh[] = [];
  for (const body of built.bodies) {
    try {
      const mesh = body.shape.mesh(DISPLAY_MESH);
      const edges = body.shape.meshEdges(DISPLAY_MESH);
      const segments = edgeSegments(edges.lines, edges.edgeGroups);
      bodies.push({
        featureId: body.featureId,
        name: body.name,
        featureIds: body.featureIds,
        positions: Float32Array.from(mesh.vertices),
        normals: Float32Array.from(mesh.normals),
        indices: Uint32Array.from(mesh.triangles),
        faceGroups: mesh.faceGroups,
        edgePositions: segments.positions,
        edgeIds: segments.ids,
      });
    } catch (error) {
      built.errors.push({ featureId: body.featureId, message: message(error) });
    }
  }
  let bbox = combinedBounds(built.bodies);
  let volume = built.bodies.reduce((sum, body) => sum + measureVolume(body.shape), 0);
  for (const feature of meshImports(project)) {
    try {
      const mesh = meshImportBody(feature);
      bodies.push(mesh);
      bbox = mergeBBox(bbox, meshImportBBox(feature));
      volume += meshVolumeEstimate([...mesh.positions], [...mesh.indices]);
    } catch (error) {
      built.errors.push({ featureId: feature.id, message: message(error) });
    }
  }
  return { bodies, bbox, volume, errors: built.errors };
}

function compoundOf(bodies: Body[]): Shape3D {
  if (bodies.length === 0) throw new Error("Não há sólido para exportar.");
  if (bodies.length === 1) return bodies[0].shape;
  return asSolid(makeCompound(bodies.map((body) => body.shape)), "Não foi possível agrupar os sólidos.");
}

function writeBinaryStl(meshes: Array<{ positions: ArrayLike<number>; indices: ArrayLike<number> }>): Uint8Array {
  let triangles = 0;
  for (const mesh of meshes) triangles += mesh.indices.length / 3;
  const buffer = new ArrayBuffer(84 + triangles * 50);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const header = new TextEncoder().encode("BOBINOU STUDIO CAD");
  bytes.set(header.slice(0, 80), 0);
  view.setUint32(80, triangles, true);
  let offset = 84;
  for (const mesh of meshes) {
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const a = mesh.indices[i] * 3;
      const b = mesh.indices[i + 1] * 3;
      const c = mesh.indices[i + 2] * 3;
      const ax = mesh.positions[a];
      const ay = mesh.positions[a + 1];
      const az = mesh.positions[a + 2];
      const bx = mesh.positions[b];
      const by = mesh.positions[b + 1];
      const bz = mesh.positions[b + 2];
      const cx = mesh.positions[c];
      const cy = mesh.positions[c + 1];
      const cz = mesh.positions[c + 2];
      let nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
      let ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      let nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      view.setFloat32(offset, nx, true);
      view.setFloat32(offset + 4, ny, true);
      view.setFloat32(offset + 8, nz, true);
      view.setFloat32(offset + 12, ax, true);
      view.setFloat32(offset + 16, ay, true);
      view.setFloat32(offset + 20, az, true);
      view.setFloat32(offset + 24, bx, true);
      view.setFloat32(offset + 28, by, true);
      view.setFloat32(offset + 32, bz, true);
      view.setFloat32(offset + 36, cx, true);
      view.setFloat32(offset + 40, cy, true);
      view.setFloat32(offset + 44, cz, true);
      view.setUint16(offset + 48, 0, true);
      offset += 50;
    }
  }
  return bytes;
}

export async function projectToSTL(project: ProjectFile): Promise<Uint8Array> {
  const built = buildProject(project);
  const imports = meshImports(project);
  if (built.errors.length && built.bodies.length === 0 && imports.length === 0) {
    throw new Error(built.errors[0]?.message ?? "O modelo não pôde ser exportado.");
  }
  if (built.bodies.length === 0 && imports.length > 0) {
    return writeBinaryStl(imports.map((feature) => {
      const mesh = meshImportBody(feature);
      return { positions: mesh.positions, indices: mesh.indices };
    }));
  }
  if (imports.length === 0) {
    const blob = compoundOf(built.bodies).blobSTL(EXPORT_MESH);
    return new Uint8Array(await blob.arrayBuffer());
  }
  const meshed = meshProject(project);
  return writeBinaryStl(meshed.bodies.map((body) => ({ positions: body.positions, indices: body.indices })));
}

export async function projectToSTEP(project: ProjectFile): Promise<Uint8Array> {
  const built = buildProject(project);
  if (built.bodies.length === 0) throw new Error("Não há sólido B-Rep para exportar STEP. Malhas OBJ exportam só em STL.");
  const blob = compoundOf(built.bodies).blobSTEP();
  return new Uint8Array(await blob.arrayBuffer());
}
