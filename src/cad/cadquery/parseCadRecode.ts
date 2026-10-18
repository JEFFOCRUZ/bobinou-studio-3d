/**
 * Full importer for CAD-Recode CadQuery programs.
 * Dialect: Workplane + sketch().segment/arc/close/assemble/face/finalize/extrude/union/box/hole.
 * Reference examples: third_party/cad-recode/examples/
 */
import { uid } from "../id";
import type { Feature, LineEntity, PlaneId, SketchEntity, Vec3 } from "../types";

const PAIR = String.raw`\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)`;
const TRIPLE = String.raw`\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)`;

export type CadImportReport = {
  features: Feature[];
  faces: number;
  extrudes: number;
  unions: number;
  holes: number;
  boxes: number;
  summary: string;
};

/** Import everything recognized in a CAD-Recode / CadQuery program. */
export function importCadRecodeProgram(code: string, name = "CAD-Recode"): CadImportReport {
  const text = normalizeCode(code);
  const features: Feature[] = [];
  let faces = 0;
  let extrudes = 0;
  let unions = 0;
  let holes = 0;
  let boxes = 0;

  const plane = detectPlane(text);
  const origin = detectOrigin(text);

  // --- Multi-face sketch().segment/arc...extrude (CAD-Recode main dialect) ---
  const sketchBodies = extractSketchBodies(text);
  const extrudeMatch = text.match(/\.finalize\(\)\.extrude\(\s*([-+\d.eE]+)\s*\)|\.extrude\(\s*([-+\d.eE]+)\s*\)/);
  const extrudeRaw = extrudeMatch ? num(extrudeMatch[1] ?? extrudeMatch[2]) : null;

  if (sketchBodies.length > 0 && extrudeRaw !== null) {
    const sketchId = uid();
    const entities: SketchEntity[] = [];
    for (const body of sketchBodies) {
      const loopEntities = loopToLineEntities(body);
      if (loopEntities.length >= 3) {
        entities.push(...loopEntities);
        faces += 1;
      }
    }
    if (entities.length === 0) {
      throw new Error("Nenhum perfil fechado encontrado no sketch do CAD-Recode.");
    }
    features.push({
      type: "sketch",
      id: sketchId,
      name: `${name} esboço`,
      plane,
      origin,
      entities,
    });
    const extrudeId = uid();
    const distance = Math.abs(extrudeRaw);
    const direction: 1 | -1 = extrudeRaw < 0 ? -1 : 1;
    features.push({
      type: "extrude",
      id: extrudeId,
      name: `${name} extrusão`,
      sketchId,
      distance,
      direction,
      operation: "new",
    });
    extrudes += 1;

    // .union(...box(w,d,h)) — import all union boxes and fuse
    let lastSolidId = extrudeId;
    for (const unionExpr of extractUnionExpressions(text)) {
      const boxMatch = unionExpr.match(/\.box\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)/);
      if (!boxMatch) continue;
      const boxId = uid();
      let z = origin[2];
      const offsetHalf = unionExpr.match(/offset\s*=\s*([-+\d.eE]+)\s*\/\s*2/);
      const offsetPlain = unionExpr.match(/offset\s*=\s*([-+\d.eE]+)/);
      if (offsetHalf) z = origin[2] + num(offsetHalf[1]) / 2;
      else if (offsetPlain) z = origin[2] + num(offsetPlain[1]);

      const height = Math.abs(num(boxMatch[3]));
      features.push({
        type: "box",
        id: boxId,
        name: `${name} união caixa`,
        width: Math.abs(num(boxMatch[1])),
        depth: Math.abs(num(boxMatch[2])),
        height,
        position: [origin[0], origin[1], round1(z - height / 2)],
        rotation: [0, 0, 0],
      });
      boxes += 1;
      const boolId = uid();
      features.push({
        type: "boolean",
        id: boolId,
        name: `${name} fuse`,
        operation: "fuse",
        targetId: lastSolidId,
        toolId: boxId,
      });
      lastSolidId = boolId;
      unions += 1;
    }

    holes += appendHoles(text, features, lastSolidId, plane, origin, distance);
  } else {
    // --- Simpler primitives: import ALL occurrences ---
    const rectExtrudes = [...text.matchAll(/\.rect\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)\.extrude\(\s*([-+\d.eE]+)\s*\)/g)];
    for (const match of rectExtrudes) {
      const sketchId = uid();
      features.push({
        type: "sketch",
        id: sketchId,
        name: `${name} retângulo`,
        plane,
        origin: [0, 0, 0],
        entities: [
          {
            kind: "rectangle",
            id: uid(),
            centerX: origin[0],
            centerY: origin[1],
            width: Math.abs(num(match[1])),
            height: Math.abs(num(match[2])),
          },
        ],
      });
      const extrudeId = uid();
      const distance = Math.abs(num(match[3]));
      features.push({
        type: "extrude",
        id: extrudeId,
        name: `${name} extrusão`,
        sketchId,
        distance,
        direction: num(match[3]) < 0 ? -1 : 1,
        operation: features.some((f) => f.type === "extrude" || f.type === "box") ? "add" : "new",
      });
      extrudes += 1;
      faces += 1;
      holes += appendHoles(text, features, extrudeId, plane, origin, distance);
    }

    const boxMatches = [...text.matchAll(/\.box\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)/g)];
    // Skip boxes already consumed as union if we had sketch path — here only simple path
    if (rectExtrudes.length === 0) {
      let firstId: string | null = null;
      for (const match of boxMatches) {
        const boxId = uid();
        features.push({
          type: "box",
          id: boxId,
          name: boxes === 0 ? name : `${name} caixa ${boxes + 1}`,
          width: Math.abs(num(match[1])),
          depth: Math.abs(num(match[2])),
          height: Math.abs(num(match[3])),
          position: [origin[0], origin[1], origin[2]],
          rotation: [0, 0, 0],
        });
        boxes += 1;
        if (!firstId) firstId = boxId;
        else {
          const boolId = uid();
          features.push({
            type: "boolean",
            id: boolId,
            name: `${name} fuse`,
            operation: "fuse",
            targetId: firstId,
            toolId: boxId,
          });
          firstId = boolId;
          unions += 1;
        }
      }
      if (firstId) holes += appendHoles(text, features, firstId, plane, origin, Math.abs(num(boxMatches[0]?.[3] ?? "5")));
    }

    const circleExtrudes = [...text.matchAll(/\.circle\(\s*([-+\d.eE]+)\s*\)\.extrude\(\s*([-+\d.eE]+)\s*\)/g)];
    for (const match of circleExtrudes) {
      features.push({
        type: "cylinder",
        id: uid(),
        name: `${name} cilindro`,
        radius: Math.abs(num(match[1])),
        height: Math.abs(num(match[2])),
        position: [origin[0], origin[1], origin[2]],
        rotation: [0, 0, 0],
      });
    }

    const cylinders = [...text.matchAll(/\.cylinder\(\s*([-+\d.eE]+)\s*,\s*([-+\d.eE]+)\s*\)/g)];
    for (const match of cylinders) {
      features.push({
        type: "cylinder",
        id: uid(),
        name: `${name} cilindro`,
        height: Math.abs(num(match[1])),
        radius: Math.abs(num(match[2])),
        position: [origin[0], origin[1], origin[2]],
        rotation: [0, 0, 0],
      });
    }

    const spheres = [...text.matchAll(/\.sphere\(\s*([-+\d.eE]+)\s*\)/g)];
    for (const match of spheres) {
      features.push({
        type: "sphere",
        id: uid(),
        name: `${name} esfera`,
        radius: Math.abs(num(match[1])),
        position: [origin[0], origin[1], origin[2]],
      });
    }
  }

  if (features.length === 0) {
    throw new Error(
      "Nenhum recurso CadQuery/CAD-Recode reconhecido. Use sketch().segment/arc/extrude, .box, .rect().extrude, .circle().extrude, .cylinder ou .sphere.",
    );
  }

  const summary = `Importou ${features.length} recurso(s): ${faces} face(s), ${extrudes} extrusão(ões), ${boxes} caixa(s), ${unions} união(ões), ${holes} furo(s).`;
  return { features, faces, extrudes, unions, holes, boxes, summary };
}

