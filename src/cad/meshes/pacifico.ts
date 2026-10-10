import data from "./pacifico.json" with { type: "json" };

export type BakedMesh = {
  name: string;
  unit: string;
  size: [number, number, number];
  positions: number[];
  indices: number[];
};

export const PACIFICO_MESH: BakedMesh = {
  name: data.name,
  unit: data.unit,
  size: [data.size[0], data.size[1], data.size[2]],
  positions: data.positions,
  indices: data.indices,
};
