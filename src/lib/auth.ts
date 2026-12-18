import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { createHmac } from "node:crypto";
import { prisma } from "./prisma";
import { sessionSigningKey } from "./session-secret";
import { adminMfaConfigured, decryptAdminSecret, matchingAuthenticatorStep } from "./admin-mfa";
import { isAccountRole, type AccountRole } from "./account-role";
import { providerLoginKey } from "./provider-login-name";
import { normalizeNationalId } from "./national-id";
import { adminRequiresAuthenticator } from "./admin-auth-policy";

const COOKIE_NAME = "fh_session";
function sessionSecret() {
  const key = sessionSigningKey();
  if (!key) throw new Error("A unique production JWT_SECRET is required");
  return key;
}

async function reserveLoginAttempt(nationalId: string) {
  const key = createHmac("sha256", sessionSecret()).update(`login:${nationalId}`).digest("hex");
  const [attempt] = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "LoginAttempt" ("key", "count", "expiresAt")
      VALUES (${key}, 1, CURRENT_TIMESTAMP + INTERVAL '10 minutes')
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "LoginAttempt"."expiresAt" <= CURRENT_TIMESTAMP THEN 1
        ELSE LEAST("LoginAttempt"."count" + 1, 13) END,
      "expiresAt" = CASE WHEN "LoginAttempt"."expiresAt" <= CURRENT_TIMESTAMP THEN EXCLUDED."expiresAt"
        ELSE "LoginAttempt"."expiresAt" END
    RETURNING "count"
  `;
  return attempt && attempt.count <= 12 ? key : null;
}

export interface SessionPayload {
  userId: string;
  version: number;
  nationalId: string | null;
  fullNameAr: string;
  fullNameEn: string;
  phone: string;
  role: AccountRole;
  providerId: string | null;
  membershipNo: string;
}

interface SessionClaims {
  userId: string;
  role: AccountRole;
  version: number;
  mfa?: true;
}

function sessionAge(role: SessionClaims["role"]) {
  return role === "PATIENT" ? 7 * 24 * 60 * 60 : 8 * 60 * 60;
}

export async function signSessionToken({ userId, role, version, mfa }: SessionClaims): Promise<string> {
  if (role === "ADMIN" && adminRequiresAuthenticator(userId) && mfa !== true) {
    throw new Error("Administrator MFA required");
  }
  return await new SignJWT({ userId, role, version, ...(mfa && { mfa }) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + sessionAge(role))
    .sign(sessionSecret());
}

/**
 * Verify and decode session token
 */
export async function verifySessionToken(token: string): Promise<SessionClaims | null> {
  try {
    const { payload } = await jwtVerify(token, sessionSecret(), { algorithms: ["HS256"] });
    const { userId, role, version, mfa } = payload;
    if (typeof userId !== "string" || !isAccountRole(role) ||
      typeof version !== "number" || !Number.isSafeInteger(version) || version < 0 ||
      (role === "ADMIN" && adminRequiresAuthenticator(userId) &&
        (mfa !== true || !adminMfaConfigured()))) return null;
    return { userId, role, version, ...(mfa === true && { mfa }) };
  } catch {
    return null;
  }
}

/**
 * Authenticate credentials (National ID + Password)
 */
export async function authenticateCredentials(
  identifier: string,
  passwordPlain: string,
  authenticator = "",
  requestedRole?: AccountRole,
): Promise<{ user: { role: SessionClaims["role"] }; token: string } | null> {
  const providerSignIn = requestedRole === "PROVIDER";
  const cleanId = normalizeNationalId(identifier);
  const nameKey = providerLoginKey(identifier);
  const attemptKey = await reserveLoginAttempt(providerSignIn && !/^\d{14}$/.test(cleanId) ? `provider:${nameKey}` : cleanId);
  if (!attemptKey) return null;
  const demoPassword = (cleanId === "10000000000000" && passwordPlain === "Admin@1234") ||
    (cleanId === "29901011234567" && passwordPlain === "Patient@123");
  if (process.env.NODE_ENV === "production" && demoPassword) return null;
  const user = await prisma.user.findFirst({
    where: providerSignIn ? {
      role: "PROVIDER",
      OR: [
        { providerLoginName: nameKey },
        ...(/^\d{14}$/.test(cleanId) ? [{ nationalId: cleanId, providerLoginName: null }] : []),
      ],
    } : { nationalId: cleanId, role: requestedRole ?? { not: "PROVIDER" } },
    select: {
      id: true, role: true, isActive: true, isDeceased: true, passwordHash: true, sessionVersion: true,
      adminMfaSecret: true, providerId: true,
    },
  });

  if (!user || !user.isActive || user.isDeceased || (user.role === "PROVIDER" && !user.providerId)) {
    return null;
  }

  if ((providerSignIn ? providerLoginKey(passwordPlain) === nameKey : passwordPlain === cleanId) ||
      !(await bcrypt.compare(passwordPlain, user.passwordHash))) {
    return null;
  }

  const needsAuthenticator = user.role === "ADMIN" && adminRequiresAuthenticator(user.id);
  if (needsAuthenticator) {
    if (!user.adminMfaSecret || !/^\d{6}$/.test(authenticator)) return null;
    const step = matchingAuthenticatorStep(decryptAdminSecret(user.adminMfaSecret, user.id), authenticator);
    if (step === null) return null;
    const consumed = await prisma.user.updateMany({
      where: {
        id: user.id, role: "ADMIN", isActive: true, isDeceased: false,
        sessionVersion: user.sessionVersion, adminMfaSecret: user.adminMfaSecret,
        OR: [{ adminMfaLastStep: null }, { adminMfaLastStep: { lt: step } }],
      },
      data: { adminMfaLastStep: step },
    });
    if (consumed.count !== 1) return null;
  }
  const token = await signSessionToken({
    userId: user.id,
    role: user.role,
    version: user.sessionVersion,
    ...(needsAuthenticator && { mfa: true }),
  });

  await prisma.loginAttempt.deleteMany({ where: { key: attemptKey } });
  return { user: { role: user.role }, token };
}

/**
 * Set HTTP-only session cookie
 */
export async function setSessionCookie(token: string, role: SessionClaims["role"]) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: sessionAge(role),
  });
}

/**
 * Clear session cookie on logout
 */
export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, "", {
    path: "/", maxAge: 0, httpOnly: true,
    sameSite: "lax", secure: process.env.NODE_ENV === "production",
  });
}

/**
 * Get current session user from request cookies
 */
export async function getCurrentUser(): Promise<SessionPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;
    const session = await verifySessionToken(token);
    if (!session) return null;
    const account = await prisma.user.findUnique({
      where: {
        id: session.userId, role: session.role, isActive: true, isDeceased: false, sessionVersion: session.version,
        ...(session.role === "ADMIN" && adminRequiresAuthenticator(session.userId) && { adminMfaSecret: { not: null } }),
        ...(session.role === "PROVIDER" && { providerId: { not: null } }),
      },
      select: { id: true, role: true, nationalId: true, fullNameAr: true, fullNameEn: true, phone: true, membershipNo: true, providerId: true },
    });
    if (!account) return null;
    const { id, fullNameEn, ...details } = account;
    return { ...details, userId: id, version: session.version, fullNameEn: fullNameEn ?? "" };
  } catch {
    return null;
  }
}
