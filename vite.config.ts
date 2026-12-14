import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

/** Dev-only /api/sculta-ai using GROQ_API_KEY or GEMINI_API_KEY from the environment. */
function scultaAiDevApi(): Plugin {
  return {
    name: "sculta-ai-dev-api",
    configureServer(server) {
      server.middlewares.use("/api/sculta-ai", (req, res, next) => {
        if (req.method === "OPTIONS") {
          res.statusCode = 204;
          res.end();
          return;
        }
        if (req.method !== "POST") {
          next();
          return;
        }
        const site = req.headers["sec-fetch-site"];
        if (typeof site === "string" && site !== "same-origin" && site !== "none") {
          res.statusCode = 403;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: "Cross-site request blocked" }));
          return;
        }

        const chunks: Buffer[] = [];
        let total = 0;
        const maxBody = 256 * 1024;
        req.on("data", (chunk) => {
          total += chunk.length;
          if (total > maxBody) {
            res.statusCode = 413;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ error: "Corpo da requisição muito grande" }));
            req.destroy();
            return;
          }
          chunks.push(Buffer.from(chunk));
        });
        req.on("end", () => {
          void (async () => {
            try {
              if (res.writableEnded) return;
              // @ts-expect-error local ESM API handler without types
              const { default: handler } = await import("./api/sculta-ai.mjs");
              const raw = Buffer.concat(chunks).toString("utf8");
              const body = raw ? JSON.parse(raw) : {};
              const fakeReq = {
                method: "POST",
                headers: req.headers,
                body,
              };
              const fakeRes = {
                statusCode: 200,
                status(code: number) {
                  this.statusCode = code;
                  return this;
                },
                json(payload: unknown) {
                  res.statusCode = this.statusCode;
                  res.setHeader("content-type", "application/json");
                  res.end(JSON.stringify(payload));
                },
                end() {
                  res.statusCode = this.statusCode;
                  res.end();
                },
              };
              await handler(fakeReq, fakeRes);
            } catch (error) {
              res.statusCode = 500;
              res.setHeader("content-type", "application/json");
              res.end(
                JSON.stringify({
                  error: error instanceof Error ? error.message : "Erro no middleware Sculta AI",
                }),
              );
            }
          })();
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), scultaAiDevApi()],
  optimizeDeps: {
    exclude: ["replicad", "replicad-opencascadejs", "sculta-3d"],
  },
  assetsInclude: ["**/*.wasm"],
  worker: {
    format: "es",
  },
  server: {
    host: "0.0.0.0",
    port: 4317,
    strictPort: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 4317,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 120000,
    hookTimeout: 120000,
  },
});
