import { unzipSync, strFromU8 } from "fflate";
import type { ImportedMesh } from "./objImport";

/** Parse a 3MF (ZIP+XML) buffer into a triangle mesh centered on XY and sitting on Z=0. */
export function parse3mf(buffer: ArrayBuffer, fileName = "modelo.3mf"): ImportedMesh {
  const files = unzipSync(new Uint8Array(buffer));
  // Bambu Studio keeps heavy meshes in 3D/Objects/*.model; classic 3MF uses 3D/3dmodel.model.
  const modelEntries = Object.keys(files)
    .filter((name) => /\.model$/i.test(name))
    .sort((a, b) => (files[b]?.length ?? 0) - (files[a]?.length ?? 0));
  if (modelEntries.length === 0) throw new Error("O arquivo 3MF não tem malha (.model).");

  let best: ImportedMesh | null = null;
  let bestTris = -1;
  for (const entry of modelEntries) {
    try {
      const mesh = parse3mfXml(strFromU8(files[entry]), fileName);
      const tris = mesh.indices.length / 3;
      if (tris > bestTris) {
        best = mesh;
        bestTris = tris;
      }
    } catch {
      // Skip empty relationship shells without triangles.
    }
  }
  if (!best) throw new Error("O 3MF não tem vértices ou triângulos válidos.");
  return best;
}

export function parse3mfXml(xml: string, fileName = "modelo.3mf"): ImportedMesh {
  const verts: [number, number, number][] = [];
  const indices: number[] = [];

  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("O XML do 3MF está inválido.");
    for (const node of Array.from(doc.getElementsByTagNameNS("*", "vertex"))) {
      verts.push([Number(node.getAttribute("x")), Number(node.getAttribute("y")), Number(node.getAttribute("z"))]);
    }
    for (const node of Array.from(doc.getElementsByTagNameNS("*", "triangle"))) {
      indices.push(Number(node.getAttribute("v1")), Number(node.getAttribute("v2")), Number(node.getAttribute("v3")));
    }
  } else {
    // Node / Vitest fallback without DOMParser.
    for (const match of xml.matchAll(/<vertex\b[^>]*\bx="([^"]+)"[^>]*\by="([^"]+)"[^>]*\bz="([^"]+)"/gi)) {
      verts.push([Number(match[1]), Number(match[2]), Number(match[3])]);
    }
    for (const match of xml.matchAll(/<triangle\b[^>]*\bv1="([^"]+)"[^>]*\bv2="([^"]+)"[^>]*\bv3="([^"]+)"/gi)) {
      indices.push(Number(match[1]), Number(match[2]), Number(match[3]));
    }
  }

  if (verts.length === 0 || indices.length < 3) {
    throw new Error("O 3MF não tem vértices ou triângulos válidos.");
  }

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const [x, y, z] of verts) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
    maxZ = Math.max(maxZ, z);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const positions: number[] = [];
  for (const [x, y, z] of verts) {
    positions.push(x - cx, y - cy, z - minZ);
  }

  const objectName = xml.match(/<object\b[^>]*\bname="([^"]+)"/i)?.[1];
  const name = objectName || fileName.replace(/\.3mf$/i, "") || "Importado";

  return {
    name,
    positions,
    indices,
    bbox: {
      min: [minX - cx, minY - cy, 0],
      max: [maxX - cx, maxY - cy, maxZ - minZ],
    },
  };
}
