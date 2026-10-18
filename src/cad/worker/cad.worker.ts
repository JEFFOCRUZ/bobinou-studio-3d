import opencascade from "replicad-opencascadejs";
import wasmUrl from "replicad-opencascadejs/wasm?url";
import { setOC } from "replicad";
import { meshProject, prepareStepImports, projectToSTEP, projectToSTL } from "../kernel/rebuild";
import { write3mf } from "../threeMfExport";
import type { ProjectFile, RebuildResult } from "../types";

type Request =
  | { id: number; type: "rebuild"; project: ProjectFile }
  | { id: number; type: "stl"; project: ProjectFile }
  | { id: number; type: "step"; project: ProjectFile }
  | { id: number; type: "3mf"; project: ProjectFile };

let ready: Promise<void> | null = null;

function init(): Promise<void> {
  ready ??= opencascade({ locateFile: () => wasmUrl }).then((oc) => {
    setOC(oc);
  });
  return ready;
}

function transfersFor(result: RebuildResult): Transferable[] {
  return result.bodies.flatMap((body) => [body.positions.buffer, body.normals.buffer, body.indices.buffer, body.edgePositions.buffer, body.edgeIds.buffer]);
}

async function handle(request: Request): Promise<void> {
  await init();
  await prepareStepImports(request.project);
  if (request.type === "rebuild") {
    const result = meshProject(request.project);
    self.postMessage({ id: request.id, type: "rebuild", result }, { transfer: transfersFor(result) });
    return;
  }
  if (request.type === "stl") {
    const bytes = await projectToSTL(request.project);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    self.postMessage({ id: request.id, type: "stl", buffer }, { transfer: [buffer] });
    return;
  }
  if (request.type === "3mf") {
    const meshed = meshProject(request.project);
    if (meshed.bodies.length === 0) throw new Error("Não há malha para exportar em 3MF.");
    const bytes = write3mf(
      meshed.bodies.map((body, index) => ({
        name: body.name || (index === 0 ? "Base" : index === 1 ? "Letras" : `Corpo ${index + 1}`),
        positions: body.positions,
        indices: body.indices,
        extruder: (index % 16) + 1,
      })),
      { modelName: request.project.name, amsSlots: true },
    );
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    self.postMessage({ id: request.id, type: "3mf", buffer }, { transfer: [buffer] });
    return;
  }
  const bytes = await projectToSTEP(request.project);
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  self.postMessage({ id: request.id, type: "step", buffer }, { transfer: [buffer] });
}

const queue: Request[] = [];
let pumping = false;

async function pump(): Promise<void> {
  if (pumping) return;
  pumping = true;
  while (queue.length > 0) {
    const rebuilds = queue.filter((item) => item.type === "rebuild");
    const next = queue.shift();
    if (!next) break;
    if (next.type === "rebuild" && rebuilds.length > 1 && next !== rebuilds[rebuilds.length - 1]) {
      self.postMessage({ id: next.id, type: "stale" });
      continue;
    }
    try {
      await handle(next);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Falha no kernel geométrico.";
      self.postMessage({ id: next.id, type: "error", message });
    }
  }
  pumping = false;
}

self.onmessage = (event: MessageEvent<Request>) => {
  queue.push(event.data);
  void pump();
};

void init()
  .then(() => self.postMessage({ type: "ready" }))
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "Não foi possível carregar o OpenCascade.";
    self.postMessage({ type: "init-error", message });
  });
