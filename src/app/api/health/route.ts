import { NextResponse } from "next/server";
import { isDatabaseConfigured, query } from "@/lib/db";
import { isSslcommerzConfigured } from "@/lib/sslcommerz";

export async function GET() {
  const dbConfigured = isDatabaseConfigured();
  let dbConnected = false;
  let serverNow = new Date().toISOString();

  if (dbConfigured) {
    try {
      const res = await query<{ now: string }>("SELECT NOW()::TEXT AS now");
      dbConnected = true;
      serverNow = res.rows[0]?.now ?? serverNow;
    } catch {
      dbConnected = false;
    }
  }

  return NextResponse.json(
    {
      ok: dbConnected,
      service: "lastcall-web",
      version: "0.2.0",
      dbConfigured,
      dbConnected,
      sslcommerzConfigured: isSslcommerzConfigured(),
      serverNow,
    },
    { status: dbConnected ? 200 : 503 }
  );
}
