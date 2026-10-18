import type { ProjectFile, RebuildResult } from "../types";

type Status = { phase: "loading" | "ready" | "error"; message?: string; startedAt?: number };

type Response =
  | { id: number; type: "rebuild"; result: RebuildResult }
  | { id: number; type: "stl"; buffer: ArrayBuffer }
  | { id: number; type: "step"; buffer: ArrayBuffer }
  | { id: number; type: "3mf"; buffer: ArrayBuffer }
  | { id: number; type: "error"; message: string }
  | { id: number; type: "stale" }
  | { type: "ready" }
  | { type: "init-error"; message: string };

type Waiter = {
  resolve: (value: Response) => void;
  reject: (error: Error) => void;
};

/** First WASM compile can take a while on slow CPUs (~22 MB). */
const INIT_TIMEOUT_MS = 90_000;

class KernelClient {
  private worker: Worker;
  private seq = 1;
  private pending = new Map<number, Waiter>();
  private readyPromise: Promise<void>;
  private markReady!: () => void;
  private failReady!: (error: Error) => void;
  private settled = false;
  status: Status = { phase: "loading", startedAt: Date.now() };
  private listeners = new Set<(status: Status) => void>();

  constructor() {
    this.worker = new Worker(new URL("./cad.worker.ts", import.meta.url), { type: "module" });
    this.readyPromise = new Promise((resolve, reject) => {
      this.markReady = () => {
        if (this.settled) return;
        this.settled = true;
        resolve();
      };
      this.failReady = (error) => {
        if (this.settled) return;
        this.settled = true;
        reject(error);
      };
    });
    this.worker.onmessage = (event: MessageEvent<Response>) => this.onMessage(event.data);
    this.worker.onerror = (event) => {
      const message = event.message || "O worker do kernel geométrico falhou ao iniciar.";
      this.setStatus({ phase: "error", message });
      this.failReady(new Error(message));
    };
    this.worker.onmessageerror = () => {
      const message = "O worker do kernel enviou uma mensagem inválida.";
      this.setStatus({ phase: "error", message });
      this.failReady(new Error(message));
    };
    window.setTimeout(() => {
      if (this.settled || this.status.phase !== "loading") return;
      const message =
        "O OpenCascade demorou demais para carregar (~22 MB WASM). Recarregue a página ou verifique a rede.";
      this.setStatus({ phase: "error", message });
      this.failReady(new Error(message));
    }, INIT_TIMEOUT_MS);
  }

  onStatus(listener: (status: Status) => void): () => void {
    this.listeners.add(listener);
    listener(this.status);
    return () => this.listeners.delete(listener);
  }

  private setStatus(status: Status): void {
    this.status = { ...status, startedAt: status.startedAt ?? this.status.startedAt };
    for (const listener of this.listeners) listener(this.status);
  }

  private onMessage(data: Response): void {
    if (data.type === "ready") {
      this.setStatus({ phase: "ready" });
      this.markReady();
      return;
    }
    if (data.type === "init-error") {
      const error = new Error(data.message);
      this.setStatus({ phase: "error", message: data.message });
      this.failReady(error);
      return;
    }
    if (!("id" in data)) return;
    const waiter = this.pending.get(data.id);
    if (!waiter) return;
    this.pending.delete(data.id);
    if (data.type === "error") waiter.reject(new Error(data.message));
    else if (data.type === "stale") waiter.reject(new Error("stale"));
    else waiter.resolve(data);
  }

  private request(message: { type: "rebuild" | "stl" | "step" | "3mf"; project: ProjectFile }): Promise<Response> {
    const id = this.seq;
    this.seq += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...message, id });
    });
  }

  async rebuild(project: ProjectFile): Promise<RebuildResult> {
    await this.readyPromise;
    const response = await this.request({ type: "rebuild", project });
    if (response.type !== "rebuild") throw new Error("Resposta inválida do kernel.");
    return response.result;
  }

  async exportSTL(project: ProjectFile): Promise<ArrayBuffer> {
    await this.readyPromise;
    const response = await this.request({ type: "stl", project });
    if (response.type !== "stl") throw new Error("Resposta inválida do kernel.");
    return response.buffer;
  }

  async exportSTEP(project: ProjectFile): Promise<ArrayBuffer> {
    await this.readyPromise;
    const response = await this.request({ type: "step", project });
    if (response.type !== "step") throw new Error("Resposta inválida do kernel.");
    return response.buffer;
  }

  async export3MF(project: ProjectFile): Promise<ArrayBuffer> {
    await this.readyPromise;
    const response = await this.request({ type: "3mf", project });
    if (response.type !== "3mf") throw new Error("Resposta inválida do kernel.");
    return response.buffer;
  }
}

let client: KernelClient | null = null;

export function getKernel(): KernelClient {
  client ??= new KernelClient();
  return client;
}
