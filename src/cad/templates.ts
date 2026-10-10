import { uid } from "./id";
import type { Feature } from "./types";

export type TemplateId = "keychain" | "frame";

export function templateFeatures(kind: TemplateId): Feature[] {
  if (kind === "keychain") return keychain();
  return frame();
}

export function templateName(kind: TemplateId): string {
  return kind === "keychain" ? "Chaveiro" : "Quadro";
}

function keychain(): Feature[] {
  const sketchId = uid();
  const extrudeId = uid();
  return [
    {
      type: "sketch",
      id: sketchId,
      name: "Chapa do chaveiro",
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: 0, centerY: 0, width: 70, height: 28 }],
    },
    {
      type: "extrude",
      id: extrudeId,
      name: "Extrusão",
      sketchId,
      distance: 4,
      direction: 1,
      operation: "new",
    },
    {
      type: "hole",
      id: uid(),
      name: "Furo da argola",
      diameter: 5,
      plane: "XY",
      origin: [0, 0, 0],
      position: [26, 0],
      through: true,
      depth: 4,
      targetId: extrudeId,
    },
  ];
}

function frame(): Feature[] {
  const outerId = uid();
  const innerId = uid();
  const bodyId = uid();
  return [
    {
      type: "sketch",
      id: outerId,
      name: "Contorno do quadro",
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: 0, centerY: 0, width: 160, height: 110 }],
    },
    {
      type: "extrude",
      id: bodyId,
      name: "Espessura",
      sketchId: outerId,
      distance: 10,
      direction: 1,
      operation: "new",
    },
    {
      type: "sketch",
      id: innerId,
      name: "Vão do quadro",
      plane: "XY",
      origin: [0, 0, 0],
      entities: [{ kind: "rectangle", id: uid(), centerX: 0, centerY: 0, width: 132, height: 82 }],
    },
    {
      type: "extrude",
      id: uid(),
      name: "Abertura",
      sketchId: innerId,
      distance: 10,
      direction: 1,
      operation: "cut",
      targetId: bodyId,
    },
  ];
}
