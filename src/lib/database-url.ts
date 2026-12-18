export function databaseUrl() {
  return process.env.FAMILY_HEALTH_DATABASE_URL || process.env.DATABASE_URL;
}

export function directDatabaseUrl() {
  return process.env.FAMILY_HEALTH_DATABASE_URL_UNPOOLED || databaseUrl();
}
