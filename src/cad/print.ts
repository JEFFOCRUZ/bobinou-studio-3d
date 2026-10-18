import type { ProjectFile } from "./types";

export type PrintNote = { level: "ok" | "warn"; message: string };

const MIN_HOLE_MM = 2;
const MIN_WALL_MM = 1.2;
const NOZZLE_MM = 0.4;
const MIN_FEATURE_MM = NOZZLE_MM * 2;
/** Typical keyring / jump-ring clearance. */
const MIN_KEYRING_HOLE_MM = 3.5;
const MAX_BED_HINT_MM = 220;

export function inspectPrint(project: ProjectFile, volume: number): PrintNote[] {
  const notes: PrintNote[] = [];
  if (volume <= 0) notes.push({ level: "warn", message: "Não há volume para imprimir." });
  else notes.push({ level: "ok", message: `Volume do sólido: ${volume.toFixed(1)} mm³.` });

  const holes = project.features.filter((feature) => feature.type === "hole" && !feature.suppressed);
  const small = holes.filter((feature) => feature.type === "hole" && feature.diameter < MIN_HOLE_MM);
  const tinyNozzle = holes.filter((feature) => feature.type === "hole" && feature.diameter < MIN_FEATURE_MM);
  const tightRing = holes.filter(
    (feature) => feature.type === "hole" && feature.diameter >= MIN_HOLE_MM && feature.diameter < MIN_KEYRING_HOLE_MM,
  );
  if (tinyNozzle.length > 0) {
    notes.push({
      level: "warn",
      message: `${tinyNozzle.length} furo(s) menor(es) que 2× o bico (${MIN_FEATURE_MM} mm com bico ${NOZZLE_MM} mm).`,
    });
  } else if (small.length > 0) {
    notes.push({ level: "warn", message: `${small.length} furo(s) menor(es) que ${MIN_HOLE_MM} mm.` });
  } else if (holes.length > 0) {
    notes.push({ level: "ok", message: "Os furos cadastrados estão acima de 2 mm." });
  }
  if (tightRing.length > 0) {
    notes.push({
      level: "warn",
      message: `Furo de argola < ${MIN_KEYRING_HOLE_MM} mm — pode ficar justo demais para chaveiro.`,
    });
  }

  const thinShell = project.features.some(
    (feature) => feature.type === "shell" && !feature.suppressed && feature.thickness < MIN_WALL_MM,
  );
  const thinExtrude = project.features.some(
    (feature) => feature.type === "extrude" && !feature.suppressed && feature.distance < MIN_WALL_MM,
  );
  const thinBox = project.features.some(
    (feature) =>
      feature.type === "box" &&
      !feature.suppressed &&
      Math.min(feature.width, feature.depth, feature.height) < MIN_WALL_MM,
  );
  if (thinShell || thinExtrude || thinBox) {
    notes.push({ level: "warn", message: `Há parede ou extrusão menor que ${MIN_WALL_MM} mm.` });
  } else {
    notes.push({ level: "ok", message: "Nenhuma extrusão ou casca abaixo de 1,2 mm." });
  }

  const thinFillets = project.features.filter(
    (feature) => feature.type === "fillet" && !feature.suppressed && feature.radius < NOZZLE_MM,
  );
  if (thinFillets.length > 0) {
    notes.push({
      level: "warn",
      message: `${thinFillets.length} filete(s) com raio menor que o bico (${NOZZLE_MM} mm) — pode desaparecer na impressão.`,
    });
  }

  const thinLetters = project.features.filter(
    (feature) => feature.type === "text" && !feature.suppressed && feature.depth < NOZZLE_MM,
  );
  if (thinLetters.length > 0) {
    notes.push({
      level: "warn",
      message: `Relevo de texto < ${NOZZLE_MM} mm — pode não sair limpo na impressão.`,
    });
  }

  const dualSlice = project.features.some(
    (feature) => feature.type === "slice" && !feature.suppressed && feature.keep === "both",
  );
  if (dualSlice) {
    notes.push({
      level: "ok",
      message: "Peça dividida em 2 corpos — exporte 3MF para AMS/MMU (base + letras).",
    });
  }

  const sketches = project.features.filter((feature) => feature.type === "sketch" && !feature.suppressed);
  for (const sketch of sketches) {
    if (sketch.type !== "sketch") continue;
    for (const entity of sketch.entities) {
      if (entity.kind === "rectangle") {
        if (entity.width > MAX_BED_HINT_MM || entity.height > MAX_BED_HINT_MM) {
          notes.push({
            level: "warn",
            message: `Contorno ${entity.width.toFixed(0)}×${entity.height.toFixed(0)} mm — confira se cabe na mesa do fatiador.`,
          });
        }
      }
    }
  }

  notes.push({
    level: "ok",
    message: `Referência de bico: ${NOZZLE_MM} mm. Exporte STL (uma cor) ou 3MF (multi-corpo) para o fatiador.`,
  });
  return notes;
}
