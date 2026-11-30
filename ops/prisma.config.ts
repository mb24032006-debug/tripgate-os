import "dotenv/config";
import { defineConfig } from "prisma/config";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set — see .env.example.");
}

// CLI commands (migrate deploy, seeds) prefer the direct, unpooled connection when one is set —
// Neon's Vercel integration exposes it as DATABASE_URL_UNPOOLED — because pgbouncer's transaction
// pooling can interfere with the schema engine's advisory locks during DDL. The running app keeps
// using the pooled DATABASE_URL (lib/db.ts).
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DIRECT_URL || process.env.DATABASE_URL,
  },
});
