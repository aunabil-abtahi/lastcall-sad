import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { handleApiError } from "@/lib/http";
import type { Location } from "@/lib/types";

export async function GET() {
  try {
    const res = await query<Location>(
      `
      SELECT id, city, area, address_line, created_at
      FROM public.locations
      ORDER BY city ASC, area ASC
      `
    );
    return NextResponse.json({ locations: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}
