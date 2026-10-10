import data from "./pacifico.json" with { type: "json" };
import { asBakedMesh } from "./types";

export const PACIFICO_MESH = asBakedMesh(data);
