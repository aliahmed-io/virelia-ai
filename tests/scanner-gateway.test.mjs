import { after, before, test } from "node:test";
import { createServer } from "node:net";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createScannerServer, scanWithClamd } from "../scanner/server.mjs";

const token = "test-only-bearer-token-2eda-90ab-dbec";
const daemon = createServer((socket) => {
  let request = Buffer.alloc(0);
  socket.on("data", (part) => {
    request = Buffer.concat([request, part]);
    if (request.length < 17) return;
    const length = request.readUInt32BE(10);
    if (request.length < length + 18) return;
    assert.equal(request.subarray(0, 10).toString(), "zINSTREAM\0");
    assert.equal(request.readUInt32BE(14 + length), 0);
    const body = request.subarray(14, length + 14).toString();
    if (body === "stall") return;
    const verdict = body === "blocked" ? "stream: Fixture FOUND" :
      body === "engine error" ? "stream: Size limit ERROR" : "stream: OK";
    socket.end(`${verdict}\0`);
  });
});
const gateway = createScannerServer({
  token,
  scan: (bytes) => scanWithClamd(bytes, { host: "127.0.0.1", port: daemon.address().port, timeoutMs: 200 }),
});
let url;
before(async () => {
  daemon.listen(0, "127.0.0.1");
  await once(daemon, "listening");
  gateway.listen(0, "127.0.0.1");
  await once(gateway, "listening");
  url = `http://127.0.0.1:${gateway.address().port}/scan`;
});
after(async () => {
  await Promise.all([gateway, daemon].map((server) => new Promise((resolve) => server.close(resolve))));
});

const request = (body, bearer = token) => fetch(url, {
  method: "POST", body,
  headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/octet-stream" },
});
test("gateway requires authentication and reports clean, infected, error, and timeout distinctly", async () => {
  assert.equal((await request("clean", "bad token")).status, 401);
  assert.equal((await request("clean")).status, 204);
  assert.equal((await request("blocked")).status, 422);
  assert.equal((await request("engine error")).status, 503);
  assert.equal((await request("stall")).status, 503);
});
