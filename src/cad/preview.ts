import { planeNormal, planeToWorld, scale, add } from "./planes";
import { arcSector, polygonLoop } from "./sketch";
import type { PlaneId, ProjectFile, Selection, Vec3 } from "./types";

export type PreviewSegment = {
  points: Vec3[];
  selected: boolean;
};

function lift(points: Vec3[], plane: PlaneId): Vec3[] {
  const offset = scale(planeNormal(plane), 0.15);
  return points.map((point) => add(point, offset));
}

function circlePoints(cx: number, cy: number, radius: number): [number, number][] {
  const points: [number, number][] = [];
  const steps = 72;
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    points.push([cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius]);
  }
  return points;
}

export function sketchPreview(project: ProjectFile, selection: Selection | null): PreviewSegment[] {
  const consumed = new Set(
    project.features.flatMap((feature) => (feature.type === "extrude" ? [feature.sketchId] : [])),
  );
  const segments: PreviewSegment[] = [];

  for (const feature of project.features) {
    if (feature.type !== "sketch" || consumed.has(feature.id)) continue;
    for (const entity of feature.entities) {
      const selected = selection?.kind === "entity" && selection.featureId === feature.id && selection.entityId === entity.id;
      let local: [number, number][] = [];
      if (entity.kind === "rectangle") {
        const hx = entity.width / 2;
        const hy = entity.height / 2;
        local = [
          [entity.centerX - hx, entity.centerY - hy],
          [entity.centerX + hx, entity.centerY - hy],
          [entity.centerX + hx, entity.centerY + hy],
          [entity.centerX - hx, entity.centerY + hy],
          [entity.centerX - hx, entity.centerY - hy],
        ];
      } else if (entity.kind === "circle") {
        local = circlePoints(entity.cx, entity.cy, entity.radius);
      } else if (entity.kind === "polygon") {
        const loop = polygonLoop(entity.cx, entity.cy, entity.radius, entity.sides);
        local = [...loop, loop[0]];
      } else if (entity.kind === "ellipse") {
        local = [];
        for (let index = 0; index <= 48; index += 1) {
          const angle = (index / 48) * Math.PI * 2;
          local.push([entity.cx + Math.cos(angle) * entity.major, entity.cy + Math.sin(angle) * entity.minor]);
        }
      } else if (entity.kind === "arc") {
        const loop = arcSector(entity.cx, entity.cy, entity.radius, entity.startAngle, entity.endAngle);
        local = [...loop, loop[0]];
      } else {
        local = [
          [entity.x1, entity.y1],
          [entity.x2, entity.y2],
        ];
      }
      segments.push({
        selected,
        points: lift(local.map((uv) => planeToWorld(feature.plane, feature.origin, uv)), feature.plane),
      });
    }
  }

  return segments;
}

export function rectangleDraft(plane: PlaneId, origin: Vec3, a: [number, number], b: [number, number]): Vec3[] {
  const local: [number, number][] = [a, [b[0], a[1]], b, [a[0], b[1]], a];
  return lift(local.map((uv) => planeToWorld(plane, origin, uv)), plane);
}

export function lineDraft(plane: PlaneId, origin: Vec3, a: [number, number], b: [number, number]): Vec3[] {
  return lift([planeToWorld(plane, origin, a), planeToWorld(plane, origin, b)], plane);
}

export function circleDraft(plane: PlaneId, origin: Vec3, center: [number, number], radius: number): Vec3[] {
  return lift(circlePoints(center[0], center[1], radius).map((uv) => planeToWorld(plane, origin, uv)), plane);
}
