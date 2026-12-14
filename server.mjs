import { createServer } from "node:http";
import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import handler from "./api/sculta-ai.mjs";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const distDir = join(__dirname, "dist");
const port = Number(process.env.PORT || 4317);
const MAX_BODY_BYTES = 256 * 1024;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json; charset=utf-8",
};

function sendJson(res, status, payload) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      const error = new Error("BODY_TOO_LARGE");
      error.code = "BODY_TOO_LARGE";
      throw error;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  return JSON.parse(raw);
}

function safeFilePath(urlPath) {
  const decoded = decodeURIComponent((urlPath || "/").split("?")[0] || "/");
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\//, "");
  const full = normalize(join(distDir, relative));
  if (!full.startsWith(distDir)) return null;
  return full;
}

function serveFile(res, filePath) {
  const type = MIME[extname(filePath).toLowerCase()] || "application/octet-stream";
  const headers = { "content-type": type };
  if (extname(filePath).toLowerCase() === ".wasm") {
    headers["cache-control"] = "public, max-age=31536000, immutable";
  }
  res.writeHead(200, headers);
  createReadStream(filePath).pipe(res);
}

const server = createServer((req, res) => {
  void (async () => {
    try {
      const url = req.url || "/";
      if (url.startsWith("/api/sculta-ai")) {
        if (req.method === "OPTIONS") {
          res.writeHead(204);
          res.end();
          return;
        }
        if (req.method !== "POST") {
          sendJson(res, 405, { error: "Method not allowed" });
          return;
        }
        let body = {};
        try {
          body = await readJsonBody(req);
        } catch (error) {
          if (error && error.code === "BODY_TOO_LARGE") {
            sendJson(res, 413, { error: "Corpo da requisição muito grande" });
            return;
          }
          sendJson(res, 400, { error: "JSON inválido" });
          return;
        }
        const fakeReq = { method: "POST", headers: req.headers, body };
        const fakeRes = {
          statusCode: 200,
          status(code) {
            this.statusCode = code;
            return this;
          },
          json(payload) {
            sendJson(res, this.statusCode, payload);
          },
          end() {
            res.writeHead(this.statusCode);
            res.end();
          },
        };
        await handler(fakeReq, fakeRes);
        return;
      }

      let filePath = safeFilePath(url);
      if (filePath && existsSync(filePath) && statSync(filePath).isFile()) {
        serveFile(res, filePath);
        return;
      }

      const indexPath = join(distDir, "index.html");
      if (existsSync(indexPath)) {
        serveFile(res, indexPath);
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (error) {
      sendJson(res, 500, {
        error: error instanceof Error ? error.message : "Erro no servidor",
      });
    }
  })();
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Bobinou Studio listening on http://127.0.0.1:${port}`);
});
