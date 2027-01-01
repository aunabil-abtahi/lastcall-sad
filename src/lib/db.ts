import { Pool, types, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

// Parse PostgreSQL INT8 (BIGINT) and NUMERIC cleanly as JavaScript numbers.
// All LastCall IDs and BDT minor-unit amounts fit comfortably inside Number.MAX_SAFE_INTEGER.
types.setTypeParser(20, (val: string) => parseInt(val, 10));
types.setTypeParser(1700, (val: string) => parseFloat(val));

export class DatabaseNotConfiguredError extends Error {
  public readonly statusCode = 503;
  public readonly code = "DATABASE_NOT_CONFIGURED";

  constructor(
    message = "DATABASE_URL is not configured. Set DATABASE_URL in src/.env.local or Vercel environment variables."
  ) {
    super(message);
    this.name = "DatabaseNotConfiguredError";
  }
}

declare global {
  var __lastcallPgPool: Pool | undefined;
}

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(url && url.length > 0);
}

function buildSslConfig(
  connectionString: string
): boolean | { rejectUnauthorized: boolean; ca?: string } {
  const lower = connectionString.toLowerCase();
  if (lower.includes("sslmode=disable")) return false;
  if (
    lower.includes("localhost") ||
    lower.includes("127.0.0.1") ||
    lower.includes("::1")
  ) {
    return lower.includes("sslmode=require") ? { rejectUnauthorized: false } : false;
  }
  const ca = process.env.DATABASE_CA_CERT?.trim();
  const rejectUnauthorized = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED === "true";
  return ca ? { rejectUnauthorized: true, ca } : { rejectUnauthorized };
}

export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new DatabaseNotConfiguredError();
  }

  if (!globalThis.__lastcallPgPool) {
    globalThis.__lastcallPgPool = new Pool({
      connectionString,
      ssl: buildSslConfig(connectionString),
      max: 10,
      idleTimeoutMillis: 20_000,
      connectionTimeoutMillis: 10_000,
    });
    // An idle connection dropped by the pooler emits here; unhandled it would crash the process
    globalThis.__lastcallPgPool.on("error", (err) => {
      console.error("[db] idle client error:", err.message);
    });
  }

  return globalThis.__lastcallPgPool;
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  const pool = getPool();
  return pool.query<T>(text, params);
}

export interface TransactionOptions {
  actorId?: number | null;
}

/**
 * Run a callback inside an ACID PostgreSQL transaction.
 * Sets session-local `app.current_user_id` so PL/pgSQL audit triggers record `audit_logs.actor_id`.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
  options?: TransactionOptions
): Promise<T> {
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    if (options?.actorId !== undefined && options.actorId !== null) {
      // Matches public.fn_audit_*_update() reading current_setting('app.current_user_id', TRUE)
      await client.query("SELECT set_config('app.current_user_id', $1, true)", [
        String(options.actorId),
      ]);
    }
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors if connection already dropped
    }
    throw err;
  } finally {
    client.release();
  }
}

export function isPgErrorCode(err: unknown, code: string): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === code
  );
}
