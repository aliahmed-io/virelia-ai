const developmentSecret = "local-development-only-session-key";
const publicExampleSecret = "family-health-super-secure-jwt-secret-key-32chars-minimum-2025";

export function sessionSigningKey() {
  const secret = process.env.FAMILY_HEALTH_JWT_SECRET || process.env.JWT_SECRET;
  const encoder = new TextEncoder();
  if (process.env.NODE_ENV !== "production") return encoder.encode(secret || developmentSecret);
  if (!secret || secret === developmentSecret || secret === publicExampleSecret) return null;
  const key = encoder.encode(secret);
  return key.length >= 32 ? key : null;
}
