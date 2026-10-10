import data from "./chaveiro-personalizado.json" with { type: "json" };
import { asBakedMesh } from "./types";

export const CHAVEIRO_PERSONALIZADO_MESH = asBakedMesh(data);
