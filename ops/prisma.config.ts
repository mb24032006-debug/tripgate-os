import "dotenv/config";
import { defineConfig } from "prisma/config";
import { directDatabaseUrl } from "./prisma/direct-url.mjs";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set — see .env.example.");
}

// CLI commands (migrate deploy, seeds) use the direct, unpooled connection: DATABASE_URL_UNPOOLED
// (Neon's Vercel integration) or DIRECT_URL when set, otherwise the Neon pooled DATABASE_URL with
// "-pooler" removed from its host (prisma/direct-url.mjs) — pgbouncer's transaction pooling can
// leave the schema engine's advisory lock stuck after a build. The running app keeps using the
// pooled DATABASE_URL (lib/db.ts).
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: directDatabaseUrl(),
  },
});
