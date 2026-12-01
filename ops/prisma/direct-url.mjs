// The direct (unpooled) connection string for CLI work — `prisma migrate deploy` and the stale-lock
// guard below. Neon's pooled hosts end in "-pooler" (ep-xxx-pooler.region.aws.neon.tech); the same
// credentials reach the database directly on ep-xxx.region.aws.neon.tech. Schema changes must not go
// through pgbouncer: its transaction pooling hands the migration's session-level advisory lock to a
// shared server connection, where it can stay held after the build ends and block every later
// migration (Prisma error P1002 "timed out trying to acquire a postgres advisory lock").
export function directDatabaseUrl(env = process.env) {
  const explicit = env.DATABASE_URL_UNPOOLED || env.DIRECT_URL;
  if (explicit) return explicit;
  const pooled = env.DATABASE_URL;
  if (!pooled) return undefined;
  try {
    const u = new URL(pooled);
    if (!/-pooler\./.test(u.hostname)) return pooled;
    u.hostname = u.hostname.replace(/-pooler\./, ".");
    u.searchParams.delete("pgbouncer");
    return u.toString();
  } catch {
    return pooled;
  }
}
