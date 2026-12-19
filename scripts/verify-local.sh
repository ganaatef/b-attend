#!/usr/bin/env bash
# Runs the same gates as .github/workflows/ci.yml, on your own machine.
# GitHub Actions is not used for this project for now, so run this before
# every merge to main and before every production release.
#
#   npm run verify
#
# Database-backed tests (tenant isolation, authorization) need a throwaway
# PostgreSQL database. Never point this at the production database:
#
#   TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/battend_test npm run verify
set -uo pipefail

cd "$(dirname "$0")/.."

failed=()
step() {
  local name="$1"; shift
  printf '\n=== %s\n' "$name"
  if "$@"; then
    printf -- '--- %s: PASS\n' "$name"
  else
    printf -- '--- %s: FAIL\n' "$name"
    failed+=("$name")
  fi
}

# Build-time placeholders, same as CI. They are never used to reach a database.
export DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy"
export SESSION_SECRET="local-verify-secret-for-build-only-32chars!!"
export NEXT_PUBLIC_DEMO_MODE="true"
export RUN_PRISMA_MIGRATIONS="false"
unset VERCEL

step "Install locked dependencies" npm ci --no-audit --no-fund
step "Prisma validate" npx prisma validate
step "Prisma generate" npx prisma generate
step "TypeScript" npm run typecheck
step "Lint" npm run lint
step "Arabic/English parity" npm run i18n:check
step "Unit tests" npm test
step "Production dependency audit (high)" npm audit --omit=dev --audit-level=high
step "Production build" npm run build
step "Vercel-style build" env VERCEL=1 npm run build

if [ -n "${TEST_DATABASE_URL:-}" ]; then
  test_db_host="$(node -e 'try { console.log(new URL(process.argv[1]).hostname) } catch { console.log("") }' "$TEST_DATABASE_URL")"
  case "$test_db_host" in
    localhost|127.0.0.1|::1|\[::1\]) ok_host=1 ;;
    *) ok_host=0 ;;
  esac
  if [ "$ok_host" != 1 ] && [ "${ALLOW_REMOTE_TEST_DB:-}" != "1" ]; then
    echo
    echo "TEST_DATABASE_URL is not on localhost. Refusing, so a real database is never migrated by mistake."
    echo "If it really is a throwaway database, rerun with ALLOW_REMOTE_TEST_DB=1."
    failed+=("Database-backed tests (refused)")
  else
    export DATABASE_URL="$TEST_DATABASE_URL"
    export DIRECT_URL="$TEST_DATABASE_URL"
    export SESSION_SECRET="local-runtime-secret-for-tests-only-32chars!!"
    step "Apply migrations to the test database" npx prisma migrate deploy
    step "Database-backed authorization and isolation tests" npx vitest run --config vitest.runtime.config.ts
  fi
else
  echo
  echo "Skipped database-backed tests: set TEST_DATABASE_URL to a throwaway local PostgreSQL to run them."
fi

echo
if [ ${#failed[@]} -eq 0 ]; then
  echo "ALL CHECKS PASSED"
  exit 0
fi
echo "FAILED: ${failed[*]}"
exit 1
