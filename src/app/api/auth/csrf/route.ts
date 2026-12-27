import { NextResponse, type NextRequest } from "next/server";
import { getAuthContext } from "@/lib/auth";
import { handleApiError } from "@/lib/http";

export async function GET(req: NextRequest) {
  try {
    const auth = await getAuthContext(req);
    if (!auth) {
      return NextResponse.json(
        { csrfToken: null, authenticated: false },
        { status: 401 }
      );
    }
    return NextResponse.json({ csrfToken: auth.csrfToken, authenticated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
