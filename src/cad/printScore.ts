/**
 * Printability score 0–100 + overhang hints from meshed bodies.
 */
import type { ProjectFile, RebuildResult } from "./types";
import { inspectPrint, type PrintNote } from "./print";

export type PrintReport = {
  score: number;
  verdict: "ok" | "caution" | "bad";
  label: string;
  notes: PrintNote[];
};

const OVERHANG_DEG = 45;

export function buildPrintReport(
  project: ProjectFile,
  volume: number,
  model?: Pick<RebuildResult, "bodies" | "volume"> | null,
): PrintReport {
  const notes = inspectPrint(project, volume);
  if (model?.bodies?.length) {
    notes.push(...overhangNotes(model.bodies));
  }

  let score = 100;
  for (const note of notes) {
    if (note.level === "warn") score -= 12;
  }
  if (volume <= 0) score = Math.min(score, 20);
  score = Math.max(0, Math.min(100, score));

  const verdict = score >= 75 ? "ok" : score >= 45 ? "caution" : "bad";
  const label =
    verdict === "ok" ? "Pronto para fatiar" : verdict === "caution" ? "Imprimível com cuidado" : "Revise antes de imprimir";

  notes.unshift({
    level: verdict === "ok" ? "ok" : "warn",
    message: `Score de impressão: ${score}/100 — ${label}.`,
  });

  return { score, verdict, label, notes };
}

function overhangNotes(
  bodies: Array<{ positions: Float32Array | number[]; indices: Uint32Array | number[] | Int32Array; name?: string }>,
): PrintNote[] {
  let samples = 0;
  let overhangs = 0;
  const cosLimit = Math.cos((OVERHANG_DEG * Math.PI) / 180);
  for (const body of bodies) {
    const pos = body.positions;
    const idx = body.indices;
    const step = Math.max(1, Math.floor(idx.length / 3 / 4000));
    for (let t = 0; t + 2 < idx.length; t += 3 * step) {
      const i0 = Number(idx[t]) * 3;
      const i1 = Number(idx[t + 1]) * 3;
      const i2 = Number(idx[t + 2]) * 3;
      const ax = Number(pos[i0]);
      const ay = Number(pos[i0 + 1]);
      const az = Number(pos[i0 + 2]);
      const bx = Number(pos[i1]) - ax;
      const by = Number(pos[i1 + 1]) - ay;
      const bz = Number(pos[i1 + 2]) - az;
      const cx = Number(pos[i2]) - ax;
      const cy = Number(pos[i2 + 1]) - ay;
      const cz = Number(pos[i2 + 2]) - az;
      const nx = by * cz - bz * cy;
      const ny = bz * cx - bx * cz;
      const nz = bx * cy - by * cx;
      const len = Math.hypot(nx, ny, nz);
      if (len < 1e-12) continue;
      const nzN = nz / len;
      samples += 1;
      // Facing down more than overhang angle (print bed = +Z up assumed after drop to plate).
      if (nzN < -cosLimit) overhangs += 1;
    }
  }
  if (samples === 0) return [];
  const ratio = overhangs / samples;
  if (ratio > 0.08) {
    return [
      {
        level: "warn",
        message: `Possíveis overhangs > ${OVERHANG_DEG}° em ~${(ratio * 100).toFixed(0)}% das faces amostradas — confira suporte no fatiador.`,
      },
    ];
  }
  return [{ level: "ok", message: `Poucos overhangs agressivos amostrados (< ${(ratio * 100).toFixed(0)}% das faces).` }];
}
