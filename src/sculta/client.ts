import type { ScultaExportFormat, ScultaObservation } from "sculta-3d";
import type { ScultaWorkerRequest, ScultaWorkerResponse } from "./worker/sculta.worker";

type Pending = {
  resolve: (value: ScultaWorkerResponse) => void;
  reject: (error: Error) => void;
};

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL("./worker/sculta.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<ScultaWorkerResponse>) => {
      const response = event.data;
      const slot = pending.get(response.id);
      if (!slot) return;
      pending.delete(response.id);
      slot.resolve(response);
    };
    worker.onerror = (event) => {
      const error = new Error(event.message || "Falha no worker Sculta.");
      for (const [id, slot] of pending) {
        pending.delete(id);
        slot.reject(error);
      }
    };
  }
  return worker;
}

function call(request: ScultaWorkerRequest): Promise<ScultaWorkerResponse> {
  return new Promise((resolve, reject) => {
    pending.set(request.id, { resolve, reject });
    getWorker().postMessage(request);
  });
}

export type ScultaEvalResult = {
  text: string;
  observation: ScultaObservation;
  stl: ArrayBuffer;
};

export async function scultaPing(): Promise<string> {
  const id = nextId++;
  const response = await call({ id, type: "ping" });
  if (!response.ok || response.type !== "ping") throw new Error(response.ok ? "Resposta inesperada." : response.error);
  return response.version;
}

export async function scultaEval(script: string): Promise<ScultaEvalResult> {
  const id = nextId++;
  const response = await call({ id, type: "eval", script });
  if (!response.ok || response.type !== "eval") throw new Error(response.ok ? "Resposta inesperada." : response.error);
  return { text: response.text, observation: response.observation, stl: response.stl };
}

export async function scultaExport(script: string, format: ScultaExportFormat): Promise<ArrayBuffer> {
  const id = nextId++;
  const response = await call({ id, type: "export", script, format, scene: true });
  if (!response.ok || response.type !== "export") throw new Error(response.ok ? "Resposta inesperada." : response.error);
  return response.bytes;
}
