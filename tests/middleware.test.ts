import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "../src/middleware";

vi.mock("next-intl/middleware", () => ({ default: () => () => new Response(null) }));
vi.mock("../src/i18n/routing", () => ({ routing: { defaultLocale: "ar", locales: ["ar", "en"] } }));

describe("Protected page redirects through a reverse proxy", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://family.example.test");
    vi.stubEnv("VERCEL", "");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("redirects a signed-out patient to the configured public origin", async () => {
    const request = new NextRequest("https://localhost:3152/ar/portal");
    const response = await middleware(request);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://family.example.test/ar/login?redirect=%2Far%2Fportal");
  });

  it("clears an invalid cookie and stays on the current origin", async () => {
    const request = new NextRequest("https://localhost:3152/en/admin", {
      headers: { cookie: "fh_session=invalid-token" },
    });
    const response = await middleware(request);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://family.example.test/en/login");
    expect(response.headers.get("set-cookie")).toContain("fh_session=;");
  });

  it("reads the deployment origin on Vercel previews", async () => {
    vi.stubEnv("VERCEL", "1");
    const response = await middleware(new NextRequest("https://preview.example.test/en/portal"));
    expect(response.headers.get("location")).toBe("https://preview.example.test/en/login?redirect=%2Fen%2Fportal");
  });
});
