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

console.log("[prisma] Applying tracked production migrations before build.");
execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["prisma", "migrate", "deploy"], {
  stdio: "inherit",
});