function appendHoles(
  text: string,
  features: Feature[],
  targetId: string,
  plane: PlaneId,
  origin: Vec3,
  depth: number,
): number {
  let count = 0;
  const pushBlocks = [...text.matchAll(/\.pushPoints\(\[(.*?)\]\)\.hole\(\s*([-+\d.eE]+)/gs)];
  if (pushBlocks.length > 0) {
    for (const block of pushBlocks) {
      const diameter = Math.abs(num(block[2]));
      const pairs = [...block[1].matchAll(new RegExp(PAIR, "g"))];
      for (const pair of pairs) {
        features.push({
          type: "hole",
          id: uid(),
          name: "Furo",
          diameter,
          plane,
          origin: [0, 0, 0],
          position: [num(pair[1]), num(pair[2])],
          through: true,
          depth,
          targetId,
        });
        count += 1;
      }
    }
    return count;
  }
  for (const match of text.matchAll(/\.hole\(\s*([-+\d.eE]+)\s*(?:,\s*([-+\d.eE]+)\s*)?\)/g)) {
    features.push({
      type: "hole",
      id: uid(),
      name: "Furo",
      diameter: Math.abs(num(match[1])),
      plane,
      origin: [0, 0, 0],
      position: [origin[0], origin[1]],
      through: true,
      depth,
      targetId,
    });
    count += 1;
  }
  return count;
}

/** Extract each closed sketch face as a polyline (arcs sampled). */
function extractSketchBodies(text: string): [number, number][][] {
  const bodies: [number, number][][] = [];
  // Find sketch()...assemble() or sketch()...close() blocks
  const sketchRe = /\.sketch\(\)([\s\S]*?)(?:\.assemble\(\)|\.finalize\(\))/g;
  let match: RegExpExecArray | null;
  while ((match = sketchRe.exec(text))) {
    const body = match[1];
    // Nested face(w0.sketch()...) — also catch inner sketches via recursive search on full text below
    const loop = parseSketchOps(body);
    if (loop.length >= 3) bodies.push(loop);
  }

  // Also explicit face(w0.sketch()...) contents already covered if we scan all .sketch()
  // Deduplicate nearly identical loops
  return dedupeLoops(bodies);
}

function parseSketchOps(body: string): [number, number][] {
  const points: [number, number][] = [];
  let cursor: [number, number] | null = null;
  for (const op of tokenizeSketchOps(body)) {
    if (op.kind === "close") {
      if (cursor && points.length > 0) {
        const first = points[0];
        if (Math.hypot(cursor[0] - first[0], cursor[1] - first[1]) > 1e-6) points.push([...first]);
      }
      break;
    }
    const pairs = [...op.args.matchAll(new RegExp(PAIR, "g"))].map((p) => [num(p[1]), num(p[2])] as [number, number]);
    if (op.kind === "segment") {
      if (pairs.length >= 2) {
        if (!cursor) {
          points.push(pairs[0]);
          cursor = pairs[0];
        }
        points.push(pairs[1]);
        cursor = pairs[1];
      } else if (pairs.length === 1 && cursor) {
        points.push(pairs[0]);
        cursor = pairs[0];
      }
    } else if (op.kind === "arc") {
      // CadQuery: .arc(mid, end) from current point, or three-point .arc(a,b,c)
      if (pairs.length >= 2 && cursor) {
        const mid = pairs[0];
        const end = pairs[1];
        const sampled = sampleArc(cursor, mid, end, 12);
        for (const p of sampled) points.push(p);
        cursor = end;
      } else if (pairs.length === 3) {
        const [a, b, c] = pairs;
        if (!cursor) {
          points.push(a);
          cursor = a;
        }
        const sampled = sampleArc(a, b, c, 12);
        for (const p of sampled.slice(1)) points.push(p);
        cursor = c;
      } else if (pairs.length === 1 && cursor) {
        points.push(pairs[0]);
        cursor = pairs[0];
      }
    }
  }
  return points;
}

/** Tokenize .segment/.arc/.close with nested parentheses in arguments. */
function tokenizeSketchOps(body: string): { kind: "segment" | "arc" | "close"; args: string }[] {
  const ops: { kind: "segment" | "arc" | "close"; args: string }[] = [];
  const startRe = /\.(segment|arc|close)\(/g;
  let match: RegExpExecArray | null;
  while ((match = startRe.exec(body))) {
    const kind = match[1] as "segment" | "arc" | "close";
    const argsStart = match.index + match[0].length;
    if (kind === "close") {
      ops.push({ kind, args: "" });
      break;
    }
    let depth = 1;
    let i = argsStart;
    for (; i < body.length; i += 1) {
      const ch = body[i];
      if (ch === "(") depth += 1;
      else if (ch === ")") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    ops.push({ kind, args: body.slice(argsStart, i) });
    startRe.lastIndex = i + 1;
  }
  return ops;
}

function loopToLineEntities(loop: [number, number][]): LineEntity[] {
  const entities: LineEntity[] = [];
  if (loop.length < 2) return entities;
  const closed =
    Math.hypot(loop[0][0] - loop[loop.length - 1][0], loop[0][1] - loop[loop.length - 1][1]) < 1e-4
      ? loop.slice(0, -1)
      : loop;
  for (let i = 0; i < closed.length; i += 1) {
    const a = closed[i];
    const b = closed[(i + 1) % closed.length];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) continue;
    entities.push({
      kind: "line",
      id: uid(),
      x1: round1(a[0]),
      y1: round1(a[1]),
      x2: round1(b[0]),
      y2: round1(b[1]),
    });
  }
  return entities;
}

/** Sample circular arc through mid between start and end. */
function sampleArc(start: [number, number], mid: [number, number], end: [number, number], steps: number): [number, number][] {
  const circle = circumcircle(start, mid, end);
  if (!circle) {
    return [start, mid, end];
  }
  const { cx, cy, r } = circle;
  const a0 = Math.atan2(start[1] - cy, start[0] - cx);
  const a1 = Math.atan2(mid[1] - cy, mid[0] - cx);
  const a2 = Math.atan2(end[1] - cy, end[0] - cx);
  // Walk a0 -> a1 -> a2 in consistent direction
  const d01 = deltaAngle(a0, a1);
  const d12 = deltaAngle(a1, a2);
  const sameDir = Math.sign(d01) === Math.sign(d12) || Math.abs(d01) < 1e-6 || Math.abs(d12) < 1e-6;
  let sweep = sameDir ? d01 + d12 : deltaAngle(a0, a2);
  // Prefer the path that passes near mid
  const midSweep = deltaAngle(a0, a2);
  const midAlt = midSweep > 0 ? midSweep - 2 * Math.PI : midSweep + 2 * Math.PI;
  const errMain = arcMidError(cx, cy, r, a0, midSweep, mid);
  const errAlt = arcMidError(cx, cy, r, a0, midAlt, mid);
  sweep = errAlt < errMain ? midAlt : midSweep;

  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const a = a0 + sweep * t;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

function arcMidError(cx: number, cy: number, r: number, a0: number, sweep: number, mid: [number, number]): number {
  const a = a0 + sweep * 0.5;
  const x = cx + r * Math.cos(a);
  const y = cy + r * Math.sin(a);
  return Math.hypot(x - mid[0], y - mid[1]);
}

function circumcircle(
  a: [number, number],
  b: [number, number],
  c: [number, number],
): { cx: number; cy: number; r: number } | null {
  const d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]));
  if (Math.abs(d) < 1e-9) return null;
  const a2 = a[0] * a[0] + a[1] * a[1];
  const b2 = b[0] * b[0] + b[1] * b[1];
  const c2 = c[0] * c[0] + c[1] * c[1];
  const cx = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d;
  const cy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d;
  const r = Math.hypot(a[0] - cx, a[1] - cy);
  return { cx, cy, r };
}

