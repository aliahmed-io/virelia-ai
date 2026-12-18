import { describe, it, expect, vi } from "vitest";
import { signSessionToken, verifySessionToken } from "../src/lib/auth";
import { sessionSigningKey } from "../src/lib/session-secret";

describe("Authentication JWT Utility Tests", () => {
  it("successfully signs and verifies a valid session payload", async () => {
    const payload = {
      userId: "test-user-id",
      nationalId: "29901011234567",
      fullNameAr: "أحمد علي إبراهيم",
      fullNameEn: "Ahmed Ali Ibrahim",
      phone: "+201012345678",
      role: "PATIENT" as const,
      version: 1,
      membershipNo: "FH-2025-001122",
    };

    const token = await signSessionToken(payload);
    expect(typeof token).toBe("string");
    expect(token.length).toBeGreaterThan(20);

    const decoded = await verifySessionToken(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.userId).toBe(payload.userId);
    expect(decoded).not.toHaveProperty("nationalId");
    expect(decoded?.role).toBe("PATIENT");
    expect(decoded?.version).toBe(1);
  });

  it("returns null for an invalid or tampered token", async () => {
    const invalidToken = "invalid.token.structure";
    const result = await verifySessionToken(invalidToken);
    expect(result).toBeNull();
  });

  it("allows a password-only session for the configured administrator only", async () => {
    const owner = { userId: "owner", role: "ADMIN" as const, version: 3 };
    try {
      vi.stubEnv("ADMIN_PASSWORD_ONLY_USER_ID", owner.userId);
      const token = await signSessionToken(owner);
      await expect(verifySessionToken(token)).resolves.toEqual(owner);
      await expect(signSessionToken({ ...owner, userId: "other-admin" })).rejects.toThrow("Administrator MFA required");
      vi.stubEnv("ADMIN_PASSWORD_ONLY_USER_ID", "");
      await expect(verifySessionToken(token)).resolves.toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("rejects the old published key in production and accepts the configured replacement", () => {
    try {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("JWT_SECRET", "family-health-super-secure-jwt-secret-key-32chars-minimum-2025");
      vi.stubEnv("FAMILY_HEALTH_JWT_SECRET", "");
      expect(sessionSigningKey()).toBeNull();
      vi.stubEnv("FAMILY_HEALTH_JWT_SECRET", "test-only-random-production-configuration-key");
      expect(sessionSigningKey()).not.toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
