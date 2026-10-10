import { parse } from "opentype.js";
import fontUrl from "./fonts/Lato-Regular.ttf?url";

export type CadFont = {
  getPath: (
    text: string,
    x: number,
    y: number,
    fontSize: number,
  ) => { commands: Array<{ type: string; x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number }> };
};

type Loop = [number, number][];

let loading: Promise<CadFont> | null = null;

export function loadCadFont(): Promise<CadFont> {
  loading ??= fetch(fontUrl)
    .then((response) => response.arrayBuffer())
    .then((buffer) => parse(buffer) as CadFont);
  return loading;
}

export type TextProfiles = { outers: Loop[]; holes: Loop[] };

export function textProfiles(source: CadFont, text: string, size: number, position: [number, number]): TextProfiles {
  const path = source.getPath(text.trim(), 0, 0, size);
  const loops = contours(path.commands);
  if (loops.length === 0) return { outers: [], holes: [] };
  const centered = centerLoops(loops, position).filter((loop) => Math.abs(signedArea(loop)) >= 0.01);
  const outers: Loop[] = [];
  const holes: Loop[] = [];
  for (const loop of centered) {
    const containers = centered.filter((other) => other !== loop && pointInLoop(loop[0], other));
    if (containers.length % 2 === 0) outers.push(loop);
    else holes.push(loop);
  }
  return { outers, holes };
}

function contours(commands: Array<{ type: string; x?: number; y?: number; x1?: number; y1?: number; x2?: number; y2?: number }>): Loop[] {
  const loops: Loop[] = [];
  let current: Loop = [];
  let cursor: [number, number] = [0, 0];
  for (const command of commands) {
    if (command.type === "M") {
      if (current.length > 2) loops.push(current);
      cursor = point(command.x, command.y);
      current = [cursor];
    } else if (command.type === "L") {
      cursor = point(command.x, command.y);
      current.push(cursor);
    } else if (command.type === "Q") {
      const control: [number, number] = [command.x1 ?? cursor[0], -(command.y1 ?? 0)];
      const end = point(command.x, command.y);
      current.push(...sampleQuadratic(cursor, control, end, 6));
      cursor = end;
    } else if (command.type === "C") {
      const c1: [number, number] = [command.x1 ?? cursor[0], -(command.y1 ?? 0)];
      const c2: [number, number] = [command.x2 ?? cursor[0], -(command.y2 ?? 0)];
      const end = point(command.x, command.y);
      current.push(...sampleCubic(cursor, c1, c2, end, 8));
      cursor = end;
    } else if (command.type === "Z" && current.length > 2) {
      loops.push(current);
      current = [];
    }
  }
  if (current.length > 2) loops.push(current);
  return loops;
}

function point(x: number | undefined, y: number | undefined): [number, number] {
  return [x ?? 0, -(y ?? 0)];
}

function sampleQuadratic(a: [number, number], b: [number, number], c: [number, number], steps: number): Loop {
  const points: Loop = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const mt = 1 - t;
    points.push([mt * mt * a[0] + 2 * mt * t * b[0] + t * t * c[0], mt * mt * a[1] + 2 * mt * t * b[1] + t * t * c[1]]);
  }
  return points;
}

function sampleCubic(a: [number, number], b: [number, number], c: [number, number], d: [number, number], steps: number): Loop {
  const points: Loop = [];
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    const mt = 1 - t;
    points.push([
      mt * mt * mt * a[0] + 3 * mt * mt * t * b[0] + 3 * mt * t * t * c[0] + t * t * t * d[0],
      mt * mt * mt * a[1] + 3 * mt * mt * t * b[1] + 3 * mt * t * t * c[1] + t * t * t * d[1],
    ]);
  }
  return points;
}

function signedArea(loop: Loop): number {
  let area = 0;
  for (let i = 0; i < loop.length; i += 1) {
    const [x1, y1] = loop[i];
    const [x2, y2] = loop[(i + 1) % loop.length];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
}

function centerLoops(loops: Loop[], position: [number, number]): Loop[] {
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
  const dx = position[0] - (minX + maxX) / 2;
  const dy = position[1] - (minY + maxY) / 2;
  return loops.map((loop) => loop.map(([x, y]) => [x + dx, y + dy]));
}

export function pointInLoop(point: [number, number], loop: Loop): boolean {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i, i += 1) {
    const [xi, yi] = loop[i];
    const [xj, yj] = loop[j];
    const intersect = yi > point[1] !== yj > point[1] && point[0] < ((xj - xi) * (point[1] - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}
