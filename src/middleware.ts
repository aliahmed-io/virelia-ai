import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";
import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { sessionSigningKey } from "./lib/session-secret";
import { accountHome, isAccountRole } from "./lib/account-role";
import { adminRequiresAuthenticator } from "./lib/admin-auth-policy";

const intlMiddleware = createMiddleware(routing);

function redirectWithinSite(request: NextRequest, path: string, returnTo?: string) {
  // Self-hosted proxies may expose the internal server address in request.url.
  // Vercel supplies the deployment origin, including for preview deployments.
  const configured = process.env.VERCEL ? undefined : process.env.NEXT_PUBLIC_APP_URL;
  const publicUrl = configured && URL.canParse(configured) ? new URL(configured) : null;
  const origin = publicUrl?.protocol === "https:" && !publicUrl.username && !publicUrl.password
    ? publicUrl.origin
    : request.url;
  const url = new URL(path, origin);
  if (returnTo) url.searchParams.set("redirect", returnTo);
  return NextResponse.redirect(url);
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Extract locale prefix if present
  const segments = pathname.split("/");
  const maybeLocale = segments[1];
  const locale =
    maybeLocale && routing.locales.includes(maybeLocale as "ar" | "en")
      ? maybeLocale
      : routing.defaultLocale;

  const pathWithoutLocale = segments.slice(2).join("/");

  // Route protection
  const section = pathWithoutLocale.split("/")[0];
  const requiredRole = section === "admin" ? "ADMIN"
    : section === "portal" ? "PATIENT"
    : section === "provider" ? "PROVIDER"
    : null;

  if (requiredRole) {
    const token = request.cookies.get("fh_session")?.value;

    if (!token) {
      return redirectWithinSite(request, `/${locale}/login`, pathname);
    }

    try {
      const key = sessionSigningKey();
      if (!key) throw new Error("A unique production JWT_SECRET is required");
      const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
      if (typeof payload.version !== "number") throw new Error("Expired session format");
      const role = payload.role;
      if (!isAccountRole(role)) throw new Error("Invalid session role");
      if (role === "ADMIN" && (typeof payload.userId !== "string" ||
          (adminRequiresAuthenticator(payload.userId) && payload.mfa !== true))) {
        throw new Error("Administrator MFA required");
      }

      if (role !== requiredRole) {
        return redirectWithinSite(request, accountHome(locale, role));
      }
    } catch {
      const res = redirectWithinSite(request, `/${locale}/login`);
      res.cookies.delete("fh_session");
      return res;
    }
  }

  return intlMiddleware(request);
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
