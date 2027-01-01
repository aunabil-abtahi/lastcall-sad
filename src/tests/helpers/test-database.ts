/**
 * The database suites create and delete rows, so they run only against a database set aside for
 * tests. They never read .env.local, which points at the live project.
 */
const LIVE_PROJECT_REF = "mpzoiijcsmocyksurcer";

export function resolveTestDatabaseUrl(
  env: Record<string, string | undefined> = process.env
): string | null {
  const url = env.TEST_DATABASE_URL?.trim();
  if (!url) return null;
  if (url.includes(LIVE_PROJECT_REF)) {
    throw new Error("TEST_DATABASE_URL points at the live LastCall database. Use a separate one.");
  }
  return url;
}

/** Points lib/db at the test database, or at nothing. Call it before the first query. */
export function connectTestDatabase(suite: string): boolean {
  const url = resolveTestDatabaseUrl();
  if (!url) {
    delete process.env.DATABASE_URL;
    console.warn(`[${suite}] SKIPPED: set TEST_DATABASE_URL to a separate test database to run it.`);
    return false;
  }
  process.env.DATABASE_URL = url;
  return true;
}
