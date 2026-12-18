import { afterEach, expect, it, vi } from "vitest";
import {
  authenticatorSetupKey, decryptAdminSecret, encryptAdminSecret, matchingAuthenticatorStep,
} from "../src/lib/admin-mfa";
import { signSessionToken } from "../src/lib/auth";

afterEach(() => vi.unstubAllEnvs());

it("matches the RFC 6238 SHA-1 reference vectors truncated to six digits", () => {
  const secret = Buffer.from("12345678901234567890");
  expect(matchingAuthenticatorStep(secret, "287082", 59_000)).toBe(1);
  expect(matchingAuthenticatorStep(secret, "081804", 1_111_111_109_000)).toBe(37_037_036);
  expect(matchingAuthenticatorStep(secret, "287082", 121_000)).toBeNull();
  expect(authenticatorSetupKey(Buffer.from("foo"))).toBe("MZXW6");
});

it("encrypts the secret and binds it to the administrator", () => {
  vi.stubEnv("ADMIN_MFA_KEY", "a6".repeat(32));
  const secret = Buffer.alloc(20, 7);
  const encrypted = encryptAdminSecret(secret, "owner");
  expect(decryptAdminSecret(encrypted, "owner")).toEqual(secret);
  expect(encryptAdminSecret(secret, "owner")).not.toBe(encrypted);
  expect(() => decryptAdminSecret(encrypted, "other")).toThrow();
  const changed = Buffer.from(encrypted, "base64url");
  changed[30] = changed[30]! ^ 1;
  expect(() => decryptAdminSecret(changed.toString("base64url"), "owner")).toThrow();
});

it("cannot create a password-only administrator session", async () => {
  await expect(signSessionToken({ userId: "operator", role: "ADMIN", version: 1 }))
    .rejects.toThrow("Administrator MFA required");
});
