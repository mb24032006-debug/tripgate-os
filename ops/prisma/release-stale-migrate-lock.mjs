// Runs before `prisma migrate deploy` on Vercel. Prisma serialises migrations with a Postgres
// advisory lock (key 72707369). If a build was killed while holding it through a pooled connection,
// the lock stays attached to an idle server session and every later deploy fails with P1002.
// This releases only that case: a session holding the migration lock that has been *idle* for more
// than STALE_LOCK_MINUTES (default 2), or whose session is over 10 minutes old. A migration actually
// running is never idle that long nor that old, so it is never touched. Any problem here is logged and the build continues — migrate deploy then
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
  // Every session holding or waiting for the migration lock, for the build log.
  const { rows } = await client.query(
    `SELECT l.pid, l.granted, a.usename, a.application_name, a.state, a.wait_event_type,
            round(extract(epoch FROM now() - a.state_change)) AS state_seconds,
            round(extract(epoch FROM now() - a.backend_start)) AS age_seconds,
            left(regexp_replace(coalesce(a.query, ''), '\\s+', ' ', 'g'), 80) AS query
       FROM pg_locks l
       LEFT JOIN pg_stat_activity a ON a.pid = l.pid
      WHERE l.locktype = 'advisory' AND l.classid = 0 AND l.objid = $1 AND l.objsubid = 1
        AND l.pid <> pg_backend_pid()`,
    [PRISMA_MIGRATE_LOCK],
  );
  if (rows.length === 0) console.log("[migrate-lock] Migration lock is free.");
  for (const r of rows) {
    console.log(
      `[migrate-lock] pid ${r.pid} ${r.granted ? "HOLDS" : "waits for"} the lock — user ${r.usename ?? "?"}, app "${r.application_name ?? ""}", ` +
        `state ${r.state ?? "?"} for ${r.state_seconds ?? "?"}s, session age ${r.age_seconds ?? "?"}s, last query: ${r.query || "?"}`,
    );
  }
  // Stale = holds the lock and has been idle for > STALE_LOCK_MINUTES, or has held a session for
  // more than 10 minutes (a migrate deploy takes seconds; anything older is a leftover).
  const stale = rows.filter(
    (r) => r.granted && ((r.state === "idle" && Number(r.state_seconds) > minutes * 60) || Number(r.age_seconds) > 600),
  );
  for (const r of stale) {
    const { rows: t } = await client.query("SELECT pg_terminate_backend($1) AS ok", [r.pid]);
    console.log(`[migrate-lock] Released stale migration lock held by session ${r.pid}: ${t[0]?.ok ? "ok" : "not permitted"}`);
  }
  if (rows.some((r) => r.granted) && stale.length === 0) console.log("[migrate-lock] Lock holder looks active — left alone.");
} catch (e) {
  console.warn("[migrate-lock] Check skipped:", e instanceof Error ? e.message : e);
} finally {
  await client.end().catch(() => {});
}
