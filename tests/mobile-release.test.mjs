import assert from "node:assert/strict";
import test from "node:test";
import { releaseSettings, verifyReleaseOrigin } from "../native/check-release-origin.mjs";

const origin = "https://family.example.test";

test("requires explicit release values and an HTTPS origin", () => {
  const settings = { APP_SERVER_URL: origin, APP_VERSION: "1.0.1", APP_BUILD_NUMBER: "2" };
  assert.deepEqual(releaseSettings(settings), { origin, version: "1.0.1", build: "2" });
  assert.throws(() => releaseSettings({ ...settings, APP_SERVER_URL: origin + "/en" }));
  assert.throws(() => releaseSettings({ ...settings, APP_BUILD_NUMBER: "" }));
});

test("verifies both directories and records redirects", async () => {
  const visited = [];
  await verifyReleaseOrigin(origin, async (url) => {
    visited.push(url.pathname);
    if (url.pathname === "/api/health") return Response.json({ status: "ok" });
    if (url.pathname.endsWith("/directory")) return new Response(null);
    return Response.redirect(origin + url.pathname.replace("portal", "login"), 307);
  });
  assert.deepEqual(visited, ["/api/health", "/ar/directory", "/ar/portal", "/en/directory", "/en/portal"]);
});

test("rejects external login gates and unavailable backends", async () => {
  await assert.rejects(verifyReleaseOrigin(origin, async () => Response.redirect("https://vercel.com/login")), /outside/);
  await assert.rejects(verifyReleaseOrigin(origin, async () => Response.json({ status: "unavailable" }, { status: 503 })), /503/);
});
