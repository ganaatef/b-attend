import { execFileSync } from "node:child_process";

const migrationsEnabled = process.env.RUN_PRISMA_MIGRATIONS === "true";

if (!migrationsEnabled) {
  console.log("[prisma] Production migrations are disabled for this build.");
  process.exit(0);
}

// On Vercel, only the Production environment may migrate. Preview and
// development builds skip even if RUN_PRISMA_MIGRATIONS was set there by
// mistake, so a branch preview can never change the production schema.
if (process.env.VERCEL && process.env.VERCEL_ENV !== "production") {
  console.log(`[prisma] Skipping migrations: Vercel environment is ${process.env.VERCEL_ENV || "unknown"}, not production.`);
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  throw new Error("RUN_PRISMA_MIGRATIONS=true requires DATABASE_URL");
}

// prisma migrate deploy holds a Postgres advisory lock for the whole run.
// Through a transaction pooler (PgBouncer, Neon "-pooler" hosts) the unlock
// can land on a different server connection, leaving the lock stuck and the
// next deploy failing with a lock timeout. So migrate over a direct
// connection: DATABASE_URL_UNPOOLED (set by the Neon integration), then
// DIRECT_URL, then the Neon pooled host with "-pooler" removed.
function directDatabaseUrl() {
  for (const name of ["DATABASE_URL_UNPOOLED", "DIRECT_URL"]) {
    if (process.env[name]) return { url: process.env[name], source: name };
  }
  try {
    const url = new URL(process.env.DATABASE_URL);
    if (url.hostname.includes("-pooler.")) {
      url.hostname = url.hostname.replace("-pooler.", ".");
      url.searchParams.delete("pgbouncer");
      return { url: url.toString(), source: "DATABASE_URL without -pooler" };
    }
  } catch {
    // Not a parseable URL: fall through and use it as is.
  }
  return { url: process.env.DATABASE_URL, source: "DATABASE_URL" };
}

const direct = directDatabaseUrl();
console.log(`[prisma] Applying tracked production migrations before build (connection: ${direct.source}).`);
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["prisma", "migrate", "deploy"], {
  stdio: "inherit",
  env: { ...process.env, DATABASE_URL: direct.url },
});
