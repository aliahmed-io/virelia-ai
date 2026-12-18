import { createServer } from "node:http";
import { createConnection } from "node:net";
import { timingSafeEqual } from "node:crypto";
import { pathToFileURL } from "node:url";

const maxBytes = 10 * 1024 * 1024;

export function scanWithClamd(bytes, { host, port, timeoutMs = 6500 }) {
  return new Promise((resolve) => {
    const socket = createConnection({ host, port });
    const timeout = setTimeout(() => finish("unavailable"), timeoutMs);
    let response = "";
    function finish(result) {
      clearTimeout(timeout);
      socket.destroy();
      resolve(result);
    }
    socket.once("connect", () => {
      const size = Buffer.alloc(4);
      size.writeUInt32BE(bytes.length);
      socket.write("zINSTREAM\0");
      socket.write(size);
      socket.write(bytes);
      socket.write(Buffer.alloc(4));
    });
    socket.on("data", (chunk) => {
      response += chunk.toString("utf8");
      if (response.length > 512) return finish("unavailable");
      if (!response.endsWith("\0")) return;
      if (response === "stream: OK\0") return finish("clean");
      if (/^stream: [^\r\n\0]+ FOUND\0$/.test(response)) return finish("infected");
      finish("unavailable");
    });
    socket.once("error", () => finish("unavailable"));
    socket.once("end", () => finish("unavailable"));
  });
}

export function createScannerServer({ token, scan, maxConcurrent = 4 }) {
  if (!token || token.length < 32) throw new Error("Configure a scanner bearer token with at least 32 characters.");
  const expected = Buffer.from(`Bearer ${token}`);
  let inFlight = 0;
  return createServer({ requestTimeout: 8000, headersTimeout: 5000 }, async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    const authorization = Buffer.from(request.headers.authorization ?? "");
    if (authorization.length !== expected.length || !timingSafeEqual(authorization, expected)) {
      response.writeHead(401, { Connection: "close" }).end();
      return;
    }
    if (request.method !== "POST" || request.url !== "/scan") return response.writeHead(404).end();
    const length = Number(request.headers["content-length"]);
    if (request.headers["content-type"] !== "application/octet-stream" || !Number.isSafeInteger(length) ||
      length < 1 || length > maxBytes) {
      return response.writeHead(400, { Connection: "close" }).end();
    }
    if (inFlight >= maxConcurrent) return response.writeHead(503, { Connection: "close" }).end();
    inFlight++;
    try {
      const chunks = [];
      let received = 0;
      for await (const chunk of request) {
        received += chunk.length;
        if (received > length) return response.writeHead(400, { Connection: "close" }).end();
        chunks.push(chunk);
      }
      if (received !== length) return response.writeHead(400).end();
      const result = await scan(Buffer.concat(chunks, length));
      response.writeHead(result === "clean" ? 204 : result === "infected" ? 422 : 503).end();
    } catch {
      if (!response.destroyed && !response.headersSent) response.writeHead(503).end();
    } finally {
      inFlight--;
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createScannerServer({
    token: process.env.DOCUMENT_SCANNER_TOKEN,
    scan: (bytes) => scanWithClamd(bytes, {
      host: process.env.CLAMD_HOST ?? "127.0.0.1",
      port: Number(process.env.CLAMD_PORT ?? 3310),
    }),
  }).listen(Number(process.env.PORT ?? 8080), process.env.SCANNER_BIND ?? "127.0.0.1");
}
