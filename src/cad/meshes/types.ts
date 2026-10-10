export type BakedMesh = {
  name: string;
  unit: string;
  size: [number, number, number];
  positions: number[];
  indices: number[];
};

export function asBakedMesh(data: {
  name: string;
  unit: string;
  size: number[];
  positions: number[];
  indices: number[];
}): BakedMesh {
  return {
    name: data.name,
    unit: data.unit,
    size: [data.size[0], data.size[1], data.size[2]],
    positions: data.positions,
    indices: data.indices,
  };
}
