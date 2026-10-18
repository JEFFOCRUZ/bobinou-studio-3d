import type { Feature } from "./types";
import { entityLabel } from "./sketch";

function trim(value: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(value);
}

export function featureLabel(feature: Feature): string {
  switch (feature.type) {
    case "sketch":
      return feature.name;
    case "extrude":
      return `Extrusão ${trim(feature.distance)} mm`;
    case "hole":
      return `Furo Ø${trim(feature.diameter)}`;
    case "box":
      return `Cubo ${trim(feature.width)} × ${trim(feature.depth)} × ${trim(feature.height)}`;
    case "cylinder":
      return `Cilindro Ø${trim(feature.radius * 2)} × ${trim(feature.height)}`;
    case "sphere":
      return `Esfera Ø${trim(feature.radius * 2)}`;
    case "boolean":
      return feature.operation === "fuse" ? "União" : feature.operation === "cut" ? "Subtração" : "Interseção";
    case "transform":
      return "Mover / girar";
    case "fillet":
      return feature.anchor ? `Borda ${trim(feature.radius)} mm` : `Bordas ${trim(feature.radius)} mm`;
    case "chamfer":
      return feature.anchor ? `Chanfro ${trim(feature.distance)} mm` : `Chanfros ${trim(feature.distance)} mm`;
    case "revolve":
      return `Revolução ${trim(feature.angle)}°`;
    case "mirror":
      return `Espelho ${feature.plane}`;
    case "pattern":
      return `Padrão ${feature.count} × ${trim(feature.spacing)} mm`;
    case "circular-pattern":
      return `Padrão circular ${feature.count}`;
    case "loft":
      return "Loft";
    case "shell":
      return `Casca ${trim(feature.thickness)} mm`;
    case "text":
      return feature.border && feature.border > 0
        ? `Texto “${feature.text}” + borda ${trim(feature.border)} mm`
        : `Texto “${feature.text}”`;
    case "slice":
      return `Corte Z ${trim(feature.height)} mm (${feature.keep === "both" ? "dividir" : feature.keep === "below" ? "baixo" : "cima"})`;
    case "mesh-import":
      return feature.name || "Malha importada";
    case "step-import":
      return feature.name || "STEP importado";
  }
}

export { entityLabel };
