/** Parse a Wavefront OBJ into a triangle mesh (positions + indices). */

export type ImportedMesh = {
  name: string;
  positions: number[];
  indices: number[];
  bbox: { min: [number, number, number]; max: [number, number, number] };
};

export function parseObj(source: string, fileName = "modelo.obj"): ImportedMesh {
  const positions: number[] = [];
  const indices: number[] = [];
  const verts: [number, number, number][] = [];
  let name = fileName.replace(/\.obj$/i, "") || "Importado";

  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    if (parts[0] === "o" || parts[0] === "g") {
      if (parts[1]) name = parts.slice(1).join(" ");
    } else if (parts[0] === "v" && parts.length >= 4) {
      verts.push([Number(parts[1]), Number(parts[2]), Number(parts[3])]);
    } else if (parts[0] === "f" && parts.length >= 4) {
      const face: number[] = [];
      for (let i = 1; i < parts.length; i += 1) {
        const token = parts[i].split("/")[0];
        const index = Number(token);
        if (!Number.isFinite(index) || index === 0) continue;
        face.push(index > 0 ? index - 1 : verts.length + index);
      }
      for (let i = 1; i + 1 < face.length; i += 1) {
        indices.push(face[0], face[i], face[i + 1]);
      }
    }
  }

  if (verts.length === 0 || indices.length < 3) {
    throw new Error("O arquivo OBJ não tem vértices ou faces válidas.");
  }

  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const [x, y, z] of verts) {
    min[0] = Math.min(min[0], x);
    min[1] = Math.min(min[1], y);
    min[2] = Math.min(min[2], z);
    max[0] = Math.max(max[0], x);
    max[1] = Math.max(max[1], y);
    max[2] = Math.max(max[2], z);
  }

  // Center on XY, sit on Z=0 for the print bed.
  const cx = (min[0] + max[0]) / 2;
  const cy = (min[1] + max[1]) / 2;
  const cz = min[2];
  for (const [x, y, z] of verts) {
    positions.push(x - cx, y - cy, z - cz);
  }

  const shiftedMin: [number, number, number] = [min[0] - cx, min[1] - cy, 0];
  const shiftedMax: [number, number, number] = [max[0] - cx, max[1] - cy, max[2] - cz];

  return { name, positions, indices, bbox: { min: shiftedMin, max: shiftedMax } };
}

export function meshNormals(positions: number[], indices: number[]): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3;
    const b = indices[i + 1] * 3;
    const c = indices[i + 2] * 3;
    const ax = positions[a];
    const ay = positions[a + 1];
    const az = positions[a + 2];
    const bx = positions[b];
    const by = positions[b + 1];
    const bz = positions[b + 2];
    const cx = positions[c];
    const cy = positions[c + 1];
    const cz = positions[c + 2];
    const ux = bx - ax;
    const uy = by - ay;
    const uz = bz - az;
    const vx = cx - ax;
    const vy = cy - ay;
    const vz = cz - az;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    for (const base of [a, b, c]) {
      normals[base] += nx;
      normals[base + 1] += ny;
      normals[base + 2] += nz;
    }
  }
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  return normals;
}

export function transformMesh(
  positions: number[],
  translation: [number, number, number],
  rotationDegrees: [number, number, number],
  scale = 1,
): number[] {
  const [rx, ry, rz] = rotationDegrees.map((deg) => (deg * Math.PI) / 180) as [number, number, number];
  const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
  const out = new Array<number>(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    let x = positions[i] * s;
    let y = positions[i + 1] * s;
    let z = positions[i + 2] * s;
    if (rz) {
      const c = Math.cos(rz);
      const sn = Math.sin(rz);
      const nx = x * c - y * sn;
      const ny = x * sn + y * c;
      x = nx;
      y = ny;
    }
    if (ry) {
      const c = Math.cos(ry);
      const sn = Math.sin(ry);
      const nx = x * c + z * sn;
      const nz = -x * sn + z * c;
      x = nx;
      z = nz;
    }
    if (rx) {
      const c = Math.cos(rx);
      const sn = Math.sin(rx);
      const ny = y * c - z * sn;
      const nz = y * sn + z * c;
      y = ny;
      z = nz;
    }
    out[i] = x + translation[0];
    out[i + 1] = y + translation[1];
    out[i + 2] = z + translation[2];
  }
  return out;
}

export function meshVolumeEstimate(positions: number[], indices: number[]): number {
  let volume = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] * 3;
    const b = indices[i + 1] * 3;
    const c = indices[i + 2] * 3;
    const ax = positions[a];
    const ay = positions[a + 1];
    const az = positions[a + 2];
    const bx = positions[b];
    const by = positions[b + 1];
    const bz = positions[b + 2];
    const cx = positions[c];
    const cy = positions[c + 1];
    const cz = positions[c + 2];
    volume += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return Math.abs(volume) / 6;
}
