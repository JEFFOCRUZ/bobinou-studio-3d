import { createRequire } from "node:module";
import opencascade from "replicad-opencascadejs";
import { setOC } from "replicad";

let started: Promise<void> | null = null;

export function initKernel(): Promise<void> {
  started ??= (async () => {
    const require = createRequire(import.meta.url);
    const wasmPath = require.resolve("replicad-opencascadejs/wasm");
    const oc = await opencascade({ locateFile: () => wasmPath });
    setOC(oc);
  })();
  return started;
}
