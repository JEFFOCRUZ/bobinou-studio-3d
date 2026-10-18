import type { ProjectFile } from "./types";

export type PrintNote = { level: "ok" | "warn"; message: string };

const MIN_HOLE_MM = 2;
const MIN_WALL_MM = 1.2;
const NOZZLE_MM = 0.4;
const MIN_FEATURE_MM = NOZZLE_MM * 2;

export function inspectPrint(project: ProjectFile, volume: number): PrintNote[] {
  const notes: PrintNote[] = [];
  if (volume <= 0) notes.push({ level: "warn", message: "Não há volume para imprimir." });
  else notes.push({ level: "ok", message: `Volume do sólido: ${volume.toFixed(1)} mm³.` });

  const holes = project.features.filter((feature) => feature.type === "hole" && !feature.suppressed);
  const small = holes.filter((feature) => feature.type === "hole" && feature.diameter < MIN_HOLE_MM);
  const tinyNozzle = holes.filter((feature) => feature.type === "hole" && feature.diameter < MIN_FEATURE_MM);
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

  notes.push({
    level: "ok",
    message: `Referência de bico: ${NOZZLE_MM} mm. Isto não fatia o modelo — exporte STL ou 3MF para o fatiador.`,
  });
  return notes;
}
