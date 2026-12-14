/// <reference lib="webworker" />
import {
  evalPipe,
  exportMesh,
  loadSculta,
  type ScultaExportFormat,
  type ScultaObservation,
} from "sculta-3d";
import scultaWasmUrl from "sculta-3d/sculta.wasm?url";

export type ScultaWorkerRequest =
  | { id: number; type: "ping" }
  | { id: number; type: "eval"; script: string }
  | { id: number; type: "export"; script: string; format: ScultaExportFormat; scene?: boolean };

export type ScultaWorkerResponse =
  | { id: number; ok: true; type: "ping"; version: string }
  | {
      id: number;
      ok: true;
      type: "eval";
      text: string;
      observation: ScultaObservation;
      stl: ArrayBuffer;
    }
  | { id: number; ok: true; type: "export"; format: string; bytes: ArrayBuffer }
  | { id: number; ok: false; error: string };

let ready: Promise<void> | null = null;

function ensureEngine() {
  if (!ready) {
    ready = loadSculta(scultaWasmUrl).then(() => undefined);
  }
  return ready;
}

function ensureUnits(script: string) {
  const trimmed = script.trim();
  if (!trimmed) throw new Error("Cole um script Sculta-Pipe antes de executar.");
  if (/units\s*\(/i.test(trimmed)) return trimmed;
  return `units("mm")\n${trimmed}`;
}

self.onmessage = async (event: MessageEvent<ScultaWorkerRequest>) => {
  const request = event.data;
  try {
    await ensureEngine();
    if (request.type === "ping") {
      const response: ScultaWorkerResponse = { id: request.id, ok: true, type: "ping", version: "sculta-3d" };
      self.postMessage(response);
      return;
    }

    const script = ensureUnits(request.script);

    if (request.type === "eval") {
      const observation = await evalPipe(script, { strict: true, unit: "mm", wasm: scultaWasmUrl });
      if (!observation.ok) {
        throw new Error(observation.text || "Avaliação Sculta falhou.");
      }
      if (observation.boolean_approximate) {
        throw new Error(
          "Booleano aproximado rejeitado em modo estrito. Ajuste a geometria (sobreposição/altura do corte) e tente de novo.",
        );
      }
      for (const part of Object.values(observation.parts)) {
        if (!part.watertight || part.non_manifold_edges > 0) {
          throw new Error(
            `Geometria inválida: WT=${part.watertight ? "ok" : "fail"} NM=${part.non_manifold_edges}.`,
          );
        }
      }
      const stl = await exportMesh(script, "stl", { strict: true, unit: "mm", scene: true, wasm: scultaWasmUrl });
      const buffer = stl.buffer.slice(stl.byteOffset, stl.byteOffset + stl.byteLength);
      const response: ScultaWorkerResponse = {
        id: request.id,
        ok: true,
        type: "eval",
        text: observation.text,
        observation,
        stl: buffer,
      };
      self.postMessage(response, [buffer]);
      return;
    }

    if (request.type === "export") {
      const bytes = await exportMesh(script, request.format, {
        strict: true,
        unit: "mm",
        scene: request.scene ?? true,
        wasm: scultaWasmUrl,
      });
      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const response: ScultaWorkerResponse = {
        id: request.id,
        ok: true,
        type: "export",
        format: request.format,
        bytes: buffer,
      };
      self.postMessage(response, [buffer]);
    }
  } catch (error) {
    const response: ScultaWorkerResponse = {
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
    self.postMessage(response);
  }
};