function deltaAngle(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

function dedupeLoops(loops: [number, number][][]): [number, number][][] {
  const out: [number, number][][] = [];
  for (const loop of loops) {
    const key = loop.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(";");
    if (out.some((other) => other.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(";") === key)) continue;
    out.push(loop);
  }
  return out;
}

/** Extract `.union(...)` argument expressions with nested parentheses. */
function extractUnionExpressions(text: string): string[] {
  const out: string[] = [];
  const startRe = /\.union\(/g;
  let match: RegExpExecArray | null;
  while ((match = startRe.exec(text))) {
    const argsStart = match.index + match[0].length;
    let depth = 1;
    let i = argsStart;
    for (; i < text.length; i += 1) {
      if (text[i] === "(") depth += 1;
      else if (text[i] === ")") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    out.push(text.slice(argsStart, i));
    startRe.lastIndex = i + 1;
  }
  return out;
}

function detectPlane(text: string): PlaneId {
  if (/Workplane\(\s*['"]XZ['"]/i.test(text)) return "XZ";
  if (/Workplane\(\s*['"]YZ['"]/i.test(text)) return "YZ";
  return "XY";
}

function detectOrigin(text: string): Vec3 {
  const m = text.match(new RegExp(`origin\\s*=\\s*${TRIPLE}`));
  if (!m) return [0, 0, 0];
  return [num(m[1]), num(m[2]), num(m[3])];
}

function normalizeCode(code: string): string {
  return code.replace(/\r/g, "\n").replace(/\\\n/g, "");
}

function num(value: string): number {
  return Number(value);
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
