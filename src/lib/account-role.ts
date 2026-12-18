export type AccountRole = "ADMIN" | "PATIENT" | "PROVIDER";

export function isAccountRole(role: unknown): role is AccountRole {
  return role === "ADMIN" || role === "PATIENT" || role === "PROVIDER";
}

export function accountHome(locale: string, role: AccountRole) {
  const path = { ADMIN: "admin", PATIENT: "portal", PROVIDER: "provider" };
  return `/${locale}/${path[role]}`;
}
