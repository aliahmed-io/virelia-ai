export function adminRequiresAuthenticator(userId: string) {
  return !userId || userId !== process.env.ADMIN_PASSWORD_ONLY_USER_ID;
}

export function adminPasswordOnlyConfigured() {
  return Boolean(process.env.ADMIN_PASSWORD_ONLY_USER_ID);
}
