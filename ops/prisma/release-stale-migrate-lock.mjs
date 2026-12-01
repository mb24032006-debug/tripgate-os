// Runs before `prisma migrate deploy` on Vercel. Prisma serialises migrations with a Postgres
// advisory lock (key 72707369). If a build was killed while holding it through a pooled connection,
// the lock stays attached to an idle server session and every later deploy fails with P1002.
// This releases only that case: a session holding the migration lock that has been *idle* for more
// than STALE_LOCK_MINUTES (default 2). A migration actually running is never idle that long, so it
// is never touched. Any problem here is logged and the build continues — migrate deploy then
// reports the real state.
import pg from "pg";
import { directDatabaseUrl } from "./direct-url.mjs";

const PRISMA_MIGRATE_LOCK = 72707369;
const minutes = Number(process.env.STALE_LOCK_MINUTES ?? 2);

const url = directDatabaseUrl();
if (!url) {
  console.log("[migrate-lock] No DATABASE_URL — skipped.");
  process.exit(0);
}

const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
try {
  await client.connect();
  const { rows } = await client.query(
    `SELECT a.pid, a.state, round(extract(epoch FROM now() - a.state_change)) AS idle_seconds
       FROM pg_locks l
       JOIN pg_stat_activity a ON a.pid = l.pid
      WHERE l.locktype = 'advisory' AND l.granted
        AND l.classid = 0 AND l.objid = $1 AND l.objsubid = 1
        AND a.pid <> pg_backend_pid()
        AND a.state = 'idle'
        AND a.state_change < now() - make_interval(mins => $2)`,
    [PRISMA_MIGRATE_LOCK, minutes],
  );
  if (rows.length === 0) {
    console.log("[migrate-lock] No stale migration lock.");
  } else {
    for (const r of rows) {
      const { rows: t } = await client.query("SELECT pg_terminate_backend($1) AS ok", [r.pid]);
      console.log(`[migrate-lock] Released stale migration lock held by idle session ${r.pid} (idle ${r.idle_seconds}s): ${t[0]?.ok ? "ok" : "not permitted"}`);
    }
  }
} catch (e) {
  console.warn("[migrate-lock] Check skipped:", e instanceof Error ? e.message : e);
} finally {
  await client.end().catch(() => {});
}
