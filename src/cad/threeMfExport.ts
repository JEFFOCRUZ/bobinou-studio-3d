/**
 * 3MF writer from triangle meshes (ZIP + model XML + Bambu/Orca AMS metadata).
 * Ideas from Gridfinity Label Generator / GiastQ bicolor 3MF.
 */
import { zipSync, strToU8 } from "fflate";

export type MeshPart = {
  name?: string;
  positions: Float32Array | number[];
  indices: Uint32Array | number[] | Int32Array;
  /** 1-based extruder / AMS slot (Bambu Studio / Orca). */
  extruder?: number;
};

export type Write3mfOptions = {
  modelName?: string;
  /** Assign sequential AMS slots when parts omit extruder (default true for 2+ parts). */
  amsSlots?: boolean;
};

export function write3mf(parts: MeshPart[], modelNameOrOpts: string | Write3mfOptions = "bobinou"): Uint8Array {
  const opts: Write3mfOptions = typeof modelNameOrOpts === "string" ? { modelName: modelNameOrOpts } : modelNameOrOpts;
  const modelName = opts.modelName || "bobinou";
  const amsSlots = opts.amsSlots !== false;

  if (parts.length === 0) throw new Error("Não há malha para exportar em 3MF.");
  const objectsXml: string[] = [];
  const buildItems: string[] = [];
  const settingsObjects: string[] = [];
  let objectId = 1;
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    const positions = part.positions;
    const indices = part.indices;
    const verts: string[] = [];
    for (let i = 0; i + 2 < positions.length; i += 3) {
      verts.push(`<vertex x="${fmt(positions[i])}" y="${fmt(positions[i + 1])}" z="${fmt(positions[i + 2])}" />`);
    }
    const tris: string[] = [];
    for (let i = 0; i + 2 < indices.length; i += 3) {
      tris.push(`<triangle v1="${indices[i]}" v2="${indices[i + 1]}" v3="${indices[i + 2]}" />`);
    }
    if (verts.length === 0 || tris.length === 0) continue;
    const name = part.name || `body-${objectId}`;
    objectsXml.push(`<object id="${objectId}" name="${escapeXml(name)}" type="model">
  <mesh>
    <vertices>
      ${verts.join("\n      ")}
    </vertices>
    <triangles>
      ${tris.join("\n      ")}
    </triangles>
  </mesh>
</object>`);
    buildItems.push(`<item objectid="${objectId}" />`);
    const extruder = part.extruder ?? (amsSlots && parts.length > 1 ? (index % 16) + 1 : 1);
    settingsObjects.push(`    <object id="${objectId}" name="${escapeXml(name)}">
      <metadata key="extruder" value="${extruder}"/>
    </object>`);
    objectId += 1;
  }
  if (objectsXml.length === 0) throw new Error("A malha exportada está vazia.");

  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06">
  <metadata name="Application">BOBINOU STUDIO CAD</metadata>
  <metadata name="Title">${escapeXml(modelName)}</metadata>
  <resources>
    ${objectsXml.join("\n    ")}
  </resources>
  <build>
    ${buildItems.join("\n    ")}
  </build>
</model>
`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
  <Default Extension="config" ContentType="application/octet-stream"/>
</Types>
`;

  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
  <Relationship Target="/Metadata/model_settings.config" Id="rel1" Type="http://schemas.bambulab.com/package/2021/relationships/modelsettings"/>
</Relationships>
`;

  const modelSettings = `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <object id="0" name="${escapeXml(modelName)}">
    <metadata key="extruder" value="1"/>
${settingsObjects.join("\n")}
  </object>
</config>
`;

  return zipSync(
    {
      "[Content_Types].xml": strToU8(contentTypes),
      "_rels/.rels": strToU8(rels),
      "3D/3dmodel.model": strToU8(modelXml),
      "Metadata/model_settings.config": strToU8(modelSettings),
    },
    { level: 6 },
  );
}

function fmt(n: number): string {
  return Number(n.toFixed(4)).toString();
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
}
